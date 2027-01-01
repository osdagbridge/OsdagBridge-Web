"""Lazy QApplication access for route-level native dialogs.

================================================================================
DESKTOP EXECUTION REFERENCE (OsdagBridge-Desktop)
================================================================================
Desktop QApplication creation: OsdagBridge-Desktop/src/osdagbridge_desktop/__main__.py
                               main() — line 284:
                               app = QApplication(sys.argv)
Desktop CustomWindow creation: OsdagBridge-Desktop/src/osdagbridge_desktop/__main__.py
                               main() — line 296:
                               window = CustomWindow("OsdagBridge", PlateGirderBridge)
Desktop save/load dialog parent: OsdagBridge-Desktop/src/osdagbridge_desktop/ui/template_page.py
                                 saveOSI_inputs L831: QFileDialog.getSaveFileName(self, ...)
                                 loadOSI_inputs   L857: QFileDialog.getOpenFileName(self, ...)
                                 (parent=self — the live CustomWindow instance)

WHY THIS MODULE EXISTS
======================
OSI Save/Load must open a real QFileDialog on the server machine (native dialog
required by the user request). QFileDialog is a modal QWidget and MUST run on
the thread that owns QApplication. FastAPI runs async handlers on uvicorn's
main thread, so an ``async def`` route is the correct place to call it. This
module guarantees exactly one QApplication exists, created lazily on first use.

WHY LAZY CREATION
=================
QApplication must NOT be created at module import time:
* Running the test suite (pytest) with patched dialog seams must not require a
  display / XWayland / Wayland — the seams short-circuit before Qt is touched.
* Importing app.main on a headless machine must still succeed so health checks
  and non-dialog endpoints work; dialog failure returns HTTP 503 instead of
  crashing startup.
* QApplication is process-global; creating it once and reusing it avoids
  "QWidget must be constructed on the GUI thread" or duplicate-application
  errors across requests.

WHY THIS MODULE IS AT ``app/core/qt_runtime.py``
================================================
It is a cross-cutting runtime concern (any route needing Qt would use it), not
an HTTP concern, so it lives in app/core/ rather than app/api/. Placing it here
also keeps the dependency direction clean: routes import core, not the reverse.
If more Qt-needing endpoints are added later, they import ensure_qapplication
from here rather than each re-implementing lazy creation.

DIFFERENCE FROM DESKTOP
=======================
Desktop creates QApplication once at process startup in __main__.py L284 before
any window exists. Web creates it lazily on first dialog call because the BFF
is a long-running server that must start without a display; the dialog only
appears when the user explicitly clicks Save/Load.
"""

from __future__ import annotations

from typing import Optional


class QtUnavailableError(RuntimeError):
    pass


_qt_app: Optional[object] = None


def ensure_qapplication():
    global _qt_app
    try:
        from PySide6.QtWidgets import QApplication
    except Exception as exc:  # PySide6 missing/broken
        raise QtUnavailableError(f"PySide6 is unavailable: {exc}") from exc

    app = QApplication.instance()
    if app is None:
        app = QApplication([])
    _qt_app = app
    return app