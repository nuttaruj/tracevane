import { expect, test } from "@playwright/test";

const MOCK_REPORT = {
  id: "e2e-report-1",
  auditedAt: "2026-11-28T03:00:00.000Z",
  inputUrl: "https://example.com",
  finalUrl: "https://example.com/",
  httpStatus: 200,
  ttfbMs: 185,
  totalDurationMs: 250,
  redirectChain: [
    { url: "https://example.com/", status: 200, location: null, durationMs: 185 },
  ],
  tls: {
    checked: true,
    valid: true,
    protocol: "TLSv1.3",
    subject: "example.com",
    issuer: "DigiCert Inc",
    validFrom: "2026-01-01T00:00:00.000Z",
    validTo: "2027-01-01T00:00:00.000Z",
    daysRemaining: 210,
    error: null,
  },
  securityHeaders: [
    {
      name: "Strict-Transport-Security (HSTS)",
      key: "strict-transport-security",
      present: true,
      value: "max-age=31536000",
      recommendation: "Keep HSTS enabled.",
    },
    {
      name: "Content-Security-Policy (CSP)",
      key: "content-security-policy",
      present: false,
      value: null,
      recommendation: "Add a Content-Security-Policy header.",
    },
  ],
  seoAndGeo: {
    title: "Example Domain",
    titleLength: 14,
    metaDescription: null,
    metaDescriptionLength: 0,
    canonical: "https://example.com/",
    viewport: "width=device-width, initial-scale=1",
    lang: "en",
    h1Count: 1,
    h1Texts: ["Example Domain"],
    openGraph: { title: "Example", description: null, image: null, url: null },
    twitterCard: null,
    jsonLdTypes: ["WebSite", "Organization"],
    jsonLdCount: 1,
    jsonLdErrors: 0,
    robotsTxt: {
      found: true,
      status: 200,
      sitemaps: ["https://example.com/sitemap.xml"],
      aiCrawlers: [
        { bot: "GPTBot", status: "allowed", matchedRule: "*: Allow: /" },
        { bot: "ClaudeBot", status: "disallowed", matchedRule: "ClaudeBot: Disallow: /" },
      ],
    },
    sitemapXml: {
      found: true,
      url: "https://example.com/sitemap.xml",
      status: 200,
      isXml: true,
      urlCountEstimate: 12,
    },
    llmsTxt: {
      found: true,
      status: 200,
      bytes: 512,
      preview: "# Example",
    },
  },
  scores: {
    overall: 82,
    security: { score: 80, maxScore: 100, label: "On Track" },
    seo: { score: 84, maxScore: 100, label: "On Track" },
    availability: { score: 85, maxScore: 100, label: "On Track" },
  },
  findings: [
    {
      id: "sec-hdr-content-security-policy",
      title: "Missing Content-Security-Policy (CSP)",
      category: "security",
      status: "fail",
      priority: "high",
      evidence: 'Response header "content-security-policy" not found',
      recommendation: "Add a Content-Security-Policy header.",
    },
    {
      id: "seo-meta-desc",
      title: "Missing Meta Description",
      category: "seo",
      status: "fail",
      priority: "quick-win",
      evidence: 'No <meta name="description"> tag found',
      recommendation: "Add a unique 120-155 character meta description.",
    },
  ],
};

test("renders TraceVane audit flow, priority matrix, GEO signals, and SSRF guard error", async ({
  page,
}) => {
  await page.route("**/api/audit", async (route) => {
    const body = route.request().postDataJSON() as { url?: string };
    if (body?.url?.includes("127.0.0.1")) {
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({
          error: 'Blocked private or reserved IP address "127.0.0.1".',
          code: "SSRF_BLOCKED",
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_REPORT),
    });
  });

  await page.goto("/");
  await expect(page.getByText("TraceVane")).toBeVisible();

  // Click preset to run audit
  await page.getByRole("button", { name: "example.com" }).click();

  await expect(page.getByTestId("audit-dashboard")).toBeVisible();
  await expect(page.getByTestId("overall-score")).toContainText("82");
  await expect(page.getByText("WebSite, Organization")).toBeVisible();
  await expect(page.getByRole("cell", { name: "ClaudeBot", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();

  // Filter Priority Matrix by Quick Win
  await page.getByRole("button", { name: "Quick Win" }).click();
  await expect(page.getByText("Missing Meta Description")).toBeVisible();
  await expect(page.getByText("Missing Content-Security-Policy (CSP)")).toBeHidden();

  // Verify SSRF error display on localhost/loopback
  await page.getByLabel("Website URL to audit").fill("http://127.0.0.1:8080");
  await page.getByRole("button", { name: "Run Audit" }).click();
  await expect(page.getByText("Blocked private or reserved IP")).toBeVisible();
});
