class TestDashboardStats:
    def test_stats_authenticated(self, client, auth_headers):
        r = client.get("/api/v1/dashboard/stats", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "total_incidents" in data
        assert "incidents_today" in data
        assert "total_complaints" in data
        assert "severity_distribution" in data
        assert "state_wise_breakdown" in data
        assert "recent_incidents" in data

    def test_stats_unauthenticated(self, client):
        r = client.get("/api/v1/dashboard/stats")
        assert r.status_code == 401


class TestDashboardTrends:
    def test_trends_authenticated(self, client, auth_headers):
        r = client.get("/api/v1/dashboard/trends", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "daily_trends" in data
        assert len(data["daily_trends"]) == 31
        assert data["period"] == "last_30_days"

    def test_trends_unauthenticated(self, client):
        r = client.get("/api/v1/dashboard/trends")
        assert r.status_code == 401


class TestDashboardHotspot:
    def test_hotspot_map(self, client, auth_headers):
        r = client.get("/api/v1/dashboard/hotspot-map", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "markers" in data
        assert "total" in data
