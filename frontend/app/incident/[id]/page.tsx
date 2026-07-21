"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, AlertTriangle, Phone, MapPin, Calendar, Shield, ExternalLink, Loader2 } from "lucide-react";
import { apiGet } from "../../lib/api";
import { useAuth } from "../../contexts/AuthContext";
import { TYPE_LABELS } from "../../lib/constants";

interface IncidentDetail {
  id: string;
  title: string;
  description: string;
  incident_type: string;
  severity: string;
  status: string;
  risk_score: number;
  state: string;
  district: string;
  latitude: number;
  longitude: number;
  phone_numbers_involved: string[];
  accounts_involved: string[];
  agent_analysis: any;
  created_at: string;
  updated_at: string;
}

const SEVERITY_CLASSES: Record<string, string> = {
  critical: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 border-red-200 dark:border-red-800",
  high: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300 border-orange-200 dark:border-orange-800",
  medium: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300 border-yellow-200 dark:border-yellow-800",
  low: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300 border-green-200 dark:border-green-800",
  informational: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800",
};

const STATUS_CLASSES: Record<string, string> = {
  open: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  investigating: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300",
  resolved: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  closed: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

export default function IncidentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { token } = useAuth();
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchIncident() {
      try {
        setLoading(true);
        setError(null);
        const data = await apiGet(`/incidents/${params.id}`, token || undefined);
        setIncident(data);
      } catch (err: any) {
        setError(err.message || "Failed to load incident details");
      } finally {
        setLoading(false);
      }
    }
    if (params.id) fetchIncident();
  }, [params.id, token]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin mb-4" />
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading incident details...</p>
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-center">
        <AlertTriangle className="w-12 h-12 text-red-500 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">Failed to load incident</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 max-w-md">{error || "Incident not found"}</p>
        <Link href="/" className="btn-primary">
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const riskColor = incident.risk_score >= 0.8 ? "text-red-500" : incident.risk_score >= 0.6 ? "text-orange-500" : "text-green-500";
  const riskBg = incident.risk_score >= 0.8 ? "bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800" : incident.risk_score >= 0.6 ? "bg-orange-50 dark:bg-orange-950 border-orange-200 dark:border-orange-800" : "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800";

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl">
      <div className="flex items-center gap-4">
        <button
          onClick={() => router.back()}
          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{incident.title}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Incident Detail</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Overview</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
              <div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Type</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {TYPE_LABELS[incident.incident_type] || incident.incident_type}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Severity</p>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${SEVERITY_CLASSES[incident.severity] || "bg-slate-100 text-slate-600"}`}>
                  {incident.severity}
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Status</p>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_CLASSES[incident.status] || "bg-slate-100 text-slate-600"}`}>
                  {incident.status}
                </span>
              </div>
              <div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Location</p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {incident.state || "N/A"}{incident.district ? `, ${incident.district}` : ""}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Coordinates</p>
                <p className="text-sm font-mono text-slate-600 dark:text-slate-300">
                  {incident.latitude?.toFixed(4) || "N/A"}, {incident.longitude?.toFixed(4) || "N/A"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">Created</p>
                <p className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {new Date(incident.created_at).toLocaleString("en-IN")}
                </p>
              </div>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Description</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-wrap">{incident.description}</p>
          </div>

          {incident.agent_analysis && typeof incident.agent_analysis === "object" && Object.keys(incident.agent_analysis).length > 0 ? (
            <div className="card p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary-500" />
                Agent Analysis
              </h2>
              <div className="space-y-2">
                {Object.entries(incident.agent_analysis).map(([key, value]) => (
                  <div key={key} className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">{key.replace(/_/g, " ")}</p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">{typeof value === "object" ? JSON.stringify(value) : String(value)}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : incident.agent_analysis && typeof incident.agent_analysis === "string" && incident.agent_analysis.trim() ? (
            <div className="card p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary-500" />
                Agent Analysis
              </h2>
              <div className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
                {incident.agent_analysis}
              </div>
            </div>
          ) : null}

          {incident.phone_numbers_involved && incident.phone_numbers_involved.length > 0 && (
            <div className="card p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <Phone className="w-4 h-4 text-primary-500" />
                Phone Numbers Involved
              </h2>
              <div className="flex flex-wrap gap-2">
                {incident.phone_numbers_involved.map((phone, i) => (
                  <span key={i} className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {phone}
                  </span>
                ))}
              </div>
            </div>
          )}

          {incident.accounts_involved && incident.accounts_involved.length > 0 && (
            <div className="card p-6">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Accounts Involved</h2>
              <div className="flex flex-wrap gap-2">
                {incident.accounts_involved.map((acc, i) => (
                  <span key={i} className="inline-flex items-center px-3 py-1 rounded-full text-sm bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {acc}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className={`card p-6 border-2 ${riskBg}`}>
            <p className="text-xs text-slate-400 dark:text-slate-500 mb-2 text-center uppercase tracking-wider">Risk Score</p>
            <p className={`text-5xl font-bold text-center ${riskColor}`}>
              {(incident.risk_score * 100).toFixed(0)}%
            </p>
            <p className="text-xs text-center mt-2 text-slate-500 dark:text-slate-400">
              {incident.risk_score >= 0.8 ? "Critical risk" : incident.risk_score >= 0.6 ? "High risk" : incident.risk_score >= 0.4 ? "Medium risk" : "Low risk"}
            </p>
          </div>

          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Actions</h2>
            <Link
              href={`/complaint?incident_id=${incident.id}`}
              className="btn-primary w-full justify-center"
            >
              Report this Incident
            </Link>
          </div>

          <div className="card p-6">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">Trusted Sources</h2>
            <div className="space-y-3">
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span className="text-sm text-slate-700 dark:text-slate-300">Cyber Crime Portal</span>
                <ExternalLink className="w-4 h-4 text-slate-400" />
              </a>
              <a
                href="https://www.cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <span className="text-sm text-slate-700 dark:text-slate-300">National Cyber Crime Reporting</span>
                <ExternalLink className="w-4 h-4 text-slate-400" />
              </a>
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <span className="text-sm text-slate-700 dark:text-slate-300">Women Cyber Crime</span>
                <span className="text-sm font-bold text-primary-600 dark:text-primary-400">181</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <span className="text-sm text-slate-700 dark:text-slate-300">Police</span>
                <span className="text-sm font-bold text-primary-600 dark:text-primary-400">100</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <span className="text-sm text-slate-700 dark:text-slate-300">Cyber Crime Helpline</span>
                <span className="text-sm font-bold text-primary-600 dark:text-primary-400">1930</span>
              </div>
            </div>
          </div>

          <div className="card p-6">
            <p className="text-xs text-slate-400 dark:text-slate-500">Last Updated</p>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              {new Date(incident.updated_at).toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
