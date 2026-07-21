import time
import uuid
import logging
import asyncio
import random
import os
import platform
import shutil
from datetime import datetime, timedelta, timezone
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from sqlalchemy import func, text as sql_text

from app.config import settings
from app.database import init_db, init_neo4j_constraints, neo4j_conn, engine

logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)

start_time = time.time()

limiter = Limiter(key_func=get_remote_address)


def _seed_network_links(db):
    from app.models.network_link import NetworkLink
    links = [
        {"link_type": "called", "source_identifier": "+919876543210", "source_type": "phone", "target_identifier": "+919812345678", "target_type": "phone", "weight": 0.9, "frequency": "47", "cluster_id": "cluster_1", "total_amount": 250000.0, "metadata_json": {"state": "Maharashtra", "note": "Frequent calls to scammer"}},
        {"link_type": "transferred_to", "source_identifier": "+919876543210", "source_type": "phone", "target_identifier": "upi@oksbi", "target_type": "upi", "weight": 0.85, "frequency": "12", "cluster_id": "cluster_1", "total_amount": 180000.0, "metadata_json": {"state": "Maharashtra"}},
        {"link_type": "linked_account", "source_identifier": "upi@oksbi", "source_type": "upi", "target_identifier": "SBIN0001234", "target_type": "bank_account", "weight": 0.7, "frequency": "8", "cluster_id": "cluster_1", "metadata_json": {"state": "Maharashtra"}},
        {"link_type": "used_device", "source_identifier": "IMEI860012345678901", "source_type": "device", "target_identifier": "+919876543210", "target_type": "phone", "weight": 0.95, "frequency": "1", "cluster_id": "cluster_1", "metadata_json": {"state": "Maharashtra", "device_model": "Samsung Galaxy S21"}},
        {"link_type": "same_location", "source_identifier": "IMEI860012345678901", "source_type": "device", "target_identifier": "+919812345678", "target_type": "phone", "weight": 0.6, "frequency": "15", "cluster_id": "cluster_1", "metadata_json": {"state": "Maharashtra", "location": "Andheri West, Mumbai"}},
        {"link_type": "called", "source_identifier": "+919845678901", "source_type": "phone", "target_identifier": "+919876543210", "target_type": "phone", "weight": 0.5, "frequency": "5", "cluster_id": "cluster_1", "metadata_json": {"state": "Maharashtra"}},
        {"link_type": "transferred_to", "source_identifier": "+919845678901", "source_type": "phone", "target_identifier": "paytm@paytm", "target_type": "upi", "weight": 0.75, "frequency": "3", "cluster_id": "cluster_1", "total_amount": 45000.0, "metadata_json": {"state": "Maharashtra"}},
        {"link_type": "called", "source_identifier": "+919987654321", "source_type": "phone", "target_identifier": "+919823456789", "target_type": "phone", "weight": 0.88, "frequency": "63", "cluster_id": "cluster_2", "total_amount": 520000.0, "metadata_json": {"state": "Karnataka", "note": "Call center scam operation"}},
        {"link_type": "transferred_to", "source_identifier": "+919987654321", "source_type": "phone", "target_identifier": "gpay@upi", "target_type": "upi", "weight": 0.82, "frequency": "22", "cluster_id": "cluster_2", "total_amount": 310000.0, "metadata_json": {"state": "Karnataka"}},
        {"link_type": "linked_account", "source_identifier": "gpay@upi", "source_type": "upi", "target_identifier": "HDFC0005678", "target_type": "bank_account", "weight": 0.65, "frequency": "18", "cluster_id": "cluster_2", "metadata_json": {"state": "Karnataka"}},
        {"link_type": "used_device", "source_identifier": "IMEI356789012345678", "source_type": "device", "target_identifier": "+919987654321", "target_type": "phone", "weight": 0.92, "frequency": "1", "cluster_id": "cluster_2", "metadata_json": {"state": "Karnataka", "device_model": "iPhone 14"}},
        {"link_type": "called", "source_identifier": "+919823456789", "source_type": "phone", "target_identifier": "+919912345678", "target_type": "phone", "weight": 0.45, "frequency": "8", "cluster_id": "cluster_2", "metadata_json": {"state": "Karnataka"}},
        {"link_type": "same_location", "source_identifier": "IMEI356789012345678", "source_type": "device", "target_identifier": "+919823456789", "target_type": "phone", "weight": 0.55, "frequency": "20", "cluster_id": "cluster_2", "metadata_json": {"state": "Karnataka", "location": "Koramangala, Bangalore"}},
        {"link_type": "called", "source_identifier": "+919765432109", "source_type": "phone", "target_identifier": "+919654321098", "target_type": "phone", "weight": 0.93, "frequency": "89", "cluster_id": "cluster_3", "total_amount": 890000.0, "metadata_json": {"state": "Delhi", "note": "Investment scam network"}},
        {"link_type": "transferred_to", "source_identifier": "+919765432109", "source_type": "phone", "target_identifier": "phonepe@ybl", "target_type": "upi", "weight": 0.87, "frequency": "35", "cluster_id": "cluster_3", "total_amount": 670000.0, "metadata_json": {"state": "Delhi"}},
        {"link_type": "linked_account", "source_identifier": "phonepe@ybl", "source_type": "upi", "target_identifier": "UBIN0009012", "target_type": "bank_account", "weight": 0.72, "frequency": "28", "cluster_id": "cluster_3", "metadata_json": {"state": "Delhi"}},
        {"link_type": "used_device", "source_identifier": "IMEI862345678901234", "source_type": "device", "target_identifier": "+919765432109", "target_type": "phone", "weight": 0.97, "frequency": "1", "cluster_id": "cluster_3", "metadata_json": {"state": "Delhi", "device_model": "OnePlus 11"}},
        {"link_type": "called", "source_identifier": "+919654321098", "source_type": "phone", "target_identifier": "+919543210987", "target_type": "phone", "weight": 0.38, "frequency": "12", "cluster_id": "cluster_3", "metadata_json": {"state": "Delhi"}},
        {"link_type": "transferred_to", "source_identifier": "+919543210987", "source_type": "phone", "target_identifier": "freecharge@icici", "target_type": "upi", "weight": 0.42, "frequency": "6", "cluster_id": "cluster_3", "total_amount": 95000.0, "metadata_json": {"state": "Delhi"}},
        {"link_type": "called", "source_identifier": "+919432109876", "source_type": "phone", "target_identifier": "+919321098765", "target_type": "phone", "weight": 0.78, "frequency": "34", "cluster_id": "cluster_4", "total_amount": 150000.0, "metadata_json": {"state": "Tamil Nadu", "note": "UPI phishing ring"}},
        {"link_type": "transferred_to", "source_identifier": "+919432109876", "source_type": "phone", "target_identifier": "amazonpay@apl", "target_type": "upi", "weight": 0.81, "frequency": "15", "cluster_id": "cluster_4", "total_amount": 120000.0, "metadata_json": {"state": "Tamil Nadu"}},
        {"link_type": "linked_account", "source_identifier": "amazonpay@apl", "source_type": "upi", "target_identifier": "IOBA0003456", "target_type": "bank_account", "weight": 0.58, "frequency": "10", "cluster_id": "cluster_4", "metadata_json": {"state": "Tamil Nadu"}},
        {"link_type": "used_device", "source_identifier": "IMEI354567890123456", "source_type": "device", "target_identifier": "+919432109876", "target_type": "phone", "weight": 0.88, "frequency": "1", "cluster_id": "cluster_4", "metadata_json": {"state": "Tamil Nadu", "device_model": "Xiaomi Redmi Note 12"}},
        {"link_type": "same_location", "source_identifier": "IMEI354567890123456", "source_type": "device", "target_identifier": "+919321098765", "target_type": "phone", "weight": 0.48, "frequency": "10", "cluster_id": "cluster_4", "metadata_json": {"state": "Tamil Nadu", "location": "T. Nagar, Chennai"}},
        {"link_type": "called", "source_identifier": "+919321098765", "source_type": "phone", "target_identifier": "+919210987654", "target_type": "phone", "weight": 0.35, "frequency": "7", "cluster_id": "cluster_4", "metadata_json": {"state": "Tamil Nadu"}},
        {"link_type": "called", "source_identifier": "+919109876543", "source_type": "phone", "target_identifier": "+919098765432", "target_type": "phone", "weight": 0.91, "frequency": "56", "cluster_id": "cluster_5", "total_amount": 430000.0, "metadata_json": {"state": "Gujarat", "note": "Telecom fraud cluster"}},
        {"link_type": "transferred_to", "source_identifier": "+919109876543", "source_type": "phone", "target_identifier": "bharatpe@icici", "target_type": "upi", "weight": 0.79, "frequency": "19", "cluster_id": "cluster_5", "total_amount": 280000.0, "metadata_json": {"state": "Gujarat"}},
        {"link_type": "linked_account", "source_identifier": "bharatpe@icici", "source_type": "upi", "target_identifier": "ICIC0007890", "target_type": "bank_account", "weight": 0.68, "frequency": "14", "cluster_id": "cluster_5", "metadata_json": {"state": "Gujarat"}},
        {"link_type": "used_device", "source_identifier": "IMEI867890123456789", "source_type": "device", "target_identifier": "+919109876543", "target_type": "phone", "weight": 0.94, "frequency": "1", "cluster_id": "cluster_5", "metadata_json": {"state": "Gujarat", "device_model": "Vivo V27"}},
        {"link_type": "same_location", "source_identifier": "IMEI867890123456789", "source_type": "device", "target_identifier": "+919098765432", "target_type": "phone", "weight": 0.52, "frequency": "22", "cluster_id": "cluster_5", "metadata_json": {"state": "Gujarat", "location": "Ashram Road, Ahmedabad"}},
        {"link_type": "called", "source_identifier": "+919098765432", "source_type": "phone", "target_identifier": "+918987654321", "target_type": "phone", "weight": 0.41, "frequency": "9", "cluster_id": "cluster_5", "metadata_json": {"state": "Gujarat"}},
        {"link_type": "transferred_to", "source_identifier": "+918987654321", "source_type": "phone", "target_identifier": "mobikwik@mobi", "target_type": "upi", "weight": 0.37, "frequency": "4", "cluster_id": "cluster_5", "total_amount": 60000.0, "metadata_json": {"state": "Gujarat"}},
    ]
    now = datetime.now(timezone.utc)
    for ldata in links:
        link = NetworkLink(
            id=str(uuid.uuid4()),
            link_type=ldata["link_type"],
            source_identifier=ldata["source_identifier"],
            source_type=ldata["source_type"],
            target_identifier=ldata["target_identifier"],
            target_type=ldata["target_type"],
            weight=ldata["weight"],
            frequency=ldata.get("frequency", "1"),
            total_amount=ldata.get("total_amount"),
            first_seen=now - timedelta(days=30),
            last_seen=now,
            cluster_id=ldata.get("cluster_id"),
            metadata_json=ldata.get("metadata_json", {}),
            evidence_json={},
        )
        db.add(link)
    db.commit()


def _seed_incidents(db):
    from app.models.incident import Incident
    from app.data_fetchers.live_feed import generate_live_incidents
    now = datetime.now(timezone.utc)

    feed = generate_live_incidents(count=30, force_refresh=True)
    for inc in feed["incidents"]:
        try:
            created = datetime.fromisoformat(inc["created_at"].replace("Z", "+00:00"))
        except Exception:
            created = now
        incident = Incident(
            id=str(uuid.uuid4()),
            title=inc["title"],
            description=inc["description"],
            incident_type=inc["incident_type"],
            severity=inc["severity"],
            status=inc["status"],
            latitude=inc["latitude"],
            longitude=inc["longitude"],
            location_name=inc["location_name"],
            state=inc["state"],
            district=inc["district"],
            risk_score=inc["risk_score"],
            confidence=inc["confidence"],
            phone_numbers_involved=[],
            accounts_involved=[],
            agent_analysis={},
            metadata_json={"source": "live_feed_seed"},
            created_at=created,
        )
        db.add(incident)
    db.commit()
    logger.info("Seeded %d incidents from live feed", len(feed["incidents"]))


async def _incident_generator():
    while True:
        await asyncio.sleep(300)
        try:
            from app.database import SessionLocal
            from app.data_fetchers.live_feed import generate_live_incidents
            db = SessionLocal()
            try:
                feed = generate_live_incidents(count=1)
                if feed["incidents"]:
                    inc = feed["incidents"][0]
                    from app.models.incident import Incident
                    now = datetime.now(timezone.utc)
                    incident = Incident(
                        id=str(uuid.uuid4()),
                        title=inc["title"],
                        description=inc["description"],
                        incident_type=inc["incident_type"],
                        severity=inc["severity"],
                        status=inc["status"],
                        latitude=inc["latitude"],
                        longitude=inc["longitude"],
                        location_name=inc["location_name"],
                        state=inc["state"],
                        district=inc["district"],
                        risk_score=inc["risk_score"],
                        confidence=inc["confidence"],
                        phone_numbers_involved=[],
                        accounts_involved=[],
                        agent_analysis={},
                        metadata_json={"source": "live_feed_generator"},
                        created_at=now,
                    )
                    db.add(incident)
                    db.commit()
                    logger.info("Live feed incident: %s [%s]", inc["title"][:50], inc["state"])
            finally:
                db.close()
        except Exception as e:
            logger.error("Incident generator error: %s", str(e))


def _init_sentry():
    dsn = settings.SENTRY_DSN
    if not dsn:
        return
    try:
        import sentry_sdk
        sentry_sdk.init(
            dsn=dsn,
            traces_sample_rate=0.1,
            environment="production" if not settings.DEBUG else "development",
            release=f"rakshak@{settings.APP_VERSION}",
        )
        logger.info("Sentry error monitoring initialized")
    except ImportError:
        logger.warning("sentry-sdk not installed, skipping Sentry integration")
    except Exception as e:
        logger.warning("Sentry init failed: %s", str(e))


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_config()
    _init_sentry()
    logger.info("Starting %s v%s (debug=%s)", settings.APP_NAME, settings.APP_VERSION, settings.DEBUG)

    try:
        init_db()
        logger.info("Database tables initialized successfully")
    except Exception as e:
        logger.error("Database initialization failed: %s", str(e))

    try:
        from app.database import SessionLocal
        from app.models.network_link import NetworkLink
        from app.models.incident import Incident
        from app.models.user import CitizenUser
        from passlib.context import CryptContext
        pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
        db = SessionLocal()
        try:
            user_count = db.query(func.count(CitizenUser.id)).scalar() or 0
            if user_count == 0:
                admin_password = settings.INITIAL_ADMIN_PASSWORD
                if not admin_password:
                    import secrets as _secrets
                    admin_password = _secrets.token_urlsafe(16)
                    logger.warning(
                        "INITIAL_ADMIN_PASSWORD not set — generated random admin password: %s",
                        admin_password,
                    )
                    logger.warning("Set INITIAL_ADMIN_PASSWORD in .env for a stable admin password.")
                admin = CitizenUser(
                    id=str(uuid.uuid4()),
                    full_name="Admin User",
                    phone_number=settings.INITIAL_ADMIN_PHONE,
                    email="admin@rakshak.gov.in",
                    password_hash=pwd_ctx.hash(admin_password),
                    role="admin",
                    state="Maharashtra",
                    district="Mumbai",
                    is_active=True,
                )
                db.add(admin)
                db.commit()
                logger.info("Seeded admin user (phone=%s)", settings.INITIAL_ADMIN_PHONE)
        except Exception as e:
            logger.warning("User seed check failed: %s", str(e))
        try:
            link_count = db.query(func.count(NetworkLink.id)).scalar() or 0
            if link_count == 0:
                _seed_network_links(db)
                logger.info("Seeded network links")
        except Exception as e:
            logger.warning("Network link seed check failed: %s", str(e))
        try:
            inc_count = db.query(func.count(Incident.id)).scalar() or 0
            if inc_count == 0:
                _seed_incidents(db)
                logger.info("Seeded incidents")
        except Exception as e:
            logger.warning("Incident seed check failed: %s", str(e))
        finally:
            db.close()
    except Exception as e:
        logger.error("Seeding failed: %s", str(e))

    try:
        init_neo4j_constraints()
        logger.info("Neo4j constraints initialized successfully")
    except Exception as e:
        logger.error("Neo4j constraint initialization failed: %s", str(e))

    app.state.background_task = asyncio.create_task(_incident_generator())
    logger.info("Started incident generator background task")

    yield

    logger.info("Shutting down %s", settings.APP_NAME)
    bg_task = getattr(app.state, "background_task", None)
    if bg_task:
        bg_task.cancel()
        try:
            await bg_task
        except asyncio.CancelledError:
            pass
    try:
        neo4j_conn.close()
    except Exception:
        pass
    try:
        engine.dispose()
    except Exception:
        pass


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "AI-powered Digital Public Safety Intelligence Platform for scam detection, "
        "counterfeit currency verification, fraud network analysis, and citizen protection in India.\n\n"
        "## Features\n"
        "- **Incident Management** - Report, track, and analyze cybercrime incidents\n"
        "- **Currency Verification** - AI-powered banknote authenticity verification with 12-element pipeline\n"
        "- **Network Analysis** - Graph-based fraud network detection and visualization\n"
        "- **Citizen Shield** - Multilingual citizen protection and scam detection chatbot\n"
        "- **Complaint Portal** - File and track complaints with NCRB integration\n\n"
        "## Authentication\n"
        "Use JWT Bearer tokens. Register via `/auth/register` or login via `/auth/login`.\n\n"
        "## Rate Limits\n"
        "- Auth endpoints: 5 requests/minute\n"
        "- General API: 60 requests/minute"
    ),
    lifespan=lifespan,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    openapi_tags=[
        {"name": "auth", "description": "Registration, login, token management"},
        {"name": "dashboard", "description": "Statistics and analytics overview"},
        {"name": "incidents", "description": "Cybercrime incident CRUD and geo data"},
        {"name": "networks", "description": "Fraud network graph analysis"},
        {"name": "complaints", "description": "Citizen complaint filing and tracking"},
        {"name": "currency", "description": "Banknote authenticity verification"},
        {"name": "analysis", "description": "AI-powered scam detection and translation"},
        {"name": "agents", "description": "Multi-agent system status and processing"},
        {"name": "health", "description": "System health and readiness checks"},
        {"name": "root", "description": "API root and version info"},
    ],
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_processing_time_header(request: Request, call_next):
    start = time.time()
    response = await call_next(request)
    process_time = time.time() - start
    response.headers["X-Process-Time"] = f"{process_time:.4f}"
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled exception: %s", str(exc), exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "error": "Internal server error",
            "detail": str(exc) if settings.DEBUG else "An unexpected error occurred",
            "status_code": 500,
        },
    )


@app.exception_handler(404)
async def not_found_handler(request: Request, exc):
    return JSONResponse(
        status_code=404,
        content={"error": "Resource not found", "status_code": 404},
    )


@app.exception_handler(422)
async def validation_error_handler(request: Request, exc):
    return JSONResponse(
        status_code=422,
        content={"error": "Validation error", "detail": str(exc), "status_code": 422},
    )


from app.api.incidents import router as incidents_router
from app.api.complaints import router as complaints_router
from app.api.currency import router as currency_router
from app.api.analysis import router as analysis_router
from app.api.dashboard import router as dashboard_router
from app.api.agents import router as agents_router
from app.api.auth import router as auth_router
from app.api.networks import router as networks_router
from app.api.ncrb_data import router as ncrb_router
from app.api.threat_intel import router as threat_intel_router
from app.api.live_feed import router as live_feed_router

app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(incidents_router, prefix=settings.API_PREFIX)
app.include_router(complaints_router, prefix=settings.API_PREFIX)
app.include_router(currency_router, prefix=settings.API_PREFIX)
app.include_router(analysis_router, prefix=settings.API_PREFIX)
app.include_router(dashboard_router, prefix=settings.API_PREFIX)
app.include_router(agents_router, prefix=settings.API_PREFIX)
app.include_router(networks_router, prefix=settings.API_PREFIX)
app.include_router(ncrb_router, prefix=settings.API_PREFIX)
app.include_router(threat_intel_router, prefix=settings.API_PREFIX)
app.include_router(live_feed_router, prefix=settings.API_PREFIX)


@app.get("/", tags=["root"])
def root():
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "operational",
        "docs": "/docs" if settings.DEBUG else None,
        "api": settings.API_PREFIX,
    }


@app.get("/health", tags=["health"])
def health_check():
    db_connected = False
    db_latency_ms = -1
    try:
        t0 = time.time()
        with engine.connect() as conn:
            conn.execute(sql_text("SELECT 1"))
        db_latency_ms = round((time.time() - t0) * 1000, 2)
        db_connected = True
    except Exception:
        pass

    neo_connected = False
    try:
        neo_connected = neo4j_conn.verify_connectivity()
    except Exception:
        pass

    upload_ok = False
    try:
        upload_dir = "uploads/currency"
        os.makedirs(upload_dir, exist_ok=True)
        test_file = os.path.join(upload_dir, ".health_check")
        with open(test_file, "w") as f:
            f.write("ok")
        os.remove(test_file)
        upload_ok = True
    except Exception:
        pass

    disk_usage: dict[str, Any] = {}
    try:
        usage = shutil.disk_usage("/")
        disk_usage = {
            "total_gb": round(usage.total / (1024**3), 2),
            "used_gb": round(usage.used / (1024**3), 2),
            "free_gb": round(usage.free / (1024**3), 2),
            "percent_used": round((usage.used / usage.total) * 100, 1),
        }
    except Exception:
        pass

    status = "healthy" if db_connected else "degraded"

    return {
        "status": status,
        "version": settings.APP_VERSION,
        "python": platform.python_version(),
        "platform": platform.system(),
        "database_connected": db_connected,
        "database_latency_ms": db_latency_ms,
        "neo4j_connected": neo_connected,
        "upload_directory_ok": upload_ok,
        "disk_usage": disk_usage,
        "uptime_seconds": round(time.time() - start_time, 2),
    }


@app.get(f"{settings.API_PREFIX}/health", tags=["health"])
def health_check_api():
    return health_check()
