/**
 * Content-Security-Policy for every route.
 *
 * Shipped as `Content-Security-Policy-Report-Only` first: browsers log
 * violations to the console without blocking anything, so the policy can be
 * checked against real traffic before it is enforced.
 *
 * Scripts and styles allow 'unsafe-inline' because most pages are statically
 * prerendered and cannot carry a per-request nonce. The policy still restricts
 * where data can be sent (connect-src), framing, plugins, <base> and form
 * targets.
 */

const SUPABASE_FALLBACK = ["https://*.supabase.co", "wss://*.supabase.co"];

/** Supabase REST/Auth/Storage origin plus its Realtime websocket origin. */
export function supabaseSources(supabaseUrl: string | undefined) {
  if (!supabaseUrl) return SUPABASE_FALLBACK;
  try {
    const { origin, host, protocol } = new URL(supabaseUrl);
    if (protocol !== "https:" && protocol !== "http:") return SUPABASE_FALLBACK;
    return [origin, `${protocol === "https:" ? "wss" : "ws"}://${host}`];
  } catch {
    return SUPABASE_FALLBACK;
  }
}

export function buildContentSecurityPolicy({
  supabaseUrl,
  isDevelopment = false,
}: {
  supabaseUrl?: string;
  isDevelopment?: boolean;
}) {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // React's development build relies on eval for debugging features.
    "script-src": ["'self'", "'unsafe-inline'", ...(isDevelopment ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://*.tile.openstreetmap.org"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...supabaseSources(supabaseUrl), ...(isDevelopment ? ["ws:"] : [])],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };

  return Object.entries(directives)
    .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
    .join("; ");
}
