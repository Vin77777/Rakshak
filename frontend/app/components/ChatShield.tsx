"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { apiPost } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { LANGUAGES } from "../lib/constants";
import { sanitizeAndFormat } from "../lib/sanitize";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  language?: string;
  riskLevel?: string;
  imageUrl?: string;
}

interface ReportForm {
  category: string;
  description: string;
  amount_involved: string;
  suspect_phone: string;
}

const QUICK_ACTIONS = [
  { label: "Digital Arrest Scam", text: "I received a suspicious phone call claiming to be from CBI/ED. They said I am under digital arrest. What should I do?" },
  { label: "UPI Fraud", text: "I received a UPI payment request from an unknown number asking me to approve it for KYC verification. Is this a scam?" },
  { label: "Report a Crime", text: "I want to report a cyber crime that happened to me." },
  { label: "Emergency Helplines", text: "What are the emergency helpline numbers for cybercrime in India?" },
];

const REPORT_CATEGORIES = [
  { value: "digital_arrest", label: "Digital Arrest Scam" },
  { value: "upi_fraud", label: "UPI / Payment Fraud" },
  { value: "telecom_fraud", label: "Telecom Fraud" },
  { value: "investment_scam", label: "Investment Scam" },
  { value: "identity_theft", label: "Identity Theft" },
  { value: "counterfeit_currency", label: "Counterfeit Currency" },
  { value: "other", label: "Other" },
];

export default function ChatShield() {
  const { token } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const [translating, setTranslating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [reportForm, setReportForm] = useState<ReportForm>({ category: "digital_arrest", description: "", amount_involved: "", suspect_phone: "" });
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportResult, setReportResult] = useState<{ success: boolean; message: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const welcomeMsg: Message = {
      id: "welcome",
      role: "assistant",
      content: `Welcome to **Citizen Shield** - your multilingual cyber safety assistant.

I can help you with:
- **Scam identification** - Tell me about suspicious calls or messages
- **Emergency guidance** - Get immediate action steps
- **Multilingual support** - Available in 13 Indian languages
- **Crime reporting** - File cyber crime complaints

**Quick helpline:** Call **1930** (Cyber Crime Helpline) for immediate assistance.

How can I help you stay safe today?`,
      timestamp: new Date(),
      language: "en",
    };
    setMessages([welcomeMsg]);
  }, []);

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  const processMessage = async (text: string, imageUrl?: string) => {
    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: text,
      timestamp: new Date(),
      language: selectedLanguage,
      imageUrl,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSelectedImage(null);
    setImagePreview(null);
    setLoading(true);
    setApiError(null);

    try {
      const payload: any = {
        text,
        source_language: selectedLanguage,
        target_languages: ["en", "hi", "kn", "ta", "te", "bn", "mr", "gu", "pa", "or", "ml", "as", "ur"],
        include_ncrb_template: true,
      };

      if (imageUrl) {
        payload.image_url = imageUrl;
      }

      const data = await apiPost("/analysis/scam-detect", payload, token || undefined);

      const isScam = data.is_scam;
      const riskScore = data.risk_score || 0;
      const mlData = data.analysis_details?.ml_prediction;
      const mlMethod = data.analysis_details?.ml_method;

      let responseText = data.analysis || data.response || data.translations?.en || "";

      if (isScam || riskScore > 0.3) {
        let mlInfo = "";
        if (mlMethod === "ml" && mlData) {
          const topFeatures = (mlData.top_risk_features || []).slice(0, 3);
          if (topFeatures.length > 0) {
            mlInfo = `\n\n**ML Analysis** (v${mlData.model_version}):\n`;
            mlInfo += `- Classification: **${mlData.prediction.toUpperCase()}** (${(mlData.confidence * 100).toFixed(1)}% confidence)\n`;
            mlInfo += `- Scam probability: **${(mlData.scam_probability * 100).toFixed(1)}%**\n`;
            mlInfo += `- Key risk indicators: ${topFeatures.map((f: any) => `\`${f.feature}\``).join(", ")}\n`;
          }
        }

        responseText += mlInfo;

        responseText += `\n\n**Risk Assessment:**\n`;
        responseText += `- Risk Score: **${(riskScore * 100).toFixed(1)}%**\n`;
        responseText += `- Scam Type: **${(data.scam_type || "unknown").replace(/_/g, " ").toUpperCase()}**\n`;
        if (data.flags?.length > 0) {
          responseText += `- Flags: ${data.flags.join(", ")}\n`;
        }
        if (data.recommended_actions?.length > 0) {
          responseText += `\n**Recommended Actions:**\n`;
          data.recommended_actions.forEach((action: string) => {
            responseText += `- ${action}\n`;
          });
        }
        if (data.psychological_tactics_detected?.length > 0) {
          responseText += `\n**Tactics Detected:** ${data.psychological_tactics_detected.join(", ")}\n`;
        }
      } else if (!responseText) {
        responseText = "This message appears to be **legitimate**. No scam indicators were detected by our analysis.";
        if (mlMethod === "ml" && mlData) {
          responseText += `\n\n*ML Classification: ${mlData.prediction} (${(mlData.confidence * 100).toFixed(1)}% confidence)*`;
        }
      }

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: responseText || "I received your message. Please try describing the situation in more detail.",
        timestamp: new Date(),
        riskLevel: data.risk_level || (isScam ? "high" : "low"),
        language: "en",
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      try {
        const data = await apiPost("/analysis/multilingual", {
          text,
          source_language: selectedLanguage,
          target_languages: ["en", "hi"],
          include_ncrb_template: true,
        }, token || undefined);

        const assistantMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: data.translations?.en || "I received your message. Our system is currently processing your request.",
          timestamp: new Date(),
          riskLevel: data.risk_level,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch {
        setApiError("Unable to connect to the analysis service. Please try again later.");
        const assistantMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: "I apologize, but I'm unable to process your request right now. The analysis service is currently unavailable. Please try again in a moment, or call **1930** for immediate cyber crime assistance.",
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleImageSelect = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) return;
    setSelectedImage(file);
    const reader = new FileReader();
    reader.onload = (e) => setImagePreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleTranslateAll = async () => {
    if (selectedLanguage === "en" || messages.length === 0) return;
    setTranslating(true);

    try {
      const allText = messages.map((m) => m.content).join("\n---SEPARATOR---\n");
      const data = await apiPost("/analysis/multilingual", {
        text: allText,
        source_language: "en",
        target_languages: [selectedLanguage],
        include_ncrb_template: false,
      }, token || undefined);

      const translated = data.translations?.[selectedLanguage];
      if (translated) {
        const parts = translated.split("---SEPARATOR---");
        setMessages((prev) =>
          prev.map((msg, i) => ({
            ...msg,
            content: parts[i]?.trim() || msg.content,
            language: selectedLanguage,
          }))
        );
      }
    } catch {
    } finally {
      setTranslating(false);
    }
  };

  const handleReportSubmit = async () => {
    if (!reportForm.description.trim()) return;
    setReportSubmitting(true);
    setReportResult(null);

    try {
      const payload: any = {
        category: reportForm.category,
        description: reportForm.description,
      };
      if (reportForm.amount_involved) payload.amount_involved = parseFloat(reportForm.amount_involved);
      if (reportForm.suspect_phone) payload.suspect_phone = reportForm.suspect_phone;

      await apiPost("/complaints/", payload, token || undefined);
      setReportResult({ success: true, message: "Report submitted successfully. You will receive a reference number shortly." });
      setReportForm({ category: "digital_arrest", description: "", amount_involved: "", suspect_phone: "" });
    } catch (err: any) {
      setReportResult({ success: false, message: err.message || "Failed to submit report. Please try again." });
    } finally {
      setReportSubmitting(false);
    }
  };

  const currentLangName = LANGUAGES.find((l) => l.code === selectedLanguage)?.name || "English";
  const currentLangNative = LANGUAGES.find((l) => l.code === selectedLanguage)?.native || "English";

  return (
    <div className="flex flex-col h-[calc(100vh-12rem)] dark">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Citizen Shield</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Multilingual cyber safety assistant</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.name} ({l.native})</option>
            ))}
          </select>
          {selectedLanguage !== "en" && (
            <button
              onClick={handleTranslateAll}
              disabled={translating}
              className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium rounded-lg px-3 py-2 transition-colors flex items-center gap-1.5"
            >
              {translating ? (
                <span className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                </svg>
              )}
              Translate
            </button>
          )}
          <button
            onClick={() => setShowReport(true)}
            className="bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 text-sm font-medium rounded-lg px-3 py-2 transition-colors border border-red-200 dark:border-red-800"
          >
            Report
          </button>
        </div>
      </div>

      {apiError && (
        <div className="mb-3 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2 border border-amber-200 dark:border-amber-800">
          <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
          {apiError}
          <button onClick={() => setApiError(null)} className="ml-auto text-amber-500 hover:text-amber-600">Dismiss</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[80%] sm:max-w-[70%] rounded-2xl px-4 py-3 ${
              msg.role === "user"
                ? "bg-primary-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            }`}>
              {msg.role === "assistant" && (
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                    <svg className="w-3.5 h-3.5 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                    </svg>
                  </div>
                  <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">Citizen Shield</span>
                  {msg.riskLevel && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                      msg.riskLevel === "critical" ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400" :
                      msg.riskLevel === "high" ? "bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400" :
                      "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    }`}>
                      {msg.riskLevel.toUpperCase()}
                    </span>
                  )}
                </div>
              )}
              {msg.imageUrl && (
                <div className="mb-2">
                  <img src={msg.imageUrl} alt="Uploaded" className="max-w-[200px] rounded-lg border border-slate-200 dark:border-slate-600" />
                </div>
              )}
              <div
                className="text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: sanitizeAndFormat(msg.content) }}
              />
              <div className={`text-[10px] mt-2 ${msg.role === "user" ? "text-primary-200" : "text-slate-400 dark:text-slate-500"}`}>
                {msg.timestamp.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
                <span className="text-xs text-slate-400 dark:text-slate-500">Analyzing...</span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="mt-3">
        {imagePreview && (
          <div className="mb-2 flex items-center gap-2 bg-slate-50 dark:bg-slate-800 rounded-lg px-3 py-2 border border-slate-200 dark:border-slate-700">
            <img src={imagePreview} alt="Preview" className="w-10 h-10 object-cover rounded" />
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate flex-1">{selectedImage?.name}</span>
            <button
              onClick={() => { setSelectedImage(null); setImagePreview(null); }}
              className="text-slate-400 hover:text-red-500 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageSelect(f); e.target.value = ""; }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="shrink-0 p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700"
            title="Upload image"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
            </svg>
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !loading && input.trim()) {
                processMessage(input);
              }
            }}
            placeholder="Describe your situation or ask a question..."
            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-primary-500 placeholder:text-slate-400"
            disabled={loading}
          />
          <button
            onClick={() => { if (input.trim() && !loading) processMessage(input, imagePreview || undefined); }}
            disabled={(!input.trim() && !selectedImage) || loading}
            className="shrink-0 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg px-4 py-2.5 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
            </svg>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mt-2">
          {QUICK_ACTIONS.map((action, i) => (
            <button
              key={i}
              onClick={() => processMessage(action.text)}
              disabled={loading}
              className="text-[11px] px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 disabled:opacity-50"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {showReport && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg border border-slate-200 dark:border-slate-700 shadow-2xl animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Report Cyber Crime</h3>
              <button onClick={() => { setShowReport(false); setReportResult(null); }} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-5 space-y-4">
              {reportResult ? (
                <div className={`text-center py-8 ${reportResult.success ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                  <div className={`w-12 h-12 rounded-full mx-auto mb-3 flex items-center justify-center ${reportResult.success ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-red-100 dark:bg-red-900/30"}`}>
                    {reportResult.success ? (
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      </svg>
                    ) : (
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    )}
                  </div>
                  <p className="text-sm font-medium">{reportResult.message}</p>
                  <button
                    onClick={() => { setShowReport(false); setReportResult(null); }}
                    className="mt-4 text-sm text-primary-600 dark:text-primary-400 hover:underline"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Category</label>
                    <select
                      value={reportForm.category}
                      onChange={(e) => setReportForm((p) => ({ ...p, category: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500"
                    >
                      {REPORT_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Description *</label>
                    <textarea
                      value={reportForm.description}
                      onChange={(e) => setReportForm((p) => ({ ...p, description: e.target.value }))}
                      rows={4}
                      placeholder="Describe the incident in detail..."
                      className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 placeholder:text-slate-400 resize-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Amount Involved (Rs)</label>
                      <input
                        type="number"
                        value={reportForm.amount_involved}
                        onChange={(e) => setReportForm((p) => ({ ...p, amount_involved: e.target.value }))}
                        placeholder="Optional"
                        className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 placeholder:text-slate-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Suspect Phone</label>
                      <input
                        type="text"
                        value={reportForm.suspect_phone}
                        onChange={(e) => setReportForm((p) => ({ ...p, suspect_phone: e.target.value }))}
                        placeholder="Optional"
                        className="w-full bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                  <button
                    onClick={handleReportSubmit}
                    disabled={!reportForm.description.trim() || reportSubmitting}
                    className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg px-4 py-2.5 transition-colors"
                  >
                    {reportSubmitting ? (
                      <span className="flex items-center justify-center gap-2">
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Submitting...
                      </span>
                    ) : (
                      "Submit Report"
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
