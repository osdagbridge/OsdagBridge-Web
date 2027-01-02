"""OSI (.osi YAML) conversion helpers: Qt-free, filesystem-free.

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

DESKTOP SAVE SERIALIZATION (template_page.py L839-841):
  with open(filePath, 'w') as input_file:
      yaml.dump(self.input_dict, input_file)
  — Default style: no Dumper, no sort_keys, no encoding argument.

DESKTOP LOAD PARSING (template_page.py L866-871):
  with open(filePath, "r") as f:
      data = yaml.safe_load(f)
  if not isinstance(data, dict):
      raise ValueError("File does not contain a valid input dictionary.")
  — yaml.safe_load only (never constructs objects).

DESKTOP VALIDATION (template_page.py L876):
  validation = validate_osi_inputs(data)

DESKTOP INPUT_DICT INITIALIZATION (template_page.py L121):
  self.input_dict = dict(BASIC_INPUT_DICT)

WHY THIS MODULE EXISTS
======================
The browser now picks the .osi file and writes or reads its bytes
(frontend/src/services/osiFileIO.ts). The backend keeps only the rules that must
match the desktop: what a saved dict contains (build_save_dict), how it is
serialized (dump_osi), and how a loaded file is parsed and validated
(parse_osi_text, validate_osi). Nothing here touches Qt or the server's disk.

DIFFERENCES FROM DESKTOP (and why)
==================================
1. Writing: desktop truncates the target with open('w') before dumping. The browser
   writes the returned text through the file handle the user chose (or a download),
   so the server never writes a user file and never needs a dialog.
2. build_save_dict overlays onto dict(BASIC_INPUT_DICT): the desktop saves the live
   self.input_dict. The web schema hides module-type fields (e.g. "Module"), so a browser
   payload alone is incomplete. We deliberately do NOT call solve_extend_basic_input_dict
   here: desktop calls it only before Design (template_page L672-677).
3. validate_osi is a thin wrapper: it returns Core's OsiValidationResult unchanged. No
   validation rule is re-implemented here.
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
