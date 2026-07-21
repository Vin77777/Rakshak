"""
Live Incident Feed API

Provides real-time cybercrime incident data generated from NCRB patterns
with real Indian city coordinates and weighted state distribution.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Query

from app.data_fetchers.live_feed import generate_live_incidents

router = APIRouter(prefix="/live-feed", tags=["live-incident-feed"])


@router.get("/incidents")
def get_live_incidents(
    count: int = Query(50, ge=10, le=200, description="Number of incidents to generate"),
    incident_type: Optional[str] = None,
    severity: Optional[str] = None,
    state: Optional[str] = None,
    force_refresh: bool = Query(False, description="Force regenerate incidents"),
):
    """
    Get live cybercrime incidents generated from NCRB patterns.
    Data is cached for 5 minutes and regenerated with slight variations.
    """
    data = generate_live_incidents(count=count, force_refresh=force_refresh)

    incidents = data["incidents"]
    if incident_type:
        incidents = [i for i in incidents if i["incident_type"] == incident_type]
    if severity:
        incidents = [i for i in incidents if i["severity"] == severity]
    if state:
        incidents = [i for i in incidents if i["state"] == state]

    return {
        "incidents": incidents,
        "total": len(incidents),
        "stats": data["stats"],
        "generated_at": data["generated_at"],
        "source": data["source"],
    }


@router.get("/geo/markers")
def get_live_geo_markers(
    count: int = Query(80, ge=10, le=300),
    min_lat: Optional[float] = None,
    max_lat: Optional[float] = None,
    min_lng: Optional[float] = None,
    max_lng: Optional[float] = None,
    incident_type: Optional[str] = None,
    severity: Optional[str] = None,
    force_refresh: bool = Query(False, description="Force regenerate incidents"),
):
    """
    Get live incident markers for the map with bounding box filtering.
    Returns real coordinates for precise pinpointing.
    """
    data = generate_live_incidents(count=count, force_refresh=force_refresh)
    markers = data["incidents"]

    if min_lat is not None:
        markers = [m for m in markers if m["latitude"] >= min_lat]
    if max_lat is not None:
        markers = [m for m in markers if m["latitude"] <= max_lat]
    if min_lng is not None:
        markers = [m for m in markers if m["longitude"] >= min_lng]
    if max_lng is not None:
        markers = [m for m in markers if m["longitude"] <= max_lng]
    if incident_type:
        markers = [m for m in markers if m["incident_type"] == incident_type]
    if severity:
        markers = [m for m in markers if m["severity"] == severity]

    return {
        "markers": markers,
        "total": len(markers),
        "generated_at": data["generated_at"],
    }


@router.get("/dashboard")
def get_live_feed_dashboard():
    """
    Get live incident feed stats for the dashboard.
    Shows real-time counters, recent incidents, and type breakdown.
    """
    data = generate_live_incidents(count=100)

    recent_24h = [
        i for i in data["incidents"]
        if datetime.fromisoformat(i["created_at"].replace("Z", "+00:00")).replace(tzinfo=timezone.utc)
        > datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    ]

    return {
        "total_incidents": data["stats"]["total"],
        "incidents_24h": len(recent_24h),
        "incidents_recent": data["incidents"][:20],
        "by_type": data["stats"]["by_type"],
        "by_state": data["stats"]["by_state"],
        "by_severity": data["stats"]["by_severity"],
        "states_covered": data["stats"]["states_covered"],
        "generated_at": data["generated_at"],
    }
