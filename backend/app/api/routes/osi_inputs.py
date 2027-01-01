"""Native OSI (.osi) Save/Load endpoints — web counterparts of the desktop methods.

================================================================================
DESKTOP EXECUTION REFERENCE (OsdagBridge-Desktop)
================================================================================
Desktop Save Input:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     class CustomWindow, method saveOSI_inputs()   — lines 829-854
Desktop Load Input:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     class CustomWindow, method loadOSI_inputs()   — lines 856-907
Desktop Save menu:   OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     create_menu_bar_items() — File → Save Input calls
                     common_design_func("Save") → saveOSI_inputs() — lines 1835-1838
                     Database → Save Inputs (.osi) also calls common_design_func("Save")
                     — lines 1930-1932

DESKTOP SAVE FLOW (template_page.py L829-854):
  1. QFileDialog.getSaveFileName(self, "Save Design Inputs",
                                 <Documents>/inputs.osi, "Input Files(*.osi)", None)
  2. If user cancels (empty filePath): return silently
  3. open(filePath, 'w') then yaml.dump(self.input_dict, input_file)
     — truncates file BEFORE dumping; no atomic write
  4. CustomMessageBox("Success", "Saved OSI Successfully!", Success).exec()
     — modal popup BLOCKS until human clicks OK on the server screen
  5. On exception: CustomMessageBox("Unsaved File", ..., Warning).exec()

DESKTOP LOAD FLOW (template_page.py L856-907):
  1. QFileDialog.getOpenFileName(self, "Load Design Inputs",
                                 <Documents>/, "Input Files (*.osi)")
  2. If user cancels: return silently
  3. open(filePath, "r"); data = yaml.safe_load(f)
  4. If not isinstance(data, dict): raise ValueError(...)
  5. validation = validate_osi_inputs(data)
     — if invalid: CustomMessageBox("Invalid OSI File", ..., Warning).exec(); return
  6. self.input_dock.populate_from_dict(data)
     — mutates live QWidget tree + input_dict in place
  7. self.cad_comp_widget.update_from_osdag_inputs(self.input_dict) (try/except)
  8. CustomMessageBox("Success", "Loaded OSI Successfully!", Success).exec()

WHY THIS FILE EXISTS
====================
The web frontend has File→Save Input / File→Load Input actions that, until now,
were UI-only no-ops (backend/store/useBridgeStore.ts returned empty stubs). This
module connects them to real persistence: it opens the *actual* PySide6
QFileDialog on the server machine and serializes/loads the Osdag input
dictionary using Osdag Core's own YAML rules — matching the desktop so a .osi
written here can be opened in the desktop app and vice versa.

WE DO NOT RE-CREATE THE DESKTOP LOGIC
======================================
CustomWindow.saveOSI_inputs() (template_page.py L829) and loadOSI_inputs()
(L856) are tightly coupled to the live QWidget tree (they pop
CustomMessageBox(...).exec() dialogs that would block an HTTP response until a
human clicks on the server screen). Rather than re-implementing save/load or
instantiating CustomWindow, this module delegates serialization to
app.services.osi_file_service, which wraps Core's validate_osi_inputs,
BASIC_INPUT_DICT and get_documents_folder. Only the file-picker seam is native
Qt here — nothing else from the desktop GUI is duplicated.

WHY THIS FILE IS AT ``app/api/routes/osi_inputs.py``
====================================================
The user request said "in routes under api add the function". The web app
already keeps endpoint definitions under ``app/api/routes/`` (materials.py,
top_view.py, cross_section.py), and this module follows that convention so the
OSI routes live alongside the other API routes. It is explicitly registered in
``app/api/router.py`` because routes under ``routes/`` are NOT auto-discovered
by FastAPI — see router.py.

WHY THE HANDLERS ARE ``async def``
==================================
FastAPI runs async handlers on uvicorn's main thread. QFileDialog is a modal
QWidget and MUST run on the thread that owns QApplication. A sync ``def`` route
would run on an AnyIO worker thread (verified) and crash or deadlock on Qt.
Do NOT offload _pick_*_path to a threadpool — the nested event loop must stay
on the main thread.

DIFFERENCES FROM DESKTOP (and why)
==================================
1. No CustomMessageBox modal popups — the BFF returns JSON status
   ("saved"|"cancelled"|"error"|"loaded"|"invalid"|"error") and the React
   frontend shows its own toast/dialog. Desktop blocks on .exec(); web cannot
   block an HTTP response waiting for a click on the server screen.
2. Save overlays browser values onto fresh dict(BASIC_INPUT_DICT) instead of
   saving the live solved dict. Desktop's saveOSI_inputs writes
   self.input_dict which may contain solver-derived values from
   solve_extend_basic_input_dict(). We deliberately do NOT call the solver
   here (it float-casts span/carriageway and can raise on incomplete web
   payloads). Save/Load are serialization-only in both apps; solving happens
   at Design time.
3. Save uses atomic write (temp file + os.replace). Desktop does
   open(filePath,'w') then yaml.dump() which truncates before dumping — a
   disk-full error mid-write leaves a zero-length file. Our atomic write
   never truncates an existing good .osi.
4. Load returns validated dict as JSON; frontend populates its Zustand store.
   Desktop load mutates live QWidget tree (QLineEdit/QComboBox values) and
   re-renders CAD. Web CAD views are not yet wired to the store.
5. QFileDialog is parentless with WindowStaysOnTopHint + raise_()/activateWindow()
   because there is no live window to parent it to on the server.
"""

from __future__ import annotations

import os

from fastapi import APIRouter, HTTPException

from PySide6.QtCore import Qt

from app.core.qt_runtime import ensure_qapplication
from app.models.osi_inputs import OsiLoadResponse, OsiSaveRequest, OsiSaveResponse
from app.services import osi_file_service as svc
from osdagbridge_core.utils.common import get_documents_folder

router = APIRouter(prefix="/inputs", tags=["OSI Input Files"])

SAVE_CAPTION = "Save Design Inputs"   # matches desktop caption (template_page L831)
LOAD_CAPTION = "Load Design Inputs"   # matches desktop caption (template_page L857)
SAVE_FILTER = "Input Files(*.osi)"    # matches desktop save filter (template_page L834)
OPEN_FILTER = "Input Files (*.osi)"   # matches desktop open filter (template_page L861)
DEFAULT_FILE_NAME = "inputs.osi"      # matches desktop default filename (L830)


def _default_save_path() -> str:
    """Desktop uses os.path.join(get_documents_folder(), "inputs.osi") (L830)."""
    return os.path.join(get_documents_folder(), DEFAULT_FILE_NAME)


# ── Dialog seams (tests monkeypatch these; real code touches Qt here) ─────────

def _pick_save_path() -> str:
    """Desktop: QFileDialog.getSaveFileName(self, ...) at template_page L831-835.

    DIFFERENCE: Desktop parents the dialog to self (the live window). Web has
    no window, so parent=None. Desktop relies on the window for modality and
    focus; web adds WindowStaysOnTopHint + raise_() + activateWindow() so the
    dialog does not open behind the browser on Wayland/X11.
    """
    from PySide6.QtWidgets import QFileDialog

    ensure_qapplication()
    dlg = QFileDialog(
        None, SAVE_CAPTION, _default_save_path(), SAVE_FILTER
    )
    dlg.setAcceptMode(QFileDialog.AcceptSave)
    # Stay on top of the browser window and request focus (P2-2: parentless
    # modal dialogs can otherwise open behind the browser on Wayland/X11).
    dlg.setWindowFlags(dlg.windowFlags() | Qt.WindowStaysOnTopHint)
    dlg.raise_()
    dlg.activateWindow()
    code = dlg.exec()
    if code != QFileDialog.Accepted:
        # Cancel / close / Esc — desktop returns silently here (L836-837).
        return ""
    # Guard the index: some native/portal dialog backends can report Accepted
    # with an empty selection. Indexing [0] blindly would raise IndexError,
    # which the route converts into a 503 "dialog unavailable" — a confusing
    # error for what is effectively a cancel/no-selection outcome.
    files = dlg.selectedFiles()
    return files[0] if files else ""


def _pick_open_path() -> str:
    """Desktop: QFileDialog.getOpenFileName(self, ...) at template_page L857-862.

    DIFFERENCE: Same parent/focus rationale as _pick_save_path. Desktop passes
    get_documents_folder() as the directory (L860); web matches that exactly.
    """
    from PySide6.QtWidgets import QFileDialog

    ensure_qapplication()
    # Desktop passes the Documents *folder* for Open (template_page L860).
    dlg = QFileDialog(
        None, LOAD_CAPTION, get_documents_folder(), OPEN_FILTER
    )
    dlg.setAcceptMode(QFileDialog.AcceptOpen)
    dlg.setWindowFlags(dlg.windowFlags() | Qt.WindowStaysOnTopHint)
    dlg.raise_()
    dlg.activateWindow()
    code = dlg.exec()
    if code != QFileDialog.Accepted:
        # Cancel / close / Esc — desktop returns silently here (L863-864).
        return ""
    # Same empty-selection guard as _pick_save_path (portal/native quirk).
    files = dlg.selectedFiles()
    return files[0] if files else ""


# ── Routes ────────────────────────────────────────────────────────────────────

@router.post("/save", response_model=OsiSaveResponse)
async def saveOSI_inputs(payload: OsiSaveRequest) -> OsiSaveResponse:
    """Web copy of CustomWindow.saveOSI_inputs: choose a path, dump input_dict.

    DESKTOP (template_page.py L829-854):
      QFileDialog.getSaveFileName → open(filePath,'w') → yaml.dump(self.input_dict)
      → CustomMessageBox success → return

    DIFFERENCES FROM DESKTOP:
      • No modal popup — returns JSON; frontend shows its own toast.
      • Writes dict(BASIC_INPUT_DICT) overlaid with browser values, not the
        live solved self.input_dict. The web schema hides module-type fields
        (e.g. "Module"), so overlaying guarantees the .osi carries every base
        key the desktop/CLI expects (mirrors CustomWindow.input_dict =
        dict(BASIC_INPUT_DICT) at template_page L121).
      • Atomic write (temp + os.replace) instead of desktop's truncating
        open(filePath,'w').
      • Does NOT call solve_extend_basic_input_dict — desktop calls it before
        Design only (common_design_func L672-677), not during Save.
    """
    try:
        path = _pick_save_path()
    except HTTPException:
        raise
    except Exception as exc:  # display/Qt unavailable
        raise HTTPException(status_code=503, detail=f"Native file dialog unavailable: {exc}")

    if not path:
        # User cancelled the dialog — normal outcome, HTTP 200, no file write.
        # Desktop returns silently (L836-837); web returns cancelled status.
        return OsiSaveResponse(status="cancelled", cancelled=True)

    try:
        data = svc.build_save_dict(payload.inputs)
        svc.write_osi(path, data)
    except Exception as exc:  # disk/permission/serialization
        return OsiSaveResponse(status="error", message=f"OSI file not saved:\n{exc}")

    return OsiSaveResponse(status="saved", path=path, key_count=len(data))


@router.post("/load", response_model=OsiLoadResponse)
async def loadOSI_inputs() -> OsiLoadResponse:
    """Web copy of CustomWindow.loadOSI_inputs: choose, parse, validate, return dict.

    DESKTOP (template_page.py L856-907):
      QFileDialog.getOpenFileName → yaml.safe_load → validate_osi_inputs
      → input_dock.populate_from_dict(data) → CAD refresh → CustomMessageBox

    DIFFERENCES FROM DESKTOP:
      • Validation happens before returning data; frontend populates its
        Zustand store (populateFromDict) instead of mutating live QWidgets.
      • Desktop re-renders CAD after load (L891-894); web CAD views are not
        yet wired to the store.
      • Invalid/cancelled outcomes return JSON statuses instead of modal
        popups; frontend shows InputErrorDialog.
    """
    try:
        path = _pick_open_path()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Native file dialog unavailable: {exc}")

    if not path:
        # User cancelled the dialog — normal outcome, HTTP 200, no state change.
        # Desktop returns silently (L863-864); web returns cancelled status.
        return OsiLoadResponse(status="cancelled", cancelled=True)

    try:
        data = svc.read_osi(path)
    except Exception as exc:  # yaml.YAMLError, OSError, non-mapping ValueError
        return OsiLoadResponse(status="error", path=path, message=f"Could not load OSI file:\n{exc}")

    try:
        result = svc.validate_osi(data)
    except Exception as exc:
        # M1: Core's validator is expected to RETURN errors, but a malformed
        # value can make an individual check RAISE — e.g. a YAML list for
        # geometry.design_mode reaches `mode not in _VALID_DESIGN_MODES`
        # (a set) and raises TypeError (osi_validator.py:181), outside the
        # validator's per-key _run guard. Desktop wraps the whole load body in
        # try/except and shows "Could not load OSI file: {e}" (L866-907); mirror
        # that as a JSON error so a bad file yields 200 status="error" instead
        # of an unhandled HTTP 500 / plain-text body the frontend can't parse.
        return OsiLoadResponse(
            status="error",
            path=path,
            message=f"Could not validate OSI file:\n{exc}",
        )

    if not result.is_valid:
        return OsiLoadResponse(
            status="invalid",
            path=path,
            errors=list(result.errors),
            warnings=list(result.warnings),
            error_text=result.error_text(limit=10),  # same limit as desktop L882
        )

    return OsiLoadResponse(
        status="loaded",
        path=path,
        data=data,
        warnings=list(result.warnings),
    )