import yaml
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.routes import osi_inputs
from app.services import osi_file_service as svc
from osdagbridge_core.bridge_types.plate_girder.defaults import BASIC_INPUT_DICT

client = TestClient(app)


@pytest.fixture
def save_path(monkeypatch, tmp_path):
    target = tmp_path / "saved.osi"
    monkeypatch.setattr(osi_inputs, "_pick_save_path", lambda: str(target))
    return target


@pytest.fixture
def open_path(monkeypatch):
    chosen = {"path": ""}
    monkeypatch.setattr(osi_inputs, "_pick_open_path", lambda: chosen["path"])
    return chosen


# ── Save ────────────────────────────────────────────────────────────────────

def test_save_route_writes_complete_osi(save_path):
    res = client.post("/api/v1/inputs/save", json={"inputs": {"geometry.span": 35}})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "saved"
    assert body["cancelled"] is False
    assert body["path"] == str(save_path)

    data = yaml.safe_load(save_path.read_text(encoding="utf-8"))
    assert data["geometry.span"] == 35
    for key in BASIC_INPUT_DICT:
        assert key in data


def test_save_route_cancel_is_not_an_error(monkeypatch):
    monkeypatch.setattr(osi_inputs, "_pick_save_path", lambda: "")
    res = client.post("/api/v1/inputs/save", json={"inputs": {}})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "cancelled"
    assert body["cancelled"] is True


def test_save_route_dialog_failure_is_503(monkeypatch):
    def boom():
        raise RuntimeError("no display")
    monkeypatch.setattr(osi_inputs, "_pick_save_path", boom)
    res = client.post("/api/v1/inputs/save", json={"inputs": {}})
    assert res.status_code == 503
    assert "dialog" in res.json()["detail"].lower()


# ── Load ────────────────────────────────────────────────────────────────────

def test_load_route_valid_file(open_path, tmp_path):
    f = tmp_path / "valid.osi"
    svc.write_osi(f, svc.build_save_dict({"geometry.span": 42}))
    open_path["path"] = str(f)

    res = client.post("/api/v1/inputs/load")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "loaded"
    assert body["data"]["geometry.span"] == 42
    assert body["path"] == str(f)


def test_load_route_invalid_span_returns_invalid(open_path, tmp_path):
    f = tmp_path / "bad.osi"
    data = dict(BASIC_INPUT_DICT)
    data["geometry.span"] = "abcd"
    f.write_text(yaml.dump(data), encoding="utf-8")
    open_path["path"] = str(f)

    res = client.post("/api/v1/inputs/load")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "invalid"
    assert body["data"] is None
    assert any("Span must be a numeric value." in e for e in body["errors"])
    assert "Span must be a numeric value." in body["error_text"]


def test_load_route_malformed_yaml_returns_error(open_path, tmp_path):
    f = tmp_path / "malformed.osi"
    f.write_text("geometry.span: [unclosed\n  - oops", encoding="utf-8")
    open_path["path"] = str(f)

    res = client.post("/api/v1/inputs/load")
    assert res.status_code == 200
    assert res.json()["status"] == "error"


def test_load_route_validator_crash_returns_json_not_500(open_path, tmp_path):
    # M1 regression: Core's _validate_design_mode evaluates
    # `mode not in _VALID_DESIGN_MODES` (a set). A non-hashable value such as a
    # YAML list makes the Core validator RAISE TypeError instead of returning an
    # invalid result. The BFF must convert that into its JSON contract
    # ("error"/"invalid") — never an unhandled HTTP 500 — and must not hydrate.
    f = tmp_path / "bad-design-mode.osi"
    data = dict(BASIC_INPUT_DICT)
    data["geometry.design_mode"] = ["Manual"]
    f.write_text(yaml.dump(data), encoding="utf-8")
    open_path["path"] = str(f)

    res = client.post("/api/v1/inputs/load")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] in ("error", "invalid")
    assert body["data"] is None


def test_load_route_cancel(open_path):
    open_path["path"] = ""
    res = client.post("/api/v1/inputs/load")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "cancelled"
    assert body["cancelled"] is True


# ── Real Qt dialog seam: cancel + empty-selection robustness ──────────────────
# The route tests above monkeypatch _pick_*_path, so they never exercise the
# QFileDialog -> return-code -> path mapping. These tests fake QFileDialog
# itself (no display) to cover that seam.

class _FakeQFileDialog:
    """Minimal QFileDialog stand-in. Subclasses script exec()/selection."""
    Accepted = 1
    Rejected = 0
    AcceptSave = 1
    AcceptOpen = 1

    next_code = 0
    next_files: list = []

    def __init__(self, *args, **kwargs):
        self._code = type(self).next_code
        self._files = list(type(self).next_files)

    def setAcceptMode(self, *_args): ...
    def setWindowFlags(self, *_args): ...
    def windowFlags(self):
        return 0
    def raise_(self): ...
    def activateWindow(self): ...
    def exec(self):
        return self._code
    def selectedFiles(self):
        return self._files


@pytest.fixture
def fake_qfiledialog(monkeypatch):
    """Patch the Qt class + QApplication guard so the seam runs headless."""
    from PySide6 import QtWidgets

    monkeypatch.setattr(osi_inputs, "ensure_qapplication", lambda: None)

    def install(code, files):
        class _Dlg(_FakeQFileDialog):
            next_code = code
            next_files = files

        monkeypatch.setattr(QtWidgets, "QFileDialog", _Dlg)
        return _Dlg

    return install


def test_pick_open_cancel_returns_empty(fake_qfiledialog):
    fake_qfiledialog(_FakeQFileDialog.Rejected, [])
    assert osi_inputs._pick_open_path() == ""


def test_pick_save_cancel_returns_empty(fake_qfiledialog):
    fake_qfiledialog(_FakeQFileDialog.Rejected, [])
    assert osi_inputs._pick_save_path() == ""


def test_pick_open_accepted_empty_selection_does_not_raise(fake_qfiledialog):
    # Regression: an Accepted dialog with selectedFiles()==[] used to raise
    # IndexError on [0], which the route turned into HTTP 503 — an error for
    # what is effectively a no-selection/cancel outcome.
    fake_qfiledialog(_FakeQFileDialog.Accepted, [])
    assert osi_inputs._pick_open_path() == ""


def test_pick_save_accepted_empty_selection_does_not_raise(fake_qfiledialog):
    fake_qfiledialog(_FakeQFileDialog.Accepted, [])
    assert osi_inputs._pick_save_path() == ""


def test_pick_open_accepted_returns_first_file(fake_qfiledialog):
    fake_qfiledialog(_FakeQFileDialog.Accepted, ["/tmp/a.osi", "/tmp/b.osi"])
    assert osi_inputs._pick_open_path() == "/tmp/a.osi"
