from datetime import datetime
from typing import Optional, Any
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class IncidentCreate(BaseModel):
    title: str = Field(..., max_length=500)
    description: str
    incident_type: str
    severity: str = "medium"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_name: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    pincode: Optional[str] = None
    phone_numbers_involved: list[str] = []
    accounts_involved: list[str] = []
    metadata_json: dict = {}

    @field_validator("latitude")
    @classmethod
    def validate_latitude(cls, v):
        if v is not None and not (-90 <= v <= 90):
            raise ValueError("Latitude must be between -90 and 90")
        return v

    @field_validator("longitude")
    @classmethod
    def validate_longitude(cls, v):
        if v is not None and not (-180 <= v <= 180):
            raise ValueError("Longitude must be between -180 and 180")
        return v

    @field_validator("incident_type")
    @classmethod
    def validate_incident_type(cls, v):
        allowed = {"digital_arrest", "upi_phishing", "telecom_fraud", "investment_scam", "job_scam", "bank_fraud", "identity_theft", "online_shopping_fraud", "lottery_scam", "sextortion", "other"}
        if v not in allowed:
            raise ValueError(f"incident_type must be one of: {', '.join(sorted(allowed))}")
        return v

    @field_validator("severity")
    @classmethod
    def validate_severity(cls, v):
        allowed = {"low", "medium", "high", "critical"}
        if v not in allowed:
            raise ValueError(f"severity must be one of: {', '.join(sorted(allowed))}")
        return v


class IncidentResponse(BaseModel):
    id: UUID
    title: str
    description: str
    incident_type: str
    severity: str
    status: str
    latitude: Optional[float]
    longitude: Optional[float]
    location_name: Optional[str]
    state: Optional[str]
    district: Optional[str]
    risk_score: float
    confidence: float
    agent_analysis: dict
    phone_numbers_involved: list[str]
    accounts_involved: list[str]
    ncrb_complaint_id: Optional[str]
    fir_number: Optional[str]
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


class IncidentList(BaseModel):
    incidents: list[IncidentResponse]
    total: int
    page: int
    page_size: int


class IncidentUpdate(BaseModel):
    status: Optional[str] = None
    severity: Optional[str] = None
    assigned_officer_id: Optional[str] = None
    risk_score: Optional[float] = None
    ncrb_complaint_id: Optional[str] = None
    fir_number: Optional[str] = None
    agent_analysis: Optional[dict] = None
