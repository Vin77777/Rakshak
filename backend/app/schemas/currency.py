from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class CurrencyScanRequest(BaseModel):
    denomination: str = "500"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_name: Optional[str] = None


class CurrencyAnalysisResult(BaseModel):
    verdict: str
    confidence_score: float
    denomination: str
    element_checks: list[dict]
    structural_anomalies: list[str]
    analysis_details: dict


class CurrencyReportResponse(BaseModel):
    id: UUID
    denomination: str
    verdict: str
    confidence_score: float
    element_checks: list[dict]
    structural_anomalies: list[str]
    analysis_details: dict
    latitude: Optional[float]
    longitude: Optional[float]
    created_at: datetime

    class Config:
        from_attributes = True


class CurrencyReportList(BaseModel):
    reports: list[CurrencyReportResponse]
    total: int
    page: int
    page_size: int


class CurrencyStats(BaseModel):
    total_scans: int
    genuine_count: int
    suspicious_count: int
    counterfeit_count: int
    denomination_breakdown: dict[str, int]
    state_wise_count: dict[str, int]
