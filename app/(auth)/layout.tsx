import type { ReactNode } from "react";
import { connection } from "next/server";

/**
 * Sign-in, registration and password-reset pages accept credentials, so they
 * get the nonce CSP (see lib/security/content-security-policy.ts). A nonce
 * needs a per-request render; this opts every page in the group into one.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  await connection();
  return children;
}
