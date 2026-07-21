import pytest


class TestThreatLookup:
    def test_lookup_known_number(self, client):
        r = client.get("/api/v1/threats/lookup", params={"phone": "+919876543210"})
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "found"
        assert data["risk_level"] == "critical"
        assert data["total_reports"] == 342

    def test_lookup_unknown_number(self, client):
        r = client.get("/api/v1/threats/lookup", params={"phone": "+911234567890"})
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "not_found"

    def test_lookup_short_code(self, client):
        r = client.get("/api/v1/threats/lookup", params={"phone": "140"})
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "found"
        assert data["scam_type"] == "telemarketing"


class TestThreatAlerts:
    def test_get_alerts(self, client):
        r = client.get("/api/v1/threats/alerts")
        assert r.status_code == 200
        data = r.json()
        assert "alerts" in data
        assert data["total"] >= 6
        assert data["critical_count"] >= 3

    def test_filter_by_severity(self, client):
        r = client.get("/api/v1/threats/alerts?severity=critical")
        assert r.status_code == 200
        data = r.json()
        for alert in data["alerts"]:
            assert alert["severity"] == "critical"

    def test_filter_by_type(self, client):
        r = client.get("/api/v1/threats/alerts?scam_type=digital_arrest")
        assert r.status_code == 200
        data = r.json()
        for alert in data["alerts"]:
            assert alert["type"] == "digital_arrest"


class TestLiveCounter:
    def test_get_counter(self, client):
        r = client.get("/api/v1/threats/live-counter")
        assert r.status_code == 200
        data = r.json()
        assert "active_threats" in data
        assert "total_reports" in data
        assert "threat_level" in data
        assert data["active_threats"] >= 6


class TestStateThreats:
    def test_get_state_threats(self, client):
        r = client.get("/api/v1/threats/state-threats")
        assert r.status_code == 200
        data = r.json()
        assert "states" in data
        assert len(data["states"]) > 0
        for state in data["states"]:
            assert "state" in state
            assert "total_reports" in state
            assert "threat_level" in state
