import dns from "node:dns/promises";
import net from "node:net";
import type { RedirectHop } from "./types";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "instance-data",
  "169.254.169.254",
  "fd00:ec2::254",
]);

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];

export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfBlockedError";
  }
}

export type DnsLookupFn = (hostname: string) => Promise<string[]>;

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  const results = await dns.lookup(hostname, { all: true, verbatim: true });
  return results.map((r) => r.address);
};

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inIpv4Cidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Returns true if the IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, multicast, carrier-grade NAT, or reserved range.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const version = net.isIP(ip);

  if (version === 4) {
    const num = ipv4ToInt(ip);
    const blockedRanges: Array<[string, number]> = [
      ["0.0.0.0", 8], // Current network
      ["10.0.0.0", 8], // Private RFC1918
      ["100.64.0.0", 10], // CGNAT RFC6598
      ["127.0.0.0", 8], // Loopback
      ["169.254.0.0", 16], // Link-local & cloud metadata
      ["172.16.0.0", 12], // Private RFC1918
      ["192.0.0.0", 24], // IETF protocol assignments
      ["192.0.2.0", 24], // TEST-NET-1
      ["192.168.0.0", 16], // Private RFC1918
      ["198.18.0.0", 15], // Benchmarking
      ["198.51.100.0", 24], // TEST-NET-2
      ["203.0.113.0", 24], // TEST-NET-3
      ["224.0.0.0", 4], // Multicast
      ["240.0.0.0", 4], // Reserved / Broadcast
    ];
    return blockedRanges.some(([base, prefix]) => inIpv4Cidr(num, base, prefix));
  }

  if (version === 6) {
    if (ip === "::" || ip === "::1") return true;

    // Handle IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (ip.startsWith("::ffff:")) {
      const suffix = ip.slice(7);
      if (net.isIPv4(suffix)) {
        return isPrivateOrReservedIp(suffix);
      }
      const hexParts = suffix.split(":");
      if (hexParts.length === 2) {
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIp(v4);
        }
      }
    }

    // Normalize first hextet for prefix checks
    const firstHextetHex = ip.split(":")[0] || "0";
    const firstHextet = Number.parseInt(firstHextetHex, 16);
    if (Number.isNaN(firstHextet)) return true;

    // fc00::/7 Unique Local Address (fc00 - fdff)
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-Local (fe80 - febf)
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
    // ff00::/8 Multicast
    if ((firstHextet & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 Documentation
    if (ip.startsWith("2001:db8:")) return true;

    return false;
  }

  return true;
}

/**
 * Validates URL scheme, hostname, IP literal, and all DNS-resolved addresses.
 * Throws SsrfBlockedError if any check fails.
 */
export async function validateAndResolveUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<{ url: URL; resolvedIps: string[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SsrfBlockedError("Invalid URL format");
  }

  const scheme = parsed.protocol.toLowerCase();
  if (scheme !== "http:" && scheme !== "https:") {
    throw new SsrfBlockedError(`Blocked URL scheme "${parsed.protocol}". Only http: and https: are allowed.`);
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError("URLs containing embedded credentials are not allowed.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
  if (!hostname) {
    throw new SsrfBlockedError("URL is missing a valid hostname.");
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new SsrfBlockedError(`Blocked internal or reserved hostname "${hostname}".`);
  }

  // Direct IP literal check
  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new SsrfBlockedError(`Blocked private or reserved IP address "${hostname}".`);
    }
    return { url: parsed, resolvedIps: [hostname] };
  }

  let resolvedIps: string[];
  try {
    resolvedIps = await dnsLookup(hostname);
  } catch {
    throw new SsrfBlockedError(`DNS resolution failed for "${hostname}".`);
  }

  if (!resolvedIps.length) {
    throw new SsrfBlockedError(`No DNS records found for "${hostname}".`);
  }

  for (const ip of resolvedIps) {
    if (isPrivateOrReservedIp(ip)) {
      throw new SsrfBlockedError(
        `Blocked "${hostname}" because it resolves to private/reserved IP "${ip}".`
      );
    }
  }

  return { url: parsed, resolvedIps };
}

export interface SafeFetchResult {
  finalUrl: string;
  status: number;
  headers: Headers;
  body: string;
  ttfbMs: number;
  totalDurationMs: number;
  redirectChain: RedirectHop[];
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxRedirects?: number;
  maxBodyBytes?: number;
  dnsLookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
  userAgent?: string;
}

const DEFAULT_UA =
  "Mozilla/5.0 (compatible; TraceVane/1.0; +https://github.com/nuttaruj/tracevane)";

/**
 * Fetches a URL with manual redirect handling, validating EVERY redirect hop
 * against the SSRF guard before following it.
 */
export async function safeFetchWithRedirects(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? Number(process.env.PULSECHECK_TIMEOUT_MS || 8000);
  const maxRedirects = options.maxRedirects ?? Number(process.env.PULSECHECK_MAX_REDIRECTS || 8);
  const maxBodyBytes = options.maxBodyBytes ?? 2 * 1024 * 1024; // 2 MB cap
  const dnsLookup = options.dnsLookup ?? defaultDnsLookup;
  const fetchImpl = options.fetchImpl ?? fetch;
  const userAgent = options.userAgent ?? DEFAULT_UA;

  const totalStart = performance.now();
  const redirectChain: RedirectHop[] = [];
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const { url } = await validateAndResolveUrl(currentUrl, dnsLookup);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const hopStart = performance.now();

    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": userAgent,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error(`Request timed out after ${timeoutMs}ms at ${url.toString()}`);
      }
      throw new Error(
        `Network error fetching ${url.toString()}: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    const ttfbMs = Math.round(performance.now() - hopStart);
    const location = response.headers.get("location");
    const isRedirect = response.status >= 300 && response.status < 400 && Boolean(location);

    redirectChain.push({
      url: url.toString(),
      status: response.status,
      location,
      durationMs: ttfbMs,
    });

    if (isRedirect && location) {
      clearTimeout(timer);
      // Cancel body stream to avoid resource leak
      await response.body?.cancel().catch(() => undefined);
      if (hop === maxRedirects) {
        throw new Error(`Exceeded maximum redirect hops (${maxRedirects}).`);
      }
      currentUrl = new URL(location, url).toString();
      continue;
    }

    // Read body with byte cap
    let body = "";
    try {
      const reader = response.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (received > maxBodyBytes) {
              chunks.push(value.slice(0, maxBodyBytes - (received - value.byteLength)));
              await reader.cancel().catch(() => undefined);
              break;
            }
            chunks.push(value);
          }
        }
        const merged = new Uint8Array(
          chunks.reduce((acc, chunk) => acc + chunk.byteLength, 0)
        );
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        body = new TextDecoder("utf-8", { fatal: false }).decode(merged);
      }
    } finally {
      clearTimeout(timer);
    }

    return {
      finalUrl: url.toString(),
      status: response.status,
      headers: response.headers,
      body,
      ttfbMs,
      totalDurationMs: Math.round(performance.now() - totalStart),
      redirectChain,
    };
  }

  throw new Error("Unexpected end of redirect loop.");
}
