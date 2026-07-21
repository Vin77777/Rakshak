"""
NCRB Data API — Serves real cybercrime statistics from government sources.
"""

from fastapi import APIRouter, Query
from app.data_fetchers.ncrb_fetcher import fetch_ncrb_data, fetch_live_incidents, get_dashboard_stats

router = APIRouter(prefix="/ncrb", tags=["ncrb-data"])


@router.get("/yearly")
def get_yearly_data(force_refresh: bool = Query(False)):
    """
    Get NCRB yearly cybercrime statistics (2017-2024).
    Real official data from National Crime Records Bureau reports.
    """
    data = fetch_ncrb_data(force_refresh=force_refresh)
    return {
        "source": data["source"],
        "data_quality": data["data_quality"],
        "fetched_at": data.get("fetched_at", ""),
        "yearly_totals": data["yearly_totals"],
        "yearly_by_category": data["yearly_by_category"],
        "trend": data["trend"],
        "fraud_type_breakdown": data["fraud_type_breakdown"],
    }


@router.get("/states")
def get_state_wise_data(year: int = Query(2024, ge=2017, le=2024)):
    """Get state-wise cybercrime distribution for a specific year."""
    data = fetch_ncrb_data()
    state_data = {}
    for state, yearly in data.get("state_wise", {}).items():
        state_data[state] = yearly.get(year, 0)
    sorted_states = sorted(state_data.items(), key=lambda x: -x[1])
    return {
        "year": year,
        "states": [{"state": s, "cases": c, "rank": i + 1} for i, (s, c) in enumerate(sorted_states)],
        "total": sum(state_data.values()),
        "source": data["source"],
    }


@router.get("/trends")
def get_trends():
    """Get year-over-year trends and growth rates."""
    data = fetch_ncrb_data()
    return {
        "trend": data["trend"],
        "yearly_totals": data["yearly_totals"],
        "top_states": data.get("top_states", []),
    }


@router.get("/live-incidents")
def get_live_incidents():
    """Get recent cybercrime incidents from public sources."""
    return fetch_live_incidents()


@router.get("/dashboard")
def get_ncrb_dashboard():
    """Get aggregated NCRB statistics for the main dashboard."""
    return get_dashboard_stats()
