import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, DateTime, Float,
    JSON, Index
)

from app.database import Base


class CurrencyReport(Base):
    __tablename__ = "currency_reports"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    reported_by = Column(String(36), nullable=True)

    denomination = Column(String(10), nullable=False)
    image_path = Column(String(500), nullable=False)
    thumbnail_path = Column(String(500), nullable=True)

    verdict = Column(String(30), nullable=False, default="unable_to_determine")
    confidence_score = Column(Float, nullable=False, default=0.0)

    element_checks = Column(JSON, default=list)

    structural_anomalies = Column(JSON, default=list)
    analysis_details = Column(JSON, default=dict)
    pipeline_version = Column(String(20), default="2.0.0")

    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_name = Column(String(300), nullable=True)

    linked_incident_id = Column(String(36), nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        Index("idx_currency_verdict", "verdict"),
        Index("idx_currency_denomination", "denomination"),
        Index("idx_currency_created", "created_at"),
    )
