"""OSI (.osi) serialize/parse endpoints for browser-owned Save/Load.

================================================================================
DESKTOP EXECUTION REFERENCE (OsdagBridge-Desktop)
================================================================================
Desktop Save Input:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     class CustomWindow, method saveOSI_inputs()   — lines 829-854
Desktop Load Input:  OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                     class CustomWindow, method loadOSI_inputs()   — lines 856-907

WHY THE FILE DIALOG IS IN THE BROWSER
=====================================
A QFileDialog opened from the backend would appear on the server's display (not the
user's), would need a GUI toolkit in the backend, and would block the single uvicorn
event loop while open. The browser now owns the dialog and the file
bytes (frontend/src/services/api.ts, frontend/src/services/osiFileIO.ts). These routes
are pure conversions: text in, text or validated dict out. No Qt, no server filesystem.

ENDPOINTS
=========
POST /api/v1/inputs/serialize  -> OsiSerializeResponse   (desktop: yaml.dump, L841)
POST /api/v1/inputs/parse      -> OsiParseResponse       (desktop: safe_load + validate, L868-886)

DIFFERENCES FROM DESKTOP (and why)
==================================
1. Save returns YAML text. The browser writes it. No modal popup; the frontend shows its
   own toast, and desktop's CustomMessageBox.exec() has no server-side equivalent.
2. Serialize overlays onto dict(BASIC_INPUT_DICT), not the live solved dict. We do not
   call the solver during Save or Load; solving happens at Design time only.
3. Parse returns the validated dict only when Core accepts it. The frontend hydrates the
   form only for status="loaded".
"""

from __future__ import annotations

import yaml
from fastapi import APIRouter, HTTPException

from app.models.osi_inputs import (
    OsiParseRequest,
    OsiParseResponse,
    OsiSerializeRequest,
    OsiSerializeResponse,
)
from app.services import osi_file_service as svc

router = APIRouter(prefix="/inputs", tags=["OSI Input Files"])


@router.post("/serialize", response_model=OsiSerializeResponse)
def serialize_osi_inputs(payload: OsiSerializeRequest) -> OsiSerializeResponse:
    """Web copy of CustomWindow.saveOSI_inputs: build the dict, return YAML text.

    DESKTOP (template_page.py L829-854): yaml.dump(self.input_dict, file).
    The browser writes the returned content to the file the user chose.
    """
    data = svc.build_save_dict(payload.inputs)
    try:
        content = svc.dump_osi(data)
    except yaml.YAMLError as exc:  # a browser value YAML cannot represent
        raise HTTPException(status_code=422, detail=f"OSI file not saved:\n{exc}")
    return OsiSerializeResponse(content=content, key_count=len(data))


@router.post("/parse", response_model=OsiParseResponse)
def parse_osi_inputs(payload: OsiParseRequest) -> OsiParseResponse:
    """Web copy of CustomWindow.loadOSI_inputs: parse, validate, return the dict.

    DESKTOP (template_page.py L866-907): yaml.safe_load -> validate_osi_inputs
    -> populate_from_dict -> success popup. Here the frontend hydrates its store instead.
    """
    try:
        data = svc.parse_osi_text(payload.content)
    except Exception as exc:  # yaml.YAMLError, non-mapping ValueError
        return OsiParseResponse(status="error", message=f"Could not load OSI file:\n{exc}")

    try:
        result = svc.validate_osi(data)
    except Exception as exc:
        # A malformed value can make one of Core's checks raise instead of returning an
        # error (e.g. a YAML list for geometry.design_mode). Desktop wraps the whole load in
        # try/except (L866-907); mirror that as a JSON error instead of an HTTP 500.
        return OsiParseResponse(status="error", message=f"Could not validate OSI file:\n{exc}")

    if not result.is_valid:
        return OsiParseResponse(
            status="invalid",
            errors=list(result.errors),
            warnings=list(result.warnings),
            error_text=result.error_text(limit=10),  # same limit as desktop L882
        )

    return OsiParseResponse(status="loaded", data=data, warnings=list(result.warnings))
