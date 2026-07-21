from typing import Optional, Any

from pydantic import BaseModel


class HealthCheck(BaseModel):
    status: str
    version: str
    postgres_connected: bool
    neo4j_connected: bool
    upload_directory_ok: bool = False
    uptime_seconds: float


class ErrorResponse(BaseModel):
    error: str
    detail: Optional[str] = None
    status_code: int


class SuccessResponse(BaseModel):
    message: str
    data: Optional[Any] = None


class PaginationParams(BaseModel):
    page: int = 1
    page_size: int = 20
    sort_by: str = "created_at"
    sort_order: str = "desc"


class GeoBounds(BaseModel):
    north: float
    south: float
    east: float
    west: float


class HeatmapPoint(BaseModel):
    latitude: float
    longitude: float
    intensity: float
    weight: float = 1.0


class NCRBPayload(BaseModel):
    complaint_type: str
    category: str
    sub_category: str
    complainant_name: str
    complainant_phone: str
    complainant_email: Optional[str] = None
    state: str
    district: str
    police_station: Optional[str] = None
    incident_date: str
    incident_time: Optional[str] = None
    description: str
    suspect_name: Optional[str] = None
    suspect_phone: Optional[str] = None
    suspect_upi_id: Optional[str] = None
    suspect_account: Optional[str] = None
    suspect_ifsc: Optional[str] = None
    amount_involved: Optional[int] = 0
    evidence_urls: list[str] = []
    source: str = "RAKSHAK_PLATFORM"
