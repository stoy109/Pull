import assert from "node:assert/strict";
import test from "node:test";
import { buildErrorReport } from "./error-report.ts";

const now = new Date("2026-12-07T00:00:00.000Z");

test("reports keep the route and digest but drop query strings", () => {
  const error = Object.assign(new Error("boom"), { digest: "123" });
  const report = buildErrorReport(error, { path: "/auth/confirm?token_hash=secret&next=/x", method: "GET" }, { routePath: "/auth/confirm", routeType: "route" }, "abc123", now);
  assert.deepEqual(report, {
    level: "error",
    event: "request_error",
    message: "boom",
    digest: "123",
    method: "GET",
    path: "/auth/confirm",
    route: "/auth/confirm",
    routeType: "route",
    renderSource: undefined,
    release: "abc123",
    time: "2026-12-07T00:00:00.000Z",
  });
  assert.ok(!JSON.stringify(report).includes("secret"));
});

test("non-Error values and long messages are handled", () => {
  const report = buildErrorReport("x".repeat(5000), { path: "/a#b", method: "POST" }, {}, undefined, now);
  assert.equal(report.message.length, 1000);
  assert.equal(report.path, "/a");
  assert.equal("digest" in report, false);
  assert.equal("release" in report, false);
});
