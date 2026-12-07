import assert from "node:assert/strict";
import test from "node:test";
import { authoriseCron } from "./cron-auth.ts";
import { deriveViewerKey } from "./viewer-key.ts";

test("cron auth fails closed without a secret and rejects wrong bearers", () => {
  assert.equal(authoriseCron("Bearer anything", undefined), "unconfigured");
  assert.equal(authoriseCron("Bearer anything", ""), "unconfigured");
  assert.equal(authoriseCron(null, "s3cret"), "denied");
  assert.equal(authoriseCron("Bearer wrong", "s3cret"), "denied");
  assert.equal(authoriseCron("s3cret", "s3cret"), "denied");
  assert.equal(authoriseCron("Bearer s3cret", "s3cret"), "ok");
});

test("viewer keys are stable within a day and do not reveal the address", () => {
  const input = { address: "203.0.113.7, 10.0.0.1", userAgent: "Mozilla/5.0", secret: "k", day: "2026-12-07" };
  const key = deriveViewerKey(input);
  assert.match(key, /^[0-9a-f]{48}$/);
  assert.equal(deriveViewerKey(input), key);
  assert.ok(!key.includes("203"));
  // Only the client hop counts, so proxies appended later do not split a viewer.
  assert.equal(deriveViewerKey({ ...input, address: "203.0.113.7" }), key);
});

test("viewer keys change with the day, the client, the agent and the secret", () => {
  const base = { address: "203.0.113.7", userAgent: "A", secret: "k", day: "2026-12-07" };
  const key = deriveViewerKey(base);
  for (const change of [{ day: "2026-12-08" }, { address: "203.0.113.8" }, { userAgent: "B" }, { secret: "other" }]) {
    assert.notEqual(deriveViewerKey({ ...base, ...change }), key);
  }
});

test("requests without a client address get no viewer key", () => {
  assert.equal(deriveViewerKey({ address: null, userAgent: "A", secret: "k" }), null);
  assert.equal(deriveViewerKey({ address: " ", userAgent: "A", secret: "k" }), null);
});
