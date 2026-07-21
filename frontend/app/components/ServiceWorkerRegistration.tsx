"use client";

import { useEffect } from "react";

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          console.log("SW registered:", registration.scope);

          registration.onupdatefound = () => {
            const newWorker = registration.installing;
            if (newWorker) {
              newWorker.onstatechange = () => {
                if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                  console.log("New SW available — update prompted");
                }
              };
            }
          };
        })
        .catch((err) => {
          console.warn("SW registration failed:", err);
        });

      let deferredPrompt: any = null;

      window.addEventListener("beforeinstallprompt", (e: Event) => {
        e.preventDefault();
        deferredPrompt = e;
        console.log("PWA install prompt available");
      });

      window.addEventListener("appinstalled", () => {
        deferredPrompt = null;
        console.log("Rakshak PWA installed");
      });
    }
  }, []);

  return null;
}
