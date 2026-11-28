import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runSiteAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { SsrfBlockedError } from "@/lib/ssrf";

const auditRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .min(3, "Please enter a valid website URL.")
    .max(2048, "URL is too long."),
});

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  const rl = checkRateLimit(clientIp);
  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait before running another audit.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = auditRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid URL input.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  try {
    const report = await runSiteAudit(parsed.data.url);
    return NextResponse.json(report, {
      status: 200,
      headers: {
        "X-RateLimit-Remaining": String(rl.remaining),
      },
    });
  } catch (err) {
    if (err instanceof SsrfBlockedError) {
      return NextResponse.json(
        {
          error: err.message,
          code: "SSRF_BLOCKED",
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to audit target URL.",
        code: "AUDIT_FAILED",
      },
      { status: 502 }
    );
  }
}
