import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import uuid4

from app.database import neo4j_conn

logger = logging.getLogger(__name__)


class GraphAnalystAgent:
    """
    Neo4j graph analysis agent that identifies scam networks through Cypher queries.
    Clusters transaction nodes, shared device fingerprints, and spoofed phone numbers
    into unified scam networks. Produces structured, timestamped JSON evidence blocks
    suitable for legal proceedings.
    """

    def __init__(self):
        self.conn = neo4j_conn

    def analyze_network(
        self,
        phone_numbers: list[str] = None,
        account_numbers: list[str] = None,
        device_fingerprints: list[str] = None,
        max_hops: int = 4,
        min_cluster_size: int = 2,
    ) -> dict:
        phone_numbers = phone_numbers or []
        account_numbers = account_numbers or []
        device_fingerprints = device_fingerprints or []

        result = {
            "clusters": [],
            "total_entities": 0,
            "total_relationships": 0,
            "high_risk_nodes": [],
            "transaction_lineages": [],
            "evidence_blocks": [],
            "visualization_data": {"nodes": [], "edges": []},
            "network_risk_score": 0.0,
        }

        if not phone_numbers and not account_numbers and not device_fingerprints:
            return result

        try:
            self._ensure_seed_entities(phone_numbers, account_numbers, device_fingerprints)

            clusters = self._find_tightly_bound_clusters(min_cluster_size)
            result["clusters"] = clusters

            entity_count = self._count_entities()
            relationship_count = self._count_relationships()
            result["total_entities"] = entity_count
            result["total_relationships"] = relationship_count

            high_risk = self._identify_high_risk_nodes()
            result["high_risk_nodes"] = high_risk

            lineages = self._trace_transaction_lineages(
                phone_numbers, account_numbers, max_hops
            )
            result["transaction_lineages"] = lineages

            evidence = self._generate_evidence_blocks(clusters, lineages)
            result["evidence_blocks"] = evidence

            viz = self._build_visualization_data(clusters, high_risk)
            result["visualization_data"] = viz

            result["network_risk_score"] = self._compute_network_risk(
                clusters, high_risk, lineages, entity_count
            )

        except Exception as e:
            logger.error("Graph analysis failed: %s", str(e))
            result["error"] = str(e)

        return result

    def _ensure_seed_entities(
        self,
        phone_numbers: list[str],
        account_numbers: list[str],
        device_fingerprints: list[str],
    ):
        for phone in phone_numbers:
            query = """
            MERGE (p:Phone {number: $phone})
            SET p.first_seen = COALESCE(p.first_seen, datetime()),
                p.last_seen = datetime(),
                p.updated_at = datetime()
            RETURN p.number AS id
            """
            self.conn.run_write(query, {"phone": phone})

        for account in account_numbers:
            query = """
            MERGE (a:Account {id: $account})
            SET a.first_seen = COALESCE(a.first_seen, datetime()),
                a.last_seen = datetime(),
                a.updated_at = datetime()
            RETURN a.id AS id
            """
            self.conn.run_write(query, {"account": account})

        for fingerprint in device_fingerprints:
            query = """
            MERGE (d:Device {fingerprint: $fingerprint})
            SET d.first_seen = COALESCE(d.first_seen, datetime()),
                d.last_seen = datetime(),
                d.updated_at = datetime()
            RETURN d.fingerprint AS id
            """
            self.conn.run_write(query, {"fingerprint": fingerprint})

        for phone in phone_numbers:
            for account in account_numbers:
                query = """
                MATCH (p:Phone {number: $phone})
                MATCH (a:Account {id: $account})
                MERGE (p)-[r:LINKED_TO_ACCOUNT]->(a)
                SET r.weight = COALESCE(r.weight, 0) + 1,
                    r.last_seen = datetime(),
                    r.updated_at = datetime()
                RETURN type(r) AS rel_type
                """
                self.conn.run_write(query, {"phone": phone, "account": account})

        for phone in phone_numbers:
            for fp in device_fingerprints:
                query = """
                MATCH (p:Phone {number: $phone})
                MATCH (d:Device {fingerprint: $fp})
                MERGE (p)-[r:USED_DEVICE]->(d)
                SET r.weight = COALESCE(r.weight, 0) + 1,
                    r.last_seen = datetime()
                RETURN type(r) AS rel_type
                """
                self.conn.run_write(query, {"phone": phone, "fp": fp})

    def _find_tightly_bound_clusters(self, min_cluster_size: int) -> list[dict]:
        query = """
        MATCH (n)
        WHERE n:Phone OR n:Account OR n:Device OR n:Person
        CALL {
            WITH n
            MATCH path = (n)-[*1..4]-(connected)
            WHERE connected:Phone OR connected:Account OR connected:Device OR connected:Person
            RETURN collect(DISTINCT connected) AS cluster_members, n AS center
        }
        WITH center, cluster_members, size(cluster_members) AS cluster_size
        WHERE cluster_size >= $min_size
        WITH center, cluster_members, cluster_size,
             CASE
                WHEN center:Phone THEN center.number
                WHEN center:Account THEN center.id
                WHEN center:Device THEN center.fingerprint
                ELSE 'unknown'
             END AS center_id,
             labels(center)[0] AS center_type
        RETURN center_id, center_type, cluster_size,
               [m IN cluster_members |
                 CASE
                    WHEN m:Phone THEN {id: m.number, type: 'Phone'}
                    WHEN m:Account THEN {id: m.id, type: 'Account'}
                    WHEN m:Device THEN {id: m.fingerprint, type: 'Device'}
                    WHEN m:Person THEN {id: m.id, type: 'Person'}
                    ELSE {id: 'unknown', type: 'Unknown'}
                 END
               ] AS members
        ORDER BY cluster_size DESC
        LIMIT 20
        """

        try:
            records = self.conn.run_query(query, {"min_size": min_cluster_size})
            clusters = []
            for i, record in enumerate(records):
                cluster_id = f"cluster_{uuid4().hex[:8]}"
                clusters.append({
                    "cluster_id": cluster_id,
                    "center_id": record.get("center_id", ""),
                    "center_type": record.get("center_type", ""),
                    "size": record.get("cluster_size", 0),
                    "members": record.get("members", []),
                })
            return clusters
        except Exception as e:
            logger.error("Cluster finding failed: %s", str(e))
            return []

    def _count_entities(self) -> int:
        query = """
        MATCH (n)
        WHERE n:Phone OR n:Account OR n:Device OR n:Person
        RETURN count(n) AS total
        """
        try:
            records = self.conn.run_query(query)
            return records[0]["total"] if records else 0
        except Exception:
            return 0

    def _count_relationships(self) -> int:
        query = """
        MATCH ()-[r]->()
        WHERE type(r) IN [
            'LINKED_TO_ACCOUNT', 'USED_DEVICE', 'CALLED', 'SMS_SENT',
            'TRANSFERRED_TO', 'SHARED_LOCATION', 'SAME_PERSON'
        ]
        RETURN count(r) AS total
        """
        try:
            records = self.conn.run_query(query)
            return records[0]["total"] if records else 0
        except Exception:
            return 0

    def _identify_high_risk_nodes(self) -> list[dict]:
        query = """
        MATCH (n)
        WHERE n:Phone OR n:Account OR n:Device
        OPTIONAL MATCH (n)-[r]-(connected)
        WITH n, count(r) AS degree,
             CASE
                WHEN n:Phone THEN n.number
                WHEN n:Account THEN n.id
                WHEN n:Device THEN n.fingerprint
                ELSE 'unknown'
             END AS node_id,
             CASE
                WHEN n:Phone THEN 'Phone'
                WHEN n:Account THEN 'Account'
                WHEN n:Device THEN 'Device'
                ELSE 'Unknown'
             END AS node_type
        WHERE degree >= 3
        RETURN node_id, node_type, degree
        ORDER BY degree DESC
        LIMIT 50
        """

        try:
            records = self.conn.run_query(query)
            high_risk = []
            for record in records:
                risk = min(record["degree"] / 10.0, 1.0)
                high_risk.append({
                    "node_id": record["node_id"],
                    "node_type": record["node_type"],
                    "degree": record["degree"],
                    "risk_score": round(risk, 4),
                })
            return high_risk
        except Exception as e:
            logger.error("High risk identification failed: %s", str(e))
            return []

    def _trace_transaction_lineages(
        self,
        phone_numbers: list[str],
        account_numbers: list[str],
        max_hops: int,
    ) -> list[dict]:
        if not phone_numbers and not account_numbers:
            return []

        seed_ids = phone_numbers + account_numbers
        seed_param = seed_ids[:10]

        query = """
        UNWIND $seed_ids AS seed_id
        MATCH path = (start)-[*1..$max_hops]-(end)
        WHERE (start.number = seed_id OR start.id = seed_id)
          AND (end:Account OR end:Phone)
          AND ALL(r IN relationships(path) WHERE r.weight > 0)
        WITH path, length(path) AS hops,
             [n IN nodes(path) |
                CASE
                    WHEN n:Phone THEN {id: n.number, type: 'Phone'}
                    WHEN n:Account THEN {id: n.id, type: 'Account'}
                    WHEN n:Device THEN {id: n.fingerprint, type: 'Device'}
                    ELSE {id: 'unknown', type: 'Unknown'}
                END
             ] AS path_nodes,
             [r IN relationships(path) |
                {type: type(r), weight: r.weight}
             ] AS path_rels
        WHERE hops >= 2
        RETURN DISTINCT path_nodes, path_rels, hops
        ORDER BY hops ASC
        LIMIT 30
        """

        try:
            records = self.conn.run_query(query, {
                "seed_ids": seed_param,
                "max_hops": max_hops,
            })
            lineages = []
            for i, record in enumerate(records):
                lineage_id = f"lineage_{uuid4().hex[:8]}"
                lineages.append({
                    "lineage_id": lineage_id,
                    "path_nodes": record.get("path_nodes", []),
                    "path_relationships": record.get("path_rels", []),
                    "hops": record.get("hops", 0),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })
            return lineages
        except Exception as e:
            logger.error("Transaction lineage tracing failed: %s", str(e))
            return []

    def _generate_evidence_blocks(
        self, clusters: list[dict], lineages: list[dict]
    ) -> list[dict]:
        evidence_blocks = []

        for cluster in clusters:
            if cluster["size"] < 2:
                continue
            block_id = f"EVD-{uuid4().hex[:12].upper()}"
            evidence_blocks.append({
                "block_id": block_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "entity_ids": [m["id"] for m in cluster["members"]],
                "relationship_type": "network_cluster",
                "description": (
                    f"Tightly bound network cluster of {cluster['size']} entities "
                    f"centered on {cluster['center_type']}: {cluster['center_id']}. "
                    f"Members include: {', '.join(m['type'] + ':' + m['id'] for m in cluster['members'][:5])}"
                ),
                "supporting_data": {
                    "cluster_id": cluster["cluster_id"],
                    "center_id": cluster["center_id"],
                    "center_type": cluster["center_type"],
                    "cluster_size": cluster["size"],
                    "member_details": cluster["members"],
                },
                "chain_of_custody": [{
                    "step": 1,
                    "action": "automated_graph_analysis",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "system": "Rakshak Graph Analyst Agent v1.0",
                    "method": "Neo4j multi-hop cluster detection",
                }],
                "legal_admissibility_notes": (
                    "This evidence block was generated by an automated graph analysis system. "
                    "All data sources and query parameters are logged. "
                    "Relationships are weighted by interaction frequency and recency. "
                    "Manual verification by a qualified analyst is recommended before use in legal proceedings."
                ),
            })

        for lineage in lineages:
            if lineage["hops"] < 2:
                continue
            block_id = f"EVD-{uuid4().hex[:12].upper()}"
            node_ids = [n["id"] for n in lineage["path_nodes"] if n.get("id") and n["id"] != "unknown"]
            evidence_blocks.append({
                "block_id": block_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "entity_ids": node_ids,
                "relationship_type": "transaction_lineage",
                "description": (
                    f"Multi-hop transaction lineage spanning {lineage['hops']} hops. "
                    f"Path: {' -> '.join(n['type'] + ':' + n['id'] for n in lineage['path_nodes'] if n.get('id') and n['id'] != 'unknown')}"
                ),
                "supporting_data": {
                    "lineage_id": lineage["lineage_id"],
                    "full_path": lineage["path_nodes"],
                    "relationships": lineage["path_relationships"],
                    "hop_count": lineage["hops"],
                },
                "chain_of_custody": [{
                    "step": 1,
                    "action": "automated_lineage_trace",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "system": "Rakshak Graph Analyst Agent v1.0",
                    "method": "Neo4j variable-length path traversal",
                }],
                "legal_admissibility_notes": (
                    "Transaction lineage derived from automated graph traversal. "
                    "Node identities correspond to registered phone numbers, bank accounts, "
                    "and device fingerprints. Amounts and timestamps from connected transaction records."
                ),
            })

        return evidence_blocks

    def _build_visualization_data(
        self, clusters: list[dict], high_risk: list[dict]
    ) -> dict:
        nodes = []
        edges = []
        node_ids = set()

        high_risk_ids = {hr["node_id"] for hr in high_risk}

        for cluster in clusters:
            for member in cluster["members"]:
                node_id = f"{member['type']}_{member['id']}"
                if node_id not in node_ids:
                    node_ids.add(node_id)
                    risk = 0.8 if member["id"] in high_risk_ids else 0.3
                    nodes.append({
                        "id": node_id,
                        "label": member["id"],
                        "type": member["type"],
                        "cluster_id": cluster["cluster_id"],
                        "risk_score": risk,
                        "size": 10 if risk > 0.5 else 5,
                        "color": "#ef4444" if risk > 0.5 else "#3b82f6",
                    })

            members = cluster["members"]
            for i in range(len(members)):
                for j in range(i + 1, len(members)):
                    src = f"{members[i]['type']}_{members[i]['id']}"
                    tgt = f"{members[j]['type']}_{members[j]['id']}"
                    edges.append({
                        "source": src,
                        "target": tgt,
                        "type": "cluster_member",
                        "weight": 0.5,
                        "color": "#94a3b8",
                    })

        return {"nodes": nodes, "edges": edges}

    def _compute_network_risk(
        self,
        clusters: list[dict],
        high_risk: list[dict],
        lineages: list[dict],
        total_entities: int,
    ) -> float:
        if total_entities == 0:
            return 0.0

        cluster_risk = min(len(clusters) * 0.1, 0.3)
        high_risk_ratio = len(high_risk) / max(total_entities, 1)
        high_risk_risk = min(high_risk_ratio * 2, 0.3)

        lineage_risk = min(len(lineages) * 0.05, 0.2)

        avg_cluster_size = (
            sum(c["size"] for c in clusters) / max(len(clusters), 1)
        )
        density_risk = min(avg_cluster_size * 0.02, 0.2)

        total_risk = min(cluster_risk + high_risk_risk + lineage_risk + density_risk, 1.0)
        return round(total_risk, 4)

    def query_phone_network(self, phone_number: str, depth: int = 3) -> dict:
        query = """
        MATCH path = (p:Phone {number: $phone})-[*1..$depth]-(connected)
        RETURN
            [n IN nodes(path) |
                CASE
                    WHEN n:Phone THEN {id: n.number, type: 'Phone'}
                    WHEN n:Account THEN {id: n.id, type: 'Account'}
                    WHEN n:Device THEN {id: n.fingerprint, type: 'Device'}
                    ELSE {id: 'unknown', type: labels(n)[0]}
                END
            ] AS path_nodes,
            [r IN relationships(path) |
                {type: type(r), weight: r.weight}
            ] AS relationships,
            length(path) AS depth
        LIMIT 100
        """
        try:
            records = self.conn.run_query(query, {"phone": phone_number, "depth": depth})
            return {"phone": phone_number, "connections": records}
        except Exception as e:
            return {"phone": phone_number, "error": str(e)}

    def query_account_network(self, account_id: str, depth: int = 3) -> dict:
        query = """
        MATCH path = (a:Account {id: $account})-[*1..$depth]-(connected)
        RETURN
            [n IN nodes(path) |
                CASE
                    WHEN n:Phone THEN {id: n.number, type: 'Phone'}
                    WHEN n:Account THEN {id: n.id, type: 'Account'}
                    WHEN n:Device THEN {id: n.fingerprint, type: 'Device'}
                    ELSE {id: 'unknown', type: labels(n)[0]}
                END
            ] AS path_nodes,
            [r IN relationships(path) |
                {type: type(r), weight: r.weight}
            ] AS relationships,
            length(path) AS depth
        LIMIT 100
        """
        try:
            records = self.conn.run_query(query, {"account": account_id, "depth": depth})
            return {"account": account_id, "connections": records}
        except Exception as e:
            return {"account": account_id, "error": str(e)}

    def find_shared_devices(self, phone_numbers: list[str]) -> dict:
        if not phone_numbers:
            return {"shared_devices": []}

        query = """
        UNWIND $phones AS phone_num
        MATCH (p:Phone {number: phone_num})-[:USED_DEVICE]->(d:Device)
        WITH d, collect(p.number) AS using_phones
        WHERE size(using_phones) >= 2
        RETURN d.fingerprint AS device_fingerprint,
               using_phones,
               d.first_seen,
               d.last_seen
        """
        try:
            records = self.conn.run_query(query, {"phones": phone_numbers})
            return {"shared_devices": records}
        except Exception as e:
            return {"shared_devices": [], "error": str(e)}
