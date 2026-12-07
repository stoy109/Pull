import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Uptime probe for an external monitor (e.g. UptimeRobot, Better Stack).
 * Reports the deployed commit and whether Supabase Auth answers; returns 503
 * when it does not, so the monitor alerts on a broken backend too.
 */
export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let supabase: "ok" | "unreachable" | "unconfigured" = "unconfigured";

  if (supabaseUrl && key) {
    try {
      const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/health`, {
        headers: { apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      supabase = response.ok ? "ok" : "unreachable";
    } catch {
      supabase = "unreachable";
    }
  }

  const healthy = supabase === "ok";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      supabase,
      release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
