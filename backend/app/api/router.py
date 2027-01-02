"""FastAPI router assembly for /api/v1.

WHY ROUTES ARE EXPLICITLY REGISTERED HERE
=========================================
Files under app/api/routes/ are NOT auto-discovered by FastAPI. Every endpoint
module (top_view.py, cross_section.py, bridge.py, osi_inputs.py, ...) must be
imported and include_router()'d here to be live. This module is that single
registration point — if a new route file is added, it must be imported and
included here, or it will silently never receive requests.

OSI SAVE/LOAD ROUTER
====================
osi_inputs_router -> POST /api/v1/inputs/serialize  (dict -> .osi YAML text)
                     POST /api/v1/inputs/parse      (.osi YAML text -> validated dict)
The browser picks and writes the file; these routes are pure conversions. See routes/osi_inputs.py.

The application menu bar is a frontend-only, hardcoded tree in
frontend/src/components/layout/Header.tsx. There is intentionally NO backend
menu-registry endpoint: the menu chrome must keep working when the Backend is
unavailable.
"""
from fastapi import APIRouter
from app.api.schema import router as schema_router
from app.api.materials import router as material_router
from app.api.validate import router as validate_router
from app.api.sections import router as sections_router
from app.api.additional_input_schema import router as additional_input_router
from app.api.location import router as location_router
from app.api.keys_and_constants import router as keys_constants_router
from app.api.routes.osi_inputs import router as osi_inputs_router

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(schema_router)
api_router.include_router(material_router)
api_router.include_router(validate_router)
api_router.include_router(sections_router)
api_router.include_router(location_router)
api_router.include_router(additional_input_router)
api_router.include_router(keys_constants_router)
api_router.include_router(osi_inputs_router)
