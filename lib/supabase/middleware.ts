import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

/**
 * Supabase client for `proxy.ts` that refreshes the session cookies.
 *
 * `requestHeaders` are forwarded to the render (the proxy adds the CSP nonce
 * header there). Call `getResponse()` after the auth call: refreshing the
 * session replaces the response so it can carry the new cookies.
 */
export const createClient = (request: NextRequest, requestHeaders: Headers = new Headers(request.headers)) => {
  const { supabaseUrl, supabaseKey } = getSupabaseEnv();

  let supabaseResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        // Keep the forwarded headers in step with the refreshed cookies.
        requestHeaders.set("cookie", request.cookies.toString());
        supabaseResponse = NextResponse.next({
          request: {
            headers: requestHeaders,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  return { supabase, getResponse: () => supabaseResponse };
};
