"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { apiPostFormData, apiGet } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";

interface ElementCheck {
  name: string;
  weight: number;
  passed: boolean;
  score: number;
  explanation: string;
}

interface ScanResult {
  verdict: string;
  confidence_score: number;
  denomination: string;
  element_checks: ElementCheck[];
  structural_anomalies: string[];
  analysis_details: any;
}

interface HistoryEntry {
  id: string;
  file_name: string;
  result: ScanResult;
  created_at: string;
}

const VERDICT_CONFIG: Record<string, { color: string; bg: string; border: string; label: string }> = {
  genuine: { color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-900/20", border: "border-emerald-200 dark:border-emerald-800", label: "GENUINE" },
  suspicious: { color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-900/20", border: "border-amber-200 dark:border-amber-800", label: "SUSPICIOUS" },
  counterfeit: { color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-900/20", border: "border-red-200 dark:border-red-800", label: "COUNTERFEIT" },
  unable_to_determine: { color: "text-slate-600 dark:text-slate-400", bg: "bg-slate-50 dark:bg-slate-800", border: "border-slate-200 dark:border-slate-700", label: "UNABLE TO DETERMINE" },
};

const ELEMENT_LABELS: Record<string, string> = {
  image_quality: "Image Quality",
  aspect_ratio: "Aspect Ratio",
  color_profile: "Color Profile",
  microprint: "Microprint",
  security_thread: "Security Thread",
  watermark: "Watermark",
  intaglio_ink: "Intaglio Ink",
  serial_number: "Serial Number",
  registration: "Registration",
  uv_fluorescence: "UV Fluorescence",
  paper_texture: "Paper Texture",
  printing_artifacts: "Printing Artifacts",
};

const ELEMENT_ICONS: Record<string, string> = {
  image_quality: "\u{1F4F7}",
  aspect_ratio: "\u{2B1C}",
  color_profile: "\u{1F3A8}",
  microprint: "\u{1F50D}",
  security_thread: "\u{1F517}",
  watermark: "\u{1F440}",
  intaglio_ink: "\u{1F58C}",
  serial_number: "\u{1F4DD}",
  registration: "\u{2696}",
  uv_fluorescence: "\u{2728}",
  paper_texture: "\u{1F4D0}",
  printing_artifacts: "\u{26A0}",
};

const DENOMINATIONS = ["10", "20", "50", "100", "200", "500", "2000"];

function ElementCheckRow({ check }: { check: ElementCheck }) {
  const pct = Math.min(Math.max(check.score * 100, 0), 100);
  const barColor = check.passed
    ? check.score >= 0.7
      ? "bg-emerald-500"
      : "bg-amber-500"
    : "bg-red-500";
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm">{ELEMENT_ICONS[check.name] || "\u{2753}"}</span>
          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
            {ELEMENT_LABELS[check.name] || check.name}
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">
            ({(check.weight * 100).toFixed(0)}%)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200">
            {pct.toFixed(0)}%
          </span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
              check.passed
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            }`}
          >
            {check.passed ? "PASS" : "FAIL"}
          </span>
        </div>
      </div>
      <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5">
        <div
          className={`${barColor} h-1.5 rounded-full transition-all duration-700`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[10px] text-slate-400 dark:text-slate-500 pl-5">{check.explanation}</p>
    </div>
  );
}

export default function CurrencyScanner() {
  const { token } = useAuth();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [denomination, setDenomination] = useState("500");
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanHistory, setScanHistory] = useState<HistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraCountdown, setCameraCountdown] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);

  const fetchHistory = useCallback(async () => {
    try {
      setHistoryLoading(true);
      const data = await apiGet("/currency/reports", token || undefined);
      setScanHistory(data.reports || data || []);
    } catch {
    } finally {
      setHistoryLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraCountdown(null);
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setResult(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 100);
    } catch (err: any) {
      setCameraError(
        err.name === "NotAllowedError"
          ? "Camera access denied. Please allow camera permission."
          : err.name === "NotFoundError"
          ? "No camera found on this device."
          : `Camera error: ${err.message}`
      );
    }
  }, []);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    setCameraCountdown(3);
    let count = 3;
    countdownRef.current = setInterval(() => {
      count--;
      if (count <= 0) {
        if (countdownRef.current) clearInterval(countdownRef.current);
        countdownRef.current = null;
        setCameraCountdown(null);

        canvas.toBlob((blob) => {
          if (!blob) return;
          const file = new File([blob], `camera-capture-${Date.now()}.jpg`, { type: "image/jpeg" });
          setSelectedFile(file);
          setPreviewUrl(URL.createObjectURL(blob));
          stopCamera();
        }, "image/jpeg", 0.95);
      } else {
        setCameraCountdown(count);
      }
    }, 1000);
  }, [stopCamera]);

  const handleFileSelect = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      setScanError(`File too large. Maximum size is 10MB.`);
      return;
    }
    setSelectedFile(file);
    setResult(null);
    setScanError(null);
    const reader = new FileReader();
    reader.onload = (e) => setPreviewUrl(e.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFileSelect(file);
    },
    [handleFileSelect]
  );

  const handleScan = async () => {
    if (!selectedFile) return;
    setScanning(true);
    setScanError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("denomination", denomination);

      const data: ScanResult = await apiPostFormData("/currency/scan", formData, token || undefined);
      setResult(data);
      fetchHistory();
    } catch (err: any) {
      setScanError(err.message || "Scan failed. Please try again.");
    } finally {
      setScanning(false);
    }
  };

  const vc = VERDICT_CONFIG[result?.verdict || "unable_to_determine"];
  const passedCount = result?.element_checks?.filter((c) => c.passed).length || 0;
  const totalCount = result?.element_checks?.length || 0;

  return (
    <div className="space-y-6 dark">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Currency Verification Scanner</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">12-element OpenCV pipeline v2.0.0 — upload or capture live</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          {cameraActive ? (
            <div className="bg-black rounded-xl overflow-hidden relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-80 object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-4">
                <div className="flex items-center justify-center gap-3">
                  {cameraCountdown !== null ? (
                    <div className="text-white text-5xl font-black animate-pulse">{cameraCountdown}</div>
                  ) : (
                    <>
                      <button
                        onClick={capturePhoto}
                        className="w-16 h-16 bg-white rounded-full flex items-center justify-center hover:bg-slate-200 transition-colors shadow-lg"
                      >
                        <div className="w-12 h-12 bg-red-500 rounded-full border-4 border-white" />
                      </button>
                      <button
                        onClick={stopCamera}
                        className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center hover:bg-white/40 transition-colors"
                      >
                        <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`relative border-2 border-dashed rounded-xl transition-colors cursor-pointer ${
                dragOver
                  ? "border-primary-500 bg-primary-50 dark:bg-primary-900/20"
                  : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
              } bg-white dark:bg-slate-800`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => !previewUrl && fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
              />
              {previewUrl ? (
                <div className="p-4">
                  <div className="relative">
                    <img src={previewUrl} alt="Currency note" className="w-full h-64 object-contain rounded-lg" />
                    {scanning && (
                      <div className="absolute inset-0 bg-black/30 rounded-lg flex items-center justify-center">
                        <div className="bg-white dark:bg-slate-800 rounded-xl px-5 py-3 flex items-center gap-3 shadow-xl">
                          <div className="w-5 h-5 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Running 12-element analysis...</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); setSelectedFile(null); setPreviewUrl(null); setResult(null); }}
                    className="absolute top-2 right-2 w-7 h-7 bg-black/50 rounded-full flex items-center justify-center text-white hover:bg-black/70 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ) : (
                <div className="py-12 px-6 text-center">
                  <svg className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
                  </svg>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">Drag & drop a currency note image</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">or click to browse</p>
                </div>
              )}
            </div>
          )}

          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300 shrink-0">Denomination:</label>
              <select
                value={denomination}
                onChange={(e) => setDenomination(e.target.value)}
                className="flex-1 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500"
              >
                {DENOMINATIONS.map((d) => (
                  <option key={d} value={d}>Rs {d}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={cameraActive || scanning}
                className="flex-1 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-lg px-4 py-2.5 transition-colors flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
                </svg>
                Upload File
              </button>
              {!cameraActive && (
                <button
                  onClick={startCamera}
                  disabled={scanning}
                  className="flex-1 bg-slate-900 dark:bg-primary-600 hover:bg-slate-800 dark:hover:bg-primary-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg px-4 py-2.5 transition-colors flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                  </svg>
                  Open Camera
                </button>
              )}
              {!cameraActive && (
                <button
                  onClick={handleScan}
                  disabled={!selectedFile || scanning}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg px-4 py-2.5 transition-colors flex items-center justify-center gap-2"
                >
                  {scanning ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Scan Note
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {cameraError && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <div>
                  <p className="text-sm font-medium text-red-700 dark:text-red-400">Camera Error</p>
                  <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{cameraError}</p>
                </div>
              </div>
            </div>
          )}

          {scanError && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <div>
                  <p className="text-sm font-medium text-red-700 dark:text-red-400">Scan Failed</p>
                  <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{scanError}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {result && (
          <div className="space-y-4 animate-fade-in">
            <div className={`rounded-xl p-6 border ${vc.border} ${vc.bg}`}>
              <div className="text-center">
                <p className={`text-4xl font-black tracking-wide ${vc.color}`}>{vc.label}</p>
                <div className="mt-3 flex items-center justify-center gap-2">
                  <div className="relative w-24 h-24">
                    <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="8" />
                      <circle
                        cx="50" cy="50" r="40" fill="none"
                        stroke="currentColor"
                        className={vc.color}
                        strokeWidth="8"
                        strokeDasharray={`${Math.min(result.confidence_score * 100, 100) * 2.51} 251`}
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className={`text-xl font-bold ${vc.color}`}>{(result.confidence_score * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  Confidence | Rs {result.denomination} | {passedCount}/{totalCount} elements passed
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 space-y-4">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                12-Element Security Analysis
              </h3>
              {result.element_checks.map((check) => (
                <ElementCheckRow key={check.name} check={check} />
              ))}
            </div>

            {result.structural_anomalies && result.structural_anomalies.length > 0 && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-wider mb-2">
                  Structural Anomalies ({result.structural_anomalies.length})
                </h3>
                <ul className="space-y-1">
                  {result.structural_anomalies.map((anomaly, i) => (
                    <li key={i} className="text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                      <span className="text-red-400 mt-0.5">-</span>
                      {anomaly}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {scanHistory.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Scan History</h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-700">
            {scanHistory.slice(0, 10).map((entry) => {
              const cfg = entry.result ? VERDICT_CONFIG[entry.result.verdict] : VERDICT_CONFIG.unable_to_determine;
              const entryPassed = entry.result?.element_checks?.filter((c) => c.passed).length || 0;
              const entryTotal = entry.result?.element_checks?.length || 0;
              return (
                <div key={entry.id} className="px-5 py-3 flex items-center gap-4">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color} ${cfg.border} border`}>
                    {cfg.label}
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-200">{entry.file_name}</span>
                  {entry.result && (
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      Rs {entry.result.denomination} ({entryPassed}/{entryTotal})
                    </span>
                  )}
                  <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto">
                    {new Date(entry.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
