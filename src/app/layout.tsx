import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TraceVane — 1-Click Site Health, Security & AI Search Audit",
  description:
    "Instant website audit for HTTP/TLS, Security Headers, SEO, AI Search (GEO) signals, and SSRF-safe redirect inspection.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
