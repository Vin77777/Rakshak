import pytest


class TestRefreshToken:
    def test_refresh_success(self, client, admin_token):
        from app.api.auth import create_token
        refresh_data = create_token("test-admin-id", "refresh")
        client.cookies.set("refresh_token", refresh_data["token"])
        r = client.post("/api/v1/auth/refresh")
        assert r.status_code == 200
        data = r.json()
        assert "token" in data
        assert data["token_type"] == "bearer"

    def test_refresh_with_invalid_token(self, client):
        client.cookies.set("refresh_token", "invalid.token.here")
        r = client.post("/api/v1/auth/refresh")
        assert r.status_code == 401

    def test_refresh_with_access_token(self, client):
        from app.api.auth import create_token
        access = create_token("test-user-id", "access")["token"]
        client.cookies.set("refresh_token", access)
        r = client.post("/api/v1/auth/refresh")
        assert r.status_code == 401


class TestLogout:
    def test_logout_revokes_token(self, client):
        from app.api.auth import create_token
        token_data = create_token("test-user-id", "access")
        token_str = token_data["token"]

        r = client.post(
            "/api/v1/auth/logout",
            json={"token": token_str},
        )
        assert r.status_code == 200
        assert r.json()["message"] == "Token revoked successfully"

        r2 = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token_str}"},
        )
        assert r2.status_code == 401

    def test_logout_already_revoked(self, client):
        from app.api.auth import create_token
        token_data = create_token("test-user-id", "access")
        token_str = token_data["token"]

        r1 = client.post("/api/v1/auth/logout", json={"token": token_str})
        assert r1.status_code == 200

        r2 = client.post("/api/v1/auth/logout", json={"token": token_str})
        assert r2.status_code == 200

    def test_logout_invalid_token(self, client):
        r = client.post(
            "/api/v1/auth/logout",
            json={"token": "invalid.token.here"},
        )
        assert r.status_code == 200
