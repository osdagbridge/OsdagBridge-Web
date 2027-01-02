"""Pydantic schemas for the OSI serialize/parse endpoints.

WHY THESE SCHEMAS EXIST
=======================
The browser owns the file dialog and the file bytes (frontend/src/services/osiFileIO.ts).
The backend owns only the pure conversions that must stay identical to the desktop app:

* /inputs/serialize: the browser's input map -> .osi YAML text (desktop yaml.dump).
* /inputs/parse: .osi YAML text -> validated dict (desktop yaml.safe_load + validate_osi_inputs).

WHY THESE SCHEMAS ARE AT ``app/models/osi_inputs.py``
=====================================================
Pydantic models belong under app/models/ in this codebase (see app/models/bridge.py,
app/models/schemas.py). Keeping them out of the route module keeps route handlers thin.

FIELD DESIGN RATIONALE
======================
OsiSerializeRequest.inputs: the complete web store inputs map. Defaults to {} so a save
    with no edits still produces a complete .osi built from BASIC_INPUT_DICT.
OsiSerializeResponse.content: the YAML text the browser writes to the file it chose.
    key_count lets the frontend confirm the file carries every base key.
OsiParseRequest.content: the raw text the browser read from the chosen .osi file.
OsiParseResponse:
    * status: "loaded" | "invalid" | "error". "invalid" means Core's validator rejected a
      present value (e.g. span:"abcd"); the frontend must NOT hydrate the form. "error"
      means malformed YAML or a non-mapping top level.
    * data: the loaded dict, only populated when status="loaded". Partial hydration is
      never allowed.
    * errors / warnings / error_text: mirror Core's OsiValidationResult (same limit=10 as desktop).
"""

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class OsiSerializeRequest(BaseModel):
    inputs: Dict[str, Any] = Field(default_factory=dict)


class OsiSerializeResponse(BaseModel):
    content: str
    key_count: int


class OsiParseRequest(BaseModel):
    content: str


class OsiParseResponse(BaseModel):
    status: Literal["loaded", "invalid", "error"]
    data: Optional[Dict[str, Any]] = None
    errors: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    error_text: Optional[str] = None
    message: Optional[str] = None
