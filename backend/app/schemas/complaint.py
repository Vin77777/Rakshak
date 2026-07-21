from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class ComplaintCreate(BaseModel):
    complainant_name: str = Field(..., min_length=2, max_length=200)
    complainant_phone: str = Field(..., min_length=10, max_length=15, pattern=r"^\+?[0-9]{10,15}$")
    complainant_email: Optional[str] = None
    complainant_address: Optional[str] = None
    category: str
    sub_category: Optional[str] = None
    summary: str = Field(..., min_length=10, max_length=500)
    detailed_description: str = Field(..., min_length=20, max_length=10000)
    amount_involved: Optional[int] = 0
    suspect_phone: Optional[str] = None
    suspect_name: Optional[str] = None
    suspect_upi_id: Optional[str] = None
    suspect_account_number: Optional[str] = None
    suspect_ifsc: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    police_station: Optional[str] = None
    evidence_files: list[str] = []

    @field_validator("complainant_phone")
    @classmethod
    def validate_complainant_phone(cls, v):
        digits = "".join(c for c in v if c.isdigit())
        if len(digits) < 10 or len(digits) > 12:
            raise ValueError("Phone number must have 10-12 digits")
        return v

    @field_validator("suspect_phone")
    @classmethod
    def validate_suspect_phone(cls, v):
        if v is not None:
            digits = "".join(c for c in v if c.isdigit())
            if len(digits) < 10 or len(digits) > 12:
                raise ValueError("Suspect phone must have 10-12 digits")
        return v


class ComplaintResponse(BaseModel):
    id: UUID
    incident_id: Optional[UUID]
    complainant_name: str
    complainant_phone: str
    category: str
    summary: str
    detailed_description: str
    amount_involved: Optional[int]
    suspect_phone: Optional[str]
    suspect_name: Optional[str]
    status: str
    ncrb_complaint_id: Optional[str]
    translated_summary: dict
    auto_generated_narrative: Optional[str]
    state: Optional[str]
    district: Optional[str]
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


class ComplaintList(BaseModel):
    complaints: list[ComplaintResponse]
    total: int
    page: int
    page_size: int


class ComplaintTranslateRequest(BaseModel):
    complaint_id: UUID
    target_languages: list[str] = Field(
        default=["hi", "kn", "ta", "te", "bn", "mr", "gu", "pa", "or", "ml", "as", "ur"]
    )
