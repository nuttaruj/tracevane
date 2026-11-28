import crypto from "node:crypto";
import { analyzeSecurityHeaders } from "./checks/headers";
import { collectSeoAndGeo } from "./checks/seo-geo";
import { checkTlsCertificate } from "./checks/tls";
import { scoreAudit } from "./scoring";
import { safeFetchWithRedirects, type SafeFetchOptions } from "./ssrf";
import type { AuditReport } from "./types";

export async function runSiteAudit(
  inputUrl: string,
  options: SafeFetchOptions = {}
): Promise<AuditReport> {
  const normalizedUrl =
    /^https?:\/\//i.test(inputUrl.trim()) ? inputUrl.trim() : `https://${inputUrl.trim()}`;

  const mainFetch = await safeFetchWithRedirects(normalizedUrl, options);

  const [tls, seoAndGeo] = await Promise.all([
    checkTlsCertificate(mainFetch.finalUrl),
    collectSeoAndGeo(mainFetch.finalUrl, mainFetch.body, options),
  ]);

  const securityHeaders = analyzeSecurityHeaders(mainFetch.headers);
  const { scores, findings } = scoreAudit({
    finalUrl: mainFetch.finalUrl,
    httpStatus: mainFetch.status,
    ttfbMs: mainFetch.ttfbMs,
    redirectChain: mainFetch.redirectChain,
    tls,
    securityHeaders,
    seoAndGeo,
  });

  return {
    id: crypto.randomUUID(),
    auditedAt: new Date().toISOString(),
    inputUrl: normalizedUrl,
    finalUrl: mainFetch.finalUrl,
    httpStatus: mainFetch.status,
    ttfbMs: mainFetch.ttfbMs,
    totalDurationMs: mainFetch.totalDurationMs,
    redirectChain: mainFetch.redirectChain,
    tls,
    securityHeaders,
    seoAndGeo,
    scores,
    findings,
  };
}
