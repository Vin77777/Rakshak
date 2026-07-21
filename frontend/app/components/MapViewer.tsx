"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { YEARLY_DATA, YearData, YearStateData } from "../lib/yearlyData";
import { DISTRICT_COORDS } from "../lib/districtCoords";
import { TYPE_LABELS } from "../lib/constants";
import { sanitizeHtmlForMap } from "../lib/sanitize";
import { useTheme } from "../contexts/ThemeContext";
import { apiGet } from "../lib/api";
import { Calendar, TrendingUp, TrendingDown, MapPin, AlertTriangle, ArrowLeft, Building2, ChevronRight, Radio, BarChart3 } from "lucide-react";

const YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];

const FRAUD_TYPE_COLORS: Record<string, string> = {
  upi_phishing: "#8b5cf6", digital_arrest: "#ef4444", telecom_fraud: "#3b82f6",
  investment_scam: "#f59e0b", bank_fraud: "#06b6d4", identity_theft: "#ec4899",
  job_scam: "#10b981", online_shopping_fraud: "#f97316", lottery_scam: "#a855f7",
  sextortion: "#6366f1",
};

const SEV_COLORS: Record<string, string> = {
  critical: "#dc2626", high: "#ea580c", medium: "#f59e0b", low: "#22c55e",
};
const SEV_COLORS_LIGHT: Record<string, string> = {
  critical: "#b91c1c", high: "#c2410c", medium: "#d97706", low: "#15803d",
};

const TILE_LAYERS = {
  dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  light: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
};

const LABEL_STYLES = {
  dark: "color:#e2e8f0;text-shadow:0 1px 4px rgba(0,0,0,0.8),0 0 8px rgba(0,0,0,0.6);",
  light: "color:#1e293b;text-shadow:0 1px 3px rgba(255,255,255,0.9),0 0 6px rgba(255,255,255,0.7);",
};

function formatNumber(n: number): string {
  if (n >= 100000) return (n / 100000).toFixed(1) + "L";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return n.toString();
}

function getSeverity(cases: number, max: number): string {
  const r = cases / max;
  if (r >= 0.08) return "critical";
  if (r >= 0.05) return "high";
  if (r >= 0.03) return "medium";
  return "low";
}

interface LiveMarker {
  id: string;
  title: string;
  incident_type: string;
  severity: string;
  risk_score: number;
  latitude: number;
  longitude: number;
  location_name: string;
  state: string;
  district: string;
  created_at: string;
}

export default function MapViewer() {
  const { theme } = useTheme();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const [mounted, setMounted] = useState(false);
  const [leafletFailed, setLeafletFailed] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedState, setSelectedState] = useState<YearStateData | null>(null);
  const [drilledState, setDrilledState] = useState<string | null>(null);
  const [hoveredState, setHoveredState] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"cases" | "change">("cases");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [viewMode, setViewMode] = useState<"yearly" | "live">("live");
  const [liveMarkers, setLiveMarkers] = useState<LiveMarker[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [mapZoom, setMapZoom] = useState(5);
  const isDark = theme === "dark";

  const yearData = useMemo(() => YEARLY_DATA.find((y) => y.year === selectedYear)!, [selectedYear]);
  const maxCases = useMemo(() => Math.max(...yearData.states.map((s) => s.cases)), [yearData]);

  const sortedStates = useMemo(() => {
    return [...yearData.states].sort((a, b) =>
      sortBy === "cases"
        ? sortDir === "desc" ? b.cases - a.cases : a.cases - b.cases
        : sortDir === "desc" ? b.yoyChange - a.yoyChange : a.yoyChange - b.yoyChange
    );
  }, [yearData, sortBy, sortDir]);

  useEffect(() => { setMounted(true); }, []);

  const currentMonth = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const todayCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return liveMarkers.filter((m) => m.created_at && m.created_at.startsWith(today)).length;
  }, [liveMarkers]);
  const monthCount = useMemo(() => {
    return liveMarkers.filter((m) => m.created_at && m.created_at.startsWith(currentMonth)).length;
  }, [liveMarkers, currentMonth]);

  const fetchLiveMarkers = useCallback(async (retryCount = 0) => {
    if (viewMode !== "live") return;
    setLiveLoading(true);
    try {
      const data = await apiGet("/live-feed/geo/markers?count=150");
      setLiveMarkers(data.markers || []);
    } catch {
      if (retryCount < 2) {
        setTimeout(() => fetchLiveMarkers(retryCount + 1), 2000);
        return;
      }
    }
    setLiveLoading(false);
  }, [viewMode]);

  useEffect(() => { fetchLiveMarkers(); }, [fetchLiveMarkers]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let destroyed = false;
    let retryCount = 0;

    const initMap = async () => {
      try {
        const L = (await import("leaflet")).default;
        if (mapInstanceRef.current) { mapInstanceRef.current.remove(); mapInstanceRef.current = null; }
        if (!mapRef.current || destroyed) return;

        const map = L.map(mapRef.current, {
          center: [20.5937, 78.9629],
          zoom: 5,
          zoomControl: false,
          attributionControl: false,
          minZoom: 4,
          maxZoom: 14,
        });

        L.control.zoom({ position: "bottomright" }).addTo(map);
        const tileUrl = isDark ? TILE_LAYERS.dark : TILE_LAYERS.light;
        tileLayerRef.current = L.tileLayer(tileUrl, { maxZoom: 18 }).addTo(map);
        markersLayerRef.current = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;

        map.on("zoomend", () => { setMapZoom(map.getZoom()); });

        setTimeout(() => {
          if (!destroyed) {
            map.invalidateSize();
            setMapReady(true);
          }
        }, 200);
      } catch {
        if (!destroyed && retryCount < 3) {
          retryCount++;
          setTimeout(() => initMap(), 1500);
        } else if (!destroyed) {
          setLeafletFailed(true);
        }
      }
    };

    initMap();
    return () => {
      destroyed = true;
      if (mapInstanceRef.current) { mapInstanceRef.current.remove(); mapInstanceRef.current = null; }
    };
  }, []);

  useEffect(() => {
    if (!tileLayerRef.current || !mapInstanceRef.current) return;
    tileLayerRef.current.setUrl(isDark ? TILE_LAYERS.dark : TILE_LAYERS.light);
    setTimeout(() => { mapInstanceRef.current?.invalidateSize(); }, 150);
  }, [isDark]);

  useEffect(() => {
    if (!mapReady || !mapInstanceRef.current) return;
    let cancelled = false;

    const renderMarkers = async () => {
      const L = (await import("leaflet")).default;
      markersLayerRef.current.clearLayers();
      const map = mapInstanceRef.current;
      const labelStyle = isDark ? LABEL_STYLES.dark : LABEL_STYLES.light;
      const sevColors = isDark ? SEV_COLORS : SEV_COLORS_LIGHT;
      const zoom = map.getZoom();

      if (viewMode === "live") {
        if (zoom < 7) {
          map.flyTo([20.5937, 78.9629], 5, { duration: 0.5 });
          const stateGroups: Record<string, LiveMarker[]> = {};
          liveMarkers.forEach((m) => {
            stateGroups[m.state] = stateGroups[m.state] || [];
            stateGroups[m.state].push(m);
          });

          Object.entries(stateGroups).forEach(([state, markers]) => {
            if (cancelled) return;
            const lats = markers.map((m) => m.latitude);
            const lngs = markers.map((m) => m.longitude);
            const avgLat = lats.reduce((a, b) => a + b, 0) / lats.length;
            const avgLng = lngs.reduce((a, b) => a + b, 0) / lngs.length;
            const critCount = markers.filter((m) => m.severity === "critical").length;
            const highCount = markers.filter((m) => m.severity === "high").length;
            const dominant = critCount > highCount ? "critical" : highCount > 0 ? "high" : "medium";
            const color = sevColors[dominant];
            const radius = Math.max(4, Math.min(10, 3 + markers.length * 0.3));

            const circle = L.circleMarker([avgLat, avgLng], {
              radius, fillColor: color, fillOpacity: 0.6, color: color, weight: 1.5, opacity: 0.9,
            });

            const typeCounts: Record<string, number> = {};
            markers.forEach((m) => { typeCounts[m.incident_type] = (typeCounts[m.incident_type] || 0) + 1; });
            const topTypes = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).slice(0, 4);

            circle.bindPopup(`
              <div style="min-width:170px;font-family:Inter,system-ui,sans-serif;color:${isDark ? "#e2e8f0" : "#1e293b"};">
                <div style="font-weight:700;font-size:12px;margin-bottom:4px;">${sanitizeHtmlForMap(state)}</div>
                <div style="font-size:20px;font-weight:800;color:${color};margin-bottom:4px;">${markers.length}</div>
              <div style="font-size:10px;color:${isDark ? "#94a3b8" : "#64748b"};margin-bottom:6px;">incidents reported</div>
              ${topTypes.map(([t, c]) => `<div style="display:flex;align-items:center;gap:5px;margin-bottom:2px;"><span style="width:5px;height:5px;border-radius:50%;background:${FRAUD_TYPE_COLORS[t] || "#6b7280"};"></span><span style="font-size:10px;">${TYPE_LABELS[t] || t}</span><span style="font-size:10px;font-weight:600;margin-left:auto;">${c}</span></div>`).join("")}
              <div style="margin-top:6px;font-size:9px;color:${isDark ? "#64748b" : "#94a3b8"};">Click to zoom into state →</div>
              </div>
            `, { className: "custom-popup", maxWidth: 260 });

            circle.on("click", () => {
              map.flyTo([avgLat, avgLng], 8, { duration: 0.8 });
            });
            circle.addTo(markersLayerRef.current);

            const label = L.divIcon({
              className: "state-label",
              html: `<div style="${labelStyle} font-size:8px;font-weight:600;white-space:nowrap;pointer-events:none;text-align:center;line-height:1.2;">
                <div style="font-size:9px;color:${color};font-weight:700;">${markers.length}</div>
                <div style="font-size:7px;opacity:0.8;">${state.length > 10 ? state.substring(0, 8) + "..." : state}</div>
              </div>`,
              iconSize: [70, 20],
              iconAnchor: [35, -radius - 3],
            });
            L.marker([avgLat, avgLng], { icon: label }).addTo(markersLayerRef.current);
          });
        } else if (zoom < 10) {
          const stateGroups: Record<string, LiveMarker[]> = {};
          liveMarkers.forEach((m) => {
            stateGroups[m.state] = stateGroups[m.state] || [];
            stateGroups[m.state].push(m);
          });

          Object.entries(stateGroups).forEach(([state, markers]) => {
            if (cancelled) return;
            const cityGroups: Record<string, LiveMarker[]> = {};
            markers.forEach((m) => {
              const cityKey = m.district || m.state;
              cityGroups[cityKey] = cityGroups[cityKey] || [];
              cityGroups[cityKey].push(m);
            });

            Object.entries(cityGroups).forEach(([city, cityMarkers]) => {
              if (cancelled) return;
              const avgLat = cityMarkers.reduce((a, m) => a + m.latitude, 0) / cityMarkers.length;
              const avgLng = cityMarkers.reduce((a, m) => a + m.longitude, 0) / cityMarkers.length;
              const critCount = cityMarkers.filter((m) => m.severity === "critical").length;
              const color = critCount > 0 ? sevColors.critical : cityMarkers.length > 3 ? sevColors.high : sevColors.medium;
              const radius = Math.max(3, Math.min(8, 2 + cityMarkers.length * 0.4));

              const circle = L.circleMarker([avgLat, avgLng], {
                radius, fillColor: color, fillOpacity: 0.7, color: color, weight: 1, opacity: 0.85,
              });

              circle.bindPopup(`
                <div style="min-width:160px;font-family:Inter,system-ui,sans-serif;color:${isDark ? "#e2e8f0" : "#1e293b"};">
                  <div style="font-weight:700;font-size:12px;margin-bottom:2px;">${sanitizeHtmlForMap(city)}</div>
                  <div style="font-size:10px;color:${isDark ? "#94a3b8" : "#64748b"};margin-bottom:4px;">${state}</div>
                  <div style="font-size:18px;font-weight:800;color:${color};margin-bottom:4px;">${cityMarkers.length} incidents</div>
                  ${cityMarkers.slice(0, 3).map((m) => `<div style="font-size:9px;padding:2px 0;color:${isDark ? "#94a3b8" : "#64748b"};">• ${m.title.substring(0, 50)}...</div>`).join("")}
                  <div style="margin-top:4px;font-size:9px;color:${isDark ? "#64748b" : "#94a3b8"};">Click to see individual incidents →</div>
                </div>
              `, { className: "custom-popup", maxWidth: 280 });

              circle.on("click", () => {
                map.flyTo([avgLat, avgLng], 12, { duration: 0.8 });
              });
              circle.addTo(markersLayerRef.current);
            });
          });
        } else {
          liveMarkers.forEach((m) => {
            if (cancelled) return;
            const color = sevColors[m.severity] || sevColors.medium;
            const radius = m.severity === "critical" ? 4 : m.severity === "high" ? 3.5 : 3;

            const circle = L.circleMarker([m.latitude, m.longitude], {
              radius, fillColor: color, fillOpacity: 0.85, color: "#fff", weight: 0.8, opacity: 0.95,
            });

            const timeAgo = getTimeAgo(m.created_at);
            circle.bindPopup(`
              <div style="min-width:200px;font-family:Inter,system-ui,sans-serif;color:${isDark ? "#e2e8f0" : "#1e293b"};">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <span style="font-size:10px;padding:2px 6px;border-radius:4px;font-weight:600;background:${color}22;color:${color};">${m.severity.toUpperCase()}</span>
                  <span style="font-size:9px;color:${isDark ? "#64748b" : "#94a3b8"};">${timeAgo}</span>
                </div>
                <div style="font-weight:700;font-size:12px;margin-bottom:4px;line-height:1.3;">${sanitizeHtmlForMap(m.title)}</div>
                <div style="font-size:10px;color:${isDark ? "#94a3b8" : "#64748b"};margin-bottom:6px;">${m.location_name}, ${m.state}</div>
                <div style="display:flex;gap:8px;font-size:10px;">
                  <span style="color:${FRAUD_TYPE_COLORS[m.incident_type] || "#6b7280"};">${TYPE_LABELS[m.incident_type] || m.incident_type}</span>
                  <span style="color:${isDark ? "#64748b" : "#94a3b8"};">Risk: ${(m.risk_score * 100).toFixed(0)}%</span>
                </div>
              </div>
            `, { className: "custom-popup", maxWidth: 300 });

            circle.addTo(markersLayerRef.current);
          });
        }
      } else {
        if (drilledState) {
          const stateData = yearData.states.find((s) => s.state === drilledState);
          if (!stateData) return;
          const coords = DISTRICT_COORDS[drilledState] || {};
          const maxDistrict = Math.max(...stateData.topDistricts.map((d) => d.count));
          map.flyTo([stateData.lat, stateData.lng], 7, { duration: 0.8 });

          stateData.topDistricts.forEach((dist) => {
            if (cancelled) return;
            const dc = coords[dist.district];
            if (!dc) return;
            const severity = getSeverity(dist.count, maxDistrict);
            const color = sevColors[severity];
            const radius = Math.max(4, Math.min(10, (dist.count / maxDistrict) * 10));

            const circle = L.circleMarker([dc[0], dc[1]], {
              radius, fillColor: color, fillOpacity: 0.65, color: color, weight: 1.5, opacity: 0.9,
            });

            const pulse = L.circleMarker([dc[0], dc[1]], {
              radius: radius + 5, fillColor: "transparent", fillOpacity: 0,
              color: color, weight: 1, opacity: 0.25, dashArray: "4 4",
            });

            const pct = ((dist.count / stateData.cases) * 100).toFixed(1);
            circle.bindPopup(`
              <div style="min-width:170px;font-family:Inter,system-ui,sans-serif;color:${isDark ? "#e2e8f0" : "#1e293b"};">
                <div style="font-weight:700;font-size:12px;margin-bottom:2px;">${sanitizeHtmlForMap(dist.district)}</div>
                <div style="font-size:10px;color:${isDark ? "#94a3b8" : "#64748b"};margin-bottom:4px;">${drilledState}</div>
                <div style="font-size:18px;font-weight:800;color:${color};margin-bottom:3px;">${dist.count.toLocaleString("en-IN")}</div>
                <div style="font-size:10px;color:${isDark ? "#94a3b8" : "#64748b"};margin-bottom:4px;">cases (${pct}% of state)</div>
                <span style="font-size:9px;padding:2px 5px;border-radius:4px;font-weight:600;background:${color}22;color:${color};">${severity.toUpperCase()}</span>
              </div>
            `, { className: "custom-popup", maxWidth: 240 });

            circle.addTo(markersLayerRef.current);
            pulse.addTo(markersLayerRef.current);

            const label = L.divIcon({
              className: "district-label",
              html: `<div style="${labelStyle} font-size:8px;font-weight:600;white-space:nowrap;pointer-events:none;text-align:center;line-height:1.2;">
                <div style="font-size:8px;color:${color};">${formatNumber(dist.count)}</div>
                <div style="font-size:7px;opacity:0.85;">${dist.district.length > 12 ? dist.district.substring(0, 10) + "..." : dist.district}</div>
              </div>`,
              iconSize: [80, 18],
              iconAnchor: [40, -radius - 3],
            });
            L.marker([dc[0], dc[1]], { icon: label }).addTo(markersLayerRef.current);
          });

          const stateLabel = L.divIcon({
            className: "state-center-label",
            html: `<div style="${labelStyle} font-size:11px;font-weight:800;white-space:nowrap;pointer-events:none;text-align:center;background:${isDark ? "rgba(15,23,42,0.85)" : "rgba(255,255,255,0.9)"};padding:4px 10px;border-radius:8px;border:1px solid ${isDark ? "rgba(56,189,248,0.3)" : "rgba(59,130,246,0.3)"};">
              ${drilledState} — ${stateData.cases.toLocaleString("en-IN")} cases
            </div>`,
            iconSize: [200, 28],
            iconAnchor: [100, -35],
          });
          L.marker([stateData.lat, stateData.lng], { icon: stateLabel }).addTo(markersLayerRef.current);

        } else {
          map.flyTo([20.5937, 78.9629], 5, { duration: 0.8 });

          yearData.states.forEach((state) => {
            if (cancelled) return;
            const severity = getSeverity(state.cases, maxCases);
            const color = sevColors[severity];
            const radius = Math.max(5, Math.min(14, (state.cases / maxCases) * 14));

            const circle = L.circleMarker([state.lat, state.lng], {
              radius, fillColor: color, fillOpacity: 0.55, color: color, weight: 1.5, opacity: 0.85,
            });

            const pulse = L.circleMarker([state.lat, state.lng], {
              radius: radius + 5, fillColor: "transparent", fillOpacity: 0,
              color: color, weight: 1, opacity: 0.25, dashArray: "4 4",
            });

            const yoyHtml = state.yoyChange !== 0
              ? `<span style="font-size:10px;color:${state.yoyChange > 0 ? "#ef4444" : "#22c55e"};">${state.yoyChange > 0 ? "▲" : "▼"} ${Math.abs(state.yoyChange)}%</span>`
              : "";

            circle.bindPopup(`
              <div style="min-width:180px;font-family:Inter,system-ui,sans-serif;color:${isDark ? "#e2e8f0" : "#1e293b"};">
                <div style="font-weight:700;font-size:12px;margin-bottom:3px;">${sanitizeHtmlForMap(state.state)}</div>
                <div style="font-size:18px;font-weight:800;color:${color};margin-bottom:4px;">${state.cases.toLocaleString("en-IN")}</div>
                <div style="font-size:10px;color:${isDark ? "#94a3b8" : "#64748b"};margin-bottom:6px;">cases in ${selectedYear}</div>
                <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">
                  <span style="font-size:9px;padding:2px 5px;border-radius:4px;font-weight:600;background:${color}22;color:${color};">${severity.toUpperCase()}</span>
                  ${yoyHtml}
                </div>
                ${state.topTypes.slice(0, 3).map((t) => `<div style="display:flex;align-items:center;gap:5px;margin-bottom:2px;"><span style="width:5px;height:5px;border-radius:50%;background:${FRAUD_TYPE_COLORS[t.type] || "#6b7280"};"></span><span style="font-size:10px;">${TYPE_LABELS[t.type] || t.type}</span><span style="font-size:10px;font-weight:600;margin-left:auto;">${t.count.toLocaleString("en-IN")}</span></div>`).join("")}
                <div style="margin-top:6px;font-size:9px;color:${isDark ? "#64748b" : "#94a3b8"};">Click to drill down →</div>
              </div>
            `, { className: "custom-popup", maxWidth: 260 });

            circle.on("click", () => { setSelectedState(state); setDrilledState(state.state); });
            circle.on("mouseover", function (this: any) { this.setStyle({ fillOpacity: 0.75, weight: 2.5 }); setHoveredState(state.state); });
            circle.on("mouseout", function (this: any) { this.setStyle({ fillOpacity: 0.55, weight: 1.5 }); setHoveredState(null); });
            circle.addTo(markersLayerRef.current);
            pulse.addTo(markersLayerRef.current);

            const label = L.divIcon({
              className: "state-label",
              html: `<div style="${labelStyle} font-size:8px;font-weight:600;white-space:nowrap;pointer-events:none;text-align:center;line-height:1.2;">
                <div style="font-size:8px;color:${color};font-weight:700;">${formatNumber(state.cases)}</div>
                <div style="font-size:7px;opacity:0.8;">${state.state.length > 10 ? state.state.substring(0, 8) + "..." : state.state}</div>
              </div>`,
              iconSize: [70, 18],
              iconAnchor: [35, -radius - 3],
            });
            L.marker([state.lat, state.lng], { icon: label }).addTo(markersLayerRef.current);
          });
        }
      }
    };

    renderMarkers();
    return () => { cancelled = true; };
  }, [yearData, maxCases, mapReady, selectedYear, drilledState, isDark, viewMode, liveMarkers]);

  const handleBackToNational = () => { setDrilledState(null); setSelectedState(null); };
  const handleSort = (col: "cases" | "change") => {
    if (sortBy === col) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else { setSortBy(col); setSortDir("desc"); }
  };

  const drilledStateData = useMemo(() => {
    if (!drilledState) return null;
    return yearData.states.find((s) => s.state === drilledState) || null;
  }, [drilledState, yearData]);

  const stateRank = useMemo(() => {
    if (!selectedState) return -1;
    return sortedStates.findIndex((s) => s.state === selectedState.state) + 1;
  }, [selectedState, sortedStates]);

  const zoomLabel = mapZoom < 7 ? "National" : mapZoom < 10 ? "State / Regional" : "City / District";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary-400" />
            {viewMode === "live" ? "Live Cybercrime Map" : drilledState ? `${drilledState} District View` : "India Cybercrime Heatmap"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {viewMode === "live"
              ? `Real-time incident feed from NCRB patterns • Zoom: ${zoomLabel}`
              : drilledState
                ? `District-level breakdown for ${drilledState} in ${selectedYear}`
                : `${yearData.nationalTotal.toLocaleString("en-IN")} total cases across ${yearData.states.length} states in ${selectedYear}`
            }
          </p>
        </div>
        <div className="flex items-center gap-2">
          {drilledState && (
            <button onClick={handleBackToNational} className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-primary-500 hover:text-primary-600 bg-primary-500/10 hover:bg-primary-500/15 rounded-lg transition-all">
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700/50">
        <button onClick={() => setViewMode("live")} className={`flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-all ${viewMode === "live" ? "bg-primary-500 text-white shadow-lg shadow-primary-500/25" : "text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700/50"}`}>
          <Radio className="w-3.5 h-3.5" /> Live Incidents {liveLoading && <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />}
        </button>
        <button onClick={() => setViewMode("yearly")} className={`flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-all ${viewMode === "yearly" ? "bg-primary-500 text-white shadow-lg shadow-primary-500/25" : "text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700/50"}`}>
          <BarChart3 className="w-3.5 h-3.5" /> Yearly Stats
        </button>
      </div>

      {viewMode === "yearly" && (
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700/50 overflow-x-auto">
          {YEARS.map((year) => {
            const yd = YEARLY_DATA.find((y) => y.year === year)!;
            const isActive = selectedYear === year;
            return (
              <button key={year} onClick={() => { setSelectedYear(year); if (drilledState) setDrilledState(null); }}
                className={`flex-1 min-w-[72px] px-3 py-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${isActive ? "bg-primary-500 text-white shadow-lg shadow-primary-500/25" : "text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700/50"}`}>
                <div>{year}</div>
                <div className={`text-[10px] mt-0.5 font-medium ${isActive ? "text-primary-100" : "text-slate-400 dark:text-slate-500"}`}>{formatNumber(yd.nationalTotal)}</div>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {viewMode === "live" ? (
          <>
            <div className="card p-4"><p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">This Month (Nationwide)</p><p className="text-2xl font-bold text-rakshak-blue dark:text-primary-400 mt-1">{monthCount}</p></div>
            <div className="card p-4"><p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">Today</p><p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{todayCount}</p></div>
            <div className="card p-4"><p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">Critical</p><p className="text-2xl font-bold text-red-500 mt-1">{liveMarkers.filter((m) => m.severity === "critical").length}</p></div>
            <div className="card p-4"><p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">States Covered</p><p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{new Set(liveMarkers.map((m) => m.state)).size}</p></div>
          </>
        ) : (
          <>
            <div className="card p-4">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">{drilledState ? "State Total" : "National Total"}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{(drilledStateData ? drilledStateData.cases : yearData.nationalTotal).toLocaleString("en-IN")}</p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">{drilledState ? "Districts" : "States Affected"}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{drilledStateData ? drilledStateData.topDistricts.length : yearData.states.length}</p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">{drilledState ? "Most Affected" : "Top State"}</p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 truncate">{drilledStateData ? drilledStateData.topDistricts[0]?.district : sortedStates[0]?.state}</p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-medium">{drilledState ? "Avg per District" : "Avg per State"}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{drilledStateData ? Math.round(drilledStateData.cases / drilledStateData.topDistricts.length).toLocaleString("en-IN") : Math.round(yearData.nationalTotal / yearData.states.length).toLocaleString("en-IN")}</p>
            </div>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className={`lg:col-span-2 relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/50 h-[560px] ${isDark ? "bg-[#0a0f1e]" : "bg-[#d5dde8]"}`}>
          {mounted && !leafletFailed && <div ref={mapRef} className="w-full h-full" />}
          {leafletFailed && (
            <div className="absolute inset-0 flex items-center justify-center z-[1000]">
              <div className="text-center">
                <AlertTriangle className="w-10 h-10 text-yellow-400 mx-auto mb-3" />
                <p className="text-sm text-slate-300 mb-2">Failed to load map</p>
                <button onClick={() => window.location.reload()} className="text-xs text-primary-400 hover:underline">Reload</button>
              </div>
            </div>
          )}

          <div className={`absolute top-3 right-3 z-[500] backdrop-blur-sm rounded-lg p-3 border ${isDark ? "bg-slate-900/90 border-slate-700/50" : "bg-white/90 border-slate-300"}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider mb-2 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              {viewMode === "live" ? `Live: ${zoomLabel}` : drilledState ? "District Severity" : "Severity Scale"}
            </p>
            <div className="space-y-1.5">
              {[
                { label: viewMode === "live" ? "Critical / High" : "Critical (>8%)", color: SEV_COLORS.critical },
                { label: viewMode === "live" ? "Medium" : "High (5-8%)", color: SEV_COLORS.high },
                { label: viewMode === "live" ? "Low" : "Medium (3-5%)", color: SEV_COLORS.medium },
                { label: "Lower", color: SEV_COLORS.low },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full border-2" style={{ borderColor: s.color, backgroundColor: s.color + "33" }} />
                  <span className={`text-[10px] ${isDark ? "text-slate-300" : "text-slate-600"}`}>{s.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={`absolute bottom-3 left-3 z-[500] backdrop-blur-sm rounded-lg px-3 py-2 border ${isDark ? "bg-slate-900/90 border-slate-700/50" : "bg-white/90 border-slate-300"}`}>
            <span className={`text-[10px] font-mono ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              {viewMode === "live"
                ? `${liveMarkers.length} live incidents | ${zoomLabel} | Zoom ${mapZoom}`
                : drilledState
                  ? `${drilledState} | ${drilledStateData?.topDistricts.length} districts | ${drilledStateData?.cases.toLocaleString("en-IN")} cases`
                  : `${yearData.states.length} states | ${yearData.nationalTotal.toLocaleString("en-IN")} cases | ${selectedYear}`
              }
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {viewMode === "live" ? (
            <div className="card p-4 max-h-[560px] overflow-y-auto">
              <h3 className={`text-xs font-semibold uppercase tracking-wider mb-3 ${isDark ? "text-slate-400" : "text-slate-500"}`}>Recent Incidents</h3>
              <div className="space-y-2">
                {liveMarkers.slice(0, 25).map((m) => {
                  const color = SEV_COLORS[m.severity] || SEV_COLORS.medium;
                  return (
                    <div key={m.id} className={`p-2.5 rounded-lg transition-all cursor-pointer ${isDark ? "hover:bg-slate-700/30" : "hover:bg-slate-50"}`}
                      onClick={() => { if (mapInstanceRef.current) mapInstanceRef.current.flyTo([m.latitude, m.longitude], 12, { duration: 0.8 }); }}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span className={`text-[10px] font-semibold flex-1 truncate ${isDark ? "text-slate-200" : "text-slate-800"}`}>{m.title.length > 40 ? m.title.substring(0, 38) + "..." : m.title}</span>
                      </div>
                      <div className="flex items-center justify-between ml-4">
                        <span className="text-[9px]" style={{ color: FRAUD_TYPE_COLORS[m.incident_type] || "#6b7280" }}>{TYPE_LABELS[m.incident_type] || m.incident_type}</span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${isDark ? "bg-slate-700/50" : "bg-slate-100"}`} style={{ color }}>{m.state}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="card p-4 max-h-[560px] overflow-y-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? "text-slate-400" : "text-slate-500"}`}>{drilledState ? "District Rankings" : "State Rankings"}</h3>
                {!drilledState && (
                  <div className="flex items-center gap-1">
                    <button onClick={() => handleSort("cases")} className={`text-[10px] px-2 py-0.5 rounded ${sortBy === "cases" ? "bg-primary-500/20 text-primary-400" : "text-slate-400"}`}>Cases {sortBy === "cases" ? (sortDir === "desc" ? "↓" : "↑") : ""}</button>
                    <button onClick={() => handleSort("change")} className={`text-[10px] px-2 py-0.5 rounded ${sortBy === "change" ? "bg-primary-500/20 text-primary-400" : "text-slate-400"}`}>YoY {sortBy === "change" ? (sortDir === "desc" ? "↓" : "↑") : ""}</button>
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                {drilledState && drilledStateData ? (
                  drilledStateData.topDistricts.map((dist, idx) => {
                    const maxDist = drilledStateData.topDistricts[0].count;
                    const severity = getSeverity(dist.count, maxDist);
                    const color = SEV_COLORS[severity];
                    const pct = (dist.count / maxDist) * 100;
                    return (
                      <div key={dist.district} className={`p-2.5 rounded-lg ${isDark ? "hover:bg-slate-700/30" : "hover:bg-slate-50"}`}>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className={`text-[10px] font-bold w-4 ${isDark ? "text-slate-500" : "text-slate-400"}`}>{idx + 1}</span>
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <span className={`text-xs font-semibold flex-1 truncate ${isDark ? "text-slate-200" : "text-slate-800"}`}>{dist.district}</span>
                          <span className="text-xs font-bold" style={{ color }}>{dist.count.toLocaleString("en-IN")}</span>
                        </div>
                        <div className="ml-6">
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? "bg-slate-700" : "bg-slate-200"}`}>
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                          </div>
                          <span className={`text-[9px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>{((dist.count / drilledStateData.cases) * 100).toFixed(1)}% of state</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  sortedStates.map((state, idx) => {
                    const severity = getSeverity(state.cases, maxCases);
                    const color = SEV_COLORS[severity];
                    const pct = (state.cases / maxCases) * 100;
                    const isSelected = selectedState?.state === state.state;
                    return (
                      <div key={state.state} onClick={() => { setSelectedState(state); setDrilledState(state.state); }}
                        className={`p-2.5 rounded-lg cursor-pointer transition-all ${isSelected ? "bg-primary-500/10 border border-primary-500/30" : isDark ? "hover:bg-slate-700/30" : "hover:bg-slate-50"}`}>
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className={`text-[10px] font-bold w-4 ${isDark ? "text-slate-500" : "text-slate-400"}`}>{idx + 1}</span>
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                          <span className={`text-xs font-semibold flex-1 truncate ${isDark ? "text-slate-200" : "text-slate-800"}`}>{state.state}</span>
                          <span className="text-xs font-bold" style={{ color }}>{formatNumber(state.cases)}</span>
                        </div>
                        <div className="ml-6">
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? "bg-slate-700" : "bg-slate-200"}`}>
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                          </div>
                          <div className="flex items-center justify-between mt-0.5">
                            <span className={`text-[9px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>{state.cases.toLocaleString("en-IN")} cases</span>
                            {state.yoyChange !== 0 && <span className={`text-[9px] font-medium ${state.yoyChange > 0 ? "text-red-400" : "text-emerald-400"}`}>{state.yoyChange > 0 ? "▲" : "▼"} {Math.abs(state.yoyChange)}%</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {viewMode === "yearly" && selectedState && !drilledState && (
        <div className="card p-5 animate-slide-up">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: SEV_COLORS[getSeverity(selectedState.cases, maxCases)] }} />
                {selectedState.state}
                {stateRank > 0 && <span className="text-xs font-normal text-slate-400">#{stateRank} by cases</span>}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedState.cases.toLocaleString("en-IN")} cybercrime cases in {selectedYear}
                {selectedState.yoyChange !== 0 && <span className={`ml-2 font-medium ${selectedState.yoyChange > 0 ? "text-red-500" : "text-emerald-500"}`}>({selectedState.yoyChange > 0 ? "+" : ""}{selectedState.yoyChange}% YoY)</span>}
              </p>
            </div>
            <button onClick={() => setSelectedState(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"><svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg></button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Top Fraud Types</h4>
              <div className="space-y-2">
                {selectedState.topTypes.map((t) => {
                  const pct = (t.count / selectedState.topTypes[0].count) * 100;
                  return (<div key={t.type}><div className="flex items-center justify-between mb-0.5"><span className="text-xs text-slate-700 dark:text-slate-300">{TYPE_LABELS[t.type] || t.type}</span><span className="text-xs font-bold text-slate-900 dark:text-white">{t.count.toLocaleString("en-IN")}</span></div><div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: FRAUD_TYPE_COLORS[t.type] || "#6b7280" }} /></div></div>);
                })}
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Top Districts</h4>
              <div className="space-y-2">
                {selectedState.topDistricts.map((d) => {
                  const pct = (d.count / selectedState.topDistricts[0].count) * 100;
                  return (<div key={d.district}><div className="flex items-center justify-between mb-0.5"><span className="text-xs text-slate-700 dark:text-slate-300">{d.district}</span><span className="text-xs font-bold text-slate-900 dark:text-white">{d.count.toLocaleString("en-IN")}</span></div><div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden"><div className="h-full bg-primary-500 rounded-full" style={{ width: `${pct}%` }} /></div></div>);
                })}
              </div>
              <button onClick={() => setDrilledState(selectedState.state)} className="mt-3 flex items-center gap-1 text-xs text-primary-500 hover:text-primary-400 font-medium"><Building2 className="w-3 h-3" /> View on map <ChevronRight className="w-3 h-3" /></button>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Fraud Breakdown</h4>
              <div className="space-y-1.5">
                {selectedState.topTypes.map((t) => {
                  const total = selectedState.topTypes.reduce((s, x) => s + x.count, 0);
                  return (<div key={t.type} className="flex items-center gap-2"><span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: FRAUD_TYPE_COLORS[t.type] || "#6b7280" }} /><span className="text-[10px] text-slate-600 dark:text-slate-300 flex-1">{TYPE_LABELS[t.type] || t.type}</span><span className="text-[10px] font-bold text-slate-900 dark:text-white">{((t.count / total) * 100).toFixed(1)}%</span></div>);
                })}
              </div>
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700/50">
                <div className="flex items-center gap-2 text-[10px] text-slate-400"><Calendar className="w-3 h-3" /><span>Data: NCRB / I4C Annual Reports</span></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === "yearly" && (
        <div className="card p-4">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Year-over-Year National Trend</h3>
          <div className="flex items-end gap-1 h-28">
            {YEARLY_DATA.map((yd) => {
              const maxNat = Math.max(...YEARLY_DATA.map((y) => y.nationalTotal));
              const h = (yd.nationalTotal / maxNat) * 100;
              const isActive = yd.year === selectedYear;
              return (
                <button key={yd.year} onClick={() => { setSelectedYear(yd.year); if (drilledState) setDrilledState(null); }} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="w-full relative" style={{ height: `${h}%` }}><div className={`absolute bottom-0 w-full rounded-t transition-all ${isActive ? "bg-primary-500" : isDark ? "bg-slate-600 group-hover:bg-primary-400/50" : "bg-slate-300 group-hover:bg-primary-400/50"}`} style={{ height: "100%" }} /></div>
                  <span className={`text-[9px] font-medium ${isActive ? "text-primary-500" : "text-slate-400"}`}>{yd.year}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function getTimeAgo(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  } catch {
    return "recent";
  }
}
