import type { Instrumentation } from "next";
import { buildErrorReport } from "@/lib/observability/error-report";

/**
 * Server error reporting.
 *
 * Every error Next.js captures (Server Components, Route Handlers, Server
 * Actions, the proxy) is written as one JSON line to the server log, which
 * Vercel keeps and can drain to a log service. When ERROR_REPORT_WEBHOOK_URL is
 * set, the same report is POSTed there (an alerting webhook or a log
 * collector), so errors raise an alert instead of waiting to be found.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const report = buildErrorReport(error, request, context, process.env.VERCEL_GIT_COMMIT_SHA);
  console.error(JSON.stringify(report));

  const webhook = process.env.ERROR_REPORT_WEBHOOK_URL;
  if (!webhook) return;
  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Reporting must never turn into a second failure.
  }
};
