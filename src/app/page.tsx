"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Search, Shield, Sparkles } from "lucide-react";
import { AuditDashboard } from "@/components/AuditDashboard";
import type { AuditReport } from "@/lib/types";

const DEMO_PRESETS = [
  { label: "example.com", url: "https://example.com" },
  { label: "nextjs.org", url: "https://nextjs.org" },
  { label: "wordpress.org", url: "https://wordpress.org" },
];

export default function HomePage() {
  const [urlInput, setUrlInput] = useState("https://example.com");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);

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

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header / Hero */}
      <header className="no-print mb-8 space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
          <Sparkles className="h-3.5 w-3.5" />
          <span>TraceVane · 1-Click Site Health, Security &amp; GEO Audit</span>
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Inspect any website in 10 seconds.
        </h1>
        <p className="max-w-2xl text-sm text-slate-600 sm:text-base">
          Check HTTP redirect chains, TLS certificates, security headers, SEO
          meta tags, and AI Search (GEO) signals like{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
            robots.txt
          </code>{" "}
          AI crawlers,{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
            /llms.txt
          </code>
          , and JSON-LD — protected by a strict SSRF redirect-hop guard.
        </p>

        {/* Search Form */}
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
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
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

        {/* Demo Presets */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Try a preset:</span>
          {DEMO_PRESETS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              disabled={loading}
              onClick={() => handlePresetClick(preset.url)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 text-slate-400">
            <Shield className="h-3.5 w-3.5" />
            SSRF-protected · No login required
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}
      </header>

      {/* Results */}
      {report && <AuditDashboard report={report} />}
    </main>
  );
}
