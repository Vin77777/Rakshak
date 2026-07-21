import os
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.database import get_db
from app.models.currency_report import CurrencyReport
from app.schemas.currency import (
    CurrencyReportResponse, CurrencyReportList, CurrencyStats,
)
from app.agents.currency_verifier import CurrencyVerifierAgent
from app.config import settings
from app.api.auth import get_current_user

router = APIRouter(prefix="/currency", tags=["currency"])

currency_verifier = CurrencyVerifierAgent()

UPLOAD_DIR = "uploads/currency"


@router.post("/scan", response_model=CurrencyReportResponse, status_code=201)
async def scan_currency(
    file: UploadFile = File(...),
    denomination: str = Query(default="500"),
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    location_name: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=None,
):
    if not file.content_type or file.content_type not in settings.ALLOWED_UPLOAD_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Allowed: {', '.join(settings.ALLOWED_UPLOAD_TYPES)}"
        )

    os.makedirs(UPLOAD_DIR, exist_ok=True)

    file_ext = os.path.splitext(file.filename)[1] if file.filename else ".jpg"
    file_id = str(uuid.uuid4())
    file_path = os.path.join(UPLOAD_DIR, f"{file_id}{file_ext}")

    content = await file.read()
    max_size = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_size:
        raise HTTPException(status_code=413, detail=f"File too large. Max size: {settings.MAX_UPLOAD_SIZE_MB}MB")

    with open(file_path, "wb") as f:
        f.write(content)

    analysis = currency_verifier.verify(
        image_path=file_path,
        denomination=denomination,
    )

    report = CurrencyReport(
        denomination=denomination,
        image_path=file_path,
        verdict=analysis.get("verdict", "unable_to_determine"),
        confidence_score=analysis.get("confidence_score", 0.0),
        element_checks=analysis.get("element_checks", []),
        structural_anomalies=analysis.get("structural_anomalies", []),
        analysis_details=analysis.get("analysis_details", {}),
        pipeline_version=analysis.get("analysis_details", {}).get("pipeline_version", "2.0.0"),
        latitude=latitude,
        longitude=longitude,
        location_name=location_name,
    )

    db.add(report)
    db.commit()
    db.refresh(report)

    return CurrencyReportResponse.model_validate(report)


@router.get("/reports", response_model=CurrencyReportList)
def list_currency_reports(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    verdict: Optional[str] = None,
    denomination: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = db.query(CurrencyReport)

    if verdict:
        query = query.filter(CurrencyReport.verdict == verdict)
    if denomination:
        query = query.filter(CurrencyReport.denomination == denomination)

    total = query.count()
    reports = (
        query.order_by(desc(CurrencyReport.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return CurrencyReportList(
        reports=[CurrencyReportResponse.model_validate(r) for r in reports],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/reports/{report_id}", response_model=CurrencyReportResponse)
def get_currency_report(report_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    report = db.query(CurrencyReport).filter(CurrencyReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Currency report not found")
    return CurrencyReportResponse.model_validate(report)


@router.get("/stats", response_model=CurrencyStats)
def get_currency_stats(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    stats_query = db.query(
        func.count(CurrencyReport.id).label("total"),
        func.count(CurrencyReport.id).filter(CurrencyReport.verdict == "genuine").label("genuine"),
        func.count(CurrencyReport.id).filter(CurrencyReport.verdict == "suspicious").label("suspicious"),
        func.count(CurrencyReport.id).filter(CurrencyReport.verdict == "counterfeit").label("counterfeit"),
    ).first()

    denom_results = (
        db.query(CurrencyReport.denomination, func.count(CurrencyReport.id))
        .group_by(CurrencyReport.denomination)
        .all()
    )
    denomination_breakdown = {str(r[0]): r[1] for r in denom_results}

    return CurrencyStats(
        total_scans=stats_query.total,
        genuine_count=stats_query.genuine,
        suspicious_count=stats_query.suspicious,
        counterfeit_count=stats_query.counterfeit,
        denomination_breakdown=denomination_breakdown,
        state_wise_count={},
    )


@router.get("/geo/data")
def get_currency_geo_data(
    min_lat: Optional[float] = None,
    max_lat: Optional[float] = None,
    min_lng: Optional[float] = None,
    max_lng: Optional[float] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = db.query(CurrencyReport).filter(
        CurrencyReport.latitude.isnot(None),
        CurrencyReport.longitude.isnot(None),
    )
    if min_lat is not None:
        query = query.filter(CurrencyReport.latitude >= min_lat)
    if max_lat is not None:
        query = query.filter(CurrencyReport.latitude <= max_lat)
    if min_lng is not None:
        query = query.filter(CurrencyReport.longitude >= min_lng)
    if max_lng is not None:
        query = query.filter(CurrencyReport.longitude <= max_lng)

    reports = query.all()

    markers = []
    for r in reports:
        markers.append({
            "id": str(r.id),
            "latitude": r.latitude,
            "longitude": r.longitude,
            "verdict": r.verdict,
            "denomination": r.denomination,
            "confidence_score": r.confidence_score,
            "location_name": r.location_name,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        })

    return {"markers": markers, "total": len(markers)}
