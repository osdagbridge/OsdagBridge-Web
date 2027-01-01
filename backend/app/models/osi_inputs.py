"""Pydantic schemas for OSI Save/Load.

WHY THESE SCHEMAS EXIST
=======================
They define the contract between the React frontend (store/useBridgeStore.ts)
and the FastAPI BFF routes (app/api/routes/osi_inputs.py). The frontend sends
its flat dotted-key ``inputs`` map to /inputs/save and receives a status /
path / key_count back; /inputs/load returns the loaded dict plus any
validation errors so the frontend can hydrate or reject without partial state
corruption.

WHY THESE SCHEMAS ARE AT ``app/models/osi_inputs.py``
=====================================================
Pydantic models belong under app/models/ in this codebase (see
app/models/bridge.py, app/models/schemas.py). Placing them here — not in the
route module — keeps route handlers thin and lets the frontend's TypeScript
types (frontend/src/types/osi.ts) be written against stable Pydantic schemas.

FIELD DESIGN RATIONALE
======================
OsiSaveRequest.inputs (Dict[str, Any]): The complete web store inputs map.
    Defaults to {} so a save with no edits still writes a complete .osi built
    from BASIC_INPUT_DICT (see osi_file_service.build_save_dict). Any is used
    because the web store holds arbitrary values (strings, numbers, bools,
    lists, nested dicts for project location).

OsiSaveResponse:
    * status: "saved" | "cancelled" | "error". Cancelled is HTTP 200 — the
      user cancelling the file dialog is a normal desktop outcome, not an error.
    * key_count: lets the frontend confirm the saved file carries every base
      key (not just the ones the browser edited).
    * path: the chosen file path, included so the frontend can log it (desktop
      shows "Saved OSI Successfully!" with the path).
    * message: human-readable error text when status="error".

OsiLoadResponse:
    * status: "loaded" | "invalid" | "cancelled" | "error". "invalid" means
      Core's validate_osi_inputs rejected a present value (e.g. span:"abcd");
      the frontend must NOT hydrate the form. "error" means malformed YAML /
      non-mapping top level.
    * data: the loaded dict, only populated when status="loaded". Partial
      hydration is never allowed — if validation fails, data stays None.
    * errors / warnings / error_text: mirror Core's OsiValidationResult so the
      frontend can show the exact message desktop would show (same limit=10).
    * cancelled: HTTP 200, no message, no state change — mirrors desktop.
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class OsiSaveRequest(BaseModel):
    # The complete web store `inputs` map (flat dotted keys + any loaded extras).
    inputs: Dict[str, Any] = Field(default_factory=dict)


class OsiSaveResponse(BaseModel):
    status: Literal["saved", "cancelled", "error"]
    cancelled: bool = False
    path: Optional[str] = None
    key_count: int = 0
    message: Optional[str] = None


class OsiLoadResponse(BaseModel):
    status: Literal["loaded", "invalid", "cancelled", "error"]
    cancelled: bool = False
    path: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    errors: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    error_text: Optional[str] = None
    message: Optional[str] = None
