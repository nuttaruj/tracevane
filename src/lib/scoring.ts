import type {
  AuditFinding,
  CategoryScore,
  PriorityLevel,
  RedirectHop,
  SecurityHeaderCheck,
  SeoAndGeoResult,
  TlsResult,
} from "./types";

interface ScoringInput {
  finalUrl: string;
  httpStatus: number;
  ttfbMs: number;
  redirectChain: RedirectHop[];
  tls: TlsResult;
  securityHeaders: SecurityHeaderCheck[];
  seoAndGeo: SeoAndGeoResult;
}

function bandLabel(score: number): CategoryScore["label"] {
  if (score >= 80) return "On Track";
  if (score >= 50) return "Needs Work";
  return "Critical";
}

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  critical: 0,
  high: 1,
  "quick-win": 2,
  medium: 3,
};

export function scoreAudit(input: ScoringInput): {
  scores: {
    overall: number;
    security: CategoryScore;
    seo: CategoryScore;
    availability: CategoryScore;
  };
  findings: AuditFinding[];
} {
  const findings: AuditFinding[] = [];
  const isHttps = input.finalUrl.startsWith("https://");

  // --- 1. Security (max 100) ---
  let secPoints = 0;

  if (isHttps) {
    secPoints += 25;
    findings.push({
      id: "sec-https",
      title: "HTTPS Enabled",
      category: "security",
      status: "pass",
      priority: "critical",
      evidence: `Final URL uses HTTPS (${input.finalUrl})`,
      recommendation: "Keep HTTPS enforced across all routes.",
    });
  } else {
    findings.push({
      id: "sec-https",
      title: "Site Not Using HTTPS",
      category: "security",
      status: "fail",
      priority: "critical",
      evidence: `Final URL is ${input.finalUrl}`,
      recommendation: "Install a TLS certificate and redirect all HTTP traffic to HTTPS (301).",
    });
  }

  if (input.tls.checked) {
    if (input.tls.valid && (input.tls.daysRemaining ?? 0) >= 14) {
      secPoints += 20;
      findings.push({
        id: "sec-tls",
        title: "TLS Certificate Valid",
        category: "security",
        status: "pass",
        priority: "critical",
        evidence: `${input.tls.protocol ?? "TLS"} · Issuer: ${input.tls.issuer ?? "Unknown"} · Expires in ${input.tls.daysRemaining} days`,
        recommendation: "Maintain automated certificate renewal (e.g., Let's Encrypt / ACME).",
      });
    } else if (input.tls.valid) {
      secPoints += 10;
      findings.push({
        id: "sec-tls",
        title: "TLS Certificate Expiring Soon",
        category: "security",
        status: "warn",
        priority: "high",
        evidence: `Valid certificate expires in ${input.tls.daysRemaining} days (${input.tls.validTo})`,
        recommendation: "Renew the TLS certificate immediately and verify auto-renewal.",
      });
    } else {
      findings.push({
        id: "sec-tls",
        title: "TLS Certificate Invalid or Untrusted",
        category: "security",
        status: "fail",
        priority: "critical",
        evidence: input.tls.error ?? "Certificate validation failed",
        recommendation: "Fix certificate chain or renew expired certificate.",
      });
    }
  }

  // Security headers (55 points total across 6 headers)
  const headerWeights: Record<string, { points: number; priority: PriorityLevel }> = {
    "strict-transport-security": { points: 12, priority: "high" },
    "content-security-policy": { points: 13, priority: "high" },
    "x-frame-options": { points: 8, priority: "quick-win" },
    "x-content-type-options": { points: 8, priority: "quick-win" },
    "referrer-policy": { points: 7, priority: "quick-win" },
    "permissions-policy": { points: 7, priority: "medium" },
  };

  for (const h of input.securityHeaders) {
    const spec = headerWeights[h.key] ?? { points: 5, priority: "medium" as const };
    if (h.present) {
      secPoints += spec.points;
      findings.push({
        id: `sec-hdr-${h.key}`,
        title: `${h.name} Present`,
        category: "security",
        status: "pass",
        priority: spec.priority,
        evidence: `${h.key}: ${h.value?.slice(0, 120)}`,
        recommendation: "Header is configured.",
      });
    } else {
      findings.push({
        id: `sec-hdr-${h.key}`,
        title: `Missing ${h.name}`,
        category: "security",
        status: h.key === "content-security-policy" || h.key === "strict-transport-security" ? "fail" : "warn",
        priority: spec.priority,
        evidence: `Response header "${h.key}" not found`,
        recommendation: h.recommendation,
      });
    }
  }

  const securityScore = Math.min(100, secPoints);

  // --- 2. SEO & GEO (max 100) ---
  let seoPoints = 0;
  const sg = input.seoAndGeo;

  if (sg.title && sg.titleLength >= 20 && sg.titleLength <= 65) {
    seoPoints += 15;
    findings.push({
      id: "seo-title",
      title: "Page Title Optimal",
      category: "seo",
      status: "pass",
      priority: "quick-win",
      evidence: `"${sg.title}" (${sg.titleLength} chars)`,
      recommendation: "Title length is well-balanced for search snippets.",
    });
  } else if (sg.title) {
    seoPoints += 8;
    findings.push({
      id: "seo-title",
      title: "Page Title Length Suboptimal",
      category: "seo",
      status: "warn",
      priority: "quick-win",
      evidence: `"${sg.title}" (${sg.titleLength} chars; recommended 20–65)`,
      recommendation: "Adjust <title> to 30–60 characters with primary keywords upfront.",
    });
  } else {
    findings.push({
      id: "seo-title",
      title: "Missing <title> Tag",
      category: "seo",
      status: "fail",
      priority: "critical",
      evidence: "No <head><title> element found",
      recommendation: "Add a descriptive <title> tag (30–60 chars).",
    });
  }

  if (sg.metaDescription && sg.metaDescriptionLength >= 70 && sg.metaDescriptionLength <= 165) {
    seoPoints += 12;
    findings.push({
      id: "seo-meta-desc",
      title: "Meta Description Optimal",
      category: "seo",
      status: "pass",
      priority: "quick-win",
      evidence: `${sg.metaDescriptionLength} chars`,
      recommendation: "Meta description is within ideal snippet length.",
    });
  } else if (sg.metaDescription) {
    seoPoints += 6;
    findings.push({
      id: "seo-meta-desc",
      title: "Meta Description Length Suboptimal",
      category: "seo",
      status: "warn",
      priority: "quick-win",
      evidence: `${sg.metaDescriptionLength} chars (recommended 70–160)`,
      recommendation: "Refine meta description to 120–155 characters summarizing page value.",
    });
  } else {
    findings.push({
      id: "seo-meta-desc",
      title: "Missing Meta Description",
      category: "seo",
      status: "fail",
      priority: "high",
      evidence: 'No <meta name="description"> tag found',
      recommendation: "Add a unique 120–155 character meta description.",
    });
  }

  if (sg.canonical) {
    seoPoints += 10;
    findings.push({
      id: "seo-canonical",
      title: "Canonical Tag Present",
      category: "seo",
      status: "pass",
      priority: "quick-win",
      evidence: `rel="canonical" -> ${sg.canonical}`,
      recommendation: "Canonical URL is declared.",
    });
  } else {
    findings.push({
      id: "seo-canonical",
      title: "Missing Canonical Tag",
      category: "seo",
      status: "warn",
      priority: "quick-win",
      evidence: 'No <link rel="canonical"> found',
      recommendation: "Add a self-referencing <link rel=\"canonical\"> tag to prevent duplicate indexing.",
    });
  }

  if (sg.viewport) {
    seoPoints += 10;
    findings.push({
      id: "seo-viewport",
      title: "Mobile Viewport Configured",
      category: "seo",
      status: "pass",
      priority: "high",
      evidence: `content="${sg.viewport}"`,
      recommendation: "Mobile viewport tag is present.",
    });
  } else {
    findings.push({
      id: "seo-viewport",
      title: "Missing Mobile Viewport Meta Tag",
      category: "seo",
      status: "fail",
      priority: "high",
      evidence: 'No <meta name="viewport"> found',
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
    });
  }

  const ogComplete = Boolean(sg.openGraph.title && sg.openGraph.description && sg.openGraph.image);
  if (ogComplete) {
    seoPoints += 10;
    findings.push({
      id: "seo-og",
      title: "Open Graph Tags Complete",
      category: "seo",
      status: "pass",
      priority: "medium",
      evidence: "og:title, og:description, and og:image are all present",
      recommendation: "Social sharing metadata is ready.",
    });
  } else {
    seoPoints += sg.openGraph.title ? 4 : 0;
    const missingOg = [
      !sg.openGraph.title && "og:title",
      !sg.openGraph.description && "og:description",
      !sg.openGraph.image && "og:image",
    ].filter(Boolean);
    findings.push({
      id: "seo-og",
      title: "Incomplete Open Graph Metadata",
      category: "seo",
      status: "warn",
      priority: "quick-win",
      evidence: `Missing: ${missingOg.join(", ")}`,
      recommendation: "Add og:title, og:description, and og:image (1200x630) for rich link previews.",
    });
  }

  // JSON-LD Structured Data (GEO + SEO)
  if (sg.jsonLdTypes.length > 0) {
    seoPoints += 13;
    findings.push({
      id: "geo-jsonld",
      title: "JSON-LD Structured Data Detected",
      category: "seo",
      status: "pass",
      priority: "medium",
      evidence: `Schemas: ${sg.jsonLdTypes.join(", ")} (${sg.jsonLdCount} block${sg.jsonLdCount > 1 ? "s" : ""})`,
      recommendation: "Structured data helps search and AI engines identify page entities.",
    });
  } else {
    findings.push({
      id: "geo-jsonld",
      title: "No JSON-LD Structured Data",
      category: "seo",
      status: "warn",
      priority: "medium",
      evidence:
        sg.jsonLdErrors > 0
          ? `Found ${sg.jsonLdErrors} invalid JSON-LD script block(s)`
          : "No <script type=\"application/ld+json\"> found",
      recommendation: "Add valid JSON-LD schema (e.g., Organization, WebSite, Article, or Product).",
    });
  }

  // robots.txt & AI crawlers
  if (sg.robotsTxt.found) {
    seoPoints += 10;
    const blockedAi = sg.robotsTxt.aiCrawlers
      .filter((c) => c.status === "disallowed")
      .map((c) => c.bot);
    findings.push({
      id: "geo-robots",
      title: "robots.txt Available",
      category: "seo",
      status: "pass",
      priority: "medium",
      evidence:
        blockedAi.length > 0
          ? `HTTP ${sg.robotsTxt.status} · AI bots blocked: ${blockedAi.join(", ")}`
          : `HTTP ${sg.robotsTxt.status} · AI search crawlers allowed/open`,
      recommendation:
        blockedAi.length > 0
          ? "Confirm whether blocking those AI crawlers is intentional for your GEO strategy."
          : "robots.txt is accessible and does not block AI search crawlers.",
    });
  } else {
    findings.push({
      id: "geo-robots",
      title: "Missing robots.txt",
      category: "seo",
      status: "warn",
      priority: "quick-win",
      evidence: `GET /robots.txt returned ${sg.robotsTxt.status ?? "no response"}`,
      recommendation: "Publish /robots.txt with explicit crawl rules and your Sitemap URL.",
    });
  }

  // sitemap.xml
  if (sg.sitemapXml.found && sg.sitemapXml.isXml) {
    seoPoints += 10;
    findings.push({
      id: "seo-sitemap",
      title: "XML Sitemap Valid",
      category: "seo",
      status: "pass",
      priority: "medium",
      evidence: `${sg.sitemapXml.url} (${sg.sitemapXml.urlCountEstimate ?? "?"} URLs)`,
      recommendation: "Sitemap is valid XML and discoverable.",
    });
  } else {
    findings.push({
      id: "seo-sitemap",
      title: "Missing or Invalid XML Sitemap",
      category: "seo",
      status: "warn",
      priority: "high",
      evidence: `${sg.sitemapXml.url ?? "/sitemap.xml"} returned status ${sg.sitemapXml.status ?? "error"}`,
      recommendation: "Generate a valid XML sitemap and reference it in robots.txt.",
    });
  }

  // llms.txt (GEO bonus)
  if (sg.llmsTxt.found) {
    seoPoints += 10;
    findings.push({
      id: "geo-llms",
      title: "llms.txt Found (AI Search Ready)",
      category: "seo",
      status: "pass",
      priority: "medium",
      evidence: `/llms.txt (${sg.llmsTxt.bytes} bytes)`,
      recommendation: "Keep /llms.txt updated with key documentation and product summaries for LLMs.",
    });
  } else {
    seoPoints += 3; // optional emerging standard, don't heavily penalize
    findings.push({
      id: "geo-llms",
      title: "No /llms.txt File",
      category: "seo",
      status: "warn",
      priority: "quick-win",
      evidence: `GET /llms.txt returned ${sg.llmsTxt.status ?? "404"}`,
      recommendation: "Consider adding /llms.txt to guide AI assistants to your core pages.",
    });
  }

  const seoScore = Math.min(100, seoPoints);

  // --- 3. Availability & Speed (max 100) ---
  let availPoints = 0;

  if (input.httpStatus >= 200 && input.httpStatus < 300) {
    availPoints += 45;
    findings.push({
      id: "avail-status",
      title: "Healthy HTTP Status",
      category: "availability",
      status: "pass",
      priority: "critical",
      evidence: `HTTP ${input.httpStatus}`,
      recommendation: "Endpoint returns 2xx OK.",
    });
  } else {
    findings.push({
      id: "avail-status",
      title: `Unexpected HTTP Status (${input.httpStatus})`,
      category: "availability",
      status: "fail",
      priority: "critical",
      evidence: `Final response returned HTTP ${input.httpStatus}`,
      recommendation: "Investigate server response; public landing pages should return HTTP 200.",
    });
  }

  if (input.ttfbMs <= 600) {
    availPoints += 35;
    findings.push({
      id: "avail-ttfb",
      title: "Fast Server Response (TTFB)",
      category: "availability",
      status: "pass",
      priority: "high",
      evidence: `TTFB ${input.ttfbMs} ms`,
      recommendation: "Server response time is fast (< 600 ms).",
    });
  } else if (input.ttfbMs <= 1500) {
    availPoints += 22;
    findings.push({
      id: "avail-ttfb",
      title: "Moderate Server Response (TTFB)",
      category: "availability",
      status: "warn",
      priority: "medium",
      evidence: `TTFB ${input.ttfbMs} ms (target < 600 ms)`,
      recommendation: "Enable page/edge caching or optimize database queries to reduce TTFB.",
    });
  } else {
    availPoints += 8;
    findings.push({
      id: "avail-ttfb",
      title: "Slow Server Response (TTFB)",
      category: "availability",
      status: "fail",
      priority: "high",
      evidence: `TTFB ${input.ttfbMs} ms (> 1500 ms)`,
      recommendation: "Add CDN/edge caching, optimize backend rendering, and check origin latency.",
    });
  }

  const hops = Math.max(0, input.redirectChain.length - 1);
  if (hops <= 1) {
    availPoints += 20;
    findings.push({
      id: "avail-redirects",
      title: "Clean Redirect Chain",
      category: "availability",
      status: "pass",
      priority: "medium",
      evidence: `${hops} redirect hop${hops === 1 ? "" : "s"}`,
      recommendation: "Minimal redirect overhead.",
    });
  } else if (hops <= 2) {
    availPoints += 12;
    findings.push({
      id: "avail-redirects",
      title: "Multiple Redirects Detected",
      category: "availability",
      status: "warn",
      priority: "quick-win",
      evidence: `${hops} redirect hops before final URL`,
      recommendation: "Consolidate redirects so HTTP/www variants jump directly to the canonical URL.",
    });
  } else {
    availPoints += 4;
    findings.push({
      id: "avail-redirects",
      title: "Long Redirect Chain",
      category: "availability",
      status: "fail",
      priority: "high",
      evidence: `${hops} redirect hops`,
      recommendation: "Eliminate intermediate redirects to improve TTFB and crawl budget.",
    });
  }

  const availabilityScore = Math.min(100, availPoints);
  const overall = Math.round(
    securityScore * 0.35 + seoScore * 0.35 + availabilityScore * 0.3
  );

  // Sort failing/warning items first by priority, then passing items
  findings.sort((a, b) => {
    const aIsIssue = a.status === "pass" ? 1 : 0;
    const bIsIssue = b.status === "pass" ? 1 : 0;
    if (aIsIssue !== bIsIssue) return aIsIssue - bIsIssue;
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });

  return {
    scores: {
      overall,
      security: {
        score: securityScore,
        maxScore: 100,
        label: bandLabel(securityScore),
      },
      seo: {
        score: seoScore,
        maxScore: 100,
        label: bandLabel(seoScore),
      },
      availability: {
        score: availabilityScore,
        maxScore: 100,
        label: bandLabel(availabilityScore),
      },
    },
    findings,
  };
}
