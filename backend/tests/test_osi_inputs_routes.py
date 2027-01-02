"""Tests for the browser-owned OSI serialize/parse endpoints (pure: no Qt, no dialog)."""
import yaml
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes.osi_inputs import router
from app.services import osi_file_service as svc
from osdagbridge_core.bridge_types.plate_girder.defaults import BASIC_INPUT_DICT

app = FastAPI()
app.include_router(router, prefix="/api/v1")
client = TestClient(app)


# ── Serialize ───────────────────────────────────────────────────────────────

def test_serialize_returns_yaml_with_every_basic_key():
    res = client.post("/api/v1/inputs/serialize", json={"inputs": {"geometry.span": 35}})
    assert res.status_code == 200
    body = res.json()
    data = yaml.safe_load(body["content"])
    assert data["geometry.span"] == 35
    for key in BASIC_INPUT_DICT:
        assert key in data
    assert body["key_count"] == len(data)


def test_serialize_with_no_inputs_is_still_complete():
    res = client.post("/api/v1/inputs/serialize", json={})
    assert res.status_code == 200
    data = yaml.safe_load(res.json()["content"])
    assert set(data) == set(BASIC_INPUT_DICT)


# ── Parse ───────────────────────────────────────────────────────────────────

def test_parse_valid_text_is_loaded_and_keeps_extra_keys():
    content = yaml.dump(svc.build_save_dict({"geometry.span": 35, "custom.future_key": [1, 2]}))
    res = client.post("/api/v1/inputs/parse", json={"content": content})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "loaded"
    assert body["data"]["geometry.span"] == 35
    assert body["data"]["custom.future_key"] == [1, 2]
    assert body["errors"] == []


def test_serialize_then_parse_round_trips():
    saved = client.post("/api/v1/inputs/serialize", json={"inputs": {"geometry.span": 41}}).json()
    loaded = client.post("/api/v1/inputs/parse", json={"content": saved["content"]}).json()
    assert loaded["status"] == "loaded"
    assert loaded["data"]["geometry.span"] == 41


def test_parse_invalid_value_is_rejected_without_data():
    content = yaml.dump({**BASIC_INPUT_DICT, "geometry.span": "abcd"})
    body = client.post("/api/v1/inputs/parse", json={"content": content}).json()
    assert body["status"] == "invalid"
    assert body["data"] is None
    assert any("Span must be a numeric value." in msg for msg in body["errors"])
    assert body["error_text"]


def test_parse_non_mapping_is_an_error_not_a_crash():
    body = client.post("/api/v1/inputs/parse", json={"content": "- a\n- b\n"}).json()
    assert body["status"] == "error"
    assert "valid input dictionary" in body["message"]


def test_parse_malformed_yaml_is_an_error_not_a_500():
    res = client.post("/api/v1/inputs/parse", json={"content": "geometry.span: [1, 2\n"})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "error"
    assert body["message"].startswith("Could not load OSI file")
