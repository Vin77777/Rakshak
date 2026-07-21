"use client";

import { useState, useEffect, useCallback } from "react";
import { apiPost, apiGet } from "@/app/lib/api";
import { useAuth } from "@/app/contexts/AuthContext";
import { useTheme } from "@/app/contexts/ThemeContext";

const STEPS = [
  { id: 1, label: "Paste Message", icon: "📋" },
  { id: 2, label: "AI Analysis", icon: "🔍" },
  { id: 3, label: "Incident Map", icon: "🗺" },
  { id: 4, label: "Complaint Draft", icon: "📝" },
  { id: 5, label: "Helplines", icon: "📞" },
];

const QUICK_STARTERS = [
  { text: "I received a call claiming to be from CBI saying I'm under digital arrest", label: "Digital Arrest" },
  { text: "Someone sent me a UPI collect request for KYC verification", label: "UPI Scam" },
  { text: "I got an SMS saying my bank account will be blocked, click here to update KYC", label: "Bank Fraud" },
  { text: "I was added to a Telegram group promising 3% daily returns on crypto investment", label: "Investment Scam" },
  { text: "A person on a video call recorded me and is now demanding money", label: "Sextortion" },
];

const STATE_CENTER_COORDS: Record<string, [number, number]> = {
  "Andhra Pradesh": [15.9129, 79.7400], "Arunachal Pradesh": [28.2180, 97.5149],
  "Assam": [26.2006, 92.9376], "Bihar": [25.0961, 85.3131],
  "Chhattisgarh": [21.2787, 81.8661], "Goa": [15.2993, 74.1240],
  "Gujarat": [22.2587, 71.1924], "Haryana": [29.0588, 76.0856],
  "Himachal Pradesh": [31.1048, 77.1734], "Jharkhand": [23.6102, 85.2799],
  "Karnataka": [15.3173, 75.7139], "Kerala": [10.8505, 76.2711],
  "Madhya Pradesh": [22.9734, 78.6569], "Maharashtra": [19.7515, 75.7139],
  "Manipur": [24.6637, 93.9063], "Meghalaya": [25.4670, 91.3662],
  "Mizoram": [23.1640, 92.9376], "Nagaland": [26.1584, 94.5624],
  "Odisha": [20.9517, 85.0985], "Punjab": [31.1471, 75.3412],
  "Rajasthan": [27.0238, 74.2179], "Sikkim": [27.5330, 88.5122],
  "Tamil Nadu": [11.1271, 78.6569], "Telangana": [17.1232, 79.2088],
  "Tripura": [23.9408, 91.9882], "Uttar Pradesh": [26.8467, 80.9462],
  "Uttarakhand": [30.0668, 79.0193], "West Bengal": [22.9868, 87.8550],
  "Delhi": [28.6139, 77.2090], "Jammu and Kashmir": [33.7782, 76.5762],
  "Ladakh": [34.1526, 77.5771], "Puducherry": [11.9416, 79.8083],
  "Chandigarh": [30.7333, 76.7794],
  "Andaman and Nicobar Islands": [11.7401, 92.6586],
  "Dadra and Nagar Haveli and Daman and Diu": [20.1809, 73.0070],
  "Lakshadweep": [10.5667, 72.6417],
};

interface AnalysisResult {
  is_scam: boolean;
  scam_type: string;
  risk_score: number;
  confidence: number;
  ml_prediction?: string;
  ml_confidence?: number;
  ml_scam_probability?: number;
  ml_top_risk_features?: string[];
  psychological_tactics_detected: string[];
  recommended_actions: string[];
  analysis_details?: any;
}

export default function ReportScamWizard() {
  const { user, token } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [currentStep, setCurrentStep] = useState(1);
  const [inputText, setInputText] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [complaintDraft, setComplaintDraft] = useState<any>(null);
  const [threats, setThreats] = useState<any>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);

  const [mapCoords] = useState(() => {
    const stateName = user?.state || "";
    return STATE_CENTER_COORDS[stateName] || ([20.5, 78.9] as [number, number]);
  });

  useEffect(() => {
    if (!startTime) return;
    const interval = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  const runAnalysis = useCallback(async () => {
    if (!inputText.trim()) return;
    setLoading(true);
    setStartTime(Date.now());
    setCurrentStep(2);

    try {
      const data = await apiPost("/analysis/scam-detect", {
        text: inputText,
        source_language: "en",
        target_languages: ["en", "hi"],
        include_ncrb_template: true,
      }, token || undefined);
      setAnalysis(data);
      setCurrentStep(3);

      const draft = {
        incident_type: data.scam_type || "cybercrime",
        summary: `Victim received: "${inputText.substring(0, 150)}..."`,
        risk_score: data.risk_score,
        psychological_tactics: data.psychological_tactics_detected || [],
        recommended_actions: data.recommended_actions || [],
        suggested_complaint: {
          category: data.scam_type || "Other Cybercrime",
          subcategory: data.psychological_tactics_detected?.[0] || "Unknown",
          summary: `Suspected ${data.is_scam ? data.scam_type?.replace(/_/g, " ") : "cybercrime"} incident. Risk score: ${(data.risk_score * 100).toFixed(0)}%. ${data.psychological_tactics_detected?.join(", ") || ""}`,
        },
      };
      setComplaintDraft(draft);
      setCurrentStep(4);

      try {
        const tData = await apiGet("/threats/live-counter");
        setThreats(tData);
      } catch {}

      setCurrentStep(5);
    } catch (err: any) {
      console.error("Analysis failed:", err);
      setCurrentStep(1);
    } finally {
      setLoading(false);
    }
  }, [inputText, token]);

  const getRiskColor = (score: number) => {
    if (score >= 0.8) return "text-red-400";
    if (score >= 0.5) return "text-orange-400";
    if (score >= 0.3) return "text-yellow-400";
    return "text-green-400";
  };

  const getRiskBg = (score: number) => {
    if (score >= 0.8) return isDark ? "bg-red-500/10 border-red-500/30" : "bg-red-50 border-red-200";
    if (score >= 0.5) return isDark ? "bg-orange-500/10 border-orange-500/30" : "bg-orange-50 border-orange-200";
    return isDark ? "bg-green-500/10 border-green-500/30" : "bg-green-50 border-green-200";
  };

  return (
    <div className={`min-h-screen ${isDark ? "bg-surface-0" : "bg-slate-50"}`}>
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className={`text-3xl font-bold ${isDark ? "text-cyan-400" : "text-cyan-700"}`}>
            Report a Scam
          </h1>
          <p className={`mt-2 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            30-second guided flow: paste, analyze, map, draft, call.
            {elapsedSeconds > 0 && currentStep < 5 && (
              <span className={`ml-2 font-mono text-sm ${isDark ? "text-cyan-300" : "text-cyan-600"}`}>
                {elapsedSeconds}s
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 mb-8 overflow-x-auto pb-2">
          {STEPS.map((step) => (
            <div
              key={step.id}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                currentStep >= step.id
                  ? isDark
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                    : "bg-cyan-50 text-cyan-700 border border-cyan-200"
                  : isDark
                  ? "bg-surface-3 text-slate-500 border border-surface-4"
                  : "bg-slate-100 text-slate-400 border border-slate-200"
              }`}
            >
              <span>{step.icon}</span>
              <span>{step.label}</span>
              {currentStep > step.id && <span className="text-green-400">✓</span>}
            </div>
          ))}
        </div>

        {currentStep === 1 && (
          <div className={`rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
            <h2 className={`text-lg font-semibold mb-4 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
              Paste the suspicious message or describe the scam
            </h2>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="e.g., I received a call from someone claiming to be a CBI officer. They said my Aadhaar is linked to a money laundering case and I need to transfer Rs 5 lakh immediately to avoid arrest..."
              rows={5}
              className={`w-full p-4 rounded-lg border resize-none focus:ring-2 focus:ring-cyan-500 ${
                isDark
                  ? "bg-surface-3 border-surface-4 text-slate-200 placeholder-slate-500"
                  : "bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400"
              }`}
            />
            <div className="mt-4 flex gap-3">
              <button
                onClick={runAnalysis}
                disabled={!inputText.trim() || loading}
                className={`px-6 py-3 rounded-lg font-semibold transition-all ${
                  isDark
                    ? "bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40"
                    : "bg-cyan-600 hover:bg-cyan-700 text-white disabled:opacity-40"
                }`}
              >
                {loading ? "Analyzing..." : "🔍 Analyze Now"}
              </button>
            </div>
            <div className="mt-6">
              <p className={`text-sm mb-3 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                Quick start examples:
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_STARTERS.map((starter, i) => (
                  <button
                    key={i}
                    onClick={() => setInputText(starter.text)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                      isDark
                        ? "bg-surface-4 text-slate-300 hover:bg-cyan-500/20 hover:text-cyan-300 border border-surface-5"
                        : "bg-slate-100 text-slate-600 hover:bg-cyan-50 hover:text-cyan-700 border border-slate-200"
                    }`}
                  >
                    {starter.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {currentStep >= 2 && analysis && (
          <div className={`rounded-xl p-6 mb-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className={`text-lg font-semibold ${isDark ? "text-slate-200" : "text-slate-800"}`}>
                🔍 Analysis Result
              </h2>
              <span className={`px-3 py-1 rounded-full text-sm font-bold ${
                analysis.is_scam
                  ? "bg-red-500/20 text-red-400 border border-red-500/30"
                  : "bg-green-500/20 text-green-400 border border-green-500/30"
              }`}>
                {analysis.is_scam ? "SCAM DETECTED" : "LIKELY LEGITIMATE"}
              </span>
            </div>

            <div className={`p-4 rounded-lg mb-4 border ${getRiskBg(analysis.risk_score)}`}>
              <div className="flex items-center gap-6">
                <div>
                  <span className={`text-3xl font-bold ${getRiskColor(analysis.risk_score)}`}>
                    {(analysis.risk_score * 100).toFixed(0)}%
                  </span>
                  <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Risk Score</p>
                </div>
                {analysis.ml_confidence !== undefined && (
                  <div>
                    <span className={`text-3xl font-bold ${isDark ? "text-cyan-400" : "text-cyan-600"}`}>
                      {(analysis.ml_confidence * 100).toFixed(1)}%
                    </span>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>ML Confidence</p>
                  </div>
                )}
                {analysis.ml_scam_probability !== undefined && (
                  <div>
                    <span className={`text-3xl font-bold ${getRiskColor(analysis.ml_scam_probability)}`}>
                      {(analysis.ml_scam_probability * 100).toFixed(1)}%
                    </span>
                    <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>Scam Probability</p>
                  </div>
                )}
              </div>
            </div>

            {analysis.psychological_tactics_detected?.length > 0 && (
              <div className="mb-4">
                <p className={`text-sm font-semibold mb-2 ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                  Psychological Tactics Detected:
                </p>
                <div className="flex flex-wrap gap-2">
                  {analysis.psychological_tactics_detected.map((tactic, i) => (
                    <span key={i} className={`px-2 py-1 rounded text-xs font-medium ${
                      isDark ? "bg-purple-500/20 text-purple-300" : "bg-purple-100 text-purple-700"
                    }`}>
                      {tactic.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {analysis.recommended_actions?.length > 0 && (
              <div>
                <p className={`text-sm font-semibold mb-2 ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                  Recommended Actions:
                </p>
                <ul className="space-y-1">
                  {analysis.recommended_actions.map((action, i) => (
                    <li key={i} className={`text-sm flex items-start gap-2 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                      <span className="text-cyan-400 mt-0.5">→</span>
                      {action}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {currentStep >= 3 && analysis && (
          <div className={`rounded-xl p-6 mb-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
            <h2 className={`text-lg font-semibold mb-4 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
              🗺 Incident Location
            </h2>
            <div className={`h-64 rounded-lg overflow-hidden ${isDark ? "bg-surface-3" : "bg-slate-100"}`}>
              <iframe
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${mapCoords[1] - 5},${mapCoords[0] - 3},${mapCoords[1] + 5},${mapCoords[0] + 3}&layer=mapnik&marker=${mapCoords[0]},${mapCoords[1]}`}
                className="w-full h-full border-0"
                title="Incident Location Map"
              />
            </div>
            <p className={`text-xs mt-2 ${isDark ? "text-slate-500" : "text-slate-400"}`}>
              {user?.state ? `Complaint will be filed in the jurisdiction of ${user.state}.` : "Complaint will be filed in your state's jurisdiction."} Visit your nearest Cyber Crime Police Station.
            </p>
          </div>
        )}

        {currentStep >= 4 && complaintDraft && (
          <div className={`rounded-xl p-6 mb-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
            <h2 className={`text-lg font-semibold mb-4 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
              📝 NCRB Complaint Draft
            </h2>
            <div className={`p-4 rounded-lg border ${isDark ? "bg-surface-3 border-surface-4" : "bg-slate-50 border-slate-200"}`}>
              <p className={`text-sm mb-2 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                <strong>Category:</strong> {complaintDraft.suggested_complaint.category.replace(/_/g, " ")}
              </p>
              <p className={`text-sm mb-2 ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                <strong>Subcategory:</strong> {complaintDraft.suggested_complaint.subcategory.replace(/_/g, " ")}
              </p>
              <p className={`text-sm ${isDark ? "text-slate-300" : "text-slate-600"}`}>
                <strong>Summary:</strong> {complaintDraft.suggested_complaint.summary}
              </p>
            </div>
            <div className="mt-4 flex gap-3">
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  isDark
                    ? "bg-cyan-600 hover:bg-cyan-500 text-white"
                    : "bg-cyan-600 hover:bg-cyan-700 text-white"
                }`}
              >
                File on CyberCrime.gov.in →
              </a>
              <button
                onClick={() => {
                  const text = `Category: ${complaintDraft.suggested_complaint.category}\nSummary: ${complaintDraft.suggested_complaint.summary}`;
                  navigator.clipboard?.writeText(text);
                }}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  isDark
                    ? "bg-surface-4 text-slate-300 hover:bg-surface-5 border border-surface-5"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200"
                }`}
              >
                Copy Draft
              </button>
            </div>
          </div>
        )}

        {currentStep >= 5 && (
          <div className={`rounded-xl p-6 ${isDark ? "bg-surface-2 border border-surface-4" : "bg-white border border-slate-200 shadow-sm"}`}>
            <h2 className={`text-lg font-semibold mb-4 ${isDark ? "text-slate-200" : "text-slate-800"}`}>
              📞 Emergency Helplines
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { name: "Cyber Crime Helpline", number: "1930", desc: "24/7 National Cyber Crime Reporting" },
                { name: "Women Helpline", number: "181", desc: "24/7 Women in Distress" },
                { name: "Police Emergency", number: "100", desc: "Immediate Police Assistance" },
              ].map((helpline) => (
                <div
                  key={helpline.number}
                  className={`p-4 rounded-lg border ${isDark ? "bg-surface-3 border-surface-4" : "bg-slate-50 border-slate-200"}`}
                >
                  <p className={`font-bold text-lg ${isDark ? "text-cyan-400" : "text-cyan-600"}`}>
                    {helpline.number}
                  </p>
                  <p className={`text-sm font-medium ${isDark ? "text-slate-200" : "text-slate-700"}`}>
                    {helpline.name}
                  </p>
                  <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                    {helpline.desc}
                  </p>
                </div>
              ))}
            </div>
            {threats && (
              <div className={`mt-4 p-4 rounded-lg border ${isDark ? "bg-red-500/5 border-red-500/20" : "bg-red-50 border-red-200"}`}>
                <p className={`text-sm font-semibold ${isDark ? "text-red-400" : "text-red-600"}`}>
                  Live Threat Counter: {threats.recent_reports_24h} reports in 24h | {threats.active_threats} active threats | Threat Level: {threats.threat_level?.toUpperCase()}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
