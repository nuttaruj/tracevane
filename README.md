# TraceVane

**1-Click Site Health, Security, SEO & AI Search (GEO) Audit Tool**

**Live Demo:** [https://tracevane-five.vercel.app](https://tracevane-five.vercel.app)

TraceVane is an open-source, zero-login website inspection tool built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Zod**. Enter any public URL to audit HTTP redirect chains, TLS certificates, security headers, classic SEO tags, and AI Search / GEO readiness in seconds.

## Features

- **1-Click URL Audit & Demo Presets** — Instant scan with no login required (`example.com`, `nextjs.org`, `wordpress.org`).
- **Strict SSRF Protection (Every Redirect Hop)** — Blocks `http`/`https`-only violations, embedded credentials, `localhost` / `.local` / `.internal`, private IPv4/IPv6 ranges, IPv4-mapped IPv6, and cloud metadata (`169.254.169.254`) both before DNS resolution and on **every hop of the redirect chain**.
- **HTTP, Redirects & TLS** — Measures TTFB, traces redirect hops, and inspects TLS certificate validity, issuer, protocol, and days remaining.
- **Security Headers** — Checks `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`.
- **SEO & AI Search (GEO) Signals** — Parses `<title>`, `<meta name="description">`, `canonical`, `viewport`, Open Graph, **JSON-LD `@type`s**, `/sitemap.xml`, `/llms.txt`, and `robots.txt` crawler rules (`GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `Googlebot`, `Bingbot`, `CCBot`).
- **Priority Matrix & Exports** — Ranks findings into `Critical`, `High`, `Quick Win`, and `Medium` with concrete scan evidence. Export reports as **JSON**, **Markdown**, **Copy Summary**, or **Print / Save as PDF**.

## Architecture

```text
Client (Next.js UI)
  │  POST /api/audit { url }
  ▼
Rate Limiter (in-memory sliding window per IP)
  │
  ▼
Zod Schema Validation
  │
  ▼
SSRF Guard (safeFetchWithRedirects)
  ├─ Scheme & hostname blocklist
  ├─ DNS resolution check (all IPs)
  └─ Manual redirect loop: re-validates every Location hop
  │
  ├─► TLS Socket Check (node:tls)
  ├─► Security Headers Analyzer
  └─► SEO & GEO Collector (HTML + robots.txt + sitemap.xml + llms.txt)
  │
  ▼
Scoring Engine & Priority Matrix → JSON / Markdown / Print PDF
```

## Getting Started

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

```bash
npm run typecheck   # TypeScript check
npm run lint        # ESLint
npm test            # Vitest unit tests
npm run build       # Production Next.js build
npm run test:e2e    # Playwright E2E tests
```

## Docker

```bash
docker build -t tracevane .
docker run -p 3000:3000 tracevane
```

## License

MIT
