from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.database import get_db
from app.models.incident import Incident
from app.models.complaint import Complaint
from app.models.currency_report import CurrencyReport
from app.schemas.agent import DashboardStats
from app.api.auth import get_current_user

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
def get_dashboard_stats(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    total_incidents = db.query(func.count(Incident.id)).scalar() or 0

    active_investigations = (
        db.query(func.count(Incident.id))
        .filter(Incident.status == "under_investigation")
        .scalar()
    ) or 0

    incidents_today = (
        db.query(func.count(Incident.id))
        .filter(Incident.created_at >= today_start)
        .scalar()
    ) or 0

    total_complaints = db.query(func.count(Complaint.id)).scalar() or 0

    total_scans = db.query(func.count(CurrencyReport.id)).scalar() or 0
    counterfeit_detected = (
        db.query(func.count(CurrencyReport.id))
        .filter(CurrencyReport.verdict == "counterfeit")
        .scalar()
    ) or 0

    state_results = (
        db.query(Incident.state, func.count(Incident.id))
        .filter(Incident.state.isnot(None))
        .group_by(Incident.state)
        .order_by(desc(func.count(Incident.id)))
        .all()
    )
    state_wise = {r[0]: r[1] for r in state_results}

    type_results = (
        db.query(Incident.incident_type, func.count(Incident.id))
        .group_by(Incident.incident_type)
        .all()
    )
    type_wise = {r[0]: r[1] for r in type_results}

    severity_results = (
        db.query(Incident.severity, func.count(Incident.id))
        .group_by(Incident.severity)
        .all()
    )
    severity_dist = {r[0]: r[1] for r in severity_results}

    recent = (
        db.query(Incident)
        .order_by(desc(Incident.created_at))
        .limit(10)
        .all()
    )
    recent_list = []
    for inc in recent:
        created = inc.created_at
        if hasattr(created, "isoformat"):
            created = created.isoformat()
        recent_list.append({
            "id": str(inc.id),
            "title": inc.title,
            "incident_type": inc.incident_type,
            "severity": inc.severity,
            "status": inc.status,
            "risk_score": inc.risk_score,
            "state": inc.state,
            "created_at": created,
        })

    return DashboardStats(
        total_incidents=total_incidents,
        active_investigations=active_investigations,
        incidents_today=incidents_today,
        total_complaints=total_complaints,
        total_currency_scans=total_scans,
        counterfeit_detected=counterfeit_detected,
        scam_networks_identified=0,
        high_risk_entities=0,
        state_wise_breakdown=state_wise,
        type_wise_breakdown=type_wise,
        severity_distribution=severity_dist,
        recent_incidents=recent_list,
        top_hotspot_locations=[],
    )


@router.get("/trends")
def get_trends(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    start_date = (now - timedelta(days=30)).replace(hour=0, minute=0, second=0, microsecond=0)

    results = (
        db.query(
            func.date(Incident.created_at).label("day"),
            func.count(Incident.id).label("count"),
        )
        .filter(Incident.created_at >= start_date)
        .group_by(func.date(Incident.created_at))
        .order_by(func.date(Incident.created_at))
        .all()
    )

    date_counts = {str(r.day): r.count for r in results}

    daily_data = []
    for i in range(31):
        day = start_date + timedelta(days=i)
        day_str = day.strftime("%Y-%m-%d")
        daily_data.append({
            "date": day_str,
            "count": date_counts.get(day_str, 0),
        })

    return {"daily_trends": daily_data, "period": "last_30_days"}


@router.get("/hotspot-map")
def get_hotspot_map_data(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    incidents = (
        db.query(Incident)
        .filter(
            Incident.latitude.isnot(None),
            Incident.longitude.isnot(None),
        )
        .order_by(desc(Incident.created_at))
        .limit(500)
        .all()
    )

    markers = []
    for inc in incidents:
        markers.append({
            "id": str(inc.id),
            "latitude": inc.latitude,
            "longitude": inc.longitude,
            "type": inc.incident_type,
            "severity": inc.severity,
            "risk_score": inc.risk_score,
            "title": inc.title,
        })

    return {"markers": markers, "total": len(markers)}
