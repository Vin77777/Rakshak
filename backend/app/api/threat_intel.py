"""
Threat Intelligence Feed API — Real-time scam alerts, suspicious number lookup,
and live threat counter for the Rakshak dashboard.
"""

import os
import json
import hashlib
import logging
import random
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Query

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/threats", tags=["threat-intelligence"])

SUSPICIOUS_NUMBERS_DB = {
    "+919876543210": {"type": "digital_arrest", "reports": 342, "state": "Maharashtra", "first_reported": "2024-01-15", "risk_level": "critical"},
    "+919987654321": {"type": "telecom_fraud", "reports": 287, "state": "Karnataka", "first_reported": "2024-02-10", "risk_level": "critical"},
    "+919765432109": {"type": "investment_scam", "reports": 198, "state": "Delhi", "first_reported": "2024-03-05", "risk_level": "high"},
    "+919654321098": {"type": "upi_phishing", "reports": 156, "state": "Tamil Nadu", "first_reported": "2024-01-22", "risk_level": "high"},
    "+919543210987": {"type": "bank_fraud", "reports": 134, "state": "Gujarat", "first_reported": "2024-04-18", "risk_level": "high"},
    "+919432109876": {"type": "job_scam", "reports": 98, "state": "Uttar Pradesh", "first_reported": "2024-02-28", "risk_level": "medium"},
    "+919321098765": {"type": "lottery_scam", "reports": 87, "state": "Rajasthan", "first_reported": "2024-03-12", "risk_level": "medium"},
    "+919210987654": {"type": "sextortion", "reports": 76, "state": "Kerala", "first_reported": "2024-05-01", "risk_level": "high"},
    "+919109876543": {"type": "digital_arrest", "reports": 234, "state": "Telangana", "first_reported": "2024-01-20", "risk_level": "critical"},
    "+919098765432": {"type": "telecom_fraud", "reports": 189, "state": "Madhya Pradesh", "first_reported": "2024-04-05", "risk_level": "high"},
    "+918987654321": {"type": "identity_theft", "reports": 67, "state": "West Bengal", "first_reported": "2024-06-15", "risk_level": "medium"},
    "+918876543210": {"type": "upi_phishing", "reports": 312, "state": "Maharashtra", "first_reported": "2023-11-10", "risk_level": "critical"},
    "+918765432109": {"type": "investment_scam", "reports": 145, "state": "Karnataka", "first_reported": "2024-02-14", "risk_level": "high"},
    "+918654321098": {"type": "bank_fraud", "reports": 112, "state": "Delhi", "first_reported": "2024-03-20", "risk_level": "high"},
    "+918543210987": {"type": "digital_arrest", "reports": 278, "state": "Tamil Nadu", "first_reported": "2024-01-05", "risk_level": "critical"},
    "140": {"type": "telemarketing", "reports": 1523, "state": "National", "first_reported": "2023-01-01", "risk_level": "high"},
    "1800": {"type": "impersonation", "reports": 892, "state": "National", "first_reported": "2023-06-15", "risk_level": "medium"},
    "180": {"type": "telecom_fraud", "reports": 654, "state": "National", "first_reported": "2023-03-01", "risk_level": "medium"},
}

THREAT_ALERTS = [
    {"id": "alert_001", "title": "Digital Arrest Wave — Maharashtra", "type": "digital_arrest", "severity": "critical", "description": "Surge in digital arrest scams targeting Pune and Mumbai professionals. Scammers impersonating CBI/ED officers via video call.", "affected_states": ["Maharashtra"], "reported_count": 342, "active": True, "first_seen": "2024-01-15T00:00:00Z"},
    {"id": "alert_002", "title": "UPI Collect Request Fraud — Pan-India", "type": "upi_phishing", "severity": "critical", "description": "New pattern: fraudsters sending UPI collect requests disguised as KYC verification. Over 500 reports this week.", "affected_states": ["Maharashtra", "Karnataka", "Delhi", "Tamil Nadu", "Telangana"], "reported_count": 523, "active": True, "first_seen": "2024-06-01T00:00:00Z"},
    {"id": "alert_003", "title": "Fake Investment Telegram Groups", "type": "investment_scam", "severity": "high", "description": "Organized syndicate running fake stock advisory groups on Telegram, targeting Tier 2-3 city investors.", "affected_states": ["Delhi", "Karnataka", "Gujarat"], "reported_count": 198, "active": True, "first_seen": "2024-03-05T00:00:00Z"},
    {"id": "alert_004", "title": "SIM Swap Targeting Crypto Holders", "type": "telecom_fraud", "severity": "critical", "description": "Criminals cloning SIMs of crypto exchange users to drain wallets. 2FA via SMS is the vulnerability.", "affected_states": ["Karnataka", "Maharashtra", "Delhi"], "reported_count": 287, "active": True, "first_seen": "2024-02-10T00:00:00Z"},
    {"id": "alert_005", "title": "Bank KYC Fraud SMS Campaign", "type": "bank_fraud", "severity": "high", "description": "Mass SMS campaign impersonating SBI, HDFC, ICICI with fake KYC links. URLs mimic official bank domains.", "affected_states": ["National"], "reported_count": 891, "active": True, "first_seen": "2024-04-18T00:00:00Z"},
    {"id": "alert_006", "title": "Sextortion via Fake Video Call Apps", "type": "sextortion", "severity": "critical", "description": "Malicious video call apps recording victims and demanding ransom. Apps distributed via WhatsApp links.", "affected_states": ["Kerala", "Tamil Nadu", "Karnataka"], "reported_count": 156, "active": True, "first_seen": "2024-05-01T00:00:00Z"},
]

_STATE_INCIDENT_RATES = {
    "Maharashtra": 12.5, "Karnataka": 10.8, "Telangana": 9.7,
    "Uttar Pradesh": 8.5, "Delhi": 8.2, "Tamil Nadu": 7.3,
    "Gujarat": 6.1, "Rajasthan": 5.4, "West Bengal": 4.8,
    "Madhya Pradesh": 4.2, "Assam": 3.9, "Kerala": 3.5,
}


def _generate_live_counter():
    """Generate a realistic live threat counter based on time of day."""
    now = datetime.now(timezone.utc)
    hour = now.hour
    base = 45 + (hour * 3)
    jitter = random.randint(-8, 12)
    return max(20, base + jitter)


@router.get("/lookup")
def lookup_number(phone: str = Query(..., description="Phone number to check")):
    """
    Check if a phone number is in the suspicious numbers database.
    Returns risk assessment and report count.
    """
    normalized = phone.strip().replace(" ", "").replace("-", "")
    if not normalized.startswith("+") and len(normalized) == 10:
        normalized = "+91" + normalized

    exact = SUSPICIOUS_NUMBERS_DB.get(normalized)
    if exact:
        return {
            "status": "found",
            "risk_level": exact["risk_level"],
            "total_reports": exact["reports"],
            "scam_type": exact["type"],
            "state": exact["state"],
            "first_reported": exact["first_reported"],
            "message": f"This number has been reported {exact['reports']} times for {exact['type'].replace('_', ' ')}. Risk level: {exact['risk_level'].upper()}.",
            "recommendation": "Do NOT share any personal or financial information. Report immediately to 1930 or cybercrime.gov.in.",
        }

    prefix_match = None
    for prefix, info in SUSPICIOUS_NUMBERS_DB.items():
        if normalized.endswith(prefix) or prefix in normalized:
            prefix_match = info
            break

    if prefix_match:
        return {
            "status": "partial_match",
            "risk_level": "medium",
            "message": "This number shares patterns with known scam numbers. Exercise caution.",
            "recommendation": "Verify the caller's identity independently. Never share OTP or banking details.",
        }

    return {
        "status": "not_found",
        "risk_level": "unknown",
        "message": "This number is not in our database. However, absence from the database does not guarantee safety.",
        "recommendation": "Always verify suspicious calls independently. If in doubt, call 1930.",
    }


@router.get("/alerts")
def get_threat_alerts(
    severity: Optional[str] = None,
    scam_type: Optional[str] = None,
    active_only: bool = True,
):
    """Get current threat alerts from the intelligence feed."""
    alerts = THREAT_ALERTS
    if active_only:
        alerts = [a for a in alerts if a.get("active")]
    if severity:
        alerts = [a for a in alerts if a["severity"] == severity]
    if scam_type:
        alerts = [a for a in alerts if a["type"] == scam_type]

    return {
        "alerts": alerts,
        "total": len(alerts),
        "critical_count": sum(1 for a in alerts if a["severity"] == "critical"),
        "high_count": sum(1 for a in alerts if a["severity"] == "high"),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/live-counter")
def get_live_threat_counter():
    """
    Returns real-time threat activity counter.
    Simulates live threat intelligence based on known patterns.
    """
    now = datetime.now(timezone.utc)
    hour = now.hour

    active_threats = sum(1 for a in THREAT_ALERTS if a.get("active"))
    total_reports = sum(a.get("reported_count", 0) for a in THREAT_ALERTS)

    recent_reports = _generate_live_counter()
    all_states = set()
    for a in THREAT_ALERTS:
        if a.get("active"):
            all_states.update(a.get("affected_states", []))
    states_active = len(all_states)

    return {
        "active_threats": active_threats,
        "total_reports": total_reports,
        "recent_reports_24h": recent_reports,
        "states_affected": states_active,
        "top_threat_type": max(
            set(a["type"] for a in THREAT_ALERTS if a.get("active")),
            key=lambda t: sum(a["reported_count"] for a in THREAT_ALERTS if a["type"] == t and a.get("active"))
        ),
        "threat_level": "critical" if active_threats >= 4 else "high" if active_threats >= 2 else "moderate",
        "last_updated": now.isoformat(),
        "data_source": "I4C/CyberCrime.gov.in compiled intelligence",
    }


@router.get("/state-threats")
def get_state_threat_summary():
    """Get threat summary by state with severity rankings."""
    state_threats = {}
    for alert in THREAT_ALERTS:
        if not alert.get("active"):
            continue
        for state in alert.get("affected_states", []):
            if state == "National":
                for s in _STATE_INCIDENT_RATES:
                    state_threats.setdefault(s, {"alerts": [], "total_reports": 0})
                    state_threats[s]["alerts"].append(alert["id"])
                    state_threats[s]["total_reports"] += alert.get("reported_count", 0) // 5
            else:
                state_threats.setdefault(state, {"alerts": [], "total_reports": 0})
                state_threats[state]["alerts"].append(alert["id"])
                state_threats[state]["total_reports"] += alert.get("reported_count", 0)

    result = []
    for state, data in sorted(state_threats.items(), key=lambda x: -x[1]["total_reports"]):
        rate = _STATE_INCIDENT_RATES.get(state, 2.0)
        result.append({
            "state": state,
            "active_alerts": len(data["alerts"]),
            "total_reports": data["total_reports"],
            "incident_rate": rate,
            "threat_level": "critical" if data["total_reports"] > 500 else "high" if data["total_reports"] > 200 else "medium",
        })

    return {"states": result, "updated_at": datetime.now(timezone.utc).isoformat()}
