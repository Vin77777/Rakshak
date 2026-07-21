import uuid
from datetime import datetime, timezone
from app.models.network_link import NetworkLink


class TestGraphData:
    def test_graph_data(self, client, db_session):
        link = NetworkLink(
            id=str(uuid.uuid4()),
            link_type="called",
            source_identifier="+919999999001",
            source_type="phone",
            target_identifier="+919999999002",
            target_type="phone",
            weight=0.9,
            frequency="10",
            cluster_id="test_cluster",
            first_seen=datetime.now(timezone.utc),
            last_seen=datetime.now(timezone.utc),
            metadata_json={},
            evidence_json={},
        )
        db_session.add(link)
        db_session.commit()

        r = client.get("/api/v1/networks/graph-data")
        assert r.status_code == 200
        data = r.json()
        assert "nodes" in data
        assert "edges" in data
        assert "clusters" in data
        assert len(data["nodes"]) >= 2
        assert len(data["edges"]) >= 1
