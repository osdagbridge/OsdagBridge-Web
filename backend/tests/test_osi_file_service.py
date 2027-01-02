import pytest
import yaml

from osdagbridge_core.bridge_types.plate_girder.defaults import BASIC_INPUT_DICT
from app.services import osi_file_service as svc


def test_build_save_dict_has_every_basic_key_and_overlays_payload():
    out = svc.build_save_dict({"geometry.span": 35})
    for key in BASIC_INPUT_DICT:
        assert key in out
    assert out["geometry.span"] == 35


def test_build_save_dict_starts_from_basic_defaults():
    out = svc.build_save_dict(None)
    assert out["Module"] == BASIC_INPUT_DICT["Module"]


def test_dump_matches_yaml_mapping():
    text = svc.dump_osi({"a": 1})
    assert yaml.safe_load(text) == {"a": 1}


def test_dump_then_parse_preserves_extra_keys():
    payload = svc.build_save_dict({"geometry.span": 35, "custom.future_key": [1, 2]})
    back = svc.parse_osi_text(svc.dump_osi(payload))
    assert back["geometry.span"] == 35
    assert back["custom.future_key"] == [1, 2]
    assert svc.validate_osi(back).is_valid


def test_validate_rejects_hand_edited_non_numeric_span():
    data = dict(BASIC_INPUT_DICT)
    data["geometry.span"] = "abcd"
    result = svc.validate_osi(data)
    assert result.is_valid is False
    assert any("Span must be a numeric value." in msg for msg in result.errors)


def test_parse_rejects_non_mapping_yaml():
    with pytest.raises(ValueError, match="valid input dictionary"):
        svc.parse_osi_text("- a\n- b\n")
