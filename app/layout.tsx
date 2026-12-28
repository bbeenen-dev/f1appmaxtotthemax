import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import localFont from "next/font/local";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import Navbar from "@/components/navbar";
import { Suspense } from "react";

// Bestaande Google Font
const geistSans = Geist({
  variable: "--font-geist-sans",
  display: "swap",
  subsets: ["latin"],
});

// Jouw nieuwe F1 Font
const f1Font = localFont({
  src: [
    {
      path: "./fonts/formula1-regular.ttf", // Controleer of de bestandsnaam klopt!
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/formula1-bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-f1", // CSS variabele om in Tailwind te gebruiken
});

export const viewport: Viewport = {
  themeColor: "#0f111a",
};

export const metadata: Metadata = {
  title: "F1 Max to the Max | Poule",
  description: "De ultieme F1 voorspellingsapp",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="nl" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${f1Font.variable} font-sans bg-[#0f111a] text-white antialiased`}
      >
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <Suspense fallback={<div className="h-16 bg-[#15151e] w-full animate-pulse" />}>
            <Navbar />
          </Suspense>
          <main className="min-h-screen">
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}