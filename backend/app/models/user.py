import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, DateTime, Boolean,
    Index
)

from app.database import Base


class CitizenUser(Base):
    __tablename__ = "citizen_users"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    full_name = Column(String(200), nullable=False)
    phone_number = Column(String(15), nullable=False, unique=True, index=True)
    email = Column(String(200), nullable=True, unique=True)
    aadhaar_last4 = Column(String(4), nullable=True)

    role = Column(String(20), nullable=False, default="citizen")
    preferred_language = Column(String(10), default="en")

    password_hash = Column(String(200), nullable=False, default="")

    is_verified = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    is_blocked = Column(Boolean, default=False)

    district = Column(String(100), nullable=True)
    state = Column(String(100), nullable=True)

    total_reports = Column(String(10), default="0")

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    last_login_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_user_role", "role"),
        Index("idx_user_district", "district", "state"),
    )
