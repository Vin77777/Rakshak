"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

interface WelcomeScreenProps {
  userName: string;
  onDismiss: () => void;
}

export default function WelcomeScreen({ userName, onDismiss }: WelcomeScreenProps) {
  const [phase, setPhase] = useState<"enter" | "show" | "exit">("enter");

  useEffect(() => {
    const enterTimer = setTimeout(() => setPhase("show"), 100);
    const exitTimer = setTimeout(() => setPhase("exit"), 3000);
    const dismissTimer = setTimeout(() => onDismiss(), 3500);
    return () => {
      clearTimeout(enterTimer);
      clearTimeout(exitTimer);
      clearTimeout(dismissTimer);
    };
  }, [onDismiss]);

  const firstName = userName.split(" ")[0];

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-slate-50 dark:bg-surface-0 transition-opacity duration-500 ${
        phase === "exit" ? "opacity-0" : "opacity-100"
      }`}
      onClick={onDismiss}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-rakshak-blue/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-400/5 rounded-full blur-3xl animate-float" style={{ animationDelay: "1s" }} />
      </div>

      <div className="text-center relative z-10">
        <div className={`transition-all duration-700 ${phase !== "enter" ? "opacity-100 scale-100" : "opacity-0 scale-90"}`}>
          <div className="w-20 h-20 rounded-2xl bg-rakshak-blue flex items-center justify-center mx-auto mb-6 shadow-lg">
            <ShieldCheck className="w-10 h-10 text-white" />
          </div>
        </div>

        <div className={`transition-all duration-700 delay-200 ${phase !== "enter" ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-2">
            Welcome, <span className="text-rakshak-blue dark:text-primary-400">{firstName}</span>
          </h1>
        </div>

        <div className={`transition-all duration-700 delay-400 ${phase !== "enter" ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"}`}>
          <p className="text-lg text-slate-500 dark:text-slate-400 font-medium">
            Stay safe with <span className="font-semibold text-slate-700 dark:text-slate-200">Rakshak</span>
          </p>
        </div>

        <div className={`transition-all duration-700 delay-500 ${phase !== "enter" ? "opacity-100" : "opacity-0"}`}>
          <p className="text-sm text-slate-400 dark:text-slate-500 mt-6">
            Click anywhere to continue
          </p>
        </div>
      </div>
    </div>
  );
}
