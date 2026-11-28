"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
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

function scoreStroke(score: number): string {
  if (score >= 80) return "#059669";
  if (score >= 50) return "#d97706";
  return "#dc2626";
}

function scoreBarBg(score: number): string {
  if (score >= 80) return "bg-emerald-500";
  if (score >= 50) return "bg-amber-500";
  return "bg-red-500";
}

function useCountUp(target: number, durationMs = 350): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setValue(target);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return value;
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
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | "all">(
    "all"
  );
  const [showPassed, setShowPassed] = useState(false);
  const [copiedState, setCopiedState] = useState<string | null>(null);
  const [expandedHeaderKey, setExpandedHeaderKey] = useState<string | null>(
    null
  );

  const animatedOverall = useCountUp(report.scores.overall);
  const animatedSecurity = useCountUp(report.scores.security.score);
  const animatedSeo = useCountUp(report.scores.seo.score);
  const animatedAvail = useCountUp(report.scores.availability.score);

  const priorityCounts = useMemo(() => {
    const base = showPassed
      ? report.findings
      : report.findings.filter((f) => f.status !== "pass");
    return {
      all: base.length,
      critical: base.filter((f) => f.priority === "critical").length,
      high: base.filter((f) => f.priority === "high").length,
      "quick-win": base.filter((f) => f.priority === "quick-win").length,
      medium: base.filter((f) => f.priority === "medium").length,
    };
  }, [report.findings, showPassed]);

  const filteredFindings = useMemo(() => {
    return report.findings.filter((item) => {
      if (!showPassed && item.status === "pass") return false;
      if (priorityFilter !== "all" && item.priority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [report.findings, priorityFilter, showPassed]);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tracevane-audit-${report.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarkdown = () => {
    const md = formatAuditMarkdown(report);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tracevane-audit-${report.id.slice(0, 8)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(label);
      setTimeout(() => setCopiedState(null), 2000);
    } catch {
      setCopiedState("Copy failed");
      setTimeout(() => setCopiedState(null), 2000);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (report.scores.overall / 100) * circumference;

  return (
    <section
      data-testid="audit-dashboard"
      className="space-y-5 sm:space-y-6"
    >
      {/* Print-only Header */}
      <div className="print-only border-b border-slate-300 pb-3">
        <p className="text-lg font-bold text-slate-900">
          TraceVane — Site Health, Security &amp; GEO Audit
        </p>
        <p className="font-mono text-xs text-slate-600">
          Target: {report.finalUrl} · Audited at{" "}
          {new Date(report.auditedAt).toLocaleString()}
        </p>
      </div>

      {/* Target & Export Command Bar */}
      <div className="print-card flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0 space-y-1.5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Audited Target
          </p>
          <p className="truncate font-mono text-sm font-semibold text-slate-900 sm:text-base">
            {report.finalUrl}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-medium text-slate-800">
              HTTP {report.httpStatus}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono tabular-nums text-slate-700">
              {report.ttfbMs} ms TTFB
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono tabular-nums text-slate-700">
              {report.redirectChain.length} hop(s)
            </span>
          </div>
        </div>

        <div className="no-print grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5" />
            Export Markdown
          </button>
          <button
            type="button"
            onClick={() =>
              handleCopyText(formatAuditMarkdown(report), "summary")
            }
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <Copy className="h-3.5 w-3.5" />
            {copiedState === "summary" ? "Copied!" : "Copy Summary"}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* 3D-Tilt Score Overview Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Overall Radial Gauge */}
        <div className="print-card flex items-center justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:border-slate-300 hover:[transform:perspective(800px)_rotateX(1.5deg)_rotateY(-1.5deg)] motion-reduce:hover:transform-none sm:p-5">
          <div>
            <p className="text-xs font-medium text-slate-500">Overall Health</p>
            <p
              data-testid="overall-score"
              className={`mt-1.5 font-mono text-3xl font-bold tabular-nums ${scoreColor(
                report.scores.overall
              )}`}
            >
              {animatedOverall}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">Weighted index</p>
          </div>
          <svg
            width="76"
            height="76"
            viewBox="0 0 76 76"
            className="shrink-0 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="38"
              cy="38"
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="7"
            />
            <circle
              cx="38"
              cy="38"
              r={radius}
              fill="none"
              stroke={scoreStroke(report.scores.overall)}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500 motion-reduce:transition-none"
            />
          </svg>
        </div>

        {/* Category Cards */}
        {[
          {
            title: "Security & TLS",
            value: animatedSecurity,
            raw: report.scores.security,
            icon: ShieldCheck,
          },
          {
            title: "SEO & GEO",
            value: animatedSeo,
            raw: report.scores.seo,
            icon: Globe,
          },
          {
            title: "Availability & Speed",
            value: animatedAvail,
            raw: report.scores.availability,
            icon: Activity,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="print-card flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:border-slate-300 hover:[transform:perspective(800px)_rotateX(1.5deg)_rotateY(-1.5deg)] motion-reduce:hover:transform-none sm:p-5"
            >
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>{card.title}</span>
                  <Icon className="h-4 w-4 text-slate-400" />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <p
                    className={`font-mono text-3xl font-bold tabular-nums ${scoreColor(
                      card.raw.score
                    )}`}
                  >
                    {card.value}
                    <span className="text-sm font-normal text-slate-400">
                      /100
                    </span>
                  </p>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {card.raw.label}
                  </span>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${scoreBarBg(
                    card.raw.score
                  )}`}
                  style={{ width: `${card.raw.score}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Priority Matrix */}
      <div className="print-card rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Priority Matrix
            </h2>
            <p className="text-xs text-slate-500">
              Actionable findings ranked by impact and implementation effort
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {(
              [
                { key: "all", label: `All (${priorityCounts.all})` },
                {
                  key: "critical",
                  label: `Critical (${priorityCounts.critical})`,
                },
                { key: "high", label: `High (${priorityCounts.high})` },
                {
                  key: "quick-win",
                  label: `Quick Win (${priorityCounts["quick-win"]})`,
                },
                { key: "medium", label: `Medium (${priorityCounts.medium})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPriorityFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  priorityFilter === tab.key
                    ? "bg-slate-950 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={showPassed}
                onChange={(e) => setShowPassed(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Include Passed
            </label>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {filteredFindings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-sm text-slate-500">
              No findings match this filter. Toggle &ldquo;Include Passed&rdquo;
              to inspect passing checks.
            </div>
          ) : (
            filteredFindings.map((finding) => {
              const meta = PRIORITY_META[finding.priority];
              return (
                <div
                  key={finding.id}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusIcon status={finding.status} />
                    <span className="text-sm font-semibold text-slate-900">
                      {finding.title}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                      />
                      {meta.label}
                    </span>
                    <span className="ml-auto font-mono text-[11px] uppercase tracking-wide text-slate-400">
                      {finding.category}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Evidence
                      </span>
                      <p className="mt-1 break-words font-mono text-slate-800">
                        {finding.evidence}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Recommended Fix
                      </span>
                      <p className="mt-1 text-slate-700">
                        {finding.recommendation}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Detail Bento Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: AI Search / GEO + SEO Inspector */}
        <div className="space-y-5 sm:space-y-6">
          {/* AI Search & GEO Signals */}
          <div className="print-card rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                AI Search &amp; GEO Signals
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-slate-500">JSON-LD Schemas</p>
                <p className="mt-1 font-mono font-semibold text-slate-900">
                  {report.seoAndGeo.jsonLdTypes.length > 0
                    ? report.seoAndGeo.jsonLdTypes.join(", ")
                    : "None detected"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-slate-500">/llms.txt</p>
                <p className="mt-1 font-mono font-semibold text-slate-900">
                  {report.seoAndGeo.llmsTxt.found
                    ? `Present (${report.seoAndGeo.llmsTxt.bytes ?? 0} B)`
                    : "Not found"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-slate-500">XML Sitemap</p>
                <p className="mt-1 font-mono font-semibold text-slate-900">
                  {report.seoAndGeo.sitemapXml.found
                    ? `Valid (${
                        report.seoAndGeo.sitemapXml.urlCountEstimate ?? "?"
                      } URLs)`
                    : "Not found"}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-slate-700">
                robots.txt AI Crawler Access
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/80 text-slate-600">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Crawler
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Status
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-medium">
                        Matched Rule
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.seoAndGeo.robotsTxt.aiCrawlers.map((bot) => (
                      <tr key={bot.bot}>
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-medium text-slate-900">
                          {bot.bot}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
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
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-500">
                          {bot.matchedRule ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* SEO, Meta & Open Graph Inspector */}
          <div className="print-card rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                SEO, Meta &amp; Open Graph Inspector
              </h3>
            </div>

            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="shrink-0 font-medium text-slate-500">
                  Title ({report.seoAndGeo.titleLength} chars)
                </dt>
                <dd className="break-words font-mono text-slate-900 sm:text-right">
                  {report.seoAndGeo.title ?? "Missing"}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="shrink-0 font-medium text-slate-500">
                  Meta Description ({report.seoAndGeo.metaDescriptionLength}{" "}
                  chars)
                </dt>
                <dd className="break-words font-mono text-slate-900 sm:text-right">
                  {report.seoAndGeo.metaDescription ?? "Missing"}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="shrink-0 font-medium text-slate-500">
                  Canonical
                </dt>
                <dd className="break-all font-mono text-slate-900 sm:text-right">
                  {report.seoAndGeo.canonical ?? "Missing"}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 border-b border-slate-100 pb-2 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="shrink-0 font-medium text-slate-500">
                  Viewport / Lang
                </dt>
                <dd className="font-mono text-slate-900 sm:text-right">
                  {report.seoAndGeo.viewport ? "Responsive" : "Missing"} ·{" "}
                  {report.seoAndGeo.lang ?? "No lang"}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="shrink-0 font-medium text-slate-500">
                  Open Graph / Twitter
                </dt>
                <dd className="font-mono text-slate-900 sm:text-right">
                  og:title {report.seoAndGeo.openGraph.title ? "✓" : "✗"} ·
                  og:image {report.seoAndGeo.openGraph.image ? "✓" : "✗"} ·
                  twitter {report.seoAndGeo.twitterCard ? "✓" : "✗"}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right: TLS & Security Headers + Redirect Chain Timeline */}
        <div className="space-y-5 sm:space-y-6">
          {/* TLS & Security Headers */}
          <div className="print-card rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                TLS &amp; Security Headers
              </h3>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
              {report.tls.checked ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">
                    {report.tls.valid ? "Valid TLS Certificate" : "TLS Issue"} (
                    <span className="font-mono">
                      {report.tls.protocol ?? "TLS"}
                    </span>
                    )
                  </span>
                  <span className="font-mono text-slate-600">
                    {report.tls.issuer ?? "Unknown issuer"} ·{" "}
                    {report.tls.daysRemaining ?? "?"} days left
                  </span>
                </div>
              ) : (
                <span className="text-slate-600">
                  {report.tls.error ?? "HTTPS not used"}
                </span>
              )}
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {report.securityHeaders.map((hdr) => {
                const isExpanded = expandedHeaderKey === hdr.key;
                return (
                  <div key={hdr.key} className="py-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHeaderKey(isExpanded ? null : hdr.key)
                      }
                      className="flex w-full items-center justify-between gap-2 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate font-mono font-medium text-slate-800">
                          {hdr.key}
                        </span>
                      </div>
                      {hdr.present ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700">
                          <ShieldCheck className="h-3 w-3" /> Present
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-mono text-[11px] font-medium text-red-700">
                          <ShieldAlert className="h-3 w-3" /> Missing
                        </span>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="break-all font-mono text-[11px] text-slate-700">
                            {hdr.present
                              ? hdr.value
                              : hdr.recommendation}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                hdr.present
                                  ? `${hdr.key}: ${hdr.value ?? ""}`
                                  : hdr.recommendation,
                                hdr.key
                              )
                            }
                            className="no-print shrink-0 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            {copiedState === hdr.key ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Connected Redirect Chain Timeline */}
          <div className="print-card rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <h3 className="text-sm font-semibold text-slate-900">
              Redirect Chain Timeline
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Every hop validated against SSRF &amp; private IP ranges
            </p>

            <ol className="relative mt-4 space-y-3 border-l border-slate-200 pl-4 text-xs">
              {report.redirectChain.map((hop, idx) => (
                <li key={`${hop.url}-${idx}`} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600 ring-1 ring-slate-200" />
                  <div className="flex flex-col gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                        {hop.status}
                      </span>
                      <span className="truncate font-mono text-slate-800">
                        {hop.url}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono tabular-nums text-slate-500">
                      {hop.durationMs} ms
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
