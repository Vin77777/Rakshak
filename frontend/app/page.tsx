"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Search,
  Banknote,
  Network,
  RefreshCw,
  Clock,
  AlertTriangle,
  TrendingUp,
  Activity,
  Cpu,
} from "lucide-react";
import { apiGet } from "./lib/api";
import { useAuth } from "./contexts/AuthContext";
import { TYPE_LABELS } from "./lib/constants";

interface DashboardData {
  total_incidents: number;
  active_investigations: number;
  incidents_today: number;
  total_complaints: number;
  total_currency_scans: number;
  counterfeit_detected: number;
  scam_networks_identified: number;
  high_risk_entities: number;
  state_wise_breakdown: Record<string, number>;
  type_wise_breakdown: Record<string, number>;
  severity_distribution: Record<string, number>;
  recent_incidents: Array<{
    id: string;
    title: string;
    incident_type: string;
    severity: string;
    status: string;
    risk_score: number;
    state: string;
    created_at: string;
  }>;
}

const SEV_DOT: Record<string, string> = {
  critical: "bg-severity-danger",
  high: "bg-severity-warn",
  medium: "bg-neutral-400",
  low: "bg-severity-ok",
};

const SEV_TEXT: Record<string, string> = {
  critical: "text-severity-danger",
  high: "text-severity-warn",
  medium: "text-neutral-500",
  low: "text-severity-ok",
};

const SEV_BG: Record<string, string> = {
  critical: "bg-severity-danger-soft text-severity-danger",
  high: "bg-severity-warn-soft text-severity-warn",
  medium: "bg-neutral-100 text-neutral-600",
  low: "bg-severity-ok-soft text-severity-ok",
};

function SkeletonCard() {
  return (
    <div className="stat-card animate-pulse">
      <div className="h-3 bg-neutral-200 dark:bg-surface-3 rounded w-20" />
      <div className="h-7 bg-neutral-200 dark:bg-surface-3 rounded w-14 mt-2" />
    </div>
  );
}

function SkeletonTable() {
  return (
    <div className="card animate-pulse">
      <div className="card-header">
        <div className="h-3 bg-neutral-200 dark:bg-surface-3 rounded w-28" />
      </div>
      {[...Array(5)].map((_, i) => (
        <div key={i} className="px-5 py-3 border-b border-neutral-100 dark:border-[var(--border)] flex items-center gap-4">
          <div className="flex-1 space-y-1.5">
            <div className="h-3 bg-neutral-200 dark:bg-surface-3 rounded w-3/4" />
            <div className="h-2.5 bg-neutral-200 dark:bg-surface-3 rounded w-1/2" />
          </div>
          <div className="h-5 bg-neutral-200 dark:bg-surface-3 rounded-full w-14" />
        </div>
      ))}
    </div>
  );
}

function SeverityBar({ data }: { data: Record<string, number> }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0) || 1;
  const order = ["critical", "high", "medium", "low"] as const;
  const barColors: Record<string, string> = {
    critical: "bg-severity-danger",
    high: "bg-severity-warn",
    medium: "bg-neutral-400",
    low: "bg-severity-ok",
  };

  return (
    <div className="card p-5">
      <h3 className="text-card-title uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
        Severity Distribution
      </h3>
      <div className="flex rounded overflow-hidden h-1.5 mb-3">
        {order.map((sev) => {
          const count = data[sev] || 0;
          const pct = (count / total) * 100;
          return pct > 0 ? (
            <div key={sev} className={`${barColors[sev]} transition-all duration-500`} style={{ width: `${pct}%` }} title={`${sev}: ${count}`} />
          ) : null;
        })}
      </div>
      <div className="flex flex-wrap gap-4">
        {order.map((sev) => (
          <div key={sev} className="flex items-center gap-1.5 text-caption" style={{ color: "var(--text-muted)" }}>
            <span className={`w-2 h-2 rounded-full ${barColors[sev]}`} />
            <span className="capitalize">{sev}</span>
            <span className="font-mono" style={{ color: "var(--text-muted)" }}>{data[sev] || 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TypeBreakdown({ data }: { data: Record<string, number> }) {
  const sorted = Object.entries(data).sort(([, a], [, b]) => b - a);
  const max = sorted.length > 0 ? sorted[0][1] : 1;

  return (
    <div className="card p-5">
      <h3 className="text-card-title uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
        Incidents by Type
      </h3>
      <div className="space-y-2.5">
        {sorted.slice(0, 8).map(([type, count]) => (
          <div key={type} className="flex items-center gap-3">
            <span className="text-caption w-32 truncate" style={{ color: "var(--text-muted)" }}>
              {TYPE_LABELS[type] || type}
            </span>
            <div className="flex-1 bg-neutral-100 dark:bg-surface-2 rounded-full h-1.5">
              <div
                className="bg-brand-500 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${(count / max) * 100}%` }}
              />
            </div>
            <span className="text-caption font-mono w-8 text-right" style={{ color: "var(--text-secondary)" }}>
              {count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function StateBreakdown({ data }: { data: Record<string, number> }) {
  const sorted = Object.entries(data).sort(([, a], [, b]) => b - a);
  const max = sorted.length > 0 ? sorted[0][1] : 1;

  return (
    <div className="card p-5">
      <h3 className="text-card-title uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
        State-wise Breakdown
      </h3>
      <div className="space-y-2">
        {sorted.map(([state, count]) => (
          <div key={state} className="flex items-center gap-3">
            <span className="text-caption w-28 truncate" style={{ color: "var(--text-muted)" }}>{state}</span>
            <div className="flex-1 bg-neutral-100 dark:bg-surface-2 rounded-full h-1.5">
              <div
                className="bg-brand-500 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${(count / max) * 100}%` }}
              />
            </div>
            <span className="text-caption font-mono w-8 text-right" style={{ color: "var(--text-secondary)" }}>
              {count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RecentIncidents({ incidents }: { incidents: DashboardData["recent_incidents"] }) {
  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <h3 className="text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
          Recent Incidents
        </h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-body">
          <thead>
            <tr className="border-b border-neutral-100 dark:border-[var(--border)]">
              <th className="text-left px-5 py-2.5 text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Title</th>
              <th className="text-left px-5 py-2.5 text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Type</th>
              <th className="text-left px-5 py-2.5 text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Severity</th>
              <th className="text-left px-5 py-2.5 text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>State</th>
              <th className="text-left px-5 py-2.5 text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-[var(--border)]">
            {incidents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-caption" style={{ color: "var(--text-muted)" }}>
                  No incidents recorded yet
                </td>
              </tr>
            ) : (
              incidents.map((inc) => (
                <Link key={inc.id} href={`/incident/${inc.id}`} legacyBehavior>
                  <tr className="hover:bg-neutral-50 dark:hover:bg-[var(--surface-2)] transition-colors cursor-pointer">
                    <td className="px-5 py-3 font-medium max-w-[280px] truncate" style={{ color: "var(--text-primary)" }}>{inc.title}</td>
                    <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>
                      {TYPE_LABELS[inc.incident_type] || inc.incident_type}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize ${SEV_TEXT[inc.severity] || "text-neutral-500"}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${SEV_DOT[inc.severity] || "bg-neutral-400"}`} />
                        {inc.severity}
                      </span>
                    </td>
                    <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{inc.state || "-"}</td>
                    <td className="px-5 py-3 text-caption whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      {new Date(inc.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                  </tr>
                </Link>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { token } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [threatData, setThreatData] = useState<any>(null);
  const [mlMetrics, setMlMetrics] = useState<any>(null);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await apiGet("/dashboard/stats", token || undefined);
      setData(json);
      setLastUpdated(new Date());
      try {
        const [threats, mlData] = await Promise.all([
          apiGet("/threats/live-counter"),
          apiGet("/analysis/ml-metrics").catch(() => null),
        ]);
        setThreatData(threats);
        setMlMetrics(mlData);
      } catch {}
    } catch (err: any) {
      setError(err.message || "Failed to fetch dashboard data");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

  useEffect(() => {
    if (!token) return;
    const interval = setInterval(fetchDashboard, 300000);
    return () => clearInterval(interval);
  }, [fetchDashboard, token]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-24 bg-neutral-100 dark:bg-surface-1 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SkeletonCard /><SkeletonCard />
        </div>
        <SkeletonTable />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-center">
        <AlertTriangle className="w-10 h-10 text-severity-danger mb-3" style={{ strokeWidth: 1.5 }} />
        <h3 className="text-lg font-semibold mb-1" style={{ color: "var(--text-primary)" }}>Failed to load dashboard</h3>
        <p className="text-body mb-4 max-w-md" style={{ color: "var(--text-muted)" }}>{error}</p>
        <button onClick={fetchDashboard} className="btn-primary">
          <RefreshCw className="w-4 h-4" style={{ strokeWidth: 1.5 }} />
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const threatLevel = threatData?.threat_level?.toLowerCase() || "moderate";
  const isCriticalThreat = threatLevel === "critical" || threatLevel === "high";

  return (
    <div className="space-y-5 animate-fade-in">
      {/* ── Tier 0: Welcome bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-display font-bold" style={{ color: "var(--text-primary)" }}>
            Dashboard
          </h1>
          <p className="text-body mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Real-time cybercrime intelligence for India
          </p>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <button
            onClick={fetchDashboard}
            disabled={loading}
            className="flex items-center gap-1.5 text-caption font-medium transition-colors disabled:opacity-50"
            style={{ color: "var(--text-muted)" }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} style={{ strokeWidth: 1.5 }} />
            Refresh
          </button>
          <div className="flex items-center gap-1.5 text-caption" style={{ color: "var(--text-muted)" }}>
            <Clock className="w-3.5 h-3.5" style={{ strokeWidth: 1.5 }} />
            {lastUpdated ? lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "N/A"}
          </div>
        </div>
      </div>

      {/* ── Tier 1: Threat hero banner ── */}
      {threatData && (
        <div
          className={`rounded-xl p-5 border ${
            isCriticalThreat
              ? "bg-severity-danger-soft dark:bg-severity-danger-surface border-severity-danger/20 dark:border-severity-danger-dark/20"
              : "bg-severity-warn-soft dark:bg-severity-warn-surface border-severity-warn/20 dark:border-severity-warn-dark/20"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex items-center gap-3 shrink-0">
              <ShieldAlert
                className={`w-5 h-5 ${isCriticalThreat ? "text-severity-danger" : "text-severity-warn"}`}
                style={{ strokeWidth: 1.5 }}
              />
              <span className={`text-body font-semibold ${isCriticalThreat ? "text-severity-danger" : "text-severity-warn"}`}>
                Threat Level: {threatData.threat_level?.toUpperCase()}
              </span>
              <span className={`w-2 h-2 rounded-full ${isCriticalThreat ? "bg-severity-danger" : "bg-severity-warn"} animate-pulse`} />
            </div>

            <div className="flex items-center gap-6 sm:ml-auto">
              <div className="text-center">
                <p className="text-stat font-bold" style={{ color: isCriticalThreat ? "var(--danger)" : "var(--warn)" }}>
                  {threatData.active_threats}
                </p>
                <p className="text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Active Threats</p>
              </div>
              <div className="w-px h-8 bg-neutral-200 dark:bg-[var(--border)]" />
              <div className="text-center">
                <p className="text-stat font-bold" style={{ color: "var(--text-primary)" }}>{threatData.recent_reports_24h}</p>
                <p className="text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Reports (24h)</p>
              </div>
              <div className="w-px h-8 bg-neutral-200 dark:bg-[var(--border)]" />
              <div className="text-center">
                <p className="text-stat font-bold" style={{ color: "var(--text-primary)" }}>{threatData.total_reports}</p>
                <p className="text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Total Reports</p>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t flex items-center gap-3" style={{ borderColor: isCriticalThreat ? "rgba(220,38,38,0.1)" : "rgba(217,119,6,0.1)" }}>
            <Link href="/report-scam" className="text-caption font-medium underline transition-colors" style={{ color: "var(--text-secondary)" }}>
              Report a scam
            </Link>
            <span className="text-caption" style={{ color: "var(--text-muted)" }}>|</span>
            <span className="text-caption" style={{ color: "var(--text-muted)" }}>
              Top threat: {threatData.top_threat_type?.replace(/_/g, " ")}
            </span>
          </div>
        </div>
      )}

      {/* ── Tier 2: Stat cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card group">
          <div className="flex items-center justify-between">
            <div>
              <p className="stat-label">Total Incidents</p>
              <p className="stat-value mt-1">{data.total_incidents.toLocaleString()}</p>
              <p className="text-caption mt-1" style={{ color: "var(--text-muted)" }}>{data.incidents_today || 0} today</p>
            </div>
            <AlertTriangle className="w-5 h-5 text-neutral-300 dark:text-surface-4 transition-colors group-hover:text-severity-danger" style={{ strokeWidth: 1.5 }} />
          </div>
        </div>

        <div className="stat-card group">
          <div className="flex items-center justify-between">
            <div>
              <p className="stat-label">Active Investigations</p>
              <p className="stat-value mt-1">{data.active_investigations.toLocaleString()}</p>
              <p className="text-caption mt-1" style={{ color: "var(--text-muted)" }}>Ongoing</p>
            </div>
            <Search className="w-5 h-5 text-neutral-300 dark:text-surface-4 transition-colors group-hover:text-brand-500" style={{ strokeWidth: 1.5 }} />
          </div>
        </div>

        <div className="stat-card group">
          <div className="flex items-center justify-between">
            <div>
              <p className="stat-label">Currency Scans</p>
              <p className="stat-value mt-1">{data.total_currency_scans.toLocaleString()}</p>
              <p className="text-caption mt-1" style={{ color: "var(--text-muted)" }}>{data.counterfeit_detected} counterfeit</p>
            </div>
            <Banknote className="w-5 h-5 text-neutral-300 dark:text-surface-4 transition-colors group-hover:text-severity-ok" style={{ strokeWidth: 1.5 }} />
          </div>
        </div>

        <div className="stat-card group">
          <div className="flex items-center justify-between">
            <div>
              <p className="stat-label">Scam Networks</p>
              <p className="stat-value mt-1">{data.scam_networks_identified.toLocaleString()}</p>
              <p className="text-caption mt-1" style={{ color: "var(--text-muted)" }}>{data.high_risk_entities} high-risk</p>
            </div>
            <Network className="w-5 h-5 text-neutral-300 dark:text-surface-4 transition-colors group-hover:text-brand-500" style={{ strokeWidth: 1.5 }} />
          </div>
        </div>
      </div>

      {/* ── Tier 3: ML Classifier (technical panel) ── */}
      {mlMetrics && mlMetrics.accuracy && (
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-neutral-400" style={{ strokeWidth: 1.5 }} />
              <h3 className="text-card-title uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                ML Classifier Performance
              </h3>
            </div>
            <span className="text-caption font-mono" style={{ color: "var(--text-muted)" }}>
              v{mlMetrics.model_version}
            </span>
          </div>

          <div className="card-body">
            {/* Metric row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-4">
              {[
                { label: "Accuracy", value: `${(mlMetrics.accuracy * 100).toFixed(1)}%` },
                { label: "CV Accuracy", value: `${(mlMetrics.cv_accuracy * 100).toFixed(1)}%` },
                { label: "Training Samples", value: mlMetrics.training_samples?.toLocaleString() },
                { label: "F1 Weighted", value: `${(mlMetrics.f1_weighted * 100).toFixed(1)}%` },
                { label: "False Positives", value: mlMetrics.false_positives || 0 },
              ].map((m) => (
                <div key={m.label}>
                  <p className="text-card-title uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>{m.label}</p>
                  <p className="text-stat font-mono" style={{ color: "var(--text-primary)" }}>{m.value}</p>
                </div>
              ))}
            </div>

            {/* Confusion Matrix */}
            {mlMetrics.confusion_matrix && (
              <div className="mb-4">
                <p className="text-card-title uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Confusion Matrix</p>
                <table className="w-full text-body border-collapse">
                  <thead>
                    <tr>
                      <th />
                      <th className="text-center px-4 py-2 text-card-title uppercase tracking-wider border-b" style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}>
                        Predicted Legit
                      </th>
                      <th className="text-center px-4 py-2 text-card-title uppercase tracking-wider border-b" style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}>
                        Predicted Scam
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="text-right pr-4 py-2 text-card-title uppercase tracking-wider border-r" style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}>
                        Actual Legit
                      </td>
                      <td className="text-center px-4 py-2 font-mono font-semibold text-severity-ok bg-severity-ok-soft dark:bg-severity-ok-surface">
                        {mlMetrics.confusion_matrix[0]?.[0] || 0}
                      </td>
                      <td className="text-center px-4 py-2 font-mono font-semibold text-severity-danger bg-severity-danger-soft dark:bg-severity-danger-surface">
                        {mlMetrics.confusion_matrix[0]?.[1] || 0}
                      </td>
                    </tr>
                    <tr>
                      <td className="text-right pr-4 py-2 text-card-title uppercase tracking-wider border-r" style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}>
                        Actual Scam
                      </td>
                      <td className="text-center px-4 py-2 font-mono font-semibold text-severity-warn bg-severity-warn-soft dark:bg-severity-warn-surface">
                        {mlMetrics.confusion_matrix[1]?.[0] || 0}
                      </td>
                      <td className="text-center px-4 py-2 font-mono font-semibold text-severity-ok bg-severity-ok-soft dark:bg-severity-ok-surface">
                        {mlMetrics.confusion_matrix[1]?.[1] || 0}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Per-class metrics */}
            {mlMetrics.per_class && (
              <div>
                <p className="text-card-title uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Per-class Metrics</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {Object.entries(mlMetrics.per_class).map(([cls, metrics]: [string, any]) => (
                    <div key={cls} className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: "var(--surface-2)" }}>
                      <span className="text-caption font-medium capitalize" style={{ color: "var(--text-secondary)" }}>{cls}</span>
                      <span className="text-caption font-mono" style={{ color: "var(--text-muted)" }}>
                        P:{(metrics.precision * 100).toFixed(0)}% R:{(metrics.recall * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Charts row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SeverityBar data={data.severity_distribution} />
        <TypeBreakdown data={data.type_wise_breakdown} />
      </div>

      {/* ── Incidents table ── */}
      <RecentIncidents incidents={data.recent_incidents} />

      {/* ── State breakdown ── */}
      <StateBreakdown data={data.state_wise_breakdown} />
    </div>
  );
}
