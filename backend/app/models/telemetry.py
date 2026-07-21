import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, DateTime, JSON,
    Float, Index, ForeignKey
)
from sqlalchemy.orm import relationship

from app.database import Base


class TelemetryEvent(Base):
    __tablename__ = "telemetry_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    incident_id = Column(String(36), ForeignKey("incidents.id"), nullable=True, index=True)

    event_type = Column(String(50), nullable=False, index=True)
    timestamp = Column(DateTime, nullable=False, index=True)

    source_number = Column(String(15), nullable=True, index=True)
    destination_number = Column(String(15), nullable=True)
    source_ip = Column(String(45), nullable=True)
    destination_ip = Column(String(45), nullable=True)

    device_id = Column(String(200), nullable=True)
    device_fingerprint = Column(String(500), nullable=True)
    sim_serial = Column(String(50), nullable=True)
    imsi = Column(String(20), nullable=True)

    amount = Column(Float, nullable=True)
    upi_id = Column(String(100), nullable=True)
    account_number = Column(String(30), nullable=True)
    ifsc_code = Column(String(11), nullable=True)

    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)

    duration_seconds = Column(Float, nullable=True)
    call_recording_path = Column(String(500), nullable=True)

    raw_data = Column(JSON, default=dict)
    risk_flags = Column(JSON, default=list)
    risk_score = Column(Float, default=0.0)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        Index("idx_telemetry_type_ts", "event_type", "timestamp"),
        Index("idx_telemetry_source", "source_number", "timestamp"),
        Index("idx_telemetry_device", "device_fingerprint"),
    )

    incident = relationship("Incident", primaryjoin="TelemetryEvent.incident_id == foreign(Incident.id)", overlaps="complaints")
