"""OSI (.osi to YAML) conversion helpers

The browser now picks the .osi file and writes or reads its bytes
(frontend/src/services/osiFileIO.ts). The backend keeps only the rules that must
match the desktop: what a saved dict contains (build_save_dict), how it is
serialized (dump_osi), and how a loaded file is parsed and validated
(parse_osi_text, validate_osi).
"""

from __future__ import annotations

from typing import Any, Dict, Optional

import yaml

from osdagbridge_core.bridge_types.plate_girder.defaults import BASIC_INPUT_DICT
from osdagbridge_core.utils.osi_validator import validate_osi_inputs


def default_input_dict() -> Dict[str, Any]:
    """Fresh copy of the desktop's canonical starting dictionary (template_page L121).

    DIFFERENCE: None — exact mirror of desktop initialization.
    """
    return dict(BASIC_INPUT_DICT)


def build_save_dict(inputs: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Reconstruct the desktop live dict: BASIC defaults first, web values on top.

    DESKTOP: saveOSI_inputs writes self.input_dict (template_page L841), initialized
    from dict(BASIC_INPUT_DICT) (L121) and mutated as the user edits fields.

    DIFFERENCE FROM DESKTOP: see module docstring, item 2.
    """
    merged = dict(BASIC_INPUT_DICT)
    if inputs:
        merged.update(inputs)
    return merged


def dump_osi(data: Dict[str, Any]) -> str:
    """Serialize ``data`` to YAML text using desktop's exact call.

    DESKTOP: yaml.dump(self.input_dict, input_file) at template_page.py L841.
    DIFFERENCE: None — exact mirror of desktop serializer call.
    """
    return yaml.dump(data)


def parse_osi_text(text: str) -> Dict[str, Any]:
    """Parse OSI YAML text with yaml.safe_load, mirroring desktop load.

    DESKTOP: yaml.safe_load(f) at template_page.py L868, followed by the mapping check
    raising ValueError("File does not contain a valid input dictionary.") at L870-871.

    DIFFERENCE: the browser reads the file and posts its text; the parse rules are unchanged.
    """
    # safe_load only: an OSI file is user-editable and must never construct objects.
    data = yaml.safe_load(text)
    if not isinstance(data, dict):
        raise ValueError("File does not contain a valid input dictionary.")
    return data


def validate_osi(data: Dict[str, Any]):
    """Core load-time gate, same call as CustomWindow.loadOSI_inputs.

    DESKTOP: validation = validate_osi_inputs(data) at template_page.py L876.
    DIFFERENCE: None — delegates directly to Core.
    """
    return validate_osi_inputs(data)
