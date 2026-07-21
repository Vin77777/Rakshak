import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func
from pydantic import BaseModel

from app.database import get_db
from app.models.network_link import NetworkLink
from app.api.auth import get_current_user

router = APIRouter(prefix="/networks", tags=["networks"])


class NetworkLinkCreate(BaseModel):
    link_type: str
    source_identifier: str
    source_type: str
    target_identifier: str
    target_type: str
    weight: float = 1.0
    frequency: str = "1"
    total_amount: float | None = None
    first_seen: datetime | None = None
    last_seen: datetime | None = None
    evidence_json: dict = {}
    metadata_json: dict = {}
    incident_id: str | None = None
    cluster_id: str | None = None


class NetworkLinkResponse(BaseModel):
    id: str
    link_type: str
    source_identifier: str
    source_type: str
    target_identifier: str
    target_type: str
    weight: float
    frequency: str
    total_amount: float | None
    first_seen: datetime | None
    last_seen: datetime | None
    evidence_json: dict
    metadata_json: dict
    incident_id: str | None
    cluster_id: str | None
    created_at: datetime
    updated_at: datetime | None

    class Config:
        from_attributes = True


class NetworkLinkList(BaseModel):
    links: list[NetworkLinkResponse]
    total: int
    page: int
    page_size: int


def link_to_response(link: NetworkLink) -> dict:
    return {
        "id": link.id,
        "link_type": link.link_type,
        "source_identifier": link.source_identifier,
        "source_type": link.source_type,
        "target_identifier": link.target_identifier,
        "target_type": link.target_type,
        "weight": link.weight,
        "frequency": link.frequency,
        "total_amount": link.total_amount,
        "first_seen": link.first_seen.isoformat() if link.first_seen else None,
        "last_seen": link.last_seen.isoformat() if link.last_seen else None,
        "evidence_json": link.evidence_json or {},
        "metadata_json": link.metadata_json or {},
        "incident_id": link.incident_id,
        "cluster_id": link.cluster_id,
        "created_at": link.created_at.isoformat() if link.created_at else None,
        "updated_at": link.updated_at.isoformat() if link.updated_at else None,
    }


@router.get("/links", response_model=NetworkLinkList)
def list_links(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    link_type: Optional[str] = None,
    cluster_id: Optional[str] = None,
    source_identifier: Optional[str] = None,
    min_weight: Optional[float] = None,
    db: Session = Depends(get_db),
):
    query = db.query(NetworkLink)

    if link_type:
        query = query.filter(NetworkLink.link_type == link_type)
    if cluster_id:
        query = query.filter(NetworkLink.cluster_id == cluster_id)
    if source_identifier:
        query = query.filter(NetworkLink.source_identifier == source_identifier)
    if min_weight is not None:
        query = query.filter(NetworkLink.weight >= min_weight)

    total = query.count()
    links = (
        query.order_by(desc(NetworkLink.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return NetworkLinkList(
        links=[link_to_response(l) for l in links],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.post("/links", status_code=201)
def create_link(payload: NetworkLinkCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    link = NetworkLink(
        id=str(uuid.uuid4()),
        link_type=payload.link_type,
        source_identifier=payload.source_identifier,
        source_type=payload.source_type,
        target_identifier=payload.target_identifier,
        target_type=payload.target_type,
        weight=payload.weight,
        frequency=payload.frequency,
        total_amount=payload.total_amount,
        first_seen=payload.first_seen,
        last_seen=payload.last_seen,
        evidence_json=payload.evidence_json,
        metadata_json=payload.metadata_json,
        incident_id=payload.incident_id,
        cluster_id=payload.cluster_id,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return {"link": link_to_response(link)}


@router.delete("/links/{link_id}")
def delete_link(link_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    link = db.query(NetworkLink).filter(NetworkLink.id == link_id).first()
    if not link:
        raise HTTPException(status_code=404, detail="Network link not found")
    db.delete(link)
    db.commit()
    return {"message": "Network link deleted", "id": link_id}


@router.get("/graph-data")
def get_graph_data(
    cluster_id: Optional[str] = None,
    link_type: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(NetworkLink)
    if cluster_id:
        query = query.filter(NetworkLink.cluster_id == cluster_id)
    if link_type:
        query = query.filter(NetworkLink.link_type == link_type)

    links = query.all()

    nodes_map = {}
    for link in links:
        for ident, ntype in [
            (link.source_identifier, link.source_type),
            (link.target_identifier, link.target_type),
        ]:
            if ident not in nodes_map:
                nodes_map[ident] = {
                    "id": ident,
                    "type": ntype,
                    "cluster_id": link.cluster_id,
                    "connections": 0,
                }
            nodes_map[ident]["connections"] += 1

    edges = []
    for link in links:
        edges.append({
            "id": link.id,
            "source": link.source_identifier,
            "target": link.target_identifier,
            "link_type": link.link_type,
            "weight": link.weight,
            "frequency": link.frequency,
            "total_amount": link.total_amount,
            "cluster_id": link.cluster_id,
        })

    clusters_map = {}
    for link in links:
        cid = link.cluster_id
        if cid:
            if cid not in clusters_map:
                clusters_map[cid] = {
                    "id": cid,
                    "nodes": set(),
                    "edges": 0,
                    "link_types": set(),
                }
            clusters_map[cid]["nodes"].add(link.source_identifier)
            clusters_map[cid]["nodes"].add(link.target_identifier)
            clusters_map[cid]["edges"] += 1
            clusters_map[cid]["link_types"].add(link.link_type)

    clusters = []
    for cid, cdata in clusters_map.items():
        clusters.append({
            "id": cid,
            "node_count": len(cdata["nodes"]),
            "edge_count": cdata["edges"],
            "link_types": list(cdata["link_types"]),
        })

    nodes = list(nodes_map.values())

    return {"nodes": nodes, "edges": edges, "clusters": clusters}


@router.get("/stats")
def get_network_stats(db: Session = Depends(get_db)):
    total_links = db.query(func.count(NetworkLink.id)).scalar() or 0

    type_results = (
        db.query(NetworkLink.link_type, func.count(NetworkLink.id))
        .group_by(NetworkLink.link_type)
        .all()
    )
    links_by_type = {r[0]: r[1] for r in type_results}

    cluster_results = (
        db.query(NetworkLink.cluster_id, func.count(NetworkLink.id))
        .filter(NetworkLink.cluster_id.isnot(None))
        .group_by(NetworkLink.cluster_id)
        .all()
    )
    links_by_cluster = {r[0]: r[1] for r in cluster_results}

    source_results = (
        db.query(NetworkLink.source_identifier, func.count(NetworkLink.id))
        .group_by(NetworkLink.source_identifier)
        .order_by(desc(func.count(NetworkLink.id)))
        .limit(10)
        .all()
    )
    target_results = (
        db.query(NetworkLink.target_identifier, func.count(NetworkLink.id))
        .group_by(NetworkLink.target_identifier)
        .order_by(desc(func.count(NetworkLink.id)))
        .limit(10)
        .all()
    )

    entity_counts = {}
    for r in source_results:
        entity_counts[r[0]] = entity_counts.get(r[0], 0) + r[1]
    for r in target_results:
        entity_counts[r[0]] = entity_counts.get(r[0], 0) + r[1]

    top_entities = sorted(entity_counts.items(), key=lambda x: x[1], reverse=True)[:10]

    return {
        "total_links": total_links,
        "links_by_type": links_by_type,
        "links_by_cluster": links_by_cluster,
        "top_entities": [{"identifier": e[0], "count": e[1]} for e in top_entities],
    }
