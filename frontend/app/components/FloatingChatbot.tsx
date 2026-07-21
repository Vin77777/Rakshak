"use client";

import React, { useState, useRef, useEffect } from "react";
import { Shield, X, Send, ImagePlus, Loader2, AlertTriangle, Globe, Phone } from "lucide-react";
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

const QUICK_ACTIONS = [
  { label: "Am I being scammed?", text: "I received a suspicious phone call or message. I'm not sure if it's a scam. Can you help me analyze it?" },
  { label: "How to report?", text: "How do I report a cyber crime in India? What are the steps involved?" },
  { label: "Emergency: 1930", text: "I need immediate help with a cyber crime. What should I do right now? Give me emergency helpline numbers." },
];

export default function FloatingChatbot() {
  const { token } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const [translating, setTranslating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [hasNewMessage, setHasNewMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setHasNewMessage(false);
      inputRef.current?.focus();
    }
  }, [isOpen, messages]);

  useEffect(() => {
    const welcomeMsg: Message = {
      id: "welcome",
      role: "assistant",
      content: `Welcome to **Citizen Shield** - your multilingual cyber safety assistant.

I can help you with:
- **Scam identification** - Tell me about suspicious calls or messages
- **Emergency guidance** - Get immediate action steps
- **Multilingual support** - Available in 13 Indian languages

**Quick helpline:** Call **1930** (Cyber Crime Helpline) for immediate assistance.

How can I help you stay safe today?`,
      timestamp: new Date(),
      language: "en",
    };
    setMessages([welcomeMsg]);
  }, []);

  useEffect(() => {
    if (!isOpen && messages.length > 1) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg.role === "assistant") {
        setHasNewMessage(true);
      }
    }
  }, [messages, isOpen]);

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

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: data.analysis || data.response || data.translations?.en || "I received your message. Please try describing the situation in more detail.",
        timestamp: new Date(),
        riskLevel: data.risk_level,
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

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className={`fixed bottom-6 right-6 z-[1500] w-14 h-14 rounded-full bg-primary-600 hover:bg-primary-700 text-white shadow-lg shadow-primary-600/30 flex items-center justify-center transition-all duration-300 hover:scale-110 ${
            hasNewMessage ? "animate-pulse" : ""
          }`}
          aria-label="Open Citizen Shield chat"
        >
          <Shield className="w-6 h-6" />
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-6 right-6 z-[1500] w-[calc(100vw-2rem)] sm:w-[400px] h-[500px] max-h-[calc(100vh-6rem)] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden animate-slide-up">
          <div className="flex items-center justify-between px-4 py-3 bg-primary-600 text-white">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight">Citizen Shield</h3>
                <p className="text-[10px] text-primary-100 leading-tight">Cyber Safety Assistant</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="w-8 h-8 rounded-full hover:bg-white/20 flex items-center justify-center transition-colors"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {apiError && (
            <div className="mx-3 mt-2 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2 border border-amber-200 dark:border-amber-800">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1">{apiError}</span>
              <button onClick={() => setApiError(null)} className="text-amber-500 hover:text-amber-600 text-[10px] font-medium">Dismiss</button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                  msg.role === "user"
                    ? "bg-primary-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                }`}>
                  {msg.role === "assistant" && (
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <div className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                        <Shield className="w-3 h-3 text-primary-600 dark:text-primary-400" />
                      </div>
                      <span className="text-[10px] font-semibold text-primary-600 dark:text-primary-400">Shield</span>
                      {msg.riskLevel && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${
                          msg.riskLevel === "critical" ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400" :
                          msg.riskLevel === "high" ? "bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400" :
                          "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                        }`}>
                          {msg.riskLevel.toUpperCase()}
                        </span>
                      )}
                    </div>
                  )}
                  {msg.imageUrl && (
                    <div className="mb-2">
                      <img src={msg.imageUrl} alt="Uploaded" className="max-w-[180px] rounded-lg border border-slate-200 dark:border-slate-600" />
                    </div>
                  )}
                  <div
                    className="text-[13px] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: sanitizeAndFormat(msg.content) }}
                  />
                  <div className={`text-[9px] mt-1.5 ${msg.role === "user" ? "text-primary-200" : "text-slate-400 dark:text-slate-500"}`}>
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
                      <span className="w-1.5 h-1.5 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-1.5 h-1.5 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-1.5 h-1.5 bg-primary-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">Analyzing...</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="px-3 pb-3">
            <div className="flex gap-2 mb-2">
              {QUICK_ACTIONS.map((action, i) => (
                <button
                  key={i}
                  onClick={() => processMessage(action.text)}
                  disabled={loading}
                  className={`text-[10px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 disabled:opacity-50 whitespace-nowrap ${
                    i === 2 ? "text-red-500 dark:text-red-400 border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30" : ""
                  }`}
                >
                  {i === 2 && <Phone className="w-2.5 h-2.5 inline mr-0.5 -mt-0.5" />}
                  {action.label}
                </button>
              ))}
            </div>

            {imagePreview && (
              <div className="mb-2 flex items-center gap-2 bg-slate-50 dark:bg-slate-800 rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-700">
                <img src={imagePreview} alt="Preview" className="w-8 h-8 object-cover rounded" />
                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate flex-1">{selectedImage?.name}</span>
                <button
                  onClick={() => { setSelectedImage(null); setImagePreview(null); }}
                  className="text-slate-400 hover:text-red-500 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex gap-1.5">
              <div className="relative">
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="appearance-none bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[10px] rounded-lg pl-2 pr-5 py-2 focus:ring-2 focus:ring-primary-500 cursor-pointer"
                  title="Select language"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.native}</option>
                  ))}
                </select>
                <Globe className="absolute right-1 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageSelect(f); e.target.value = ""; }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="shrink-0 p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700"
                title="Upload image"
              >
                <ImagePlus className="w-4 h-4" />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !loading && input.trim()) {
                    processMessage(input, imagePreview || undefined);
                  }
                }}
                placeholder="Ask about a scam or threat..."
                className="flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 placeholder:text-slate-400"
                disabled={loading}
              />

              <button
                onClick={() => { if (input.trim() && !loading) processMessage(input, imagePreview || undefined); }}
                disabled={(!input.trim() && !selectedImage) || loading}
                className="shrink-0 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg px-3 py-2 transition-colors"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>

            {selectedLanguage !== "en" && (
              <button
                onClick={handleTranslateAll}
                disabled={translating}
                className="mt-1.5 text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors flex items-center gap-1"
              >
                {translating ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Globe className="w-3 h-3" />
                )}
                Translate conversation to {LANGUAGES.find((l) => l.code === selectedLanguage)?.name}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
