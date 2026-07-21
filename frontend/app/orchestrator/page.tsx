"use client";

import { useState, useCallback } from "react";
import { apiPost, apiGet } from "@/app/lib/api";
import { useAuth } from "@/app/contexts/AuthContext";
import { useTheme } from "@/app/contexts/ThemeContext";

const PIPELINE_STEPS = [
  { id: "start", label: "Input", icon: "📥", desc: "Receive incident data" },
  { id: "triage", label: "Triage", icon: "🔍", desc: "Classify & route to agents" },
  { id: "scam_detection", label: "Scam Detector", icon: "🛡", desc: "ML + heuristic analysis" },
  { id: "graph_analysis", label: "Graph Analyst", icon: "🕸", desc: "Fraud network mapping" },
  { id: "spatial_analysis", label: "Spatial Planner", icon: "🗺", desc: "Crime hotspot detection" },
  { id: "citizen_shield", label: "Citizen Shield", icon: "🌐", desc: "Multilingual advisory" },
  { id: "aggregate_results", label: "Aggregation", icon: "📊", desc: "Merge agent outputs" },
  { id: "complete", label: "Complete", icon: "✅", desc: "Results ready" },
];

const DEMO_TEXTS = [
  "This is CBI officer Rajesh Kumar. Your Aadhaar is linked to money laundering. You are under digital arrest. Do not disconnect the video call. Share your bank OTP immediately.",
  "Congratulations! You have won Rs 2500000 in WhatsApp Lucky Draw. Claim your prize by paying Rs 5000 processing fee through this UPI link.",
  "HDFC Bank Alert: Your debit card will be blocked tomorrow. Update KYC by sharing card number, expiry date, and CVV on this number.",
  "Join our Telegram group for guaranteed 10% daily returns on crypto. Invest now and double your money in 30 days. Minimum Rs 10000.",
];

export default function OrchestratorPage() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [demoText, setDemoText] = useState("");
  const [running, setRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [stepResults, setStepResults] = useState<Record<string, any>>({});
  const [finalResult, setFinalResult] = useState<any>(null);
  const [graphData, setGraphData] = useState<any>(null);
  const [spatialData, setSpatialData] = useState<any>(null);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  const runDemo = useCallback(async () => {
    if (!demoText.trim()) return;
    setRunning(true);
    setCompletedSteps([]);
    setStepResults({});
    setFinalResult(null);
    setGraphData(null);
    setSpatialData(null);
    const startTime = Date.now();

    const steps = ["start", "triage"];
    if (demoText.toLowerCase().match(/arrest|cbi|otp|bank|kyc|fraud|scam|lucky|lottery|investment|upi/)) {
      steps.push("scam_detection");
    }
    steps.push("citizen_shield", "aggregate_results", "complete");

    for (const step of steps) {
      setCurrentStep(step);
      await new Promise((r) => setTimeout(r, 400));
      setCompletedSteps((prev) => [...prev, step]);

      if (step === "scam_detection") {
        try {
          const result = await apiPost("/analysis/scam-detect", {
            text: demoText,
            source_language: "en",
            target_languages: ["en", "hi"],
          }, token || undefined);
          setStepResults((prev) => ({ ...prev, [step]: result }));
        } catch {}
      }
      if (step === "citizen_shield") {
        try {
          const result = await apiPost("/analysis/multilingual", {
            text: demoText,
            target_languages: ["en", "hi", "bn", "ta"],
            include_ncrb_template: true,
          }, token || undefined);
          setStepResults((prev) => ({ ...prev, [step]: result }));
        } catch {}
      }
    }

    try {
      const [gData, sData] = await Promise.all([
        apiGet("/networks/graph-data"),
        apiPost("/analysis/spatial-analyze", {
          latitude: 28.6139,
          longitude: 77.209,
          radius_km: 50,
          time_range_days: 30,
        }, token || undefined).catch(() => null),
      ]);
      setGraphData(gData);
      setSpatialData(sData);
    } catch {}

    setCurrentStep(null);
    setElapsedMs(Date.now() - startTime);
    setRunning(false);
  }, [demoText, token]);

  const getStepStatus = (stepId: string) => {
    if (completedSteps.includes(stepId)) return "completed";
    if (currentStep === stepId) return "running";
    return "pending";
  };

  const getStepColor = (status: string) => {
    if (status === "completed") return isDark ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300" : "bg-emerald-50 border-emerald-200 text-emerald-700";
    if (status === "running") return isDark ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-300 animate-pulse" : "bg-cyan-50 border-cyan-200 text-cyan-700 animate-pulse";
    return isDark ? "bg-surface-3 border-surface-4 text-slate-500" : "bg-slate-50 border-slate-200 text-slate-400";
  };

  return (
    <div className={`min-h-screen ${isDark ? "bg-surface-0" : "bg-slate-50"}`}>
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className={`text-3xl font-bold ${isDark ? "text-cyan-400" : "text-cyan-700"}`}>
            Agent Orchestrator
          </h1>
          <p className={`mt-2 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            Multi-agent state graph: triage → specialized agents → aggregate → results
          </p>
        </div>

        <div className={`rounded-xl p-6 mb-8 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
          <h2 className={`text-lg font-semibold mb-4 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
            Pipeline Visualization
          </h2>
          <div className="flex flex-wrap gap-3">
            {PIPELINE_STEPS.map((step, i) => {
              const status = getStepStatus(step.id);
              return (
                <div key={step.id} className="flex items-center gap-2">
                  <div className={`px-4 py-3 rounded-lg border text-center min-w-[120px] transition-all ${getStepColor(status)}`}>
                    <div className="text-lg mb-1">{step.icon}</div>
                    <div className="text-xs font-semibold">{step.label}</div>
                    <div className="text-[10px] opacity-70 mt-0.5">{step.desc}</div>
                    {status === "running" && (
                      <div className="mt-1.5">
                        <div className="w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto" />
                      </div>
                    )}
                    {status === "completed" && <div className="text-green-400 text-xs mt-1">✓</div>}
                  </div>
                  {i < PIPELINE_STEPS.length - 1 && (
                    <div className={`text-lg ${isDark ? "text-slate-600" : "text-slate-300"}`}>→</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className={`rounded-xl p-6 mb-8 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
          <h2 className={`text-lg font-semibold mb-4 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
            Run Live Demo
          </h2>
          <textarea
            value={demoText}
            onChange={(e) => setDemoText(e.target.value)}
            placeholder="Enter a scam message or suspicious text to see the orchestrator in action..."
            rows={3}
            className={`w-full p-4 rounded-lg border resize-none focus:ring-2 focus:ring-cyan-500 ${
              isDark
                ? "bg-surface-3 border-surface-4 text-slate-200 placeholder-slate-500"
                : "bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400"
            }`}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_TEXTS.map((text, i) => (
              <button
                key={i}
                onClick={() => setDemoText(text)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  isDark
                    ? "bg-surface-4 text-slate-300 hover:bg-cyan-500/20 hover:text-cyan-300 border border-surface-5"
                    : "bg-slate-100 text-slate-600 hover:bg-cyan-50 hover:text-cyan-700 border border-slate-200"
                }`}
              >
                Demo {i + 1}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-4">
            <button
              onClick={runDemo}
              disabled={!demoText.trim() || running}
              className={`px-6 py-3 rounded-lg font-semibold transition-all ${
                isDark
                  ? "bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40"
                  : "bg-cyan-600 hover:bg-cyan-700 text-white disabled:opacity-40"
              }`}
            >
              {running ? "Running Pipeline..." : "▶ Run Orchestrator"}
            </button>
            {elapsedMs > 0 && (
              <span className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                Completed in {elapsedMs}ms
              </span>
            )}
          </div>
        </div>

        {Object.keys(stepResults).length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {stepResults["scam_detection"] && (
              <div className={`rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
                <h3 className={`text-sm font-semibold mb-3 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
                  🛡 Scam Detection Result
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      stepResults["scam_detection"].is_scam
                        ? "bg-red-500/20 text-red-400"
                        : "bg-green-500/20 text-green-400"
                    }`}>
                      {stepResults["scam_detection"].is_scam ? "SCAM" : "LEGIT"}
                    </span>
                    <span className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      Risk: {(stepResults["scam_detection"].risk_score * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    Type: {stepResults["scam_detection"].scam_type?.replace(/_/g, " ")}
                  </div>
                  {stepResults["scam_detection"].psychological_tactics_detected?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {stepResults["scam_detection"].psychological_tactics_detected.map((t: string, i: number) => (
                        <span key={i} className={`px-1.5 py-0.5 rounded text-[10px] ${
                          isDark ? "bg-purple-500/20 text-purple-300" : "bg-purple-100 text-purple-700"
                        }`}>
                          {t.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {stepResults["citizen_shield"] && (
              <div className={`rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
                <h3 className={`text-sm font-semibold mb-3 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
                  🌐 Multilingual Advisory
                </h3>
                <div className="space-y-2">
                  {stepResults["citizen_shield"].translations && Object.entries(stepResults["citizen_shield"].translations).map(([lang, text]: [string, any]) => (
                    <div key={lang} className={`p-2 rounded text-xs ${isDark ? "bg-surface-3" : "bg-slate-50"}`}>
                      <span className={`font-semibold ${isDark ? "text-slate-300" : "text-slate-600"}`}>{lang.toUpperCase()}: </span>
                      <span className={isDark ? "text-slate-400" : "text-slate-500"}>{typeof text === 'string' ? text.substring(0, 100) : ''}...</span>
                    </div>
                  ))}
                  {stepResults["citizen_shield"].ncrb_complaint_draft && (
                    <div className={`p-2 rounded text-xs border ${isDark ? "bg-surface-3 border-surface-4" : "bg-slate-50 border-slate-200"}`}>
                      <span className={`font-semibold ${isDark ? "text-slate-300" : "text-slate-600"}`}>NCRB Draft: </span>
                      <span className={isDark ? "text-slate-400" : "text-slate-500"}>
                        {stepResults["citizen_shield"].ncrb_complaint_draft.category}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {graphData && (
            <div className={`rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
              <h3 className={`text-sm font-semibold mb-3 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
                🕸 Fraud Network Graph
              </h3>
              <div className="space-y-2">
                <div className="flex gap-4 text-center">
                  <div>
                    <p className={`text-2xl font-bold ${isDark ? "text-cyan-400" : "text-cyan-600"}`}>
                      {graphData.nodes?.length || 0}
                    </p>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Nodes</p>
                  </div>
                  <div>
                    <p className={`text-2xl font-bold ${isDark ? "text-purple-400" : "text-purple-600"}`}>
                      {graphData.edges?.length || 0}
                    </p>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Edges</p>
                  </div>
                  <div>
                    <p className={`text-2xl font-bold ${isDark ? "text-orange-400" : "text-orange-600"}`}>
                      {graphData.stats?.clusters || 0}
                    </p>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Clusters</p>
                  </div>
                </div>
                <p className={`text-xs ${isDark ? "text-slate-500" : "text-slate-400"}`}>
                  Community detection identifies fraud rings through transaction patterns and shared identifiers.
                </p>
              </div>
            </div>
          )}

          {spatialData && (
            <div className={`rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
              <h3 className={`text-sm font-semibold mb-3 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
                🗺 Spatial Analysis
              </h3>
              <div className="space-y-2">
                <div className="flex gap-4 text-center">
                  <div>
                    <p className={`text-2xl font-bold ${isDark ? "text-emerald-400" : "text-emerald-600"}`}>
                      {spatialData.hotspots?.length || 0}
                    </p>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Hotspots</p>
                  </div>
                  <div>
                    <p className={`text-2xl font-bold ${isDark ? "text-red-400" : "text-red-600"}`}>
                      {spatialData.nearby_incidents?.length || 0}
                    </p>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Nearby Incidents</p>
                  </div>
                  <div>
                    <p className={`text-2xl font-bold ${isDark ? "text-amber-400" : "text-amber-600"}`}>
                      {((spatialData.crime_density_score || 0) * 100).toFixed(0)}%
                    </p>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Density Score</p>
                  </div>
                </div>
                {spatialData.pattern_summary && (
                  <p className={`text-xs ${isDark ? "text-slate-500" : "text-slate-400"}`}>
                    {spatialData.pattern_summary}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={`mt-8 rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
          <h3 className={`text-sm font-semibold mb-3 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
            Architecture Overview
          </h3>
          <div className={`text-xs space-y-2 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            <p><strong>State Graph:</strong> Each incident flows through a directed state machine. Triage determines which specialized agents to invoke based on content analysis.</p>
            <p><strong>Scam Detector:</strong> TF-IDF + LinearSVC classifier with Platt scaling for calibrated probabilities. Dual-signal approach: 60% ML + 40% heuristic.</p>
            <p><strong>Graph Analyst:</strong> Builds fraud network from shared identifiers (phone, account, device). Louvain community detection for cluster identification.</p>
            <p><strong>Spatial Planner:</strong> Haversine distance calculations, kernel density estimation for heatmap generation, hotspot detection with configurable radius.</p>
            <p><strong>Citizen Shield:</strong> Phrase-level multilingual advisory system supporting 13 Indian languages with NCRB complaint template generation.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
