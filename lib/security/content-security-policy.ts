/**
 * Content-Security-Policy for every route.
 *
 * Two variants share one builder:
 *
 * - Nonce policy (`nonce` set): used by `proxy.ts` for routes that are always
 *   rendered per request (signed-in areas, onboarding, public UMKM profiles).
 *   Next.js reads the nonce from the request's CSP header and stamps it on
 *   its own scripts; `'strict-dynamic'` lets those scripts load the rest of
 *   the bundle. Injected inline scripts have no nonce and do not run.
 * - Static policy (no nonce): sent from `next.config.ts` for prerendered pages
 *   such as sign-in and the legal pages, which are built once and cannot
 *   carry a per-request nonce, so inline scripts stay on `'unsafe-inline'`.
 *
 * Styles keep `'unsafe-inline'` in both: React renders `style` attributes,
 * which cannot carry a nonce.
 */

const SUPABASE_FALLBACK = ["https://*.supabase.co", "wss://*.supabase.co"];

/** OpenStreetMap tiles; the service worker fetches them too, hence connect-src. */
export const MAP_TILE_SOURCE = "https://*.tile.openstreetmap.org";

/**
 * Header the policy is sent under. Flip to the report-only name to stop
 * enforcing while a regression is investigated.
 */
export const CSP_HEADER = "Content-Security-Policy";

/**
 * Routes that are rendered per request and get the nonce policy. Every page
 * under these prefixes reads cookies or request data, so none is prerendered.
 * Adding a statically rendered page here would leave its scripts without a
 * nonce, so keep this list in step with the build output (ƒ, not ○).
 */
export const NONCE_ROUTE_PREFIXES = [
  "admin",
  "auth/redirect",
  "dashboard",
  // /onboarding and /onboarding/pilih-peran are prerendered; only these two
  // onboarding steps render per request.
  "onboarding/berhasil",
  "onboarding/lengkapi-profil",
  "supplier",
  "umkm",
  "verify-phone",
  "worker",
] as const;

const NONCE_ROUTE = new RegExp(`^/(?:${NONCE_ROUTE_PREFIXES.join("|")})(?:/|$)`);

export function usesNoncePolicy(pathname: string) {
  return NONCE_ROUTE.test(pathname);
}

/** next.config `source` that matches every path outside the nonce routes. */
export const STATIC_POLICY_SOURCE = `/((?!(?:${NONCE_ROUTE_PREFIXES.join("|")})(?:/|$)).*)`;

/** A fresh, unguessable nonce (128 bits, base64) for one response. */
export function createNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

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
  nonce,
}: {
  supabaseUrl?: string;
  isDevelopment?: boolean;
  nonce?: string;
}) {
  // React's development build relies on eval for debugging features.
  const devScript = isDevelopment ? ["'unsafe-eval'"] : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": nonce
      ? ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...devScript]
      : ["'self'", "'unsafe-inline'", ...devScript],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Business logos, covers and product photos are owner-supplied HTTPS URLs
    // on arbitrary hosts; `data:` covers inline SVG placeholders.
    "img-src": ["'self'", "data:", "https:"],
    // next/font serves every font from the app's own origin.
    "font-src": ["'self'"],
    "connect-src": [
      "'self'",
      ...supabaseSources(supabaseUrl),
      MAP_TILE_SOURCE,
      ...(isDevelopment ? ["ws:"] : []),
    ],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "frame-src": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };

  return Object.entries(directives)
    .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
    .join("; ");
}
