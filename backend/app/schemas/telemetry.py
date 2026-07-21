from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class TelemetryEventCreate(BaseModel):
    incident_id: Optional[UUID] = None
    event_type: str
    timestamp: datetime
    source_number: Optional[str] = None
    destination_number: Optional[str] = None
    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None
    device_id: Optional[str] = None
    device_fingerprint: Optional[str] = None
    sim_serial: Optional[str] = None
    amount: Optional[float] = None
    upi_id: Optional[str] = None
    account_number: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    duration_seconds: Optional[float] = None
    raw_data: dict = {}


class TelemetryEventResponse(BaseModel):
    id: UUID
    incident_id: Optional[UUID]
    event_type: str
    timestamp: datetime
    source_number: Optional[str]
    destination_number: Optional[str]
    device_fingerprint: Optional[str]
    amount: Optional[float]
    latitude: Optional[float]
    longitude: Optional[float]
    risk_flags: list[str]
    risk_score: float
    created_at: datetime

    class Config:
        from_attributes = True


class TelemetryEventList(BaseModel):
    events: list[TelemetryEventResponse]
    total: int
