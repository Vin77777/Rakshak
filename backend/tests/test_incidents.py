import uuid


class TestIncidentCRUD:
    def test_list_incidents(self, client, auth_headers, sample_incident):
        r = client.get("/api/v1/incidents/", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "incidents" in data
        assert "total" in data
        assert data["total"] >= 1
        assert data["page"] == 1

    def test_create_incident(self, client, auth_headers):
        r = client.post(
            "/api/v1/incidents/",
            headers=auth_headers,
            json={
                "title": "API Created Incident",
                "description": "Created via test API",
                "incident_type": "upi_phishing",
                "severity": "high",
                "latitude": 19.076,
                "longitude": 72.8777,
                "location_name": "Mumbai",
                "state": "Maharashtra",
            },
        )
        assert r.status_code == 201
        data = r.json()
        assert data["title"] == "API Created Incident"
        assert data["incident_type"] == "upi_phishing"

    def test_get_incident_detail(self, client, auth_headers, sample_incident):
        r = client.get(f"/api/v1/incidents/{sample_incident}")
        assert r.status_code == 200
        assert r.json()["title"] == "Test incident for API testing"

    def test_get_incident_not_found(self, client, auth_headers):
        r = client.get(f"/api/v1/incidents/{uuid.uuid4()}")
        assert r.status_code == 404

    def test_update_incident(self, client, auth_headers, sample_incident):
        r = client.patch(
            f"/api/v1/incidents/{sample_incident}",
            headers=auth_headers,
            json={"status": "under_investigation"},
        )
        assert r.status_code == 200
        assert r.json()["status"] == "under_investigation"

    def test_pagination(self, client, auth_headers, sample_incident):
        r = client.get("/api/v1/incidents/?page=1&page_size=5", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert data["page"] == 1
        assert data["page_size"] == 5


class TestIncidentFilters:
    def test_filter_by_severity(self, client, auth_headers, sample_incident):
        r = client.get(
            "/api/v1/incidents/?severity=high", headers=auth_headers
        )
        assert r.status_code == 200

    def test_filter_by_state(self, client, auth_headers, sample_incident):
        r = client.get("/api/v1/incidents/?state=Delhi", headers=auth_headers)
        assert r.status_code == 200

    def test_search(self, client, auth_headers, sample_incident):
        r = client.get(
            "/api/v1/incidents/?search=Test+incident", headers=auth_headers
        )
        assert r.status_code == 200


class TestIncidentStats:
    def test_by_type(self, client, auth_headers):
        r = client.get("/api/v1/incidents/stats/by-type")
        assert r.status_code == 200
        assert isinstance(r.json(), dict)

    def test_by_state(self, client, auth_headers):
        r = client.get("/api/v1/incidents/stats/by-state")
        assert r.status_code == 200

    def test_by_severity(self, client, auth_headers):
        r = client.get("/api/v1/incidents/stats/by-severity")
        assert r.status_code == 200


class TestIncidentGeo:
    def test_cluster_data(self, client, auth_headers):
        r = client.get("/api/v1/incidents/geo/cluster-data")
        assert r.status_code == 200
        data = r.json()
        assert "markers" in data
        assert "total" in data
