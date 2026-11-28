import * as cheerio from "cheerio";
import { safeFetchWithRedirects, type SafeFetchOptions } from "../ssrf";
import type { AiBotRule, SeoAndGeoResult } from "../types";

const TRACKED_BOTS = [
  "Googlebot",
  "Bingbot",
  "GPTBot",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
  "CCBot",
];

function extractJsonLdTypes(node: unknown, out: Set<string>): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) extractJsonLdTypes(item, out);
    return;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    const typeVal = record["@type"];
    if (typeof typeVal === "string" && typeVal.trim()) {
      out.add(typeVal.trim());
    } else if (Array.isArray(typeVal)) {
      for (const t of typeVal) {
        if (typeof t === "string" && t.trim()) out.add(t.trim());
      }
    }
    if (record["@graph"]) {
      extractJsonLdTypes(record["@graph"], out);
    }
  }
}

export function parseHtmlSeoAndJsonLd(html: string): Omit<
  SeoAndGeoResult,
  "robotsTxt" | "sitemapXml" | "llmsTxt"
> {
  const $ = cheerio.load(html);

  const title = $("head > title").first().text().replace(/\s+/g, " ").trim() || null;
  const metaDescription =
    $('meta[name="description"]').attr("content")?.replace(/\s+/g, " ").trim() || null;
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || null;
  const viewport = $('meta[name="viewport"]').attr("content")?.trim() || null;
  const lang = $("html").attr("lang")?.trim() || null;

  const h1Texts = $("h1")
    .toArray()
    .map((el) => $(el).text().replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const ogTitle = $('meta[property="og:title"]').attr("content")?.trim() || null;
  const ogDesc = $('meta[property="og:description"]').attr("content")?.trim() || null;
  const ogImage = $('meta[property="og:image"]').attr("content")?.trim() || null;
  const ogUrl = $('meta[property="og:url"]').attr("content")?.trim() || null;
  const twitterCard = $('meta[name="twitter:card"]').attr("content")?.trim() || null;

  const types = new Set<string>();
  const jsonLdScripts = $('script[type="application/ld+json"]').toArray();
  let jsonLdErrors = 0;

  for (const script of jsonLdScripts) {
    const raw = $(script).html()?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      extractJsonLdTypes(parsed, types);
    } catch {
      jsonLdErrors++;
    }
  }

  return {
    title,
    titleLength: title?.length ?? 0,
    metaDescription,
    metaDescriptionLength: metaDescription?.length ?? 0,
    canonical,
    viewport,
    lang,
    h1Count: h1Texts.length,
    h1Texts: h1Texts.slice(0, 5),
    openGraph: {
      title: ogTitle,
      description: ogDesc,
      image: ogImage,
      url: ogUrl,
    },
    twitterCard,
    jsonLdTypes: Array.from(types),
    jsonLdCount: jsonLdScripts.length,
    jsonLdErrors,
  };
}

interface RobotsGroup {
  agents: string[];
  rules: Array<{ type: "allow" | "disallow"; path: string }>;
}

export function parseRobotsTxt(content: string): {
  sitemaps: string[];
  aiCrawlers: AiBotRule[];
} {
  const lines = content.split(/\r?\n/);
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];

  let currentAgents: string[] = [];
  let currentRules: Array<{ type: "allow" | "disallow"; path: string }> = [];
  let seenRule = false;

  const flushGroup = () => {
    if (currentAgents.length > 0) {
      groups.push({ agents: currentAgents, rules: currentRules });
    }
    currentAgents = [];
    currentRules = [];
    seenRule = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.split("#")[0]?.trim();
    if (!line) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === "sitemap" && value) {
      sitemaps.push(value);
      continue;
    }

    if (directive === "user-agent") {
      if (seenRule) flushGroup();
      if (value) currentAgents.push(value.toLowerCase());
      continue;
    }

    if (directive === "allow" || directive === "disallow") {
      seenRule = true;
      currentRules.push({ type: directive, path: value });
    }
  }
  flushGroup();

  const evaluateBot = (bot: string): AiBotRule => {
    const botLower = bot.toLowerCase();
    const specificGroups = groups.filter((g) => g.agents.includes(botLower));
    const wildcardGroups = groups.filter((g) => g.agents.includes("*"));
    const targetGroups = specificGroups.length > 0 ? specificGroups : wildcardGroups;

    if (targetGroups.length === 0) {
      return { bot, status: "unspecified", matchedRule: null };
    }

    // Check root disallow ("/") vs explicit allow ("/")
    const rules = targetGroups.flatMap((g) => g.rules);
    const rootDisallow = rules.find((r) => r.type === "disallow" && r.path === "/");
    const rootAllow = rules.find((r) => r.type === "allow" && r.path === "/");

    if (rootDisallow && !rootAllow) {
      return {
        bot,
        status: "disallowed",
        matchedRule: `${specificGroups.length > 0 ? bot : "*"}: Disallow: /`,
      };
    }

    if (rootAllow || rules.some((r) => r.type === "disallow" && r.path === "")) {
      return {
        bot,
        status: "allowed",
        matchedRule: rootAllow
          ? `${specificGroups.length > 0 ? bot : "*"}: Allow: /`
          : `${specificGroups.length > 0 ? bot : "*"}: Disallow: (empty)`,
      };
    }

    return {
      bot,
      status: "allowed",
      matchedRule: `${specificGroups.length > 0 ? bot : "*"}: partial/open`,
    };
  };

  return {
    sitemaps: Array.from(new Set(sitemaps)),
    aiCrawlers: TRACKED_BOTS.map(evaluateBot),
  };
}

export async function collectSeoAndGeo(
  finalUrl: string,
  html: string,
  fetchOptions: SafeFetchOptions = {}
): Promise<SeoAndGeoResult> {
  const htmlResult = parseHtmlSeoAndJsonLd(html);
  const origin = new URL(finalUrl).origin;

  const robotsUrl = `${origin}/robots.txt`;
  const llmsUrl = `${origin}/llms.txt`;

  const [robotsRes, llmsRes] = await Promise.all([
    safeFetchWithRedirects(robotsUrl, { ...fetchOptions, timeoutMs: 5000 }).catch(() => null),
    safeFetchWithRedirects(llmsUrl, { ...fetchOptions, timeoutMs: 5000 }).catch(() => null),
  ]);

  const robotsParsed =
    robotsRes && robotsRes.status >= 200 && robotsRes.status < 300
      ? parseRobotsTxt(robotsRes.body)
      : { sitemaps: [], aiCrawlers: TRACKED_BOTS.map((bot) => ({ bot, status: "unspecified" as const, matchedRule: null })) };

  const candidateSitemapUrl = robotsParsed.sitemaps[0] || `${origin}/sitemap.xml`;
  const sitemapRes = await safeFetchWithRedirects(candidateSitemapUrl, {
    ...fetchOptions,
    timeoutMs: 5000,
  }).catch(() => null);

  const sitemapFound = Boolean(sitemapRes && sitemapRes.status >= 200 && sitemapRes.status < 300);
  const sitemapBody = sitemapRes?.body ?? "";
  const isXml =
    sitemapFound &&
    (sitemapBody.includes("<urlset") || sitemapBody.includes("<sitemapindex"));
  const urlMatches = isXml ? sitemapBody.match(/<loc>/g) : null;

  const llmsFound = Boolean(
    llmsRes &&
      llmsRes.status >= 200 &&
      llmsRes.status < 300 &&
      llmsRes.body.trim().length > 0 &&
      !llmsRes.body.trimStart().startsWith("<!DOCTYPE html")
  );

  return {
    ...htmlResult,
    robotsTxt: {
      found: Boolean(robotsRes && robotsRes.status >= 200 && robotsRes.status < 300),
      status: robotsRes?.status ?? null,
      sitemaps: robotsParsed.sitemaps,
      aiCrawlers: robotsParsed.aiCrawlers,
    },
    sitemapXml: {
      found: sitemapFound,
      url: candidateSitemapUrl,
      status: sitemapRes?.status ?? null,
      isXml,
      urlCountEstimate: urlMatches ? urlMatches.length : null,
    },
    llmsTxt: {
      found: llmsFound,
      status: llmsRes?.status ?? null,
      bytes: llmsFound && llmsRes ? Buffer.byteLength(llmsRes.body, "utf8") : null,
      preview: llmsFound && llmsRes ? llmsRes.body.trim().slice(0, 280) : null,
    },
  };
}
