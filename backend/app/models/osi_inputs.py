"""Pydantic schemas for the OSI serialize/parse endpoints.

* /inputs/serialize: the browser's input map -> .osi YAML text (desktop: yaml.dump).
* /inputs/parse: .osi YAML text -> validated dict (desktop: yaml.safe_load + validate_osi_inputs).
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
