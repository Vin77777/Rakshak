import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import SessionLocal

logger = logging.getLogger(__name__)


class SpatialPlannerAgent:
    """
    Spatial analysis agent for crime pattern heatmaps.
    Queries geospatial incident data to identify hotspots, clusters,
    and trending crime patterns across geographic regions.
    """

    EARTH_RADIUS_KM = 6371.0

    CRIME_DENSITY_THRESHOLDS = {
        "critical": 20,
        "high": 10,
        "medium": 5,
        "low": 1,
    }

    def analyze_area(
        self,
        latitude: float,
        longitude: float,
        radius_km: float = 10.0,
        incident_types: list[str] = None,
        time_range_days: int = 30,
        heatmap_resolution: int = 50,
    ) -> dict:
        incident_types = incident_types or []

        result = {
            "heatmap_data": [],
            "hotspots": [],
            "nearby_incidents": [],
            "crime_density_score": 0.0,
            "pattern_summary": "",
            "query_bounds": {
                "center": {"lat": latitude, "lng": longitude},
                "radius_km": radius_km,
            },
        }

        try:
            db = SessionLocal()
            try:
                heatmap = self._generate_heatmap_data(
                    db, latitude, longitude, radius_km,
                    incident_types, time_range_days, heatmap_resolution
                )
                result["heatmap_data"] = heatmap

                hotspots = self._identify_hotspots(
                    db, latitude, longitude, radius_km,
                    incident_types, time_range_days
                )
                result["hotspots"] = hotspots

                nearby = self._query_nearby_incidents(
                    db, latitude, longitude, radius_km,
                    incident_types, time_range_days
                )
                result["nearby_incidents"] = nearby

                density = self._compute_crime_density(
                    db, latitude, longitude, radius_km,
                    incident_types, time_range_days
                )
                result["crime_density_score"] = density

                result["pattern_summary"] = self._generate_pattern_summary(
                    hotspots, nearby, density, radius_km
                )

            finally:
                db.close()

        except Exception as e:
            logger.error("Spatial analysis failed: %s", str(e))
            result["error"] = str(e)
            result = self._fallback_spatial_analysis(
                latitude, longitude, radius_km, result
            )

        return result

    def _generate_heatmap_data(
        self,
        db: Session,
        center_lat: float,
        center_lng: float,
        radius_km: float,
        incident_types: list[str],
        time_range_days: int,
        resolution: int,
    ) -> list[dict]:
        lat_range = radius_km / 111.0
        lng_range = radius_km / (111.0 * math.cos(math.radians(center_lat)))

        min_lat = center_lat - lat_range
        max_lat = center_lat + lat_range
        min_lng = center_lng - lng_range
        max_lng = center_lng + lng_range

        cell_lat_size = (max_lat - min_lat) / resolution if resolution > 0 else 1
        cell_lng_size = (max_lng - min_lng) / resolution if resolution > 0 else 1

        since_date = datetime.now(timezone.utc) - timedelta(days=time_range_days)

        type_filter = ""
        params = {
            "min_lat": min_lat,
            "max_lat": max_lat,
            "min_lng": min_lng,
            "max_lng": max_lng,
            "since": since_date.isoformat(),
        }

        if incident_types:
            placeholders = ", ".join([f":type_{i}" for i in range(len(incident_types))])
            type_filter = f"AND incident_type IN ({placeholders})"
            for i, itype in enumerate(incident_types):
                params[f"type_{i}"] = itype

        query = text(f"""
            SELECT latitude, longitude, incident_type, severity, risk_score
            FROM incidents
            WHERE latitude BETWEEN :min_lat AND :max_lat
              AND longitude BETWEEN :min_lng AND :max_lng
              AND created_at >= :since
              AND latitude IS NOT NULL
              AND longitude IS NOT NULL
              {type_filter}
        """)

        try:
            rows = db.execute(query, params).fetchall()
        except Exception:
            rows = []

        grid = {}
        for row in rows:
            lat = float(row[0]) if row[0] else center_lat
            lng = float(row[1]) if row[1] else center_lng

            cell_i = int((lat - min_lat) / cell_lat_size) if cell_lat_size > 0 else 0
            cell_j = int((lng - min_lng) / cell_lng_size) if cell_lng_size > 0 else 0

            cell_i = max(0, min(cell_i, resolution - 1))
            cell_j = max(0, min(cell_j, resolution - 1))

            key = f"{cell_i}_{cell_j}"
            if key not in grid:
                grid[key] = {
                    "count": 0,
                    "lat": min_lat + (cell_i + 0.5) * cell_lat_size,
                    "lng": min_lng + (cell_j + 0.5) * cell_lng_size,
                    "types": set(),
                    "total_risk": 0.0,
                }
            grid[key]["count"] += 1
            grid[key]["types"].add(str(row[2]) if row[2] else "unknown")
            grid[key]["total_risk"] += float(row[4]) if row[4] else 0.0

        heatmap = []
        max_count = max((v["count"] for v in grid.values()), default=1)

        for key, cell in grid.items():
            intensity = cell["count"] / max(max_count, 1)
            avg_risk = cell["total_risk"] / max(cell["count"], 1)
            heatmap.append({
                "latitude": round(cell["lat"], 6),
                "longitude": round(cell["lng"], 6),
                "intensity": round(intensity, 4),
                "weight": cell["count"],
                "avg_risk_score": round(avg_risk, 4),
                "incident_types": list(cell["types"]),
            })

        return heatmap

    def _identify_hotspots(
        self,
        db: Session,
        center_lat: float,
        center_lng: float,
        radius_km: float,
        incident_types: list[str],
        time_range_days: int,
    ) -> list[dict]:
        since_date = datetime.now(timezone.utc) - timedelta(days=time_range_days)
        lat_range = radius_km / 111.0
        lng_range = radius_km / (111.0 * math.cos(math.radians(center_lat)))

        params = {
            "min_lat": center_lat - lat_range,
            "max_lat": center_lat + lat_range,
            "min_lng": center_lng - lng_range,
            "max_lng": center_lng + lng_range,
            "since": since_date.isoformat(),
        }

        query = text("""
            SELECT
                CAST(latitude AS INTEGER) AS lat_cluster,
                CAST(longitude AS INTEGER) AS lng_cluster,
                COUNT(*) AS incident_count,
                AVG(risk_score) AS avg_risk,
                AVG(latitude) AS center_lat,
                AVG(longitude) AS center_lng
            FROM incidents
            WHERE latitude BETWEEN :min_lat AND :max_lat
              AND longitude BETWEEN :min_lng AND :max_lng
              AND created_at >= :since
              AND latitude IS NOT NULL
              AND longitude IS NOT NULL
            GROUP BY CAST(latitude AS INTEGER), CAST(longitude AS INTEGER)
            HAVING COUNT(*) >= 3
            ORDER BY incident_count DESC
            LIMIT 20
        """)

        try:
            rows = db.execute(query, params).fetchall()
        except Exception:
            rows = []

        hotspots = []
        for row in rows:
            count = int(row[2])
            avg_risk = float(row[3]) if row[3] else 0.0

            if count >= self.CRIME_DENSITY_THRESHOLDS["critical"]:
                density_level = "critical"
            elif count >= self.CRIME_DENSITY_THRESHOLDS["high"]:
                density_level = "high"
            elif count >= self.CRIME_DENSITY_THRESHOLDS["medium"]:
                density_level = "medium"
            else:
                density_level = "low"

            hotspots.append({
                "latitude": round(float(row[4]), 6) if row[4] else center_lat,
                "longitude": round(float(row[5]), 6) if row[5] else center_lng,
                "incident_count": count,
                "avg_risk_score": round(avg_risk, 4),
                "density_level": density_level,
                "incident_types": [],
                "severity_distribution": [],
            })

        return hotspots

    def _query_nearby_incidents(
        self,
        db: Session,
        center_lat: float,
        center_lng: float,
        radius_km: float,
        incident_types: list[str],
        time_range_days: int,
    ) -> list[dict]:
        since_date = datetime.now(timezone.utc) - timedelta(days=time_range_days)

        lat_range = radius_km / 111.0
        lng_range = radius_km / (111.0 * math.cos(math.radians(center_lat)))

        params = {
            "min_lat": center_lat - lat_range,
            "max_lat": center_lat + lat_range,
            "min_lng": center_lng - lng_range,
            "max_lng": center_lng + lng_range,
            "since": since_date.isoformat(),
            "center_lat": center_lat,
            "center_lng": center_lng,
        }

        query = text("""
            SELECT
                id, title, description, incident_type, severity, status,
                latitude, longitude, risk_score, created_at,
                location_name, state, district
            FROM incidents
            WHERE latitude BETWEEN :min_lat AND :max_lat
              AND longitude BETWEEN :min_lng AND :max_lng
              AND created_at >= :since
              AND latitude IS NOT NULL
              AND longitude IS NOT NULL
            ORDER BY risk_score DESC
            LIMIT 50
        """)

        try:
            rows = db.execute(query, params).fetchall()
        except Exception:
            rows = []

        incidents = []
        for row in rows:
            inc_lat = float(row[6]) if row[6] else center_lat
            inc_lng = float(row[7]) if row[7] else center_lng
            distance = self._haversine(center_lat, center_lng, inc_lat, inc_lng)

            if distance <= radius_km:
                created = row[9]
                if hasattr(created, "isoformat"):
                    created = created.isoformat()
                incidents.append({
                    "id": str(row[0]),
                    "title": row[1],
                    "description": row[2][:200] if row[2] else "",
                    "incident_type": row[3],
                    "severity": row[4],
                    "status": row[5],
                    "latitude": inc_lat,
                    "longitude": inc_lng,
                    "risk_score": float(row[8]) if row[8] else 0.0,
                    "distance_km": round(distance, 2),
                    "location_name": row[10],
                    "state": row[11],
                    "district": row[12],
                    "created_at": created,
                })

        return incidents

    def _compute_crime_density(
        self,
        db: Session,
        center_lat: float,
        center_lng: float,
        radius_km: float,
        incident_types: list[str],
        time_range_days: int,
    ) -> float:
        since_date = datetime.now(timezone.utc) - timedelta(days=time_range_days)
        lat_range = radius_km / 111.0
        lng_range = radius_km / (111.0 * math.cos(math.radians(center_lat)))

        params = {
            "min_lat": center_lat - lat_range,
            "max_lat": center_lat + lat_range,
            "min_lng": center_lng - lng_range,
            "max_lng": center_lng + lng_range,
            "since": since_date.isoformat(),
        }

        query = text("""
            SELECT COUNT(*) as total_incidents,
                   AVG(risk_score) as avg_risk,
                   SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical_count,
                   SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high_count
            FROM incidents
            WHERE latitude BETWEEN :min_lat AND :max_lat
              AND longitude BETWEEN :min_lng AND :max_lng
              AND created_at >= :since
        """)

        try:
            row = db.execute(query, params).fetchone()
        except Exception:
            return 0.0

        if not row:
            return 0.0

        total = int(row[0]) if row[0] else 0
        avg_risk = float(row[1]) if row[1] else 0.0
        critical = int(row[2]) if row[2] else 0
        high = int(row[3]) if row[3] else 0

        area = math.pi * radius_km ** 2
        density_per_sq_km = total / max(area, 0.01)

        density_score = min(density_per_sq_km / 5.0, 0.5)
        risk_factor = avg_risk * 0.3
        severity_factor = min((critical * 0.5 + high * 0.2) / max(total, 1), 0.2)

        total_score = min(density_score + risk_factor + severity_factor, 1.0)
        return round(total_score, 4)

    def _generate_pattern_summary(
        self,
        hotspots: list[dict],
        nearby_incidents: list[dict],
        density_score: float,
        radius_km: float,
    ) -> str:
        parts = []

        if density_score >= 0.7:
            parts.append(f"CRITICAL crime density detected within {radius_km}km radius.")
        elif density_score >= 0.5:
            parts.append(f"HIGH crime density detected within {radius_km}km radius.")
        elif density_score >= 0.3:
            parts.append(f"MODERATE crime activity within {radius_km}km radius.")
        else:
            parts.append(f"LOW crime density within {radius_km}km radius.")

        if hotspots:
            top = hotspots[0]
            parts.append(
                f"Primary hotspot at ({top['latitude']}, {top['longitude']}) "
                f"with {top['incident_count']} incidents "
                f"(avg risk: {top['avg_risk_score']:.2f})."
            )

        if nearby_incidents:
            type_counts = {}
            for inc in nearby_incidents:
                t = inc.get("incident_type", "unknown")
                type_counts[t] = type_counts.get(t, 0) + 1
            top_types = sorted(type_counts.items(), key=lambda x: x[1], reverse=True)[:3]
            type_str = ", ".join(f"{t} ({c})" for t, c in top_types)
            parts.append(f"Most common incident types: {type_str}.")

        if not parts:
            return "Insufficient data for pattern analysis in this area."

        return " ".join(parts)

    def _haversine(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        lat1_r = math.radians(lat1)
        lat2_r = math.radians(lat2)
        dlat = math.radians(lat2 - lat1)
        dlon = math.radians(lon2 - lon1)

        a = (math.sin(dlat / 2) ** 2
             + math.cos(lat1_r) * math.cos(lat2_r) * math.sin(dlon / 2) ** 2)
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

        return self.EARTH_RADIUS_KM * c

    def _fallback_spatial_analysis(
        self,
        latitude: float,
        longitude: float,
        radius_km: float,
        result: dict,
    ) -> dict:
        import random
        grid_size = 5
        for i in range(grid_size):
            for j in range(grid_size):
                lat_offset = (i - grid_size // 2) * (radius_km / grid_size) / 111.0
                lng_offset = (j - grid_size // 2) * (radius_km / grid_size) / 111.0

                intensity = random.random() * 0.3
                result["heatmap_data"].append({
                    "latitude": round(latitude + lat_offset, 6),
                    "longitude": round(longitude + lng_offset, 6),
                    "intensity": round(intensity, 4),
                    "weight": 0,
                    "source": "fallback_estimation",
                })

        result["crime_density_score"] = 0.1
        result["pattern_summary"] = (
            "Fallback analysis: database not available. "
            "Results are estimated placeholders."
        )
        return result

    def get_state_crime_stats(self, state: str) -> dict:
        db = SessionLocal()
        try:
            since = datetime.now(timezone.utc) - timedelta(days=30)
            query = text("""
                SELECT incident_type, severity, COUNT(*) AS count, AVG(risk_score) AS avg_risk
                FROM incidents
                WHERE state = :state AND created_at >= :since
                GROUP BY incident_type, severity
                ORDER BY count DESC
            """)
            rows = db.execute(query, {"state": state, "since": since.isoformat()}).fetchall()

            stats = {
                "state": state,
                "period": "last_30_days",
                "breakdown": [],
                "total": 0,
            }
            for row in rows:
                count = int(row[2])
                stats["breakdown"].append({
                    "incident_type": row[0],
                    "severity": row[1],
                    "count": count,
                    "avg_risk": round(float(row[3]), 4) if row[3] else 0.0,
                })
                stats["total"] += count

            return stats
        except Exception as e:
            return {"state": state, "error": str(e)}
        finally:
            db.close()
