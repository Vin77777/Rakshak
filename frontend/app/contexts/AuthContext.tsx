"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { apiPost, apiGet } from "../lib/api";

interface User {
  id: string;
  full_name: string;
  phone_number: string;
  email: string | null;
  state: string | null;
  district: string | null;
  role: string;
  is_active: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  showWelcome: boolean;
  dismissWelcome: () => void;
  login: (phone_number: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
}

interface RegisterData {
  full_name: string;
  phone_number: string;
  email?: string;
  password: string;
  state?: string;
  district?: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [justAuthenticated, setJustAuthenticated] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const storedUser = localStorage.getItem("rakshak_user");
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setUser(parsed);
      } catch {
        localStorage.removeItem("rakshak_user");
      }
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (phone_number: string, password: string) => {
    const data = await apiPost("/auth/login", { phone_number, password });
    const tok = data.token;
    localStorage.setItem("rakshak_user", JSON.stringify(data.user));
    setToken(tok);
    setUser(data.user);
    setJustAuthenticated(true);
    setShowWelcome(true);
    router.push("/");
  }, [router]);

  const register = useCallback(async (regData: RegisterData) => {
    const data = await apiPost("/auth/register", regData);
    const tok = data.token;
    localStorage.setItem("rakshak_user", JSON.stringify(data.user));
    setToken(tok);
    setUser(data.user);
    setJustAuthenticated(true);
    setShowWelcome(true);
    router.push("/");
  }, [router]);

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false);
    setJustAuthenticated(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost("/auth/logout", { token: token || undefined });
    } catch {}
    localStorage.removeItem("rakshak_user");
    setToken(null);
    setUser(null);
    setShowWelcome(false);
    setJustAuthenticated(false);
    router.push("/login");
  }, [router, token]);

  return (
    <AuthContext.Provider value={{ user, token, loading, showWelcome, dismissWelcome, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
