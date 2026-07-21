import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

os.environ.setdefault("RAKSHAK_SKIP_NEO4J", "1")
os.environ.setdefault("DEBUG", "true")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app

TEST_DB_URL = "sqlite:///:memory:"

test_engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)


@event.listens_for(test_engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


TestSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    from app.api.auth import limiter
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def client():
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def db_session():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


TEST_ADMIN_PASSWORD = "test_admin_password_123!"


@pytest.fixture
def admin_token(client):
    from app.models.user import CitizenUser
    from app.api.auth import create_token
    from passlib.context import CryptContext

    pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
    db = TestSession()
    try:
        admin = CitizenUser(
            id="test-admin-id",
            full_name="Test Admin",
            phone_number="9999999999",
            email="admin@test.com",
            password_hash=pwd_ctx.hash(TEST_ADMIN_PASSWORD),
            role="admin",
            state="Maharashtra",
            is_active=True,
        )
        db.add(admin)
        db.commit()
    finally:
        db.close()

    return create_token("test-admin-id")["token"]


@pytest.fixture
def auth_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture
def sample_incident(client, auth_headers):
    from app.database import SessionLocal
    from app.models.incident import Incident
    import uuid

    db = TestSession()
    inc_id = str(uuid.uuid4())
    inc = Incident(
        id=inc_id,
        title="Test incident for API testing",
        description="Automated test incident description",
        incident_type="upi_phishing",
        severity="high",
        status="reported",
        latitude=28.6139,
        longitude=77.209,
        location_name="Connaught Place, New Delhi",
        state="Delhi",
        district="New Delhi",
        risk_score=0.85,
        confidence=0.82,
        phone_numbers_involved=["+919999999999"],
        accounts_involved=["test@upi"],
        agent_analysis={},
        metadata_json={},
    )
    db.add(inc)
    db.commit()
    db.close()
    return inc_id
