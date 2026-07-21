"use client";

import React, { useState, FormEvent } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { STATES_OF_INDIA } from "../lib/constants";
import { ShieldCheck, Sun, Moon, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [showPassword, setShowPassword] = useState(false);

  const [loginForm, setLoginForm] = useState({ phone_number: "", password: "" });
  const [regForm, setRegForm] = useState({
    full_name: "",
    phone_number: "",
    email: "",
    password: "",
    state: "",
    district: "",
  });

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const phone = loginForm.phone_number.replace(/[\s\-()]/g, "");
      await login(phone, loginForm.password);
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const phone = regForm.phone_number.replace(/[\s\-()]/g, "");
      await register({
        full_name: regForm.full_name,
        phone_number: phone,
        email: regForm.email || undefined,
        password: regForm.password,
        state: regForm.state || undefined,
        district: regForm.district || undefined,
      });
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-blue-50 dark:bg-gradient-to-br dark:from-surface-0 dark:via-surface-0 dark:to-surface-0 px-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-rakshak-blue/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-blue-300/5 rounded-full blur-3xl" />
      </div>

      <div className="absolute top-4 right-4">
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg bg-white dark:bg-surface-2 border border-slate-200 dark:border-primary-900/30 text-slate-500 hover:text-rakshak-blue dark:text-slate-400 dark:hover:text-primary-300 hover:bg-blue-50 dark:hover:bg-surface-3 transition-all duration-200 shadow-sm"
        >
          {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      <div className="w-full max-w-md relative z-10 animate-fade-in-up">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-rakshak-blue flex items-center justify-center mx-auto mb-4 shadow-lg">
            <ShieldCheck className="w-9 h-9 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Rakshak</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
            AI-Powered Cyber Safety Platform
          </p>
        </div>

        <div className="bg-white dark:bg-surface-2/80 dark:backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-primary-900/30 shadow-lg dark:shadow-glass">
          <div className="flex border-b border-slate-200 dark:border-primary-900/20">
            <button
              onClick={() => { setTab("login"); setError(""); }}
              className={`flex-1 px-4 py-3.5 text-sm font-medium transition-all duration-200 ${
                tab === "login"
                  ? "text-rakshak-blue dark:text-primary-300 border-b-2 border-rakshak-blue dark:border-primary-500"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => { setTab("register"); setError(""); }}
              className={`flex-1 px-4 py-3.5 text-sm font-medium transition-all duration-200 ${
                tab === "register"
                  ? "text-rakshak-blue dark:text-primary-300 border-b-2 border-rakshak-blue dark:border-primary-500"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
            >
              Register
            </button>
          </div>

          <div className="p-6">
            {error && (
              <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/30 text-sm text-red-600 dark:text-red-400 animate-fade-in">
                {error}
              </div>
            )}

            {tab === "login" ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={loginForm.phone_number}
                    onChange={(e) => setLoginForm({ ...loginForm, phone_number: e.target.value })}
                    placeholder="98765 43210"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      placeholder="Enter your password"
                      className="input-field pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    "Sign In"
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full Name</label>
                  <input type="text" required value={regForm.full_name} onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })} placeholder="Enter your full name" className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Phone Number</label>
                  <input type="tel" required value={regForm.phone_number} onChange={(e) => setRegForm({ ...regForm, phone_number: e.target.value })} placeholder="98765 43210" className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email (optional)</label>
                  <input type="email" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} placeholder="you@example.com" className="input-field" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <input type={showPassword ? "text" : "password"} required minLength={8} value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} placeholder="Min 8 characters" className="input-field pr-10" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">State</label>
                  <select value={regForm.state} onChange={(e) => setRegForm({ ...regForm, state: e.target.value })} className="input-field">
                    <option value="">Select state</option>
                    {STATES_OF_INDIA.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">District (optional)</label>
                  <input type="text" value={regForm.district} onChange={(e) => setRegForm({ ...regForm, district: e.target.value })} placeholder="Enter district" className="input-field" />
                </div>
                <button type="submit" disabled={submitting} className="w-full btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed">
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    "Create Account"
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
