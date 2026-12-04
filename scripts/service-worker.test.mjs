import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

function loadWorker({ request = fetch, caches = {} } = {}) {
  const listeners = new Map();
  runInNewContext(source, {
    caches,
    fetch: request,
    Response,
    URL,
    self: {
      addEventListener: (event, handler) => listeners.set(event, handler),
      location: { origin: "https://pull.example" },
      clients: { claim: async () => {} },
      skipWaiting: async () => {},
    },
  });
  return listeners;
}

function navigate(listeners) {
  let response;
  listeners.get("fetch")({
    request: { method: "GET", mode: "navigate", url: "https://pull.example/dashboard/jobs" },
    respondWith(value) { response = value; },
  });
  return response;
}

test("offline navigation explains the connection failure even with no cached pages", async () => {
  const listeners = loadWorker({ request: async () => { throw new TypeError("offline"); }, caches: { match: async () => undefined } });
  const response = await navigate(listeners);
  assert.equal(response?.status, 503);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.match(await response.text(), /Tidak ada koneksi/);
});

test("online navigation preserves the server response", async () => {
  const response = Response.redirect("https://pull.example/");
  const listeners = loadWorker({ request: async () => response });
  assert.equal(await navigate(listeners), response);
});

test("activation removes obsolete Pull caches without deleting unrelated caches", async () => {
  const deleted = [];
  const listeners = loadWorker({ caches: {
    keys: async () => ["pull-static-v4", "pull-map-v1", "another-app-cache"],
    delete: async (key) => deleted.push(key),
  } });
  let activation;
  listeners.get("activate")({ waitUntil(value) { activation = value; } });
  await activation;
  assert.deepEqual(deleted, ["pull-static-v4"]);
});
