// Checks the production build against the CSP route split:
// - every page that must stay static (STATIC_PAGES) was prerendered, and
// - no prerendered page falls under the nonce policy, whose scripts would
//   otherwise be blocked because a prerendered page carries no nonce.
// Run after `next build`: npm run verify:rendering
import { readFileSync } from "node:fs";
import { STATIC_PAGES, usesNoncePolicy } from "../lib/security/content-security-policy.ts";

const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
const prerendered = Object.keys(manifest.routes ?? {});
const failures = [];

for (const page of STATIC_PAGES) {
  if (!prerendered.includes(page)) failures.push(`${page} should be prerendered (○) but renders per request`);
}
for (const route of prerendered) {
  if (usesNoncePolicy(route)) failures.push(`${route} is prerendered but gets the nonce CSP, so its scripts would be blocked`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`Rendering split OK: ${prerendered.length} prerendered routes; static pages ${STATIC_PAGES.join(", ")}.`);
