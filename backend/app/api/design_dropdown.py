from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import APIRouter, HTTPException
from app.models.schemas import DesignRequest, GirderDesignSchema


router = APIRouter(prefix="/design", tags=["Design"])


def pct(v: Optional[float], decimals: int = 0) -> Optional[float]:
    """
    Function to round the percentage values to better match the desktop 
    percentages 
    """
    if v is None:
        return None
    q = Decimal(1).scaleb(-decimals)  
    return float(Decimal(str(round(float(v), 6))).quantize(q, rounding=ROUND_HALF_UP))


@router.post("", response_model=GirderDesignSchema)
def get_girder_design_values(req: DesignRequest):
    """
    Returns the values for the Girder Design panel: Member and Load Case
    lists and the utilisation percentages (Flexure, Shear, Interaction,
    LTB, ...). Reads the bridge stored by /analyse, so run /analyse first.
    """
    try:
        from app.api.analyse_dropdown_values import BRIDGES
        bridge = BRIDGES.get(req.project_id)  #get the bridge object
        if bridge is None:
            raise HTTPException(status_code=404, detail="Run /analyse first")

        per_girder = bridge.design_results["per_girder"]

        # Member dropdown: G1, G2, G3 ...
        members = list(per_girder)

        # Load Case dropdown: "Design Envelope" first, then every per-case key
        design_loadcases = ["Design Envelope"]
        for g in per_girder.values():
            for lc in g.get("per_lc", {}):   #design result for load case
                if lc not in design_loadcases:
                    design_loadcases.append(lc)

        # Default to the first member when none is sent
        member = req.member or members[0]
        if member not in members:
            raise HTTPException(status_code=404, detail=f"Unknown member {member}")
        if req.loadcase not in design_loadcases:
            raise HTTPException(status_code=404, detail=f"Unknown load case {req.loadcase}")

        # Percent bars for the selected member and load case
        values = bridge.get_dcr_for_selection(member, req.loadcase)
        dcr = {k: pct(v, 0) for k, v in values.items()}

    except ImportError as e:
        print("CORE IMPORT ERROR:", e)
        raise

    return GirderDesignSchema(
        member=member,
        loadcase=req.loadcase,
        members=members,
        design_loadcases=design_loadcases,
        dcr=dcr,
    )