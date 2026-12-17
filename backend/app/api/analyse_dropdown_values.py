import uuid
from fastapi import APIRouter
from typing import Dict, Any
from app.models.schemas import OutputDockSchema

router = APIRouter(prefix="/analyse", tags=["Analyse"])

# project_id -> bridge that has finished design(); /design reads from this
BRIDGES: Dict[str, Any] = {}

@router.post("", response_model=OutputDockSchema)
def get_output_dock_values(inputs: Dict[str, Any]):
    """
    Runs the design once, keeps the bridge and returns the values
    for the Girder Analysis Results dropdowns.
    """
    try:
        from osdagbridge_core.bridge_types.plate_girder.plategirderbridge import PlateGirderBridge 

        bridge = PlateGirderBridge()
        bridge.set_input(inputs)  #the list of inputs is the dictionary created after design runs
        bridge.design()   #runs the bridge design

        # Member dropdown: G1, G2, G3 ...
        members = list(bridge.design_results["per_girder"])  #gets the girder keys G1,G2....

        # Load Case / Combination dropdown
        loadcases = bridge.get_available_loadcases()  

    except ImportError as e:
        print("CORE IMPORT ERROR:", e)
        raise

    project_id = str(uuid.uuid4())   #creates a project id for the whole bridge object
    BRIDGES[project_id] = bridge
    return OutputDockSchema(project_id=project_id, members=members, loadcases=loadcases)