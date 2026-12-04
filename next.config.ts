import type { NextConfig } from "next";
import { buildContentSecurityPolicy } from "./lib/security/content-security-policy";

const postalLookupApi = (process.env.POSTAL_LOOKUP_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  poweredByHeader: false,
  async headers() {
    const policy = buildContentSecurityPolicy({
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      isDevelopment: process.env.NODE_ENV === "development",
    });
    return [
      {
        source: "/:path*",
        // Report-Only until violations have been reviewed; see lib/security/content-security-policy.ts.
        headers: [{ key: "Content-Security-Policy-Report-Only", value: policy }],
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
