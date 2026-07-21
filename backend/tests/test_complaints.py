import uuid


class TestComplaintCRUD:
    def test_create_complaint(self, client):
        r = client.post(
            "/api/v1/complaints/",
            json={
                "complainant_name": "Test Complainant",
                "complainant_phone": "+919876540100",
                "category": "online_fraud",
                "summary": "Test complaint summary",
                "detailed_description": "Full detailed description of the complaint for testing purposes",
                "state": "Delhi",
            },
        )
        assert r.status_code == 201
        data = r.json()
        assert data["complainant_name"] == "Test Complainant"
        assert data["category"] == "online_fraud"

    def test_list_complaints(self, client, auth_headers):
        r = client.get("/api/v1/complaints/", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "complaints" in data
        assert "total" in data
        assert data["page"] == 1

    def test_list_complaints_unauthenticated(self, client):
        r = client.get("/api/v1/complaints/")
        assert r.status_code in (401, 403, 422)

    def test_get_complaint_not_found(self, client, auth_headers):
        r = client.get(f"/api/v1/complaints/{uuid.uuid4()}", headers=auth_headers)
        assert r.status_code == 404


class TestComplaintStats:
    def test_complaint_stats(self, client):
        r = client.get("/api/v1/complaints/stats/summary")
        assert r.status_code == 200
        data = r.json()
        assert "total" in data
        assert "by_status" in data
        assert "by_category" in data
