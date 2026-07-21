import pytest


class TestLiveFeedIncidents:
    def test_get_incidents(self, client):
        r = client.get("/api/v1/live-feed/incidents?count=20&force_refresh=true")
        assert r.status_code == 200
        data = r.json()
        assert "incidents" in data
        assert data["total"] >= 10
        assert "stats" in data

    def test_filter_by_type(self, client):
        r = client.get("/api/v1/live-feed/incidents?count=50&incident_type=upi_phishing")
        assert r.status_code == 200
        data = r.json()
        for inc in data["incidents"]:
            assert inc["incident_type"] == "upi_phishing"

    def test_filter_by_severity(self, client):
        r = client.get("/api/v1/live-feed/incidents?count=50&severity=critical")
        assert r.status_code == 200
        data = r.json()
        for inc in data["incidents"]:
            assert inc["severity"] == "critical"

    def test_filter_by_state(self, client):
        r = client.get("/api/v1/live-feed/incidents?count=100&state=Maharashtra")
        assert r.status_code == 200
        data = r.json()
        for inc in data["incidents"]:
            assert inc["state"] == "Maharashtra"

    def test_incident_fields(self, client):
        r = client.get("/api/v1/live-feed/incidents?count=10")
        assert r.status_code == 200
        inc = r.json()["incidents"][0]
        assert "title" in inc
        assert "latitude" in inc
        assert "longitude" in inc
        assert "state" in inc
        assert "incident_type" in inc
        assert "severity" in inc
        assert "created_at" in inc


class TestGeoMarkers:
    def test_get_markers(self, client):
        r = client.get("/api/v1/live-feed/geo/markers?count=20&force_refresh=true")
        assert r.status_code == 200
        data = r.json()
        assert "markers" in data
        assert data["total"] >= 10

    def test_bounding_box_filter(self, client):
        r = client.get(
            "/api/v1/live-feed/geo/markers?count=100"
            "&min_lat=20&max_lat=30&min_lng=70&max_lng=80"
        )
        assert r.status_code == 200
        data = r.json()
        for m in data["markers"]:
            assert 20 <= m["latitude"] <= 30
            assert 70 <= m["longitude"] <= 80


class TestLiveFeedDashboard:
    def test_dashboard(self, client):
        r = client.get("/api/v1/live-feed/dashboard")
        assert r.status_code == 200
        data = r.json()
        assert "total_incidents" in data
        assert "incidents_24h" in data
        assert "by_type" in data
        assert "by_state" in data
        assert data["total_incidents"] > 0
