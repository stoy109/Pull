import { defineConfig, devices } from "@playwright/test";
import { site, api } from "./e2e/local.mjs";

if (!process.argv.includes("--list") &&
    (process.env.NEXT_PUBLIC_SUPABASE_URL !== api || process.env.NEXT_PUBLIC_SITE_URL !== site)) {
  throw new Error("Use npm run e2e or npm run e2e:public to build with local credentials.");
}

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  use: { baseURL: site, channel: "chromium" },
  projects: [
    { name: "desktop-public", testMatch: "public.spec.ts" },
    { name: "mobile-public", testMatch: "public.spec.ts", use: { ...devices["Pixel 7"] } },
    { name: "workflows", testIgnore: "public.spec.ts" },
  ],
  webServer: {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3417",
    url: site + "/manifest.webmanifest",
    reuseExistingServer: false,
  },
});
