import os
import secrets
import logging
from pathlib import Path
from pydantic_settings import BaseSettings
from pydantic import Field, field_validator

_backend_dir = Path(__file__).resolve().parent.parent
_root_dir = _backend_dir.parent

_DEV_SECRET_KEY = "dev-only-secret-" + secrets.token_hex(16)
_DEV_ENCRYPT_KEY = "dev-only-encrypt-" + secrets.token_hex(16)

logger = logging.getLogger(__name__)


class Settings(BaseSettings):
    APP_NAME: str = "Rakshak - Cyber Safety Platform"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = Field(default=False, description="Enable debug mode")
    API_PREFIX: str = "/api/v1"
    SENTRY_DSN: str = Field(default="", description="Sentry DSN for error monitoring")

    POSTGRES_HOST: str = Field(default="localhost", description="PostgreSQL host")
    POSTGRES_PORT: int = Field(default=5432, description="PostgreSQL port")
    POSTGRES_USER: str = Field(default="safety_admin", description="PostgreSQL user")
    POSTGRES_PASSWORD: str = Field(default="", description="PostgreSQL password (set in .env)")
    POSTGRES_DB: str = Field(default="public_safety", description="PostgreSQL database name")

    NEO4J_URI: str = Field(default="bolt://localhost:7687", description="Neo4j bolt URI")
    NEO4J_USER: str = Field(default="neo4j", description="Neo4j username")
    NEO4J_PASSWORD: str = Field(default="", description="Neo4j password (set in .env)")
    NEO4J_DATABASE: str = Field(default="scam_networks", description="Neo4j database name")

    HUGGINGFACE_MODEL: str = Field(
        default="ai4bharat/indic-trans-v2",
        description="HuggingFace model for multilingual translation"
    )
    NCRB_API_URL: str = Field(
        default="https://cybercrime.gov.in/api/v1/complaint",
        description="NCRB complaint submission endpoint"
    )
    NCRB_API_KEY: str = Field(default="", description="NCRB API key")
    DATAGOVIN_API_KEY: str = Field(
        default="",
        description="data.gov.in Open Government Data API key (set in .env)"
    )

    INITIAL_ADMIN_PASSWORD: str = Field(
        default="",
        description="Initial admin password for first-time seeding (set in .env)"
    )
    INITIAL_ADMIN_PHONE: str = Field(
        default="9999999999",
        description="Phone number for seeded admin user"
    )

    CORS_ORIGINS: list[str] = Field(
        default=["http://localhost:3000", "http://localhost:3001"],
        description="Allowed CORS origins"
    )

    MODEL_PATH_CURRENCY: str = Field(
        default="models/currency_detector.pt",
        description="Path to currency verification model weights"
    )
    CONFIDENCE_THRESHOLD: float = Field(
        default=0.75,
        description="Minimum confidence threshold for scam detection"
    )

    ENCRYPT_KEY: str = Field(
        default="",
        description="AES encryption key for sensitive data at rest (set in .env for production)"
    )
    SECRET_KEY: str = Field(
        default="",
        description="JWT signing secret key (set in .env for production)"
    )

    MAX_UPLOAD_SIZE_MB: int = Field(default=10, description="Max file upload size in MB")
    ALLOWED_UPLOAD_TYPES: list[str] = Field(
        default=["image/jpeg", "image/png", "image/webp", "image/bmp", "image/tiff"],
        description="Allowed MIME types for file upload"
    )

    RATE_LIMIT_AUTH: str = Field(default="5/minute", description="Rate limit for auth endpoints")
    RATE_LIMIT_API: str = Field(default="60/minute", description="Rate limit for general API")

    @property
    def effective_secret_key(self) -> str:
        if not self.SECRET_KEY:
            if not self.DEBUG:
                logger.warning("SECRET_KEY not set - using auto-generated dev key (insecure for production)")
            return _DEV_SECRET_KEY
        return self.SECRET_KEY

    @property
    def effective_encrypt_key(self) -> str:
        if not self.ENCRYPT_KEY:
            if not self.DEBUG:
                logger.warning("ENCRYPT_KEY not set - using auto-generated dev key (insecure for production)")
            return _DEV_ENCRYPT_KEY
        return self.ENCRYPT_KEY

    def validate_config(self) -> list[str]:
        """Validate configuration and return list of warnings. Raises ValueError on critical issues."""
        warnings = []
        if not self.DEBUG and not self.SECRET_KEY:
            warnings.append("SECRET_KEY not set - using auto-generated dev key (insecure for production)")
        if not self.DEBUG and not self.ENCRYPT_KEY:
            warnings.append("ENCRYPT_KEY not set - using auto-generated dev key (insecure for production)")
        if self.MAX_UPLOAD_SIZE_MB > 50:
            warnings.append(f"MAX_UPLOAD_SIZE_MB={self.MAX_UPLOAD_SIZE_MB} is unusually large")
        if self.CONFIDENCE_THRESHOLD < 0 or self.CONFIDENCE_THRESHOLD > 1:
            raise ValueError(f"CONFIDENCE_THRESHOLD must be between 0 and 1, got {self.CONFIDENCE_THRESHOLD}")
        if not self.CORS_ORIGINS:
            warnings.append("CORS_ORIGINS is empty - no cross-origin requests allowed")
        for w in warnings:
            logger.warning("Config: %s", w)
        return warnings

    class Config:
        env_file = (".env", str(_root_dir / ".env"), str(_backend_dir / ".env"))
        env_file_encoding = "utf-8"
        case_sensitive = True


settings = Settings()
