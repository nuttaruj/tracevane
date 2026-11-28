"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FileText,
  Globe,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { formatAuditMarkdown } from "@/lib/export";
import type { AuditFinding, AuditReport, PriorityLevel } from "@/lib/types";

interface AuditDashboardProps {
  report: AuditReport;
}

const PRIORITY_META: Record<
  PriorityLevel,
  { label: string; badgeClass: string; dotClass: string }
> = {
  critical: {
    label: "Critical",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
    dotClass: "bg-red-500",
  },
  high: {
    label: "High",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    dotClass: "bg-orange-500",
  },
  "quick-win": {
    label: "Quick Win",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  medium: {
    label: "Medium",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500",
  },
};

function scoreColor(score: number): string {
  if (score >= 80) return "text-emerald-600";
  if (score >= 50) return "text-amber-600";
  return "text-red-600";
}

function StatusIcon({ status }: { status: AuditFinding["status"] }) {
  if (status === "pass") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
  if (status === "warn") {
    return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />;
  }
  return <XCircle className="h-4 w-4 shrink-0 text-red-600" />;
}

export function AuditDashboard({ report }: AuditDashboardProps) {
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | "all">("all");
  const [showPassed, setShowPassed] = useState(false);
  const [copied, setCopied] = useState(false);

  const actionableFindings = useMemo(
    () => report.findings.filter((f) => f.status !== "pass"),
    [report.findings]
  );

  const visibleFindings = useMemo(() => {
    const base = showPassed ? report.findings : actionableFindings;
    if (priorityFilter === "all") return base;
    return base.filter((f) => f.priority === priorityFilter);
  }, [report.findings, actionableFindings, showPassed, priorityFilter]);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const host = new URL(report.finalUrl).hostname;
    a.href = url;
    a.download = `tracevane-${host}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    const md = formatAuditMarkdown(report);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const host = new URL(report.finalUrl).hostname;
    a.href = url;
    a.download = `tracevane-${host}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    const md = formatAuditMarkdown(report);
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6" data-testid="audit-dashboard">
      {/* Summary & Export Bar */}
      <div className="print-card flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
            <Globe className="h-3.5 w-3.5" />
            <span>Audited Target</span>
          </div>
          <h2 className="break-all text-lg font-semibold text-slate-900">
            {report.finalUrl}
          </h2>
          <p className="text-xs text-slate-500">
            HTTP {report.httpStatus} · TTFB {report.ttfbMs} ms ·{" "}
            {Math.max(0, report.redirectChain.length - 1)} redirect(s) ·{" "}
            {new Date(report.auditedAt).toLocaleString()}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5" />
            Export Markdown
          </button>
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Copied!" : "Copy Summary"}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* Score Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Overall Health</span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 text-4xl font-bold tracking-tight ${scoreColor(
              report.scores.overall
            )}`}
            data-testid="overall-score"
          >
            {report.scores.overall}
            <span className="text-base font-normal text-slate-400">/100</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {actionableFindings.length} actionable item(s)
          </p>
        </div>

        <div className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Security &amp; TLS</span>
            <ShieldCheck className="h-4 w-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 text-3xl font-bold ${scoreColor(
              report.scores.security.score
            )}`}
          >
            {report.scores.security.score}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {report.scores.security.label}
          </p>
        </div>

        <div className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>SEO &amp; AI Search (GEO)</span>
            <Bot className="h-4 w-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 text-3xl font-bold ${scoreColor(
              report.scores.seo.score
            )}`}
          >
            {report.scores.seo.score}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {report.scores.seo.label}
          </p>
        </div>

        <div className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Availability &amp; Speed</span>
            <Download className="h-4 w-4 text-slate-400" />
          </div>
          <div
            className={`mt-2 text-3xl font-bold ${scoreColor(
              report.scores.availability.score
            )}`}
          >
            {report.scores.availability.score}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {report.scores.availability.label}
          </p>
        </div>
      </div>

      {/* Priority Matrix */}
      <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Priority Matrix
            </h3>
            <p className="text-xs text-slate-500">
              Findings ranked by impact with concrete scan evidence and fixes.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-1.5">
            {(["all", "critical", "high", "quick-win", "medium"] as const).map(
              (level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPriorityFilter(level)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    priorityFilter === level
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {level === "all" ? "All" : PRIORITY_META[level].label}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => setShowPassed((v) => !v)}
              className={`ml-1 rounded-full border px-2.5 py-1 text-xs font-medium ${
                showPassed
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {showPassed ? "Showing Passed" : "Include Passed"}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3" data-testid="priority-matrix-list">
          {visibleFindings.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
              No actionable issues in this filter. All checked signals look healthy!
            </div>
          ) : (
            visibleFindings.map((finding) => {
              const meta = PRIORITY_META[finding.priority];
              return (
                <div
                  key={finding.id}
                  className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusIcon status={finding.status} />
                      <span className="font-medium text-slate-900">
                        {finding.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600">
                        {finding.category}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                        />
                        {meta.label}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="font-semibold text-slate-700">
                        Evidence:{" "}
                      </span>
                      <span className="break-all font-mono text-slate-600">
                        {finding.evidence}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="font-semibold text-slate-700">Fix: </span>
                      <span className="text-slate-600">
                        {finding.recommendation}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* AI Search / GEO & Security Headers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* AI Search / GEO Signals */}
        <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Bot className="h-4 w-4 text-indigo-600" />
            <h3 className="text-base font-semibold text-slate-900">
              AI Search &amp; GEO Signals
            </h3>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-3">
              <span className="font-medium text-slate-700">JSON-LD Schemas</span>
              <span className="text-right font-mono text-xs text-slate-700">
                {report.seoAndGeo.jsonLdTypes.length > 0
                  ? report.seoAndGeo.jsonLdTypes.join(", ")
                  : "None detected"}
              </span>
            </div>

            <div className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-3">
              <span className="font-medium text-slate-700">/llms.txt</span>
              <span className="font-mono text-xs text-slate-700">
                {report.seoAndGeo.llmsTxt.found
                  ? `Found (${report.seoAndGeo.llmsTxt.bytes} bytes)`
                  : `Not found (${report.seoAndGeo.llmsTxt.status ?? "404"})`}
              </span>
            </div>

            <div className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-3">
              <span className="font-medium text-slate-700">XML Sitemap</span>
              <span className="font-mono text-xs text-slate-700">
                {report.seoAndGeo.sitemapXml.found &&
                report.seoAndGeo.sitemapXml.isXml
                  ? `Valid (${report.seoAndGeo.sitemapXml.urlCountEstimate ?? "?"} URLs)`
                  : `Missing / Invalid (${report.seoAndGeo.sitemapXml.status ?? "err"})`}
              </span>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                robots.txt Crawler Policy
              </p>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">Crawler</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.seoAndGeo.robotsTxt.aiCrawlers.map((bot) => (
                      <tr key={bot.bot}>
                        <td className="px-3 py-1.5 font-mono font-medium text-slate-800">
                          {bot.bot}
                        </td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              bot.status === "allowed"
                                ? "bg-emerald-50 text-emerald-700"
                                : bot.status === "disallowed"
                                  ? "bg-red-50 text-red-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {bot.status}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-mono text-slate-500">
                          {bot.matchedRule ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Security Headers & TLS + Redirect Chain */}
        <div className="space-y-6">
          <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Lock className="h-4 w-4 text-emerald-600" />
              <h3 className="text-base font-semibold text-slate-900">
                TLS &amp; Security Headers
              </h3>
            </div>

            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs">
              {report.tls.checked ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-700">
                    {report.tls.protocol ?? "TLS"} ·{" "}
                    {report.tls.issuer ?? "Unknown Issuer"}
                  </span>
                  <span
                    className={`font-semibold ${
                      report.tls.valid ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    {report.tls.valid
                      ? `Valid (${report.tls.daysRemaining}d remaining)`
                      : report.tls.error ?? "Invalid"}
                  </span>
                </div>
              ) : (
                <span className="flex items-center gap-1.5 text-red-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {report.tls.error ?? "TLS not checked"}
                </span>
              )}
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {report.securityHeaders.map((h) => (
                <div
                  key={h.key}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <span className="font-mono text-slate-800">{h.key}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      h.present
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {h.present ? "Present" : "Missing"}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
              Redirect Chain ({report.redirectChain.length} hop
              {report.redirectChain.length === 1 ? "" : "s"})
            </h3>
            <ol className="mt-3 space-y-2 text-xs">
              {report.redirectChain.map((hop, idx) => (
                <li
                  key={`${hop.url}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="mr-2 font-mono font-semibold text-slate-700">
                      {hop.status}
                    </span>
                    <span className="break-all font-mono text-slate-600">
                      {hop.url}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-slate-500">
                    {hop.durationMs} ms
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
