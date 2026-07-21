from datetime import datetime, timezone
from typing import Optional
from uuid import UUID as _UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

from app.database import get_db
from app.models.complaint import Complaint
from app.schemas.complaint import (
    ComplaintCreate, ComplaintResponse, ComplaintList, ComplaintTranslateRequest,
)
from app.agents.citizen_shield import CitizenShieldAgent
from app.api.auth import get_current_user

router = APIRouter(prefix="/complaints", tags=["complaints"])

citizen_shield = CitizenShieldAgent()


@router.post("/", response_model=ComplaintResponse, status_code=201)
def create_complaint(payload: ComplaintCreate, db: Session = Depends(get_db)):
    complaint = Complaint(
        complainant_name=payload.complainant_name,
        complainant_phone=payload.complainant_phone,
        complainant_email=payload.complainant_email,
        complainant_address=payload.complainant_address,
        category=payload.category,
        sub_category=payload.sub_category,
        summary=payload.summary,
        detailed_description=payload.detailed_description,
        amount_involved=payload.amount_involved,
        suspect_phone=payload.suspect_phone,
        suspect_name=payload.suspect_name,
        suspect_upi_id=payload.suspect_upi_id,
        suspect_account_number=payload.suspect_account_number,
        suspect_ifsc=payload.suspect_ifsc,
        state=payload.state,
        district=payload.district,
        police_station=payload.police_station,
        evidence_files=payload.evidence_files,
    )
    db.add(complaint)
    db.commit()
    db.refresh(complaint)
    return ComplaintResponse.model_validate(complaint)


@router.get("/", response_model=ComplaintList)
def list_complaints(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    category: Optional[str] = None,
    state: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    query = db.query(Complaint)

    if status:
        query = query.filter(Complaint.status == status)
    if category:
        query = query.filter(Complaint.category == category)
    if state:
        query = query.filter(Complaint.state == state)
    if search:
        query = query.filter(
            Complaint.summary.ilike(f"%{search}%")
            | Complaint.complainant_name.ilike(f"%{search}%")
        )

    total = query.count()
    complaints = (
        query.order_by(desc(Complaint.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return ComplaintList(
        complaints=[ComplaintResponse.model_validate(c) for c in complaints],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{complaint_id}", response_model=ComplaintResponse)
def get_complaint(complaint_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return ComplaintResponse.model_validate(complaint)


@router.patch("/{complaint_id}/submit")
def submit_complaint(complaint_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    complaint.status = "submitted"
    complaint.submitted_at = datetime.now(timezone.utc)
    complaint.updated_at = datetime.now(timezone.utc)

    complaint.ncrb_payload = {
        "draft": {
            "complaint_text": complaint.detailed_description,
            "category": complaint.category,
            "amount": complaint.amount_involved or 0,
            "status": "auto_generated",
            "risk_assessment": {"risk_score": 0.6, "scam_type": complaint.category, "flags": []},
        }
    }

    db.commit()
    db.refresh(complaint)
    return {"status": "submitted", "complaint_id": str(complaint.id)}


@router.post("/{complaint_id}/translate")
def translate_complaint(
    complaint_id: str,
    payload: ComplaintTranslateRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    text_to_translate = complaint.detailed_description

    translations = {}
    for lang in payload.target_languages:
        result = citizen_shield.translate_query(
            text_to_translate, source_lang="en", target_lang=lang
        )
        translations[lang] = result["translated_text"]

    complaint.translated_summary = translations
    db.commit()

    return {
        "complaint_id": str(complaint_id),
        "translations": translations,
        "languages": payload.target_languages,
    }


@router.get("/stats/summary")
def get_complaint_stats(db: Session = Depends(get_db)):
    total = db.query(func.count(Complaint.id)).scalar() or 0
    by_status = (
        db.query(Complaint.status, func.count(Complaint.id))
        .group_by(Complaint.status)
        .all()
    )
    by_category = (
        db.query(Complaint.category, func.count(Complaint.id))
        .group_by(Complaint.category)
        .all()
    )
    total_amount = db.query(func.sum(Complaint.amount_involved)).scalar() or 0

    return {
        "total": total,
        "by_status": {r[0]: r[1] for r in by_status},
        "by_category": {r[0]: r[1] for r in by_category},
        "total_amount_involved": total_amount,
    }
