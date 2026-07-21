import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, DateTime, Float,
    JSON, Index, ForeignKey
)

from app.database import Base


class NetworkLink(Base):
    __tablename__ = "network_links"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    link_type = Column(String(50), nullable=False, index=True)

    source_identifier = Column(String(500), nullable=False, index=True)
    source_type = Column(String(50), nullable=False)
    target_identifier = Column(String(500), nullable=False, index=True)
    target_type = Column(String(50), nullable=False)

    weight = Column(Float, default=1.0)
    frequency = Column(String(10), default="1")
    total_amount = Column(Float, nullable=True)

    first_seen = Column(DateTime, nullable=True)
    last_seen = Column(DateTime, nullable=True)

    evidence_json = Column(JSON, default=dict)
    metadata_json = Column("metadata", JSON, default=dict)

    incident_id = Column(String(36), ForeignKey("incidents.id"), nullable=True)
    cluster_id = Column(String(100), nullable=True, index=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        Index("idx_link_source_target", "source_identifier", "target_identifier"),
        Index("idx_link_cluster", "cluster_id"),
        Index("idx_link_type_weight", "link_type", "weight"),
    )
