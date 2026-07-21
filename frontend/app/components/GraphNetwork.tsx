"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { apiGet, apiPost } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { Search, ZoomIn, ZoomOut, RotateCcw, Info, AlertTriangle, Network, GitBranch, Layers, X, GripVertical } from "lucide-react";

interface ApiNode {
  id: string;
  type: string;
  cluster_id?: string | null;
  connections?: number;
}

interface ApiEdge {
  id: string;
  source: string;
  target: string;
  link_type: string;
  weight: number;
  frequency?: string;
  total_amount?: number | null;
  cluster_id?: string | null;
}

interface ApiGraphData {
  nodes: ApiNode[];
  edges: ApiEdge[];
  clusters?: string[];
}

interface NodePos {
  x: number;
  y: number;
}

interface ViewTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
}

const NODE_DESIGN: Record<string, { fill: string; glow: string; border: string; label: string; icon: string; shape: "circle" | "hexagon" | "diamond" | "shield" }> = {
  phone:   { fill: "#3b82f6", glow: "rgba(59,130,246,0.5)",  border: "#60a5fa", label: "Phone",  icon: "\u{1F4F1}", shape: "circle" },
  account: { fill: "#8b5cf6", glow: "rgba(139,92,246,0.5)",  border: "#a78bfa", label: "Account", icon: "\u{1F3E6}", shape: "hexagon" },
  upi:     { fill: "#a855f7", glow: "rgba(168,85,247,0.5)",  border: "#c084fc", label: "UPI",     icon: "\u{1F4B3}", shape: "diamond" },
  device:  { fill: "#f59e0b", glow: "rgba(245,158,11,0.5)",  border: "#fbbf24", label: "Device",  icon: "\u{1F4BB}", shape: "hexagon" },
  person:  { fill: "#ef4444", glow: "rgba(239,68,68,0.55)",  border: "#f87171", label: "Person",  icon: "\u{1F464}", shape: "shield" },
  bank:    { fill: "#06b6d4", glow: "rgba(6,182,212,0.5)",   border: "#22d3ee", label: "Bank",    icon: "\u{1F3E5}", shape: "circle" },
};

const EDGE_DESIGN: Record<string, { color: string; label: string; flow: boolean }> = {
  linked_account: { color: "rgba(148,163,184,0.45)", label: "Linked",  flow: false },
  called:         { color: "rgba(96,165,250,0.55)",  label: "Call",    flow: true },
  used_device:    { color: "rgba(251,191,36,0.55)",  label: "Device",  flow: true },
  transferred_to: { color: "rgba(192,132,252,0.55)", label: "Transfer", flow: true },
  sms:            { color: "rgba(74,222,128,0.50)",  label: "SMS",     flow: true },
};

const EDGE_DASHED = new Set(["sms"]);
const FONT_NODE = "bold 10px Inter, system-ui, sans-serif";
const FONT_LABEL = "600 10px Inter, system-ui, sans-serif";
const FONT_EDGE = "600 9px Inter, system-ui, sans-serif";

function nodeDesign(type: string) {
  return NODE_DESIGN[type.toLowerCase()] || { fill: "#6b7280", glow: "rgba(107,114,128,0.4)", border: "#9ca3af", label: type, icon: "\u{2753}", shape: "circle" as const };
}

function nodeRadius(connections: number): number {
  return Math.min(28, Math.max(14, 12 + (connections || 1) * 2));
}

function riskScore(node: ApiNode, edges: ApiEdge[]): number {
  const ne = edges.filter((e) => e.source === node.id || e.target === node.id);
  const tw = ne.reduce((s, e) => s + (e.weight || 0), 0);
  const avg = ne.length > 0 ? tw / ne.length : 0.1;
  const cf = Math.min(1, (node.connections || 1) / 10);
  return Math.min(0.95, avg * 0.6 + cf * 0.4);
}

function truncateId(id: string, max: number = 18): string {
  if (id.length <= max) return id;
  return id.substring(0, max - 3) + "...";
}

function hexagonPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function diamondPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.85, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.85, cy);
  ctx.closePath();
}

function shieldPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.8, cy - r * 0.5);
  ctx.lineTo(cx + r * 0.8, cy + r * 0.2);
  ctx.quadraticCurveTo(cx + r * 0.4, cy + r * 0.9, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.4, cy + r * 0.9, cx - r * 0.8, cy + r * 0.2);
  ctx.lineTo(cx - r * 0.8, cy - r * 0.5);
  ctx.closePath();
}

function drawNodeShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, shape: string) {
  switch (shape) {
    case "hexagon": hexagonPath(ctx, cx, cy, r); break;
    case "diamond": diamondPath(ctx, cx, cy, r); break;
    case "shield": shieldPath(ctx, cx, cy, r); break;
    default: ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); break;
  }
}

function lighten(hex: string, pct: number): string {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = Math.min(255, ((num >> 16) & 0xff) + pct);
  const g = Math.min(255, ((num >> 8) & 0xff) + pct);
  const b = Math.min(255, (num & 0xff) + pct);
  return `rgb(${r},${g},${b})`;
}

function darken(hex: string, pct: number): string {
  const num = parseInt(hex.replace("#", ""), 16);
  const r = Math.max(0, ((num >> 16) & 0xff) - pct);
  const g = Math.max(0, ((num >> 8) & 0xff) - pct);
  const b = Math.max(0, (num & 0xff) - pct);
  return `rgb(${r},${g},${b})`;
}

function quadraticBezierPoint(
  t: number,
  x0: number, y0: number,
  cx: number, cy: number,
  x1: number, y1: number
): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * x0 + 2 * u * t * cx + t * t * x1,
    y: u * u * y0 + 2 * u * t * cy + t * t * y1,
  };
}

function bezierMidpoint(sx: number, sy: number, tx: number, ty: number): { cx: number; cy: number } {
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const curvature = Math.min(dist * 0.2, 40);
  const angle = Math.atan2(dy, dx);
  return {
    cx: mx + Math.cos(angle + Math.PI / 2) * curvature,
    cy: my + Math.sin(angle + Math.PI / 2) * curvature,
  };
}

export default function GraphNetwork() {
  const { token } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animTimeRef = useRef(0);
  const lastFrameTime = useRef(0);

  const [apiData, setApiData] = useState<ApiGraphData>({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<ApiNode | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [inputType, setInputType] = useState<"phone" | "account" | "device">("phone");
  const [analyzing, setAnalyzing] = useState(false);
  const [neo4jUnavailable, setNeo4jUnavailable] = useState(false);
  const [evidenceBlocks, setEvidenceBlocks] = useState<any[]>([]);
  const [clusterFilter, setClusterFilter] = useState<string>("all");
  const [linkTypeFilter, setLinkTypeFilter] = useState<string>("all");
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 560 });
  const [showInstructions, setShowInstructions] = useState(true);

  const positionsRef = useRef<Map<string, NodePos>>(new Map());
  const draggingRef = useRef<{ nodeId: string; offsetX: number; offsetY: number } | null>(null);
  const panningRef = useRef<{ startX: number; startY: number; origOffsetX: number; origOffsetY: number } | null>(null);
  const viewRef = useRef<ViewTransform>({ offsetX: 0, offsetY: 0, scale: 1 });
  const rafRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);

  const fetchGraphData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiGet("/networks/graph-data", token || undefined);
      setApiData({ nodes: data.nodes || [], edges: data.edges || [], clusters: data.clusters || [] });
    } catch (err: any) {
      setError(err.message || "Failed to load graph data");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchGraphData(); }, [fetchGraphData]);

  useEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver((entries) => {
      for (const e of entries) {
        const w = e.contentRect.width;
        setCanvasSize({ width: Math.max(400, w), height: 560 });
      }
    });
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  const filteredData = useCallback(() => {
    let nodes = apiData.nodes;
    let edges = apiData.edges;
    if (clusterFilter !== "all") {
      nodes = nodes.filter((n) => n.cluster_id === clusterFilter);
      const ids = new Set(nodes.map((n) => n.id));
      edges = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
    }
    if (linkTypeFilter !== "all") {
      edges = edges.filter((e) => e.link_type === linkTypeFilter);
      const cids = new Set<string>();
      edges.forEach((e) => { cids.add(e.source); cids.add(e.target); });
      if (clusterFilter === "all") nodes = nodes.filter((n) => cids.has(n.id));
    }
    return { nodes, edges };
  }, [apiData, clusterFilter, linkTypeFilter]);

  const computeLayout = useCallback((nodes: ApiNode[], edges: ApiEdge[]) => {
    const { width, height } = canvasSize;
    const pos = new Map<string, { x: number; y: number }>();
    const vel = new Map<string, { vx: number; vy: number }>();
    const pad = 90;

    nodes.forEach((n, i) => {
      const angle = (2 * Math.PI * i) / Math.max(nodes.length, 1);
      const jitter = ((i * 7 + 3) % 10 - 5) * 10;
      const r = Math.min(width, height) * 0.30 + jitter;
      pos.set(n.id, { x: width / 2 + r * Math.cos(angle), y: height / 2 + r * Math.sin(angle) });
      vel.set(n.id, { vx: 0, vy: 0 });
    });

    const clusterMap = new Map<string, ApiNode[]>();
    nodes.forEach((n) => {
      const cid = n.cluster_id || "_none";
      if (!clusterMap.has(cid)) clusterMap.set(cid, []);
      clusterMap.get(cid)!.push(n);
    });
    const clusterCenters = new Map<string, { x: number; y: number }>();
    const cids = [...clusterMap.keys()];
    cids.forEach((cid, i) => {
      const a = (2 * Math.PI * i) / Math.max(cids.length, 1);
      const r = Math.min(width, height) * 0.2;
      clusterCenters.set(cid, { x: width / 2 + r * Math.cos(a), y: height / 2 + r * Math.sin(a) });
    });

    for (let iter = 0; iter < 500; iter++) {
      const forces = new Map<string, { fx: number; fy: number }>();
      nodes.forEach((n) => forces.set(n.id, { fx: 0, fy: 0 }));

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = pos.get(nodes[i].id)!;
          const b = pos.get(nodes[j].id)!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const minDist = 100;
          const repulsion = dist < minDist ? 80000 / (dist * dist) : 35000 / (dist * dist);
          const fx = (dx / dist) * repulsion;
          const fy = (dy / dist) * repulsion;
          forces.get(nodes[i].id)!.fx -= fx;
          forces.get(nodes[i].id)!.fy -= fy;
          forces.get(nodes[j].id)!.fx += fx;
          forces.get(nodes[j].id)!.fy += fy;
        }
      }

      edges.forEach((edge) => {
        const a = pos.get(edge.source);
        const b = pos.get(edge.target);
        if (!a || !b) return;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const idealDist = 200;
        const spring = (dist - idealDist) * 0.015;
        forces.get(edge.source)!.fx += (dx / dist) * spring;
        forces.get(edge.source)!.fy += (dy / dist) * spring;
        forces.get(edge.target)!.fx -= (dx / dist) * spring;
        forces.get(edge.target)!.fy -= (dy / dist) * spring;
      });

      nodes.forEach((n) => {
        const cid = n.cluster_id || "_none";
        const cc = clusterCenters.get(cid);
        if (cc) {
          const p = pos.get(n.id)!;
          forces.get(n.id)!.fx += (cc.x - p.x) * 0.006;
          forces.get(n.id)!.fy += (cc.y - p.y) * 0.006;
        }
      });

      const damping = Math.max(0.12, 1 - iter / 500);
      nodes.forEach((n) => {
        const p = pos.get(n.id)!;
        const f = forces.get(n.id)!;
        const v = vel.get(n.id)!;
        f.fx += (width / 2 - p.x) * 0.0004;
        f.fy += (height / 2 - p.y) * 0.0004;
        v.vx = (v.vx + f.fx) * damping;
        v.vy = (v.vy + f.fy) * damping;
        p.x += v.vx;
        p.y += v.vy;
        p.x = Math.max(pad, Math.min(width - pad, p.x));
        p.y = Math.max(pad, Math.min(height - pad, p.y));
      });
    }
    return pos;
  }, [canvasSize]);

  const { nodes: fNodes, edges: fEdges } = filteredData();

  useEffect(() => {
    if (fNodes.length === 0) { positionsRef.current = new Map(); return; }
    positionsRef.current = computeLayout(fNodes, fEdges);
  }, [fNodes, fEdges, computeLayout]);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const v = viewRef.current;
    return {
      x: (sx - v.offsetX) / v.scale,
      y: (sy - v.offsetY) / v.scale,
    };
  }, []);

  const drawFrame = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas || positionsRef.current.size === 0) { rafRef.current = null; return; }

    const dt = timestamp - lastFrameTime.current;
    lastFrameTime.current = timestamp;
    animTimeRef.current += dt * 0.001;

    const ctx = canvas.getContext("2d");
    if (!ctx) { rafRef.current = null; return; }
    const dpr = window.devicePixelRatio || 1;
    const W = canvasSize.width;
    const H = canvasSize.height;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, "#050a18");
    bgGrad.addColorStop(0.5, "#0a0f1e");
    bgGrad.addColorStop(1, "#060c1a");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const v = viewRef.current;
    ctx.save();
    ctx.translate(v.offsetX, v.offsetY);
    ctx.scale(v.scale, v.scale);

    ctx.strokeStyle = "rgba(20,35,70,0.4)";
    ctx.lineWidth = 0.5;
    const gridSize = 50;
    const startX = Math.floor(-v.offsetX / v.scale / gridSize) * gridSize - gridSize;
    const startY = Math.floor(-v.offsetY / v.scale / gridSize) * gridSize - gridSize;
    const endX = startX + W / v.scale + gridSize * 2;
    const endY = startY + H / v.scale + gridSize * 2;
    for (let x = startX; x < endX; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, startY); ctx.lineTo(x, endY); ctx.stroke();
    }
    for (let y = startY; y < endY; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(startX, y); ctx.lineTo(endX, y); ctx.stroke();
    }

    const pos = positionsRef.current;
    const selectedId = selectedNode?.id || null;
    const hoveredId = hoveredNodeId;
    const animT = animTimeRef.current;

    const connectedToSelected = new Set<string>();
    if (selectedId) {
      fEdges.forEach((e) => {
        if (e.source === selectedId) connectedToSelected.add(e.target);
        if (e.target === selectedId) connectedToSelected.add(e.source);
      });
    }

    fEdges.forEach((edge) => {
      const s = pos.get(edge.source);
      const t = pos.get(edge.target);
      if (!s || !t) return;
      const isHighlighted = !!(selectedId && (edge.source === selectedId || edge.target === selectedId));
      const isHoverEdge = !!(hoveredId && (edge.source === hoveredId || edge.target === hoveredId));
      const dimmed = !!(selectedId && !isHighlighted);
      const design = EDGE_DESIGN[edge.link_type] || { color: "rgba(148,163,184,0.35)", label: edge.link_type, flow: false };

      const bc = bezierMidpoint(s.x, s.y, t.x, t.y);

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.15 : isHighlighted ? 1 : isHoverEdge ? 0.9 : 0.55;

      if (!dimmed && (design.flow || isHighlighted || isHoverEdge)) {
        ctx.shadowColor = design.color;
        ctx.shadowBlur = isHighlighted ? 12 : isHoverEdge ? 8 : 4;
      }

      const lineWidth = isHighlighted ? 2.5 + edge.weight * 1.5 : isHoverEdge ? 2 + edge.weight : 1 + edge.weight * 0.8;

      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.quadraticCurveTo(bc.cx, bc.cy, t.x, t.y);
      ctx.strokeStyle = design.color;
      ctx.lineWidth = lineWidth;

      if (EDGE_DASHED.has(edge.link_type)) {
        ctx.setLineDash([8, 5]);
      } else if (design.flow && !dimmed) {
        const dashOffset = -(animT * 40) % 24;
        ctx.setLineDash([12, 6]);
        ctx.lineDashOffset = dashOffset;
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
      ctx.shadowBlur = 0;

      if (!dimmed) {
        const angle = Math.atan2(t.y - s.y, t.x - s.x);
        const arrowSize = 6 + edge.weight * 3;
        const arrowT = 0.75;
        const ap = quadraticBezierPoint(arrowT, s.x, s.y, bc.cx, bc.cy, t.x, t.y);
        ctx.beginPath();
        ctx.moveTo(ap.x + arrowSize * Math.cos(angle), ap.y + arrowSize * Math.sin(angle));
        ctx.lineTo(ap.x + arrowSize * 0.4 * Math.cos(angle + 2.3), ap.y + arrowSize * 0.4 * Math.sin(angle + 2.3));
        ctx.lineTo(ap.x + arrowSize * 0.4 * Math.cos(angle - 2.3), ap.y + arrowSize * 0.4 * Math.sin(angle - 2.3));
        ctx.closePath();
        ctx.fillStyle = design.color;
        ctx.fill();
      }

      if (design.flow && !dimmed) {
        const particleCount = 3;
        for (let p = 0; p < particleCount; p++) {
          const pt = ((animT * 0.15 + p / particleCount) % 1 + 1) % 1;
          const pp = quadraticBezierPoint(pt, s.x, s.y, bc.cx, bc.cy, t.x, t.y);
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, 2, 0, 2 * Math.PI);
          ctx.fillStyle = design.color;
          ctx.fill();
        }
      }

      ctx.restore();

      if (isHighlighted || isHoverEdge) {
        const mx = (s.x + t.x) / 2 + (bc.cx - (s.x + t.x) / 2) * 0.4;
        const my = (s.y + t.y) / 2 + (bc.cy - (s.y + t.y) / 2) * 0.4;
        const edgeAngle = Math.atan2(t.y - s.y, t.x - s.x);
        const label = EDGE_DESIGN[edge.link_type]?.label || edge.link_type;
        ctx.save();
        ctx.translate(mx, my);
        let rot = edgeAngle;
        if (rot > Math.PI / 2) rot -= Math.PI;
        if (rot < -Math.PI / 2) rot += Math.PI;
        ctx.rotate(rot);
        ctx.font = FONT_EDGE;
        const tw = ctx.measureText(label).width;
        const pw = tw + 12;
        const ph = 17;
        ctx.fillStyle = "rgba(5,10,24,0.92)";
        ctx.strokeStyle = "rgba(56,189,248,0.3)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        const cr = 5;
        ctx.roundRect(-pw / 2, -ph / 2, pw, ph, cr);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isHighlighted ? "#e0f2fe" : "#94a3b8";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 0, 0.5);
        ctx.restore();
      }
    });

    fNodes.forEach((node) => {
      const p = pos.get(node.id);
      if (!p) return;
      const isHovered = hoveredId === node.id;
      const isSelected = selectedId === node.id;
      const isConnected = connectedToSelected.has(node.id);
      const dimmed = !!(selectedId && !isSelected && !isConnected);
      const risk = riskScore(node, fEdges);
      const baseR = nodeRadius(node.connections || 1);
      const displayR = isHovered || isSelected ? baseR + 5 : baseR;
      const design = nodeDesign(node.type);

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.2 : 1;

      const isDragged = isDraggingRef.current && draggingRef.current?.nodeId === node.id;

      if (isSelected || isHovered || isDragged) {
        ctx.shadowColor = design.glow;
        ctx.shadowBlur = isDragged ? 28 : isSelected ? 24 : 18;
        drawNodeShape(ctx, p.x, p.y, displayR + 8, design.shape);
        ctx.fillStyle = design.glow;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      if (risk >= 0.7 && !dimmed) {
        ctx.save();
        ctx.shadowColor = "rgba(239,68,68,0.5)";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, displayR + 10, 0, 2 * Math.PI);
        ctx.strokeStyle = "rgba(239,68,68,0.6)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 3]);
        ctx.lineDashOffset = -(animT * 15) % 16;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
        ctx.restore();
      }

      drawNodeShape(ctx, p.x, p.y, displayR, design.shape);

      const nodeGrad = ctx.createRadialGradient(
        p.x - displayR * 0.35, p.y - displayR * 0.35, displayR * 0.1,
        p.x, p.y, displayR
      );
      nodeGrad.addColorStop(0, lighten(design.fill, 60));
      nodeGrad.addColorStop(0.5, design.fill);
      nodeGrad.addColorStop(1, darken(design.fill, 40));
      ctx.fillStyle = nodeGrad;
      ctx.fill();

      ctx.strokeStyle = isSelected ? "#ffffff" : isConnected ? design.border : "rgba(255,255,255,0.15)";
      ctx.lineWidth = isSelected ? 2.5 : isConnected ? 2 : 1.2;
      ctx.stroke();

      if (isSelected) {
        drawNodeShape(ctx, p.x, p.y, displayR + 4, design.shape);
        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.font = "16px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(design.icon, p.x, p.y);

      const connections = node.connections || 0;
      if (connections > 0) {
        const badgeR = 8;
        const badgeX = p.x + displayR * 0.7;
        const badgeY = p.y - displayR * 0.7;
        ctx.beginPath();
        ctx.arc(badgeX, badgeY, badgeR, 0, 2 * Math.PI);
        ctx.fillStyle = risk >= 0.7 ? "#ef4444" : "#334155";
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.font = "bold 8px Inter, system-ui, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(connections > 9 ? "9+" : String(connections), badgeX, badgeY);
      }

      if (risk >= 0.4 && !dimmed) {
        const arcR = displayR + 14;
        const riskAngle = risk * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, arcR, -Math.PI / 2, -Math.PI / 2 + riskAngle);
        ctx.strokeStyle = risk >= 0.7 ? "#ef4444" : "#f59e0b";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.lineCap = "butt";
      }

      ctx.restore();
    });

    fNodes.forEach((node) => {
      const p = pos.get(node.id);
      if (!p) return;
      const isHovered = hoveredId === node.id;
      const isSelected = selectedId === node.id;
      const isConnected = connectedToSelected.has(node.id);
      const dimmed = !!(selectedId && !isSelected && !isConnected);
      const baseR = nodeRadius(node.connections || 1);
      const displayR = isHovered || isSelected ? baseR + 5 : baseR;

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.12 : 1;

      const label = truncateId(node.id);
      const typeLabel = nodeDesign(node.type).label;

      ctx.font = FONT_LABEL;
      const idTw = ctx.measureText(label).width;
      const typeTw = ctx.measureText(typeLabel).width;
      const pillW = Math.max(idTw, typeTw) + 18;
      const pillH = 28;
      const pillX = p.x - pillW / 2;
      const pillY = p.y + displayR + 10;

      ctx.fillStyle = "rgba(5,10,24,0.92)";
      ctx.strokeStyle = isSelected ? "rgba(56,189,248,0.5)" : "rgba(56,75,110,0.4)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = FONT_NODE;
      ctx.fillStyle = isSelected ? "#38bdf8" : "#94a3b8";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(typeLabel, p.x, pillY + 3);

      ctx.font = FONT_LABEL;
      ctx.fillStyle = isSelected ? "#ffffff" : isConnected ? "#cbd5e1" : "#64748b";
      ctx.textBaseline = "bottom";
      ctx.fillText(label, p.x, pillY + pillH - 3);

      ctx.restore();
    });

    ctx.restore();

    rafRef.current = requestAnimationFrame(drawFrame);
  }, [fNodes, fEdges, hoveredNodeId, selectedNode, canvasSize]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(drawFrame);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [drawFrame]);

  useEffect(() => {
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, []);

  const getCanvasCoords = useCallback((e: React.MouseEvent<HTMLCanvasElement> | React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  const findNodeAt = useCallback((wx: number, wy: number): ApiNode | null => {
    let found: ApiNode | null = null;
    let minDist = Infinity;
    fNodes.forEach((node) => {
      const p = positionsRef.current.get(node.id);
      if (!p) return;
      const dist = Math.sqrt((wx - p.x) ** 2 + (wy - p.y) ** 2);
      const threshold = nodeRadius(node.connections || 1) + 8;
      if (dist < threshold && dist < minDist) {
        found = node;
        minDist = dist;
      }
    });
    return found;
  }, [fNodes]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = getCanvasCoords(e);
    const world = screenToWorld(x, y);
    const node = findNodeAt(world.x, world.y);
    if (node) {
      const p = positionsRef.current.get(node.id)!;
      draggingRef.current = { nodeId: node.id, offsetX: world.x - p.x, offsetY: world.y - p.y };
      isDraggingRef.current = true;
      if (canvasRef.current) canvasRef.current.style.cursor = "grabbing";
    } else {
      panningRef.current = { startX: x, startY: y, origOffsetX: viewRef.current.offsetX, origOffsetY: viewRef.current.offsetY };
      if (canvasRef.current) canvasRef.current.style.cursor = "move";
    }
  }, [getCanvasCoords, screenToWorld, findNodeAt]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);

    if (draggingRef.current) {
      const world = screenToWorld(x, y);
      const p = positionsRef.current.get(draggingRef.current.nodeId);
      if (p) {
        p.x = world.x - draggingRef.current.offsetX;
        p.y = world.y - draggingRef.current.offsetY;
      }
      return;
    }

    if (panningRef.current) {
      const dx = x - panningRef.current.startX;
      const dy = y - panningRef.current.startY;
      viewRef.current.offsetX = panningRef.current.origOffsetX + dx;
      viewRef.current.offsetY = panningRef.current.origOffsetY + dy;
      return;
    }

    const world = screenToWorld(x, y);
    const node = findNodeAt(world.x, world.y);
    const foundId = node ? node.id : null;
    if (foundId !== hoveredNodeId) {
      setHoveredNodeId(foundId);
    }
    if (canvasRef.current) {
      canvasRef.current.style.cursor = foundId ? "grab" : "default";
    }
  }, [getCanvasCoords, screenToWorld, findNodeAt, hoveredNodeId]);

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (draggingRef.current) {
      draggingRef.current = null;
      isDraggingRef.current = false;
      if (canvasRef.current) canvasRef.current.style.cursor = "default";
      return;
    }
    if (panningRef.current) {
      const { x, y } = getCanvasCoords(e);
      const dx = Math.abs(x - panningRef.current.startX);
      const dy = Math.abs(y - panningRef.current.startY);
      panningRef.current = null;
      if (canvasRef.current) canvasRef.current.style.cursor = "default";
      if (dx < 4 && dy < 4) {
        const world = screenToWorld(x, y);
        const node = findNodeAt(world.x, world.y);
        setSelectedNode(node);
      }
      return;
    }
    const { x, y } = getCanvasCoords(e);
    const world = screenToWorld(x, y);
    const node = findNodeAt(world.x, world.y);
    setSelectedNode(node);
  }, [getCanvasCoords, screenToWorld, findNodeAt]);

  const handleMouseLeave = useCallback(() => {
    draggingRef.current = null;
    isDraggingRef.current = false;
    panningRef.current = null;
    setHoveredNodeId(null);
    if (canvasRef.current) canvasRef.current.style.cursor = "default";
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = getCanvasCoords(e);
    const v = viewRef.current;
    const delta = e.deltaY > 0 ? 0.92 : 1.08;
    const newScale = Math.max(0.3, Math.min(3, v.scale * delta));
    const scaleRatio = newScale / v.scale;
    v.offsetX = x - (x - v.offsetX) * scaleRatio;
    v.offsetY = y - (y - v.offsetY) * scaleRatio;
    v.scale = newScale;
  }, [getCanvasCoords]);

  const handleAnalyze = async () => {
    if (!inputValue.trim()) return;
    setAnalyzing(true);
    setNeo4jUnavailable(false);
    try {
      const payload: Record<string, string[]> = {};
      if (inputType === "phone") payload.phone_numbers = [inputValue];
      else if (inputType === "account") payload.account_numbers = [inputValue];
      else payload.device_fingerprints = [inputValue];
      const data = await apiPost("/analysis/graph-analyze", payload, token || undefined);
      if (data.visualization_data && data.visualization_data.nodes?.length > 0) {
        setApiData(data.visualization_data);
      }
      if (data.evidence_blocks?.length > 0) {
        setEvidenceBlocks(data.evidence_blocks);
      }
    } catch (err: any) {
      if (err.message?.includes("Neo4j") || err.message?.includes("422") || err.message?.includes("503")) {
        setNeo4jUnavailable(true);
      }
    } finally {
      setAnalyzing(false);
      setInputValue("");
    }
  };

  const handleResetView = () => {
    setSelectedNode(null);
    setClusterFilter("all");
    setLinkTypeFilter("all");
    viewRef.current = { offsetX: 0, offsetY: 0, scale: 1 };
    if (fNodes.length > 0) {
      positionsRef.current = computeLayout(fNodes, fEdges);
    }
  };

  const handleZoomIn = () => {
    const v = viewRef.current;
    const cx = canvasSize.width / 2;
    const cy = canvasSize.height / 2;
    const newScale = Math.min(3, v.scale * 1.25);
    const ratio = newScale / v.scale;
    v.offsetX = cx - (cx - v.offsetX) * ratio;
    v.offsetY = cy - (cy - v.offsetY) * ratio;
    v.scale = newScale;
  };

  const handleZoomOut = () => {
    const v = viewRef.current;
    const cx = canvasSize.width / 2;
    const cy = canvasSize.height / 2;
    const newScale = Math.max(0.3, v.scale * 0.8);
    const ratio = newScale / v.scale;
    v.offsetX = cx - (cx - v.offsetX) * ratio;
    v.offsetY = cy - (cy - v.offsetY) * ratio;
    v.scale = newScale;
  };

  const clusters = [...new Set(apiData.nodes.map((n) => n.cluster_id).filter(Boolean))];
  const linkTypes = [...new Set(apiData.edges.map((e) => e.link_type).filter(Boolean))];
  const connectedEdges = selectedNode
    ? apiData.edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];
  const connectedNodes = connectedEdges.map((e) => {
    const otherId = e.source === selectedNode?.id ? e.target : e.source;
    return { node: apiData.nodes.find((n) => n.id === otherId), edge: e };
  }).filter((c) => c.node);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Network className="w-5 h-5 text-primary-400" />
            Transaction Network Graph
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Visualize fraud networks, trace connections, and identify suspicious patterns
          </p>
        </div>
        <button
          onClick={() => setShowInstructions(!showInstructions)}
          className="flex items-center gap-1.5 text-xs text-primary-500 hover:text-primary-400 transition-colors"
        >
          <Info className="w-4 h-4" />
          {showInstructions ? "Hide" : "Show"} Guide
        </button>
      </div>

      {showInstructions && (
        <div className="bg-primary-500/5 dark:bg-primary-500/10 border border-primary-500/20 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-primary-500 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
              <p><strong>How to use this graph:</strong></p>
              <ul className="list-disc list-inside space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <li><strong>Click a node</strong> to select it and see its connections highlighted</li>
                <li><strong>Drag nodes</strong> to reposition them for better visibility</li>
                <li><strong>Drag the canvas</strong> (empty area) to pan the view</li>
                <li><strong>Scroll wheel</strong> to zoom in/out on the graph</li>
                <li><strong>Hover</strong> over nodes or edges to see relationship labels</li>
                <li>Animate edges show <strong>data flow direction</strong> with particles</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-7 h-7 rounded-lg bg-primary-500/10 flex items-center justify-center">
              <Network className="w-4 h-4 text-primary-500" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Nodes</p>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white ml-9">{apiData.nodes.length}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
              <GitBranch className="w-4 h-4 text-purple-500" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Edges</p>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white ml-9">{apiData.edges.length}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
              <Layers className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Clusters</p>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white ml-9">{clusters.length}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-7 h-7 rounded-lg bg-red-500/10 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-red-500" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Risk Nodes</p>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white ml-9">
            {fNodes.filter((n) => riskScore(n, fEdges) >= 0.7).length}
          </p>
        </div>
      </div>

      <div className="card p-4">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Analyze Entity</p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select value={inputType} onChange={(e) => setInputType(e.target.value as any)}
            className="input-field sm:w-40">
            <option value="phone">Phone Number</option>
            <option value="account">Account Number</option>
            <option value="device">Device FP</option>
          </select>
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input type="text" value={inputValue} onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleAnalyze(); }}
              placeholder={inputType === "phone" ? "e.g. +91 98765 43210" : inputType === "account" ? "e.g. 50100200300" : "e.g. Device fingerprint"}
              className="input-field pl-10" />
          </div>
          <button onClick={handleAnalyze} disabled={analyzing || !inputValue.trim()}
            className="btn-primary">
            {analyzing ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Analyzing...
              </span>
            ) : "Analyze"}
          </button>
        </div>
        {neo4jUnavailable && (
          <div className="mt-2 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/30 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Graph analysis requires Neo4j database. Please ensure it is running.
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3 bg-slate-950 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-700/50 overflow-hidden relative" ref={containerRef}>
          {loading ? (
            <div className="flex items-center justify-center h-[560px] bg-slate-950">
              <div className="text-center">
                <div className="w-8 h-8 border-2 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-sm text-slate-400 mt-3">Loading network graph...</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center h-[560px] bg-slate-950">
              <div className="text-center">
                <AlertTriangle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                <p className="text-sm text-red-400 mb-3">{error}</p>
                <button onClick={fetchGraphData} className="btn-primary text-sm">Retry Loading</button>
              </div>
            </div>
          ) : fNodes.length === 0 ? (
            <div className="flex items-center justify-center h-[560px] bg-slate-950">
              <div className="text-center">
                <Network className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                <p className="text-sm text-slate-400">No graph data available</p>
                <p className="text-xs text-slate-500 mt-1">Try adjusting your filters or load data from the dashboard</p>
              </div>
            </div>
          ) : (
            <>
              <canvas
                ref={canvasRef}
                style={{ width: canvasSize.width, height: canvasSize.height, cursor: "default" }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseLeave}
                onWheel={handleWheel}
              />
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                <button onClick={handleZoomIn}
                  className="w-8 h-8 bg-slate-800/90 border border-slate-600/50 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
                  title="Zoom in">
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button onClick={handleZoomOut}
                  className="w-8 h-8 bg-slate-800/90 border border-slate-600/50 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
                  title="Zoom out">
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button onClick={handleResetView}
                  className="w-8 h-8 bg-slate-800/90 border border-slate-600/50 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
                  title="Reset view">
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <div className="bg-slate-800/90 border border-slate-600/50 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                  <GripVertical className="w-3 h-3 text-slate-500" />
                  <span className="text-[10px] text-slate-400 font-mono">
                    {fNodes.length} nodes | {fEdges.length} edges | {Math.round(viewRef.current.scale * 100)}%
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Filters
            </h3>
            <div className="space-y-2">
              <div>
                <label className="text-[10px] text-slate-400 dark:text-slate-500 mb-1 block">Cluster</label>
                <select value={clusterFilter} onChange={(e) => setClusterFilter(e.target.value)}
                  className="input-field text-xs">
                  <option value="all">All Clusters ({clusters.length})</option>
                  {clusters.map((c) => <option key={c} value={c!}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 dark:text-slate-500 mb-1 block">Link Type</label>
                <select value={linkTypeFilter} onChange={(e) => setLinkTypeFilter(e.target.value)}
                  className="input-field text-xs">
                  <option value="all">All Link Types ({linkTypes.length})</option>
                  {linkTypes.map((lt) => <option key={lt} value={lt!}>{(EDGE_DESIGN[lt!]?.label || lt!).replace(/_/g, " ")}</option>)}
                </select>
              </div>
              {(clusterFilter !== "all" || linkTypeFilter !== "all") && (
                <button onClick={handleResetView} className="w-full text-xs text-primary-500 hover:text-primary-400 py-1 transition-colors">
                  Clear filters
                </button>
              )}
            </div>
          </div>

          <div className="card p-4">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Legend</h3>
            <div className="space-y-3">
              <div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-1.5">Node Types</p>
                <div className="space-y-1.5">
                  {Object.entries(NODE_DESIGN).filter(([k]) => apiData.nodes.some((n) => n.type === k)).map(([type, d]) => (
                    <div key={type} className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 shrink-0 flex items-center justify-center text-[8px]"
                        style={{ backgroundColor: d.fill + "22", border: `1.5px solid ${d.fill}`, borderRadius: d.shape === "hexagon" ? "3px" : d.shape === "diamond" ? "2px" : "50%" }}>
                        {d.icon}
                      </span>
                      <span className="text-xs text-slate-600 dark:text-slate-300">{d.label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-700/50 pt-2">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-1.5">Edge Types</p>
                <div className="space-y-1.5">
                  {Object.entries(EDGE_DESIGN).map(([type, d]) => (
                    <div key={type} className="flex items-center gap-2">
                      <span className="w-5 h-0.5 shrink-0 rounded" style={{ background: d.color, borderStyle: type === "sms" ? "dashed" : "solid" }} />
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">{d.label}</span>
                      {d.flow && <span className="text-[8px] text-slate-400 dark:text-slate-500 ml-auto">animated</span>}
                    </div>
                  ))}
                </div>
              </div>
              <div className="border-t border-slate-100 dark:border-slate-700/50 pt-2">
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mb-1.5">Shapes</p>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-slate-600" />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Circle = Phone/Bank</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 bg-slate-600" style={{ clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)" }} />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Hexagon = Account/Device</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 bg-slate-600 rotate-45 scale-75" />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Diamond = UPI</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px]">🛡</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Shield = Person</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {selectedNode && (
            <div className="card p-4 animate-slide-up">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Selected Node</h3>
                <button onClick={() => setSelectedNode(null)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded transition-colors">
                  <X className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Identifier</p>
                  <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white break-all">{selectedNode.id}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Type</p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: nodeDesign(selectedNode.type).fill }} />
                    <span className="text-sm text-slate-700 dark:text-slate-200">{nodeDesign(selectedNode.type).icon} {nodeDesign(selectedNode.type).label}</span>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Risk Score</p>
                  {(() => {
                    const risk = riskScore(selectedNode, fEdges);
                    const riskColor = risk >= 0.7 ? "text-red-500" : risk >= 0.4 ? "text-amber-500" : "text-emerald-500";
                    const riskBg = risk >= 0.7 ? "bg-red-500" : risk >= 0.4 ? "bg-amber-500" : "bg-emerald-500";
                    return (
                      <div className="mt-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-sm font-bold ${riskColor}`}>{(risk * 100).toFixed(0)}%</span>
                          <span className={`text-[10px] font-medium ${riskColor}`}>{risk >= 0.7 ? "HIGH" : risk >= 0.4 ? "MEDIUM" : "LOW"}</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className={`h-full ${riskBg} rounded-full transition-all`} style={{ width: `${risk * 100}%` }} />
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Connections</p>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selectedNode.connections || 0}</p>
                  </div>
                  {selectedNode.cluster_id && (
                    <div>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase">Cluster</p>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selectedNode.cluster_id}</p>
                    </div>
                  )}
                </div>
                {connectedNodes.length > 0 && (
                  <div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase mb-1.5">Connected Entities ({connectedNodes.length})</p>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {connectedNodes.map((c, i) => (
                        <div key={i} className="flex items-center gap-2 text-[10px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-700/30 rounded-lg px-2 py-1.5">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: nodeDesign(c.node!.type).fill }} />
                          <span className="truncate flex-1">{truncateId(c.node!.id, 16)}</span>
                          <span className="text-slate-400 dark:text-slate-500 shrink-0 text-[9px]">{EDGE_DESIGN[c.edge.link_type]?.label || c.edge.link_type}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {evidenceBlocks.length > 0 && (
            <div className="card p-4">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Evidence Blocks</h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {evidenceBlocks.map((block: any, i: number) => (
                  <div key={i} className="p-3 bg-slate-50 dark:bg-slate-700/30 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <p className="text-[10px] font-mono text-primary-500">{block.block_id}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">{block.relationship_type}</p>
                    <p className="text-[10px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">{block.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
