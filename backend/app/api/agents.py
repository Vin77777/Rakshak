from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.agent import AgentState
from app.agents.orchestrator import orchestrator
from app.agents.citizen_shield import CitizenShieldAgent
from app.api.auth import get_current_user

router = APIRouter(prefix="/agents", tags=["agents"])

citizen_shield = CitizenShieldAgent()


@router.get("/status")
def get_agent_status():
    return {
        "orchestrator": "active",
        "agents": {
            "scam_detector": {
                "status": "active",
                "description": "NLP token and flow classifier for digital arrest call scripts",
            },
            "currency_verifier": {
                "status": "active",
                "description": "OpenCV image matrix analysis for counterfeit Rs 500 features",
            },
            "graph_analyst": {
                "status": "active",
                "description": "Cypher query builder for clustering money mules in Neo4j",
            },
            "spatial_planner": {
                "status": "active",
                "description": "PostGIS querying for crime pattern heatmaps",
            },
            "citizen_shield": {
                "status": "active",
                "description": "12-language translation and automated NCRB draft compiler",
            },
        },
    }


@router.get("/routing-graph")
def get_routing_graph():
    return orchestrator.get_routing_graph()


@router.post("/process")
async def process_through_agents(state: AgentState, current_user=Depends(get_current_user)):
    result = await orchestrator.process(state)
    return {
        "incident_id": result.incident_id,
        "current_step": result.current_step,
        "risk_score": result.risk_score,
        "confidence": result.confidence,
        "flags": result.flags,
        "completed_agents": result.completed_agents,
        "analysis_results": result.analysis_results,
        "recommendations": result.recommendations,
        "translations": result.translations,
        "ncrb_payload": result.ncrb_payload,
    }


@router.get("/languages")
def get_supported_languages():
    return citizen_shield.get_supported_languages()


@router.post("/translate")
async def translate_text(
    text: str,
    source_lang: str = "auto",
    target_lang: str = "en",
):
    return citizen_shield.translate_query(text, source_lang, target_lang)
