import type { Metadata } from "next";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import ClientLayout from "./components/ClientLayout";
import WelcomeOverlay from "./components/WelcomeOverlay";
import ServiceWorkerRegistration from "./components/ServiceWorkerRegistration";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Rakshak - Cyber Safety Platform",
    template: "%s | Rakshak",
  },
  description: "AI-powered digital public safety platform for scam detection, counterfeit currency verification, fraud network analysis, and citizen protection in India.",
  keywords: ["cyber crime", "scam detection", "digital arrest", "UPI fraud", "India", "public safety", "counterfeit currency"],
  authors: [{ name: "Rakshak Team" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Rakshak",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Rakshak",
    title: "Rakshak - Cyber Safety Platform",
    description: "AI-powered platform for scam detection, fraud analysis, and citizen protection in India.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Rakshak - Cyber Safety Platform",
    description: "AI-powered platform for scam detection, fraud analysis, and citizen protection in India.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#1386DC",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased min-h-screen">
        <ThemeProvider>
          <AuthProvider>
            <ServiceWorkerRegistration />
            <WelcomeOverlay />
            <ClientLayout>{children}</ClientLayout>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
