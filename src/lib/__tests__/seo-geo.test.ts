import { describe, expect, it } from "vitest";
import { parseHtmlSeoAndJsonLd, parseRobotsTxt } from "../checks/seo-geo";

describe("parseHtmlSeoAndJsonLd", () => {
  it("extracts title, meta description, canonical, viewport, OG, and JSON-LD @types", () => {
    const html = `
      <!doctype html>
      <html lang="en">
        <head>
          <title>TraceVane — Site Health Audit</title>
          <meta name="description" content="Inspect HTTP, TLS, security headers, SEO, and AI search signals in one click." />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <link rel="canonical" href="https://tracevane.dev/" />
          <meta property="og:title" content="TraceVane" />
          <meta property="og:description" content="1-Click Site Audit" />
          <meta property="og:image" content="https://tracevane.dev/og.png" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                { "@type": "Organization", "name": "TraceVane" },
                { "@type": "WebApplication", "name": "TraceVane" }
              ]
            }
          </script>
        </head>
        <body><h1>TraceVane</h1></body>
      </html>
    `;

    const res = parseHtmlSeoAndJsonLd(html);
    expect(res.title).toBe("TraceVane — Site Health Audit");
    expect(res.canonical).toBe("https://tracevane.dev/");
    expect(res.viewport).toContain("width=device-width");
    expect(res.openGraph.image).toBe("https://tracevane.dev/og.png");
    expect(res.jsonLdTypes).toEqual(["Organization", "WebApplication"]);
    expect(res.jsonLdErrors).toBe(0);
  });
});

describe("parseRobotsTxt", () => {
  it("evaluates AI crawler policies and extracts sitemap URLs", () => {
    const robots = `
      User-agent: *
      Allow: /

      User-agent: GPTBot
      Disallow: /

      User-agent: ClaudeBot
      Allow: /

      Sitemap: https://example.com/sitemap.xml
    `;

    const parsed = parseRobotsTxt(robots);
    expect(parsed.sitemaps).toEqual(["https://example.com/sitemap.xml"]);

    const gpt = parsed.aiCrawlers.find((b) => b.bot === "GPTBot");
    const claude = parsed.aiCrawlers.find((b) => b.bot === "ClaudeBot");
    const perplexity = parsed.aiCrawlers.find((b) => b.bot === "PerplexityBot");

    expect(gpt?.status).toBe("disallowed");
    expect(claude?.status).toBe("allowed");
    expect(perplexity?.status).toBe("allowed");
  });
});
