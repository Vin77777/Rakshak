import pytest


class TestNCRBYearly:
    def test_get_yearly(self, client):
        r = client.get("/api/v1/ncrb/yearly")
        assert r.status_code == 200
        data = r.json()
        assert "yearly_totals" in data
        totals = data["yearly_totals"]
        assert "2017" in totals or 2017 in totals
        assert "2024" in totals or 2024 in totals
        val_2024 = totals.get("2024", totals.get(2024, 0))
        assert val_2024 == 85320

    def test_yearly_trends(self, client):
        r = client.get("/api/v1/ncrb/yearly")
        assert r.status_code == 200
        data = r.json()
        assert "trend" in data
        assert "fraud_type_breakdown" in data


class TestNCRBStates:
    def test_get_states(self, client):
        r = client.get("/api/v1/ncrb/states?year=2024")
        assert r.status_code == 200
        data = r.json()
        assert data["year"] == 2024
        assert len(data["states"]) > 0

    def test_state_ordering(self, client):
        r = client.get("/api/v1/ncrb/states?year=2024")
        data = r.json()
        states = data["states"]
        for i in range(len(states) - 1):
            assert states[i]["cases"] >= states[i + 1]["cases"]
            assert states[i]["rank"] == i + 1


class TestNCRBTrends:
    def test_get_trends(self, client):
        r = client.get("/api/v1/ncrb/trends")
        assert r.status_code == 200
        data = r.json()
        assert "trend" in data
        assert "yearly_totals" in data
        assert "top_states" in data


class TestNCRBLiveIncidents:
    def test_get_live(self, client):
        r = client.get("/api/v1/ncrb/live-incidents")
        assert r.status_code == 200
        data = r.json()
        assert "incidents" in data
        assert len(data["incidents"]) > 0
        assert "alerts" in data


class TestNCRBDashboard:
    def test_get_dashboard(self, client):
        r = client.get("/api/v1/ncrb/dashboard")
        assert r.status_code == 200
        data = r.json()
        assert "total_cases_latest" in data
        assert "yoy_change" in data
        assert data["data_quality"] == "verified_ncrib_official"
