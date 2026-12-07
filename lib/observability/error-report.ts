export type RequestErrorContext = {
  routePath?: string;
  routeType?: string;
  renderSource?: string;
};

export type ErrorReport = {
  level: "error";
  event: "request_error";
  message: string;
  digest?: string;
  method: string;
  /** Path only: query strings can carry auth codes and are dropped. */
  path: string;
  route?: string;
  routeType?: string;
  renderSource?: string;
  release?: string;
  time: string;
};

/**
 * One structured log line per server error. Request headers are left out on
 * purpose: they carry session cookies and the client address.
 */
export function buildErrorReport(
  error: unknown,
  request: { path: string; method: string },
  context: RequestErrorContext,
  release?: string,
  now: Date = new Date(),
): ErrorReport {
  const message = error instanceof Error ? error.message : String(error);
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
  return {
    level: "error",
    event: "request_error",
    message: message.slice(0, 1000),
    ...(digest ? { digest } : {}),
    method: request.method,
    path: request.path.split("?")[0].split("#")[0],
    route: context.routePath,
    routeType: context.routeType,
    renderSource: context.renderSource,
    ...(release ? { release } : {}),
    time: now.toISOString(),
  };
}
