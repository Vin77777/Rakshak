from typing import Optional

from pydantic import BaseModel


class GraphNode(BaseModel):
    id: str
    label: str
    node_type: str
    properties: dict = {}
    risk_score: float = 0.0
    cluster_id: Optional[str] = None


class GraphEdge(BaseModel):
    source: str
    target: str
    edge_type: str
    weight: float = 1.0
    properties: dict = {}


class GraphVisualization(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    clusters: list[dict]
    metadata: dict = {}


class EvidenceBlock(BaseModel):
    block_id: str
    timestamp: str
    entity_ids: list[str]
    relationship_type: str
    description: str
    supporting_data: dict
    chain_of_custody: list[dict] = []
    legal_admissibility_notes: str = ""
