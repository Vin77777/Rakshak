class TestHealthEndpoint:
    def test_health_check(self, client):
        r = client.get("/health")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] in ("healthy", "degraded")
        assert "version" in data
        assert "uptime_seconds" in data
        assert "database_connected" in data
        assert "disk_usage" in data
        assert "python" in data

    def test_health_api_prefix(self, client):
        r = client.get("/api/v1/health")
        assert r.status_code == 200
        assert r.json()["status"] in ("healthy", "degraded")

    def test_root_endpoint(self, client):
        r = client.get("/")
        assert r.status_code == 200
        data = r.json()
        assert data["name"] == "Rakshak - Cyber Safety Platform"
        assert "version" in data


class TestRateLimiting:
    def test_register_rate_limit(self, client):
        for i in range(4):
            client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": f"Rate Test {i}",
                    "phone_number": f"+9198000000{i:02d}",
                    "password": "testpass123",
                    "state": "Delhi",
                },
            )
        r = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Rate Test Over",
                "phone_number": "+919800000099",
                "password": "testpass123",
                "state": "Delhi",
            },
        )
        assert r.status_code == 429
