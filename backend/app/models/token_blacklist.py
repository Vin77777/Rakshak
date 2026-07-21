from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Index
from app.database import Base


class TokenBlacklist(Base):
    __tablename__ = "token_blacklist"

    id = Column(String(36), primary_key=True)
    jti = Column(String(36), nullable=False, unique=True, index=True)
    user_id = Column(String(36), nullable=False, index=True)
    token_type = Column(String(10), nullable=False, default="access")
    blacklisted_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    expires_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_blacklist_jti", "jti"),
        Index("idx_blacklist_user", "user_id"),
    )
