import type { NextConfig } from "next";
import {
  CSP_HEADER,
  STATIC_POLICY_SOURCE,
  buildContentSecurityPolicy,
} from "./lib/security/content-security-policy";

const postalLookupApi = (process.env.POSTAL_LOOKUP_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

/**
 * Baseline headers for every response. They live here rather than in
 * vercel.json so `next start` and self-hosted deployments send them too.
 */
const baselineHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), bluetooth=(), magnetometer=(), gyroscope=(), accelerometer=(), display-capture=()",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  poweredByHeader: false,
  async headers() {
    const staticPolicy = buildContentSecurityPolicy({
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      isDevelopment: process.env.NODE_ENV === "development",
    });
    return [
      { source: "/:path*", headers: baselineHeaders },
      {
        // Prerendered pages cannot carry a nonce; proxy.ts sends the nonce
        // policy for the per-request routes excluded by this pattern.
        source: STATIC_POLICY_SOURCE,
        headers: [{ key: CSP_HEADER, value: staticPolicy }],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/location/lookup-postal-code",
        destination: `${postalLookupApi}/api/location/lookup-postal-code`,
      },
    ];
  },
};

export default nextConfig;
