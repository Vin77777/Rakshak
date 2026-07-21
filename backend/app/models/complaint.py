import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, Text, DateTime, JSON,
    Integer, Index, ForeignKey
)
from sqlalchemy.orm import relationship

from app.database import Base


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    incident_id = Column(String(36), ForeignKey("incidents.id"), nullable=True, index=True)

    complainant_name = Column(String(200), nullable=False)
    complainant_phone = Column(String(15), nullable=False, index=True)
    complainant_email = Column(String(200), nullable=True)
    complainant_address = Column(Text, nullable=True)

    category = Column(String(100), nullable=False)
    sub_category = Column(String(100), nullable=True)
    summary = Column(Text, nullable=False)
    detailed_description = Column(Text, nullable=False)

    amount_involved = Column(Integer, nullable=True, default=0)
    currency = Column(String(5), default="INR")
    suspect_phone = Column(String(15), nullable=True)
    suspect_name = Column(String(200), nullable=True)
    suspect_upi_id = Column(String(100), nullable=True)
    suspect_account_number = Column(String(30), nullable=True)
    suspect_ifsc = Column(String(11), nullable=True)

    status = Column(String(30), nullable=False, default="draft")
    ncrb_complaint_id = Column(String(100), nullable=True)
    ncrb_payload = Column(JSON, nullable=True)
    translated_summary = Column(JSON, default=dict)

    auto_generated_narrative = Column(Text, nullable=True)
    evidence_files = Column(JSON, default=list)

    state = Column(String(100), nullable=True, index=True)
    district = Column(String(100), nullable=True)
    police_station = Column(String(200), nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    submitted_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_complaint_status", "status"),
        Index("idx_complaint_category", "category"),
        Index("idx_complaint_created", "created_at"),
    )

    incident = relationship("Incident", primaryjoin="Complaint.incident_id == foreign(Incident.id)")
