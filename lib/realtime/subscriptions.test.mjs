import assert from "node:assert/strict";
import test from "node:test";
import { realtimeSubscriptions } from "./subscriptions.ts";

const USER = "00000000-0000-4000-8000-000000000001";
const tables = (list) => list.map((entry) => entry.table).sort();

test("every role listens to its own notifications only", () => {
  for (const role of ["umkm", "supplier", "pekerja", "admin", null]) {
    const list = realtimeSubscriptions(role, "/somewhere", USER);
    assert.deepEqual(list.find((entry) => entry.table === "notifications"), { table: "notifications", filter: `user_id=eq.${USER}` });
  }
  assert.deepEqual(tables(realtimeSubscriptions("admin", "/admin", USER)), ["notifications"]);
});

test("unfiltered streams are limited to the pages that show them live", () => {
  assert.deepEqual(tables(realtimeSubscriptions("umkm", "/dashboard", USER)), ["notifications", "supplier_orders"]);
  assert.deepEqual(tables(realtimeSubscriptions("umkm", "/dashboard/pools", USER)), ["notifications", "pool_members", "pools", "supplier_orders"]);
  assert.deepEqual(tables(realtimeSubscriptions("pekerja", "/worker/dashboard", USER)), ["job_applications", "notifications"]);
  assert.deepEqual(tables(realtimeSubscriptions("pekerja", "/worker/jobs", USER)), ["job_applications", "job_postings", "notifications"]);
  assert.ok(!tables(realtimeSubscriptions("supplier", "/supplier/finance", USER)).includes("pools"));
  assert.ok(tables(realtimeSubscriptions("supplier", "/supplier", USER)).includes("pools"));
});

test("owner-scoped tables are filtered to the viewer", () => {
  const worker = realtimeSubscriptions("pekerja", "/worker/jobs", USER);
  assert.equal(worker.find((entry) => entry.table === "job_applications").filter, `worker_id=eq.${USER}`);
  const supplier = realtimeSubscriptions("supplier", "/supplier", USER);
  assert.equal(supplier.find((entry) => entry.table === "supplier_orders").filter, `supplier_id=eq.${USER}`);
  assert.equal(supplier.find((entry) => entry.table === "supplier_offers").filter, `supplier_id=eq.${USER}`);
  const umkm = realtimeSubscriptions("umkm", "/dashboard", USER);
  assert.equal(umkm.find((entry) => entry.table === "supplier_orders").filter, `buyer_id=eq.${USER}`);
});

test("path prefixes do not match lookalike paths", () => {
  assert.ok(!tables(realtimeSubscriptions("umkm", "/dashboard/poolside", USER)).includes("pools"));
});
