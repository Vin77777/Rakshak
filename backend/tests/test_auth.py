import pytest

TEST_ADMIN_PASSWORD = "test_admin_password_123!"
TEST_USER_PASSWORD = "securepass123"


class TestRegistration:
    def test_register_success(self, client):
        r = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "New Citizen",
                "phone_number": "+919876540001",
                "password": TEST_USER_PASSWORD,
                "state": "Karnataka",
            },
        )
        assert r.status_code == 200
        data = r.json()
        assert "token" in data
        assert data["user"]["full_name"] == "New Citizen"
        assert data["user"]["role"] == "citizen"
        assert data["user"]["state"] == "Karnataka"

    def test_register_duplicate_phone(self, client):
        payload = {
            "full_name": "Dup User",
            "phone_number": "+919876540002",
            "password": TEST_USER_PASSWORD,
        }
        r1 = client.post("/api/v1/auth/register", json=payload)
        assert r1.status_code == 200
        r2 = client.post("/api/v1/auth/register", json=payload)
        assert r2.status_code == 400

    def test_register_short_password(self, client):
        r = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Short Pass",
                "phone_number": "+919876540003",
                "password": "123",
            },
        )
        assert r.status_code == 422

    def test_register_force_citizen_role(self, client):
        r = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Admin Attempt",
                "phone_number": "+919876540004",
                "password": TEST_USER_PASSWORD,
            },
        )
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "citizen"


class TestLogin:
    def test_login_success(self, client, admin_token):
        assert len(admin_token) > 10

    def test_login_wrong_password(self, client):
        r = client.post(
            "/api/v1/auth/login",
            json={"phone_number": "9999999999", "password": "wrongpassword"},
        )
        assert r.status_code == 401

    def test_login_nonexistent_user(self, client):
        r = client.post(
            "/api/v1/auth/login",
            json={"phone_number": "0000000000", "password": "any"},
        )
        assert r.status_code == 401


class TestAuthMe:
    def test_get_me_authenticated(self, client, auth_headers):
        r = client.get("/api/v1/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["user"]["full_name"] == "Test Admin"

    def test_get_me_no_token(self, client):
        r = client.get("/api/v1/auth/me")
        assert r.status_code == 401

    def test_get_me_invalid_token(self, client):
        r = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer invalid.token.here"},
        )
        assert r.status_code == 401


class TestChangePassword:
    def test_change_password_success(self, client, auth_headers):
        r = client.post(
            "/api/v1/auth/change-password",
            headers=auth_headers,
            json={"current_password": TEST_ADMIN_PASSWORD, "new_password": "newadmin456!"},
        )
        assert r.status_code == 200

    def test_change_password_wrong_current(self, client, auth_headers):
        r = client.post(
            "/api/v1/auth/change-password",
            headers=auth_headers,
            json={"current_password": "wrong", "new_password": "newadmin456!"},
        )
        assert r.status_code == 400
