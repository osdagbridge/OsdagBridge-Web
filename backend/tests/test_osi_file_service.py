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


def test_write_read_roundtrip_preserves_extra_keys(tmp_path):
    path = tmp_path / "roundtrip.osi"
    payload = svc.build_save_dict({"geometry.span": 35, "custom.future_key": [1, 2]})
    svc.write_osi(path, payload)

    back = svc.read_osi(path)
    assert back["geometry.span"] == 35
    assert back["custom.future_key"] == [1, 2]
    assert svc.validate_osi(back).is_valid


def test_dump_matches_yaml_mapping():
    text = svc.dump_osi({"a": 1})
    assert yaml.safe_load(text) == {"a": 1}


def test_validate_rejects_hand_edited_non_numeric_span():
    data = dict(BASIC_INPUT_DICT)
    data["geometry.span"] = "abcd"
    result = svc.validate_osi(data)
    assert result.is_valid is False
    assert any("Span must be a numeric value." in msg for msg in result.errors)


def test_read_rejects_non_mapping_yaml(tmp_path):
    path = tmp_path / "list.osi"
    path.write_text("- a\n- b\n", encoding="utf-8")
    with pytest.raises(ValueError, match="valid input dictionary"):
        svc.read_osi(path)


def test_write_is_atomic_and_preserves_existing_file_on_failure(tmp_path, monkeypatch):
    path = tmp_path / "existing.osi"
    original = "Module: module.plate_girder\ngeometry.span: 35\n"
    path.write_text(original, encoding="utf-8")

    def boom(*_args, **_kwargs):
        raise RuntimeError("simulated dump failure")

    monkeypatch.setattr(svc.yaml, "dump", boom)

    with pytest.raises(RuntimeError, match="simulated dump failure"):
        svc.write_osi(path, {"geometry.span": 41})

    # The previous good file must survive a failed write (no truncation).
    assert path.read_text(encoding="utf-8") == original
    # No leftover temp files in the directory.
    assert [p.name for p in tmp_path.iterdir() if p.name != "existing.osi"] == []


def test_successful_atomic_write_replaces_content(tmp_path):
    path = tmp_path / "new.osi"
    svc.write_osi(path, {"geometry.span": 35})
    assert svc.read_osi(path)["geometry.span"] == 35
    assert list(tmp_path.glob(".inputs-*.tmp")) == []
