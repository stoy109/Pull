import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/middleware";
import {
  CSP_HEADER,
  buildContentSecurityPolicy,
  createNonce,
  usesNoncePolicy,
} from "@/lib/security/content-security-policy";

export async function proxy(request: NextRequest) {
  // Per-request routes get a nonce policy. Next.js reads the nonce from the
  // request header while rendering, and the browser enforces the same value.
  const policy = usesNoncePolicy(request.nextUrl.pathname)
    ? buildContentSecurityPolicy({
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
        isDevelopment: process.env.NODE_ENV === "development",
        nonce: createNonce(),
      })
    : null;

  const requestHeaders = new Headers(request.headers);
  if (policy) requestHeaders.set(CSP_HEADER, policy);

  const { supabase, getResponse } = createClient(request, requestHeaders);

  await supabase.auth.getUser();

  const response = getResponse();
  if (policy) response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  // Skip build assets, files served from public/ (images, fonts, the service
  // worker and manifest) and the prerendered pages: none needs a session
  // refresh, and each match costs a Supabase Auth round trip for signed-in
  // users. Backslashes are doubled so the regex receives `\.`.
  matcher: [
    "/((?!_next/static|_next/image|\\.well-known/|api/health$|(?:showcase|privacy|terms)/?$|(?:apple-)?icon(?:\\.(?:png|svg))?$|[^?]*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|txt|xml|js|webmanifest|woff2?)$).*)",
  ],
};
