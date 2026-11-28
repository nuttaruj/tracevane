export type AuditCategory = "security" | "seo" | "availability";

export type FindingStatus = "pass" | "warn" | "fail";

export type PriorityLevel = "critical" | "high" | "medium" | "quick-win";

export interface RedirectHop {
  url: string;
  status: number;
  location: string | null;
  durationMs: number;
}

export interface TlsResult {
  checked: boolean;
  valid: boolean;
  protocol: string | null;
  subject: string | null;
  issuer: string | null;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  error: string | null;
}

export interface SecurityHeaderCheck {
  name: string;
  key: string;
  present: boolean;
  value: string | null;
  recommendation: string;
}

export interface AiBotRule {
  bot: string;
  status: "allowed" | "disallowed" | "unspecified";
  matchedRule: string | null;
}

export interface SeoAndGeoResult {
  title: string | null;
  titleLength: number;
  metaDescription: string | null;
  metaDescriptionLength: number;
  canonical: string | null;
  viewport: string | null;
  lang: string | null;
  h1Count: number;
  h1Texts: string[];
  openGraph: {
    title: string | null;
    description: string | null;
    image: string | null;
    url: string | null;
  };
  twitterCard: string | null;
  jsonLdTypes: string[];
  jsonLdCount: number;
  jsonLdErrors: number;
  robotsTxt: {
    found: boolean;
    status: number | null;
    sitemaps: string[];
    aiCrawlers: AiBotRule[];
  };
  sitemapXml: {
    found: boolean;
    url: string | null;
    status: number | null;
    isXml: boolean;
    urlCountEstimate: number | null;
  };
  llmsTxt: {
    found: boolean;
    status: number | null;
    bytes: number | null;
    preview: string | null;
  };
}

export interface AuditFinding {
  id: string;
  title: string;
  category: AuditCategory;
  status: FindingStatus;
  priority: PriorityLevel;
  evidence: string;
  recommendation: string;
}

export interface CategoryScore {
  score: number;
  maxScore: number;
  label: "On Track" | "Needs Work" | "Critical";
}

export interface AuditReport {
  id: string;
  auditedAt: string;
  inputUrl: string;
  finalUrl: string;
  httpStatus: number;
  ttfbMs: number;
  totalDurationMs: number;
  redirectChain: RedirectHop[];
  tls: TlsResult;
  securityHeaders: SecurityHeaderCheck[];
  seoAndGeo: SeoAndGeoResult;
  scores: {
    overall: number;
    security: CategoryScore;
    seo: CategoryScore;
    availability: CategoryScore;
  };
  findings: AuditFinding[];
}
