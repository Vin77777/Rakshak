from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

from app.database import get_db
from app.models.incident import Incident
from app.schemas.incident import (
    IncidentCreate, IncidentResponse, IncidentList, IncidentUpdate,
)
from app.api.auth import get_current_user

router = APIRouter(prefix="/incidents", tags=["incidents"])


@router.post("/", response_model=IncidentResponse, status_code=201)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    incident = Incident(
        title=payload.title,
        description=payload.description,
        incident_type=payload.incident_type,
        severity=payload.severity,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_name=payload.location_name,
        state=payload.state,
        district=payload.district,
        pincode=payload.pincode,
        phone_numbers_involved=payload.phone_numbers_involved,
        accounts_involved=payload.accounts_involved,
        metadata_json=payload.metadata_json,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    return incident


@router.get("/", response_model=IncidentList)
def list_incidents(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    incident_type: Optional[str] = None,
    severity: Optional[str] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Incident)

    if status:
        query = query.filter(Incident.status == status)
    if incident_type:
        query = query.filter(Incident.incident_type == incident_type)
    if severity:
        query = query.filter(Incident.severity == severity)
    if state:
        query = query.filter(Incident.state == state)
    if district:
        query = query.filter(Incident.district == district)
    if search:
        query = query.filter(
            Incident.title.ilike(f"%{search}%")
            | Incident.description.ilike(f"%{search}%")
        )

    total = query.count()
    incidents = (
        query.order_by(desc(Incident.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return IncidentList(
        incidents=[IncidentResponse.model_validate(i) for i in incidents],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(incident_id: str, db: Session = Depends(get_db)):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return IncidentResponse.model_validate(incident)


@router.patch("/{incident_id}", response_model=IncidentResponse)
def update_incident(
    incident_id: str, payload: IncidentUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)
):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(incident, field, value)

    incident.updated_at = datetime.now(timezone.utc)
    if payload.status == "resolved":
        incident.resolved_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(incident)
    return IncidentResponse.model_validate(incident)


@router.get("/stats/by-type")
def get_incidents_by_type(db: Session = Depends(get_db)):
    results = (
        db.query(Incident.incident_type, func.count(Incident.id))
        .group_by(Incident.incident_type)
        .all()
    )
    return {r[0]: r[1] for r in results}


@router.get("/stats/by-state")
def get_incidents_by_state(db: Session = Depends(get_db)):
    results = (
        db.query(Incident.state, func.count(Incident.id))
        .filter(Incident.state.isnot(None))
        .group_by(Incident.state)
        .order_by(desc(func.count(Incident.id)))
        .all()
    )
    return {r[0]: r[1] for r in results}


@router.get("/stats/by-severity")
def get_incidents_by_severity(db: Session = Depends(get_db)):
    results = (
        db.query(Incident.severity, func.count(Incident.id))
        .group_by(Incident.severity)
        .all()
    )
    return {r[0]: r[1] for r in results}


@router.get("/geo/cluster-data")
def get_geographic_cluster_data(
    min_lat: Optional[float] = None,
    max_lat: Optional[float] = None,
    min_lng: Optional[float] = None,
    max_lng: Optional[float] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Incident).filter(
        Incident.latitude.isnot(None),
        Incident.longitude.isnot(None),
    )
    if min_lat is not None:
        query = query.filter(Incident.latitude >= min_lat)
    if max_lat is not None:
        query = query.filter(Incident.latitude <= max_lat)
    if min_lng is not None:
        query = query.filter(Incident.longitude >= min_lng)
    if max_lng is not None:
        query = query.filter(Incident.longitude <= max_lng)

    incidents = query.order_by(desc(Incident.created_at)).limit(500).all()

    markers = []
    for inc in incidents:
        markers.append({
            "id": str(inc.id),
            "latitude": inc.latitude,
            "longitude": inc.longitude,
            "title": inc.title,
            "incident_type": inc.incident_type,
            "severity": inc.severity,
            "risk_score": inc.risk_score,
            "location_name": inc.location_name,
            "created_at": inc.created_at.isoformat() if inc.created_at else None,
        })

    return {"markers": markers, "total": len(markers)}
