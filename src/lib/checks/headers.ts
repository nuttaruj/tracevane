import type { SecurityHeaderCheck } from "../types";

interface HeaderSpec {
  key: string;
  name: string;
  recommendation: string;
}

const SECURITY_HEADER_SPECS: HeaderSpec[] = [
  {
    key: "strict-transport-security",
    name: "Strict-Transport-Security (HSTS)",
    recommendation:
      "Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` on HTTPS responses.",
  },
  {
    key: "content-security-policy",
    name: "Content-Security-Policy (CSP)",
    recommendation:
      "Define a `Content-Security-Policy` header to restrict script, style, and frame sources against XSS.",
  },
  {
    key: "x-frame-options",
    name: "X-Frame-Options",
    recommendation:
      "Set `X-Frame-Options: DENY` or `SAMEORIGIN` (or use CSP `frame-ancestors`) to prevent clickjacking.",
  },
  {
    key: "x-content-type-options",
    name: "X-Content-Type-Options",
    recommendation: "Set `X-Content-Type-Options: nosniff` to prevent MIME-type sniffing.",
  },
  {
    key: "referrer-policy",
    name: "Referrer-Policy",
    recommendation:
      "Set `Referrer-Policy: strict-origin-when-cross-origin` to avoid leaking sensitive URL paths.",
  },
  {
    key: "permissions-policy",
    name: "Permissions-Policy",
    recommendation:
      "Set `Permissions-Policy` to disable unused browser features such as camera, microphone, or geolocation.",
  },
];

export function analyzeSecurityHeaders(headers: Headers): SecurityHeaderCheck[] {
  return SECURITY_HEADER_SPECS.map((spec) => {
    const value = headers.get(spec.key);
    return {
      key: spec.key,
      name: spec.name,
      present: Boolean(value && value.trim().length > 0),
      value: value ? value.trim() : null,
      recommendation: spec.recommendation,
    };
  });
}
