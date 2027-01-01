"""OSI (.osi YAML) persistence helpers — Qt-free serialization layer.

================================================================================
DESKTOP EXECUTION REFERENCE (OsdagBridge-Desktop)
================================================================================
Desktop Save Input:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     class CustomWindow, method saveOSI_inputs()   — lines 829-854
Desktop Load Input:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     class CustomWindow, method loadOSI_inputs()   — lines 856-907
Desktop input_dict:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     CustomWindow.__init__ — line 121:
                     self.input_dict = dict(BASIC_INPUT_DICT)
Desktop BASIC_INPUT_DICT: OsdagBridge-Core/src/osdagbridge_core/core/bridge_types/plate_girder/defaults.py
                          BASIC_INPUT_DICT = {...} — lines 158-178
Desktop validate_osi_inputs: OsdagBridge-Core/src/osdagbridge_core/core/utils/osi_validator.py
                             validate_osi_inputs() — lines 217-219
                             OsiValidationResult class — lines 62-78
Desktop get_documents_folder: OsdagBridge-Core/src/osdagbridge_core/core/utils/common.py
                              get_documents_folder() — lines 1764-1790

DESKTOP SAVE SERIALIZATION (template_page.py L839-841):
  with open(filePath, 'w') as input_file:
      yaml.dump(self.input_dict, input_file)
  — Uses yaml.dump with default style (no Dumper, no sort_keys, no encoding).
  — Truncates the target file BEFORE dumping; a failure mid-write leaves a
    zero-length file.

DESKTOP LOAD PARSING (template_page.py L866-871):
  with open(filePath, "r") as f:
      data = yaml.safe_load(f)
  if not isinstance(data, dict):
      raise ValueError("File does not contain a valid input dictionary.")
  — Uses yaml.safe_load ONLY (never constructs objects).
  — Same ValueError message we replicate here.

DESKTOP VALIDATION (template_page.py L876-876):
  validation = validate_osi_inputs(data)
  — Calls Core's validate_osi_inputs() (osi_validator.py L217).
  — Desktop then shows CustomMessageBox if invalid (L878-885).

DESKTOP INPUT_DICT INITIALIZATION (template_page.py L121):
  self.input_dict = dict(BASIC_INPUT_DICT)
  — Shallow copy of Core's BASIC_INPUT_DICT (defaults.py L158-178).

WHY THIS MODULE EXISTS
======================
The route layer (app/api/routes/osi_inputs.py) owns the native QFileDialog, but
the *rules* of what gets saved and how it's validated belong here, not in the
route. Keeping them separate means:

* The route can be unit-tested by monkeypatching _pick_save_path / _pick_open_path
  (no display required), because all Core/YAML logic is in this module.
* The same helpers could be reused by a future headless save/load path without
  touching Qt at all.
* No desktop QWidget is instantiated here — we deliberately do NOT import
  CustomWindow, InputDock, or any template_page symbol. This module imports only
  osdagbridge_core (BASIC_INPUT_DICT, validate_osi_inputs) and PyYAML.

WHY THIS MODULE IS AT ``app/services/osi_file_service.py``
=========================================================
There was no ``app/services/__init__.py`` before this feature (the services
directory was empty). Following the web app's existing pattern
(app/services/bridge/native_bridge_solver.py), we put OSI persistence here
rather than in app/api/ because:

* Routes own HTTP concerns (status codes, request bodies, threading).
* Services own business-logic concerns (what to serialize, how to validate).
* This separation matches the existing codebase structure where
  app/api/routes/ imports from app/services/.

DIFFERENCES FROM DESKTOP (and why)
==================================
1. Atomic write (write_osi): Desktop does open(filePath,'w') then yaml.dump(),
   which truncates *before* dumping. We write to a same-directory temp file
   and os.replace() onto the target, so a serialization/disk failure never
   truncates an existing good .osi.
2. No QWidget instantiation: We import only osdagbridge_core + PyYAML. Desktop
   save/load are methods on CustomWindow with full widget tree access.
3. build_save_dict overlays onto dict(BASIC_INPUT_DICT): Desktop saves the live
   self.input_dict (which may contain solver-derived values). Web saves browser
   values overlaid on fresh defaults so hidden keys like "Module" are carried.
   We deliberately do NOT call solve_extend_basic_input_dict here — desktop
   calls it only before Design (template_page L672-677), not during Save.
4. validate_osi is a thin wrapper: Returns Core's OsiValidationResult unchanged.
   We do not re-implement any validation rule — desktop uses the same call
   at template_page L876.
"""

from __future__ import annotations

import os
import tempfile
from typing import Any, Dict, Optional

import yaml

from osdagbridge_core.bridge_types.plate_girder.defaults import BASIC_INPUT_DICT
from osdagbridge_core.utils.osi_validator import validate_osi_inputs


def default_input_dict() -> Dict[str, Any]:
    """Fresh copy of the desktop's canonical starting dictionary (template_page L121).

    DESKTOP: CustomWindow.__init__ sets self.input_dict = dict(BASIC_INPUT_DICT)
    at template_page.py L121. BASIC_INPUT_DICT is defined in
    OsdagBridge-Core/src/osdagbridge_core/core/bridge_types/plate_girder/defaults.py
    at lines 158-178.

    DIFFERENCE: None — exact mirror of desktop initialization.
    """
    return dict(BASIC_INPUT_DICT)


def build_save_dict(inputs: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Reconstruct the desktop live dict: BASIC defaults first, web values on top.

    DESKTOP: saveOSI_inputs writes self.input_dict directly (template_page L841).
    That dict was initialized from dict(BASIC_INPUT_DICT) (L121) and mutated live
    as the user edits fields (InputDock._update_input_dict at input_dock.py L1057).

    DIFFERENCE FROM DESKTOP:
      The web schema hides module-type fields (e.g. "Module"), so a browser
      payload alone is incomplete. Overlaying onto a fresh dict(BASIC_INPUT_DICT)
      guarantees the saved .osi carries every base key the desktop/CLI expects,
      mirroring CustomWindow.input_dict = dict(BASIC_INPUT_DICT) (template_page L121).
      We deliberately do NOT call solve_extend_basic_input_dict here — desktop
      calls it only before Design when required fields changed
      (common_design_func at template_page L672-677), not during Save. Save/Load
      are serialization-only in both apps.
    """
    merged = dict(BASIC_INPUT_DICT)
    if inputs:
        merged.update(inputs)
    return merged


def dump_osi(data: Dict[str, Any]) -> str:
    """Serialize ``data`` to YAML string using desktop's exact call.

    DESKTOP: yaml.dump(self.input_dict, input_file) at template_page.py L841.
    — Default style: no Dumper argument, no default_flow_style, no sort_keys.

    DIFFERENCE: None — exact mirror of desktop serializer call.
    """
    return yaml.dump(data)


def write_osi(path: "str | os.PathLike[str]", data: Dict[str, Any]) -> None:
    """Atomically write ``data`` as YAML to ``path``.

    DESKTOP: open(filePath, 'w') then yaml.dump(self.input_dict, input_file)
    at template_page.py L840-841.

    DIFFERENCE FROM DESKTOP:
      Desktop truncates the target file BEFORE dumping (open with 'w').
      A disk-full or encode error mid-write leaves a zero-length file.
      We write to a same-directory temp file (.inputs-*.osi.tmp) and use
      os.replace() onto the target, so a failure never truncates an existing
      good .osi. fsync reduces the data-loss window on power failure.
    """
    target = os.fspath(path)
    directory = os.path.dirname(os.path.abspath(target)) or "."
    fd, tmp_name = tempfile.mkstemp(
        prefix=".inputs-", suffix=".osi.tmp", dir=directory
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            yaml.dump(data, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, target)
    except BaseException:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def read_osi(path: "str | os.PathLike[str]") -> Dict[str, Any]:
    """Parse an OSI file with yaml.safe_load, mirroring desktop load.

    DESKTOP: yaml.safe_load(f) at template_page.py L868, followed by
    isinstance(data, dict) check raising ValueError("File does not contain a
    valid input dictionary.") at L870-871.

    DIFFERENCE: None — exact mirror of desktop parse + mapping check.
    """
    # safe_load only: an OSI file is user-editable and must never construct objects.
    with open(path, "r", encoding="utf-8") as handle:
        data = yaml.safe_load(handle)
    if not isinstance(data, dict):
        raise ValueError("File does not contain a valid input dictionary.")
    return data


def validate_osi(data: Dict[str, Any]):
    """Core load-time gate — same call as CustomWindow.loadOSI_inputs.

    DESKTOP: validation = validate_osi_inputs(data) at template_page.py L876.
    Calls Core's validate_osi_inputs() defined at
    OsdagBridge-Core/src/osdagbridge_core/core/utils/osi_validator.py L217.
    Returns OsiValidationResult (dataclass at osi_validator.py L62-78).

    DIFFERENCE: None — delegates directly to Core; we do not re-implement any
    validation rule. Desktop then shows a CustomMessageBox if invalid
    (template_page L878-885); web returns the result as JSON for the frontend
    to display.
    """
    return validate_osi_inputs(data)