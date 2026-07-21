import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, Text, DateTime, Float,
    JSON, Boolean, Index
)
from sqlalchemy.orm import relationship

from app.database import Base


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=False)
    incident_type = Column(String(50), nullable=False, index=True)
    severity = Column(String(20), nullable=False, default="medium")
    status = Column(String(30), nullable=False, default="reported")

    reporter_id = Column(String(36), nullable=True)
    assigned_officer_id = Column(String(36), nullable=True)

    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_name = Column(String(500), nullable=True)
    state = Column(String(100), nullable=True, index=True)
    district = Column(String(100), nullable=True, index=True)
    pincode = Column(String(10), nullable=True)

    risk_score = Column(Float, default=0.0)
    confidence = Column(Float, default=0.0)
    agent_analysis = Column(JSON, default=dict)
    metadata_json = Column("metadata", JSON, default=dict)

    phone_numbers_involved = Column(JSON, default=list)
    accounts_involved = Column(JSON, default=list)

    ncrb_complaint_id = Column(String(100), nullable=True)
    fir_number = Column(String(100), nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    resolved_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_incident_type_status", "incident_type", "status"),
        Index("idx_incident_location", "latitude", "longitude"),
        Index("idx_incident_severity", "severity"),
        Index("idx_incident_created", "created_at"),
        Index("idx_incident_status", "status"),
    )

    complaints = relationship("Complaint", primaryjoin="Incident.id == foreign(Complaint.incident_id)", lazy="dynamic")
    telemetry_events = relationship("TelemetryEvent", primaryjoin="Incident.id == foreign(TelemetryEvent.incident_id)", lazy="dynamic")
