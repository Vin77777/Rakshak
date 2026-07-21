"use client";

import React from "react";
import { useAuth } from "../contexts/AuthContext";
import WelcomeScreen from "./WelcomeScreen";

export default function WelcomeOverlay() {
  const { user, showWelcome, dismissWelcome } = useAuth();

  if (!showWelcome || !user) return null;

  return <WelcomeScreen userName={user.full_name} onDismiss={dismissWelcome} />;
}
