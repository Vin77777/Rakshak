from datetime import datetime
from typing import Optional, Any
from uuid import UUID

from pydantic import BaseModel, Field


class AgentState(BaseModel):
    incident_id: Optional[str] = None
    input_text: str = ""
    input_type: str = "text"
    phone_numbers: list[str] = []
    account_numbers: list[str] = []
    device_fingerprints: list[str] = []
    image_path: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    risk_score: float = 0.0
    confidence: float = 0.0
    flags: list[str] = []
    analysis_results: dict[str, Any] = {}
    recommendations: list[str] = []
    translations: dict[str, str] = {}
    ncrb_payload: Optional[dict] = None
    current_step: str = "start"
    error: Optional[str] = None
    completed_agents: list[str] = []


class ScamDetectionRequest(BaseModel):
    text: Optional[str] = None
    phone_number: Optional[str] = None
    caller_id: Optional[str] = None
    call_duration: Optional[float] = None
    recording_path: Optional[str] = None
    sms_content: Optional[str] = None
    metadata: dict = {}


class ScamDetectionResponse(BaseModel):
    is_scam: bool
    scam_type: str
    risk_score: float
    confidence: float
    flags: list[str]
    psychological_tactics_detected: list[str]
    spoofing_indicators: list[str]
    recommended_actions: list[str]
    analysis_details: dict
    timestamp: datetime


class GraphAnalysisRequest(BaseModel):
    phone_numbers: list[str] = []
    account_numbers: list[str] = []
    device_fingerprints: list[str] = []
    upi_ids: list[str] = []
    max_hops: int = Field(default=4, ge=1, le=8)
    min_cluster_size: int = Field(default=2, ge=1)
    time_range_days: int = Field(default=90, ge=1, le=365)


class GraphAnalysisResponse(BaseModel):
    clusters: list[dict]
    total_entities: int
    total_relationships: int
    high_risk_nodes: list[dict]
    transaction_lineages: list[dict]
    evidence_blocks: list[dict]
    visualization_data: dict


class SpatialAnalysisRequest(BaseModel):
    latitude: float
    longitude: float
    radius_km: float = Field(default=10.0, ge=0.5, le=100)
    incident_types: list[str] = []
    time_range_days: int = Field(default=30, ge=1, le=365)
    heatmap_resolution: int = Field(default=50, ge=10, le=200)


class SpatialAnalysisResponse(BaseModel):
    heatmap_data: list[dict]
    hotspots: list[dict]
    nearby_incidents: list[dict]
    crime_density_score: float
    pattern_summary: str


class MultilingualRequest(BaseModel):
    text: str
    source_language: str = "auto"
    target_languages: list[str] = Field(
        default=["hi", "kn", "ta", "te", "bn"]
    )
    include_ncrb_template: bool = True


class MultilingualResponse(BaseModel):
    original_text: str
    source_language: str
    translations: dict[str, str]
    ncrb_complaint_draft: Optional[str] = None
    language_names: dict[str, str] = {}


class DashboardStats(BaseModel):
    total_incidents: int
    active_investigations: int
    incidents_today: int
    total_complaints: int
    total_currency_scans: int
    counterfeit_detected: int
    scam_networks_identified: int
    high_risk_entities: int
    state_wise_breakdown: dict[str, int]
    type_wise_breakdown: dict[str, int]
    severity_distribution: dict[str, int]
    recent_incidents: list[dict]
    top_hotspot_locations: list[dict]
