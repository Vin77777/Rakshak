from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.schemas.agent import (
    ScamDetectionRequest, ScamDetectionResponse,
    GraphAnalysisRequest, GraphAnalysisResponse,
    SpatialAnalysisRequest, SpatialAnalysisResponse,
    MultilingualRequest, MultilingualResponse,
)
from app.agents.orchestrator import SafetyOrchestrator
from app.schemas.agent import AgentState
from app.api.auth import get_current_user

router = APIRouter(prefix="/analysis", tags=["analysis"])

orchestrator = SafetyOrchestrator()


@router.post("/scam-detect", response_model=ScamDetectionResponse)
async def detect_scam(payload: ScamDetectionRequest, current_user=Depends(get_current_user)):
    result = orchestrator.scam_detector.analyze(
        text=payload.text or "",
        phone_number=payload.phone_number,
        caller_id=payload.caller_id,
        metadata=payload.metadata,
    )

    return ScamDetectionResponse(
        is_scam=result["is_scam"],
        scam_type=result["scam_type"],
        risk_score=result["risk_score"],
        confidence=result["confidence"],
        flags=result["flags"],
        psychological_tactics_detected=result["psychological_tactics_detected"],
        spoofing_indicators=result["spoofing_indicators"],
        recommended_actions=result["recommended_actions"],
        analysis_details=result["analysis_details"],
        timestamp=result["timestamp"],
    )


@router.get("/ml-metrics")
def get_ml_metrics():
    from app.ml.scam_classifier import ScamClassifier
    clf = ScamClassifier()
    return clf.get_metrics()


class ExplainRequest(BaseModel):
    text: str


@router.post("/ml-explain")
def explain_prediction(payload: ExplainRequest):
    from app.ml.scam_classifier import ScamClassifier
    clf = ScamClassifier()
    return clf.explain_prediction(payload.text)


@router.post("/graph-analyze", response_model=GraphAnalysisResponse)
async def analyze_graph(payload: GraphAnalysisRequest, current_user=Depends(get_current_user)):
    result = orchestrator.graph_analyst.analyze_network(
        phone_numbers=payload.phone_numbers,
        account_numbers=payload.account_numbers,
        device_fingerprints=payload.device_fingerprints,
        max_hops=payload.max_hops,
        min_cluster_size=payload.min_cluster_size,
    )

    return GraphAnalysisResponse(
        clusters=result.get("clusters", []),
        total_entities=result.get("total_entities", 0),
        total_relationships=result.get("total_relationships", 0),
        high_risk_nodes=result.get("high_risk_nodes", []),
        transaction_lineages=result.get("transaction_lineages", []),
        evidence_blocks=result.get("evidence_blocks", []),
        visualization_data=result.get("visualization_data", {"nodes": [], "edges": []}),
    )


@router.post("/spatial-analyze", response_model=SpatialAnalysisResponse)
async def analyze_spatial(payload: SpatialAnalysisRequest, current_user=Depends(get_current_user)):
    result = orchestrator.spatial_planner.analyze_area(
        latitude=payload.latitude,
        longitude=payload.longitude,
        radius_km=payload.radius_km,
        incident_types=payload.incident_types,
        time_range_days=payload.time_range_days,
        heatmap_resolution=payload.heatmap_resolution,
    )

    return SpatialAnalysisResponse(
        heatmap_data=result.get("heatmap_data", []),
        hotspots=result.get("hotspots", []),
        nearby_incidents=result.get("nearby_incidents", []),
        crime_density_score=result.get("crime_density_score", 0.0),
        pattern_summary=result.get("pattern_summary", ""),
    )


@router.post("/multilingual", response_model=MultilingualResponse)
async def multilingual_process(payload: MultilingualRequest, current_user=Depends(get_current_user)):
    risk_context = {"risk_score": 0.5, "scam_type": "unknown", "flags": []}
    result = orchestrator.citizen_shield.generate_advisory(
        input_text=payload.text,
        risk_context=risk_context,
        target_languages=payload.target_languages,
    )

    ncrb_draft = None
    if payload.include_ncrb_template:
        ncrb_draft = result.get("ncrb_complaint_draft")

    return MultilingualResponse(
        original_text=payload.text,
        source_language=result.get("recommended_language", "en"),
        translations=result.get("translations", {}),
        ncrb_complaint_draft=ncrb_draft,
        language_names=result.get("language_names", {}),
    )


@router.post("/orchestrate")
async def orchestrate_analysis(state: AgentState, current_user=Depends(get_current_user)):
    result = await orchestrator.process(state)
    return {
        "incident_id": result.incident_id,
        "risk_score": result.risk_score,
        "confidence": result.confidence,
        "flags": result.flags,
        "completed_agents": result.completed_agents,
        "analysis_results": result.analysis_results,
        "recommendations": result.recommendations,
        "translations": result.translations,
        "ncrb_payload": result.ncrb_payload,
    }


@router.get("/routing-graph")
def get_routing_graph():
    return orchestrator.get_routing_graph()
