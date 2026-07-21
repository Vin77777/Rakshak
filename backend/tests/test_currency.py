class TestCurrencyStats:
    def test_currency_stats(self, client, auth_headers):
        r = client.get("/api/v1/currency/stats", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "total_scans" in data
        assert "genuine_count" in data
        assert "counterfeit_count" in data

    def test_currency_reports_list(self, client, auth_headers):
        r = client.get("/api/v1/currency/reports", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "reports" in data
        assert "total" in data
        assert data["page"] == 1


class TestCurrencyGeo:
    def test_currency_geo_data(self, client, auth_headers):
        r = client.get("/api/v1/currency/geo/data", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "markers" in data
        assert "total" in data
