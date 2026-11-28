"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type FormEvent } from "react";
import {
  Bot,
  Globe,
  Loader2,
  Radar,
  Search,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { AuditDashboard } from "@/components/AuditDashboard";
import type { AuditReport } from "@/lib/types";

const TraceGlobe3D = dynamic(
  () => import("@/components/TraceGlobe3D").then((m) => m.TraceGlobe3D),
  {
    ssr: false,
    loading: () => (
      <div className="h-[260px] w-full rounded-2xl border border-slate-200/90 bg-slate-950/[0.025] animate-tv-shimmer" />
    ),
  }
);

const DEMO_PRESETS = [
  { label: "example.com", url: "https://example.com" },
  { label: "nextjs.org", url: "https://nextjs.org" },
  { label: "wordpress.org", url: "https://wordpress.org" },
];

const SCAN_STAGES = [
  "1. SSRF & DNS Guard",
  "2. TLS & Redirect Chain",
  "3. Security Headers",
  "4. SEO & AI/GEO Signals",
];

export default function HomePage() {
  const [urlInput, setUrlInput] = useState("https://example.com");
  const [loading, setLoading] = useState(false);
  const [scanStageIndex, setScanStageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);

  useEffect(() => {
    if (!loading) {
      setScanStageIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setScanStageIndex((prev) =>
        prev < SCAN_STAGES.length - 1 ? prev + 1 : prev
      );
    }, 650);
    return () => clearInterval(timer);
  }, [loading]);

  const runAudit = async (targetUrl: string) => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Audit failed (HTTP ${res.status})`);
        return;
      }

      setReport(data as AuditReport);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Network error running audit."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    await runAudit(urlInput.trim());
  };

  const handlePresetClick = async (presetUrl: string) => {
    setUrlInput(presetUrl);
    await runAudit(presetUrl);
  };

  const globeMode = loading ? "scanning" : report ? "result" : "idle";

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Compact Sticky Top Navbar */}
      <nav className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white">
              <Radar className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900">
              TraceVane
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              SSRF-Guarded
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>No login required · 10s Audit</span>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Hero Stage with 3D Signal Globe */}
        <header className="no-print bg-dot-grid mb-6 rounded-3xl border border-slate-200/80 bg-white/70 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:mb-8 sm:p-6 lg:p-8">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Left: Command Input */}
            <div className="space-y-4 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                <Shield className="h-3.5 w-3.5" />
                <span>1-Click Site Health, Security &amp; GEO Audit</span>
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Inspect any website in 10 seconds.
              </h1>
              <p className="max-w-2xl text-sm text-slate-600 sm:text-base">
                Audit HTTP redirect chains, TLS certificates, security headers,
                SEO meta tags, and AI Search (GEO) signals like{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                  robots.txt
                </code>{" "}
                AI crawlers,{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                  /llms.txt
                </code>
                , and JSON-LD.
              </p>

              <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com"
                    aria-label="Website URL to audit"
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 font-mono text-sm text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-950 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Scanning...
                    </>
                  ) : (
                    "Run Audit"
                  )}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>Try a preset:</span>
                {DEMO_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    disabled={loading}
                    onClick={() => handlePresetClick(preset.url)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {error}
                </div>
              )}
            </div>

            {/* Right: 3D Signal Globe */}
            <div className="hidden sm:block lg:col-span-5">
              <TraceGlobe3D
                mode={globeMode}
                score={report?.scores.overall}
              />
            </div>
          </div>
        </header>

        {/* State 1: Empty / Capability Cards */}
        {!report && !loading && (
          <section className="no-print grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                title: "Security & TLS",
                desc: "Inspects redirect hops with SSRF protection, TLS expiry, HSTS, CSP, and 6 critical security headers.",
                icon: ShieldCheck,
              },
              {
                title: "SEO & Structured Data",
                desc: "Validates title/meta lengths, canonical, viewport, Open Graph tags, and JSON-LD @type schemas.",
                icon: Globe,
              },
              {
                title: "AI Search (GEO)",
                desc: "Checks robots.txt access for GPTBot, ClaudeBot, PerplexityBot, Google-Extended, plus /llms.txt.",
                icon: Bot,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:border-slate-300 hover:[transform:perspective(800px)_rotateX(1.5deg)_rotateY(-1.5deg)] motion-reduce:hover:transform-none"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h2 className="mt-3 text-sm font-semibold text-slate-900">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </section>
        )}

        {/* State 2: Scanning Stepper + Skeleton */}
        {loading && (
          <section
            aria-live="polite"
            className="no-print space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">
                Running live telemetry audit...
              </p>
              <span className="font-mono text-xs text-indigo-600">
                Stage {scanStageIndex + 1}/{SCAN_STAGES.length}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              {SCAN_STAGES.map((stage, idx) => {
                const active = idx === scanStageIndex;
                const done = idx < scanStageIndex;
                return (
                  <div
                    key={stage}
                    className={`rounded-xl border px-3 py-2.5 font-mono text-xs transition-colors ${
                      active
                        ? "border-indigo-300 bg-indigo-50 font-semibold text-indigo-700"
                        : done
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-slate-50 text-slate-500"
                    }`}
                  >
                    {stage}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-2xl border border-slate-100 animate-tv-shimmer"
                />
              ))}
            </div>
          </section>
        )}

        {/* State 3: Audit Results */}
        {report && !loading && <AuditDashboard report={report} />}
      </main>
    </div>
  );
}
