"""Initialize and validate the Web Typical Section draft with Core."""
from copy import deepcopy
from functools import lru_cache
from math import isfinite
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.api.additional_input_schema import router as schema_router
from osdagbridge_core import RESOURCE_DIR
from osdagbridge_core.utils import common as c
from osdagbridge_core.utils.codes import keyfile as k
from osdagbridge_core.utils.codes.irc5_2015 import IRC5_2015
from osdagbridge_core.bridge_types.plate_girder.defaults import BASIC_INPUT_DICT, solve_extend_basic_input_dict
from osdagbridge_core.bridge_types.plate_girder.ui_fields import FrontendData
from osdagbridge_core.bridge_types.plate_girder.ui_fields_additional_input import ADDITIONAL_INPUTS_SCHEMA
from osdagbridge_core.bridge_types.plate_girder.validator import BridgeInputValidator

router = APIRouter()
router.include_router(schema_router)

# Only these Basic Inputs affect Core's section sizing. Never cache project details or edits.
_DEFAULT_INPUT_KEYS = (
    c.KEY_SPAN, c.KEY_CARRIAGEWAY_WIDTH, c.KEY_INCLUDE_MEDIAN, c.KEY_FOOTPATH, c.KEY_DESIGN_MODE,
)


@lru_cache(maxsize=1)
def _basic_fields(database_signature):
    # Core reads both grade lists from SQLite when building the Basic Inputs schema.
    return FrontendData().input_values()


def _initialize_defaults(inputs):
    working = deepcopy(BASIC_INPUT_DICT)
    errors = {}
    try:
        database = RESOURCE_DIR / "Intg_osdag.sqlite"
        stat = database.stat()
    except OSError:
        # Let Core initialize a missing catalogue instead of using stale choices.
        basic_fields = FrontendData().input_values()
    else:
        basic_fields = _basic_fields((database, stat.st_mtime_ns, stat.st_size))
    labels = {field[0]: field[1] for field in basic_fields}
    working.update({key: inputs[key] for key in labels.keys() & inputs.keys() & working.keys()})
    for key, label, _, choices, _, _, meta in basic_fields:
        value = working.get(key)
        if meta.get("required") and value in (None, ""):
            errors[key] = f"{label} is required."
        elif key in inputs and key in working and choices and (value not in choices or value in meta.get("disabled_options", [])):
            errors[key] = f"Unsupported value for {label}."
    validator = BridgeInputValidator()
    for key in [c.KEY_SPAN, c.KEY_CARRIAGEWAY_WIDTH, c.KEY_SKEW_ANGLE]:
        if key == c.KEY_SKEW_ANGLE and working[key] in (None, ""):
            continue
        try:
            value = float(working[key])
            if not isfinite(value):
                raise ValueError()
            working[key] = value
            result = validator.validate_basic_inputs(key, working)
            if result is not None:
                errors[key] = result[1]
        except (TypeError, ValueError):
            errors.setdefault(key, f"{labels[key]}: enter a finite numeric value.")
    if errors:
        raise HTTPException(status_code=422, detail=errors)
    defaults_key = tuple((key, working[key]) for key in _DEFAULT_INPUT_KEYS)
    try:
        working.update(deepcopy(_section_defaults(defaults_key)))
    except (ValueError, ArithmeticError) as error:
        raise HTTPException(status_code=422, detail=f"Could not initialize Typical Section: {error}") from error

    return working


class TypicalEdit(BaseModel):
    key: str
    value: str | int | float


class TypicalSectionRequest(BaseModel):
    inputs: dict[str, Any]
    edits: list[TypicalEdit] = Field(default_factory=list)


def _section_schema():
    return next(tab["schema"] for tab in ADDITIONAL_INPUTS_SCHEMA if tab["schema"]["id"] == c.KEY_TS_TAB)


def _fields():
    page = _section_schema()
    return {
        field["id"]: field
        for panel in [page["primary_fields"], *page["tabs"]]
        for row in panel.get("rows", [])
        for field in row["fields"]
        if field.get("type") in (c.TYPE_TEXTBOX, c.TYPE_COMBOBOX)
    }


def _field_states(d, fields):
    """Describe which controls are available for the selected component types."""
    states = {key: "readonly" if field.get("read_only") else "editable" for key, field in fields.items()}
    if d[c.KEY_FOOTPATH] == c.VALUES_FOOTPATH[0]:
        for key in (c.KEY_TS_FOOTPATH_WIDTH, c.KEY_TS_FOOTPATH_THICKNESS):
            states[key] = "readonly"
        for key in (c.KEY_RL_TYPE, c.KEY_RL_WIDTH, c.KEY_RL_HEIGHT, c.KEY_RL_LOAD_MODE, c.KEY_RL_LOAD_VALUE):
            states[key] = "hidden"
    if d[c.KEY_INCLUDE_MEDIAN] != c.VALUES_NO_YES[1]:
        for key in (c.KEY_MD_TYPE, c.KEY_MD_DENSITY, c.KEY_MD_WIDTH, c.KEY_MD_HEIGHT,
                    c.KEY_MD_AREA, c.KEY_MD_LOAD, c.KEY_MD_POST_SPACING):
            states[key] = "hidden"

    for type_key, density, area, width, height, load, spacing in (
        (c.KEY_CB_TYPE, c.KEY_CB_DENSITY, c.KEY_CB_AREA, c.KEY_CB_WIDTH,
         c.KEY_CB_HEIGHT, c.KEY_CB_LOAD, c.KEY_CB_POST_SPACING),
        (c.KEY_MD_TYPE, c.KEY_MD_DENSITY, c.KEY_MD_AREA, c.KEY_MD_WIDTH,
         c.KEY_MD_HEIGHT, c.KEY_MD_LOAD, c.KEY_MD_POST_SPACING),
    ):
        if states[type_key] == "hidden":
            continue
        selection = d[type_key]
        custom = selection == "Custom"
        metallic = "Metallic" in selection
        states[density] = states[area] = "hidden" if custom or metallic else "readonly"
        states[width] = states[height] = states[load] = "editable" if custom else "readonly"
        states[spacing] = "editable" if metallic else "hidden"

    if states[c.KEY_RL_TYPE] != "hidden":
        custom = d[c.KEY_RL_TYPE] == "Custom"
        for key in (c.KEY_RL_WIDTH, c.KEY_RL_HEIGHT, c.KEY_RL_LOAD_MODE):
            states[key] = "editable" if custom else "readonly"
        states[c.KEY_RL_LOAD_VALUE] = (
            "editable" if custom and d[c.KEY_RL_LOAD_MODE] == "Custom" else "readonly"
        )
    states[c.KEY_WC_DENSITY] = "editable" if d[c.KEY_WC_MATERIAL] == "Custom" else "readonly"
    return states


_FLEXIBLE, _SEMI_RIGID, _RIGID = k.KEY_CRASH_BARRIER_TYPE
_RCC_RAILING, _STEEL_RAILING = k.KEY_RAILING_TYPE


def _shape(kind, *, footpath=None, railing=None, variant=None):
    # Core fills a fresh dimensions dictionary for each IRC 5 shape.
    return IRC5_2015.cl_109_6_3_shapes(kind, footpath, railing, {}, variant)


def _metallic_beam(selection):
    # The load helper takes a variant name, while the shape helper takes a beam key.
    single, double = k.KEY_METALLIC_CRASH_BARRIER_TYPE
    return ("Double", double) if "Double" in selection else ("Single", single)


def _railing_key(selection):
    return _STEEL_RAILING if selection == c.VALUES_RAILING_TYPE[1] else _RCC_RAILING


def _refresh_barrier(d):
    from osdagbridge_core.bridge_components.super_structure.crash_barrier import geometry, properties

    selection = d[c.KEY_CB_TYPE]
    if selection == "Custom":
        return

    footpath = d[c.KEY_FOOTPATH]
    standard, high = k.KEY_RIGID_CRASH_BARRIER_TYPE
    if "Metallic" in selection:
        variant, beam = _metallic_beam(selection)
        shape = _shape(_SEMI_RIGID, footpath=c.VALUES_FOOTPATH[0], variant=beam)
        load = properties.metallic_edge_barrier_load(variant, post_spacing=d[c.KEY_CB_POST_SPACING] * 1000)
        area = None
    elif high in selection:
        shape = _shape(_RIGID, footpath=footpath, variant=high)
        area = geometry.high_containment_barrier_area()
        load = properties.high_containment_barrier_load()
    elif footpath == c.VALUES_FOOTPATH[0]:
        shape = _shape(_RIGID, footpath=footpath, variant=standard)
        area = geometry.rigid_barrier_no_footpath_area()
        load = properties.rigid_barrier_no_footpath_load()
    else:
        railing = _railing_key(d[c.KEY_RL_TYPE])
        shape = _shape(_RIGID, footpath=footpath, railing=railing, variant=standard)
        steel = railing == _STEEL_RAILING
        area = geometry.rigid_barrier_with_railing_area("steel" if steel else "rcc")
        load = properties.steel_railing_load() if steel else properties.rcc_railing_load()

    # Core uses mm and mm². The dialog shows metres and square metres.
    if area is not None:
        d[c.KEY_CB_DENSITY] = c.DEFAULT_CONCRETE_DENSITY
        d[c.KEY_CB_AREA] = round(area["barrier_area"] / 1e6, 4)
    d[c.KEY_CB_WIDTH] = round(shape[c.KEY_CB_WIDTH] / 1000, 3)
    d[c.KEY_CB_HEIGHT] = round(shape[c.KEY_CB_HEIGHT] / 1000, 3)
    d[c.KEY_CB_LOAD] = round(load["total_load_kN_per_m"], 2)


def _refresh_median(d):
    from osdagbridge_core.bridge_components.super_structure.median import geometry, properties

    selection = d[c.KEY_MD_TYPE]
    if d[c.KEY_INCLUDE_MEDIAN] != c.VALUES_NO_YES[1] or selection == "Custom":
        return

    kerb, concrete, metallic = k.KEY_MEDIAN_TYPE
    if "Metallic" in selection:
        variant, beam = _metallic_beam(selection)
        shape = _shape(metallic, variant=beam)
        width = shape["kerb_bottom_width"]
        height = shape["post_height"] + shape["kerb_height"]
        load = properties.median_metallic_barrier_load(variant, post_spacing=d[c.KEY_MD_POST_SPACING] * 1000)
        area = None
    elif kerb in selection:
        shape = _shape(kerb)
        width, height = shape["kerb_bottom_width"], shape["kerb_height"]
        area = geometry.median_raised_kerb_area()["kerb_area"]
        load = properties.median_raised_kerb_load()
    else:
        shape = _shape(concrete)
        width, height = shape[c.KEY_MD_WIDTH], shape["barrier_height"]
        area = geometry.median_rcc_crash_barrier_area()["total_area"]
        load = properties.median_rcc_barrier_load()

    if area is not None:
        d[c.KEY_MD_DENSITY] = c.DEFAULT_CONCRETE_DENSITY
        d[c.KEY_MD_AREA] = round(area / 1e6, 4)
    d[c.KEY_MD_WIDTH] = round(width / 1000, 3)
    d[c.KEY_MD_HEIGHT] = round(height / 1000, 3)
    d[c.KEY_MD_LOAD] = round(load["total_load_kN_per_m"], 2)


def _refresh_railing(d):
    from osdagbridge_core.bridge_components.super_structure.railing.geometry import railing_dead_load_kN_m

    selection = d[c.KEY_RL_TYPE]
    if selection != "Custom":
        shape = _shape(_RIGID, footpath=c.VALUES_FOOTPATH[1], railing=_railing_key(selection))
        d[c.KEY_RL_LOAD_MODE] = "As per IRC 6"
        if shape.get("railing_width") is not None:
            d[c.KEY_RL_WIDTH] = round(shape["railing_width"] / 1000, 3)
        # Core leaves some heights unspecified. Restore its default after a custom edit.
        height = shape.get("railing_height")
        d[c.KEY_RL_HEIGHT] = round(height / 1000, 3) if height is not None else 1.1

    if d[c.KEY_RL_LOAD_MODE] == "As per IRC 6":
        d[c.KEY_RL_LOAD_VALUE] = round(railing_dead_load_kN_m(), 3)


def _refresh_wearing_course(d):
    from osdagbridge_core.bridge_components.super_structure.deck.geometry import (
        BITUMINOUS_DENSITY_kN_m3, WET_CONCRETE_DENSITY_kN_m3,
    )

    material = d[c.KEY_WC_MATERIAL]
    if material == "Concrete":
        d[c.KEY_WC_DENSITY] = WET_CONCRETE_DENSITY_kN_m3
    elif material == "Bituminous":
        d[c.KEY_WC_DENSITY] = BITUMINOUS_DENSITY_kN_m3


def _solve_layout(d, changed_field="spacing"):
    from osdagbridge_core.bridge_types.plate_girder.initial_sizing import BridgeConfigurationSolver

    solver = BridgeConfigurationSolver(
        carriageway_width=d[c.KEY_CARRIAGEWAY_WIDTH], crash_barrier_width=d[c.KEY_CB_WIDTH],
        footpath_width=d[c.KEY_TS_FOOTPATH_WIDTH], railing_width=d[c.KEY_RL_WIDTH],
        median_width=d[c.KEY_MD_WIDTH], n_footpaths=d[c.KEY_TS_NO_OF_FOOTPATHS],
    )
    layout = solver._solve_layout(
        no_of_girders=d[c.KEY_TS_NO_OF_GIRDERS], girder_spacing=d[c.KEY_TS_GIRDER_SPACING],
        changed_field=changed_field,
    )
    d.update({
        c.KEY_TS_NO_OF_GIRDERS: layout.no_of_girders, c.KEY_TS_GIRDER_SPACING: layout.girder_spacing,
        c.KEY_TS_DECK_OVERHANG: layout.deck_overhang, c.KEY_TS_OVERALL_WIDTH: layout.overall_width,
    })


def _apply_edit(d, edit, fields, validator):
    key = edit.key
    if _field_states(d, fields).get(key) != "editable":
        raise ValueError("This field is not editable for the current section.")
    field = fields[key]
    value = edit.value
    if field.get("choices"):
        if value not in field["choices"]:
            raise ValueError("Select an available option.")
    else:
        value = float(value)
        if not isfinite(value) or value < 0:
            raise ValueError("Enter a finite, non-negative number.")
        if key == c.KEY_TS_NO_OF_GIRDERS:
            if not value.is_integer():
                raise ValueError("Enter a whole number of girders.")
            value = int(value)

    d[key] = value
    if not field.get("choices"):
        result = validator.validate_additional_inputs(key, d)
        if result:
            raise ValueError(result[1])

    if key in (c.KEY_CB_TYPE, c.KEY_CB_POST_SPACING, c.KEY_RL_TYPE):
        _refresh_barrier(d)
    if key in (c.KEY_MD_TYPE, c.KEY_MD_POST_SPACING):
        _refresh_median(d)
    if key in (c.KEY_RL_TYPE, c.KEY_RL_LOAD_MODE):
        _refresh_railing(d)
    if key == c.KEY_WC_MATERIAL:
        _refresh_wearing_course(d)
    if key == c.KEY_TS_NO_OF_GIRDERS:
        _solve_layout(d, "girders")
    elif key in (c.KEY_TS_GIRDER_SPACING, c.KEY_TS_FOOTPATH_WIDTH, c.KEY_CB_WIDTH, c.KEY_CB_TYPE,
                 c.KEY_MD_WIDTH, c.KEY_MD_TYPE, c.KEY_RL_WIDTH, c.KEY_RL_TYPE):
        _solve_layout(d)


@lru_cache(maxsize=32)
def _section_defaults(basic_inputs):
    # Core expands its argument in place, including unrelated per-girder and member data.
    working = deepcopy(BASIC_INPUT_DICT)
    working.update(basic_inputs)
    solve_extend_basic_input_dict(working)
    _refresh_barrier(working)
    _refresh_median(working)
    _refresh_railing(working)
    _refresh_wearing_course(working)
    _solve_layout(working)
    # Keep only the tab's fields and the footpath count needed for subsequent layout edits.
    return {key: working.get(key) for key in (*_fields(), c.KEY_TS_NO_OF_FOOTPATHS)}


@router.post("/additional-inputs/typical-section", tags=["Additional Inputs"])
def evaluate_typical_section(payload: TypicalSectionRequest):
    working = _initialize_defaults(payload.inputs)
    fields = _fields()

    # Apply edits on the server's defaults so derived fields cannot be overridden by the client.
    validator = BridgeInputValidator()
    for edit in payload.edits:
        try:
            _apply_edit(working, edit, fields, validator)
        except (ValueError, ArithmeticError) as error:
            label = fields.get(edit.key, {}).get("label", edit.key).rstrip(":")
            raise HTTPException(status_code=422, detail=f"{label}: {error}") from error

    values = {key: working.get(key) for key in fields}
    for key, field in fields.items():
        if values[key] is None and field.get("choices"):
            values[key] = field["choices"][0]
    precision = {key: 2 for key in values}
    for places, keys in [
        (0, [c.KEY_TS_NO_OF_GIRDERS]),
        (1, [c.KEY_CB_DENSITY, c.KEY_MD_DENSITY, c.KEY_WC_DENSITY]),
        (3, [c.KEY_CB_WIDTH, c.KEY_CB_HEIGHT, c.KEY_MD_WIDTH, c.KEY_MD_HEIGHT, c.KEY_RL_WIDTH, c.KEY_RL_LOAD_VALUE]),
        (4, [c.KEY_CB_AREA, c.KEY_MD_AREA]),
    ]:
        precision.update(dict.fromkeys(keys, places))
    return {"values": values, "precision": precision, "states": _field_states(working, fields)}


class AdditionalDefaultsRequest(BaseModel):
    inputs: dict[str, Any] = Field(default_factory=dict)


class ComputeLoadingRequest(BaseModel):
    values: dict[str, Any] = Field(default_factory=dict)
    inputs: dict[str, Any] = Field(default_factory=dict)


_IRC6_ABBREV = {
    "dead_load": "DL",
    "surfacing": "DW",
    "live_load": "LL",
    "wind_load": "WL",
    "thermal_load": "TL",
    "seismic": "EL",
    "vehicle_collision": "VC",
    "barge_impact": "BI",
    "floating_bodies": "FB",
}


def _expand_irc6_combinations() -> list[dict[str, Any]]:
    import re
    from osdagbridge_core.utils.codes.irc6_2017 import IRC6_2017

    combos: list[dict[str, Any]] = []
    uls_keys = IRC6_2017.ULS_COMBINATION_KEYS
    sls_keys = IRC6_2017.SLS_COMBINATION_KEYS

    counts = {"basic": 1, "accidental": 1, "seismic": 1}
    for combo in IRC6_2017.uls_load_combinations():
        ctype = combo["combination_type"]
        factors = combo["factors"]
        name = combo["name"]
        dl = factors.get("dead_load", {})
        dw = factors.get("surfacing", {})
        dl_add = dl.get("adding", dl) if isinstance(dl, dict) else dl
        dl_rel = dl.get("relieving", dl) if isinstance(dl, dict) else dl
        dw_add = dw.get("adding", dw) if isinstance(dw, dict) else dw
        dw_rel = dw.get("relieving", dw) if isinstance(dw, dict) else dw
        same_permanent = dl_add == dl_rel and dw_add == dw_rel

        if ctype == "basic":
            leading = name.split("—")[1].strip().replace(" leading", "")
            acc_load = None
        elif ctype == "accidental":
            m = re.search(r"\((.+?)\)", name)
            acc_load = m.group(1) if m else None
            leading = name.split("—")[1].strip().replace(" leading", "")
        else:
            m = re.search(r"\((.+?)\)", name)
            leading = m.group(1) if m else None
            acc_load = None

        for direction in (["adding"] if same_permanent else ["adding", "relieving"]):
            dl_f = dl_add if direction == "adding" else dl_rel
            dw_f = dw_add if direction == "adding" else dw_rel
            parts = [f"{dl_f}DL", f"{dw_f}DW"]
            for load in (
                "live_load", "wind_load", "thermal_load",
                "seismic", "vehicle_collision", "barge_impact", "floating_bodies",
            ):
                val = factors.get(load)
                if val is not None:
                    parts.append(f"{val}{_IRC6_ABBREV.get(load, load)}")
            expr = " + ".join(parts)
            prefix = ctype.capitalize()
            idx = counts[ctype]
            counts[ctype] += 1
            combo_name = f"{prefix}_{idx}"
            key = uls_keys.get((ctype, leading, acc_load, direction), "")
            combos.append({"id": combo_name, "name": combo_name, "expr": expr, "key": key, "included": True})

    sls_counts = {"rare": 1, "frequent": 1, "quasi_permanent": 1}
    sls_labels = {"rare": "Rare", "frequent": "Frequent", "quasi_permanent": "Quasi-Permanent"}
    for combo in IRC6_2017.sls_load_combinations():
        ctype = combo["combination_type"]
        factors = combo["factors"]
        name = combo["name"]
        dl = factors.get("dead_load", 1.0)
        dw = factors.get("surfacing", {})
        dl_f = dl if not isinstance(dl, dict) else dl.get("adding", 1.0)
        dw_add = dw.get("adding", dw) if isinstance(dw, dict) else dw
        dw_rel = dw.get("relieving", dw) if isinstance(dw, dict) else dw
        same_surf = dw_add == dw_rel
        leading = None if ctype == "quasi_permanent" else name.split("—")[1].strip().replace(" leading", "")

        for direction in (["adding"] if same_surf else ["adding", "relieving"]):
            dw_f = dw_add if direction == "adding" else dw_rel
            parts = [f"{dl_f}DL", f"{dw_f}DW"]
            for load in ("live_load", "wind_load", "thermal_load"):
                val = factors.get(load)
                if val is not None and val != 0:
                    parts.append(f"{val}{_IRC6_ABBREV.get(load, load)}")
            expr = " + ".join(parts)
            idx = sls_counts[ctype]
            sls_counts[ctype] += 1
            combo_name = f"{sls_labels[ctype]}_{idx}"
            key = sls_keys.get((ctype, leading, direction), "")
            combos.append({"id": combo_name, "name": combo_name, "expr": expr, "key": key, "included": True})

    return combos


def _compute_loading_values(values: dict[str, Any], basic_inputs: dict[str, Any]) -> dict[str, str]:
    from osdagbridge_core.utils.codes.irc6_2017 import IRC6_2017

    computed: dict[str, str] = {}
    weather = (basic_inputs.get("project.location") or {}).get("weather_data") or {}

    # Seismic computation via Core IRC6_2017.cl_218_5_1
    zone = values.get(c.KEY_SL_SEISMIC_ZONE) or weather.get("zone") or ""
    zone_map = {"1": "I", "2": "II", "3": "III", "4": "IV", "5": "V"}
    zone_str = str(zone).strip().upper()
    if zone_str.startswith("ZONE"):
        zone_str = zone_str.replace("ZONE", "").strip()
    if zone_str.isdigit():
        zone_str = zone_map.get(zone_str, zone_str)
    if zone_str:
        soil_str = str(values.get(c.KEY_SL_SOIL_TYPE, ""))
        soil_map = {
            "Type I – Rocky or Hard": 1,
            "Type II – Medium Soil": 2,
            "Type III – Soft Soil": 3,
        }
        soil_type = soil_map.get(soil_str, 1)
        try:
            period = float(values.get(c.KEY_SL_TIME_PERIOD)) if values.get(c.KEY_SL_TIME_PERIOD) else None
        except (TypeError, ValueError):
            period = None
        try:
            damping = float(values.get(c.KEY_SL_DAMPING)) if values.get(c.KEY_SL_DAMPING) else 5.0
        except (TypeError, ValueError):
            damping = 5.0
        dead_mode = values.get(c.KEY_SL_DEAD_LOAD_MODE, "Automatic")
        dead_val = values.get(c.KEY_SL_DEAD_LOAD_VALUE)
        live_mode = values.get(c.KEY_SL_LIVE_LOAD_MODE, "Automatic")
        live_val = values.get(c.KEY_SL_LIVE_LOAD_VALUE)
        try:
            dead_load = float(dead_val) if dead_mode == "Custom" and dead_val else 0.0
        except (TypeError, ValueError):
            dead_load = 0.0
        try:
            live_load = float(live_val) if live_mode == "Custom" and live_val else 0.0
        except (TypeError, ValueError):
            live_load = 0.0
        try:
            res = IRC6_2017.cl_218_5_1(
                zone=f"Zone {zone_str}",
                soil_type=soil_type,
                dead_load_kN=dead_load,
                live_load_kN=live_load,
                period_T=period,
                damping_percent=damping,
            )
            ah = res.get("Ah", 0)
            av = round(ah * 2 / 3, 4)
            computed[c.KEY_SL_ZONE_FACTOR] = str(res.get("Z", ""))
            computed[c.KEY_SL_SPECTRAL_COEFF] = str(res.get("Sa_g_adjusted", ""))
            computed[c.KEY_SL_HORIZONTAL_COEFF] = str(ah)
            computed[c.KEY_SL_VERTICAL_COEFF] = str(av)
        except (ValueError, KeyError, TypeError):
            pass

    # Wind computation via Core IRC6_2017.table_12
    vb_str = values.get(c.KEY_WL_BASIC_WIND_SPEED) or weather.get("wind_speed")
    h_str = values.get(c.KEY_WL_AVG_EXPOSED_HEIGHT)
    terrain_str = values.get(c.KEY_WL_TERRAIN_TYPE)
    if vb_str and h_str and terrain_str:
        try:
            terrain = "obstructed" if "Obstruction" in str(terrain_str) else "plain"
            res = IRC6_2017.table_12(float(h_str), terrain, float(vb_str))
            computed[c.KEY_WL_HOURLY_MEAN_WIND] = f"{res['Vz']:.2f}"
            computed[c.KEY_WL_HOURLY_WIND_PRESSURE] = f"{res['Pz']:.2f}"
        except (ValueError, KeyError, TypeError):
            pass

    # Temperature computation via Core IRC6_2017.cl_215_2_effective_bridge_temperature
    max_str = values.get(c.KEY_TL_HIGHEST_MAX_TEMP)
    min_str = values.get(c.KEY_TL_LOWEST_MIN_TEMP)
    if max_str in (None, "", "—"):
        max_str = weather.get("max_temp")
    if min_str in (None, "", "—"):
        min_str = weather.get("min_temp")
    if max_str not in (None, "") and min_str not in (None, ""):
        try:
            res = IRC6_2017.cl_215_2_effective_bridge_temperature(float(max_str), float(min_str), "metallic", False)
            t_min = res.get("T_min", 0)
            t_max = res.get("T_max", 0)
            mean_temp = (t_max + t_min) / 2.0
            computed[c.KEY_TL_BRIDGE_TEMP_MIN] = f"{t_min:.2f}"
            computed[c.KEY_TL_BRIDGE_TEMP_MAX] = f"{t_max:.2f}"
            computed[c.KEY_TL_TEMP_RISE] = f"{(t_max - mean_temp):.2f}"
            computed[c.KEY_TL_TEMP_FALL] = f"{(mean_temp - t_min):.2f}"
        except (ValueError, KeyError, TypeError):
            pass

    return computed


@router.post("/additional-inputs/defaults", tags=["Additional Inputs"])
def get_additional_inputs_defaults(payload: AdditionalDefaultsRequest):
    from osdagbridge_core.bridge_types.plate_girder.defaults import (
        _update_design_options_cont_defaults,
        _update_design_options_defaults,
        _update_loading_tab_defaults,
    )

    working = deepcopy(BASIC_INPUT_DICT)
    working.update(payload.inputs)
    _update_loading_tab_defaults(working)
    _update_design_options_defaults(working)
    _update_design_options_cont_defaults(working)

    # Seed location weather parameters from Project Location if selected
    weather = (payload.inputs.get("project.location") or {}).get("weather_data") or {}
    if weather.get("zone"):
        z = str(weather["zone"])
        working[c.KEY_SL_SEISMIC_ZONE] = z if z.startswith("Zone") else f"Zone {z}"
    if weather.get("wind_speed") is not None:
        working[c.KEY_WL_BASIC_WIND_SPEED] = str(weather["wind_speed"])
    if weather.get("max_temp") is not None:
        working[c.KEY_TL_HIGHEST_MAX_TEMP] = str(weather["max_temp"])
    if weather.get("min_temp") is not None:
        working[c.KEY_TL_LOWEST_MIN_TEMP] = str(weather["min_temp"])

    values = {
        k: v
        for k, v in working.items()
        if k.startswith(("loading.", "bl_", "design_options.", "design_options_cont."))
    }
    values.update(_compute_loading_values(values, payload.inputs))
    return {
        "values": values,
        "irc6_combinations": _expand_irc6_combinations(),
    }


@router.post("/additional-inputs/compute-loading", tags=["Additional Inputs"])
def compute_loading(payload: ComputeLoadingRequest):
    return {"computed": _compute_loading_values(payload.values, payload.inputs)}
