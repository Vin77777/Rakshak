class TestScamDetect:
    def test_scam_detect(self, client, auth_headers):
        r = client.post(
            "/api/v1/analysis/scam-detect",
            headers=auth_headers,
            json={"text": "Send Rs 5000 to this UPI to win lottery prize"},
        )
        assert r.status_code == 200

    def test_scam_detect_safe_text(self, client, auth_headers):
        r = client.post(
            "/api/v1/analysis/scam-detect",
            headers=auth_headers,
            json={"text": "Hello, how are you today?"},
        )
        assert r.status_code == 200


class TestAgents:
    def test_agent_status(self, client, auth_headers):
        r = client.get("/api/v1/agents/status", headers=auth_headers)
        assert r.status_code == 200
