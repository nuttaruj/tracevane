import { describe, expect, it } from "vitest";
import { analyzeSecurityHeaders } from "../checks/headers";
import { formatAuditMarkdown } from "../export";
import { checkRateLimit, clearRateLimitBuckets } from "../rate-limit";
import { scoreAudit } from "../scoring";
import type { AuditReport } from "../types";

describe("scoreAudit & formatAuditMarkdown", () => {
  it("computes bounded scores, priority matrix findings, and markdown output", () => {
    const headers = analyzeSecurityHeaders(
      new Headers({
        "strict-transport-security": "max-age=31536000",
        "x-content-type-options": "nosniff",
      })
    );

    const { scores, findings } = scoreAudit({
      finalUrl: "https://example.com/",
      httpStatus: 200,
      ttfbMs: 240,
      redirectChain: [{ url: "https://example.com/", status: 200, location: null, durationMs: 240 }],
      tls: {
        checked: true,
        valid: true,
        protocol: "TLSv1.3",
        subject: "example.com",
        issuer: "DigiCert",
        validFrom: "2026-01-01T00:00:00.000Z",
        validTo: "2027-01-01T00:00:00.000Z",
        daysRemaining: 200,
        error: null,
      },
      securityHeaders: headers,
      seoAndGeo: {
        title: "Example Domain — Site Audit",
        titleLength: 27,
        metaDescription: null,
        metaDescriptionLength: 0,
        canonical: "https://example.com/",
        viewport: "width=device-width, initial-scale=1",
        lang: "en",
        h1Count: 1,
        h1Texts: ["Example Domain"],
        openGraph: { title: "Example", description: null, image: null, url: null },
        twitterCard: null,
        jsonLdTypes: ["WebSite"],
        jsonLdCount: 1,
        jsonLdErrors: 0,
        robotsTxt: {
          found: true,
          status: 200,
          sitemaps: [],
          aiCrawlers: [
            { bot: "GPTBot", status: "allowed", matchedRule: "*: Allow: /" },
          ],
        },
        sitemapXml: {
          found: false,
          url: "https://example.com/sitemap.xml",
          status: 404,
          isXml: false,
          urlCountEstimate: null,
        },
        llmsTxt: { found: false, status: 404, bytes: null, preview: null },
      },
    });

    expect(scores.overall).toBeGreaterThan(50);
    expect(scores.overall).toBeLessThanOrEqual(100);
    expect(findings.some((f) => f.id === "seo-meta-desc" && f.status === "fail")).toBe(true);

    const report: AuditReport = {
      id: "test-id",
      auditedAt: "2026-11-28T03:00:00.000Z",
      inputUrl: "https://example.com",
      finalUrl: "https://example.com/",
      httpStatus: 200,
      ttfbMs: 240,
      totalDurationMs: 300,
      redirectChain: [{ url: "https://example.com/", status: 200, location: null, durationMs: 240 }],
      tls: {
        checked: true,
        valid: true,
        protocol: "TLSv1.3",
        subject: "example.com",
        issuer: "DigiCert",
        validFrom: "2026-01-01T00:00:00.000Z",
        validTo: "2027-01-01T00:00:00.000Z",
        daysRemaining: 200,
        error: null,
      },
      securityHeaders: headers,
      seoAndGeo: {
        title: "Example Domain — Site Audit",
        titleLength: 27,
        metaDescription: null,
        metaDescriptionLength: 0,
        canonical: "https://example.com/",
        viewport: "width=device-width, initial-scale=1",
        lang: "en",
        h1Count: 1,
        h1Texts: ["Example Domain"],
        openGraph: { title: "Example", description: null, image: null, url: null },
        twitterCard: null,
        jsonLdTypes: ["WebSite"],
        jsonLdCount: 1,
        jsonLdErrors: 0,
        robotsTxt: {
          found: true,
          status: 200,
          sitemaps: [],
          aiCrawlers: [{ bot: "GPTBot", status: "allowed", matchedRule: "*: Allow: /" }],
        },
        sitemapXml: {
          found: false,
          url: "https://example.com/sitemap.xml",
          status: 404,
          isXml: false,
          urlCountEstimate: null,
        },
        llmsTxt: { found: false, status: 404, bytes: null, preview: null },
      },
      scores,
      findings,
    };

    const md = formatAuditMarkdown(report);
    expect(md).toContain("# TraceVane Audit Report");
    expect(md).toContain("Priority Matrix");
    expect(md).toContain("GPTBot");
  });
});

describe("checkRateLimit", () => {
  it("blocks requests exceeding the configured limit", () => {
    clearRateLimitBuckets();
    const ip = "203.0.113.10";
    expect(checkRateLimit(ip, 2, 60_000, 1000).allowed).toBe(true);
    expect(checkRateLimit(ip, 2, 60_000, 1100).allowed).toBe(true);
    const third = checkRateLimit(ip, 2, 60_000, 1200);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });
});
