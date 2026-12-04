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
  matcher: ["/((?!_next/static|_next/image|favicon.ico|(?:showcase|sw\.js|manifest\.webmanifest|icon-192\.png|(?:apple-)?icon(?:\.(?:png|svg))?)/?$).*)"],
};
