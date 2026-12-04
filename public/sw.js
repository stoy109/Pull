const STATIC_CACHE = "pull-static-v6";
const MAP_CACHE = "pull-map-v1";
const PRECACHE_URLS = [
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon.png?pull-logo",
  "/apple-icon.png",
  "/icon.svg",
];

function offlineResponse() {
  return new Response(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tidak ada koneksi | Pull</title>
  <style>
    body { margin: 0; padding: 2rem 1.25rem; font: 1rem/1.6 system-ui, sans-serif; color: #10231d; background: #f8faf7; }
    main { max-width: 32rem; margin: 12vh auto 0; }
    a { color: #145c46; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <h1>Tidak ada koneksi</h1>
    <p>Pull belum bisa memuat halaman ini. Setelah koneksi kembali, muat ulang halaman untuk melanjutkan.</p>
    <a href="/">Kembali ke halaman masuk</a>
  </main>
</body>
</html>`, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

async function trimCache(cache, maximumEntries) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - maximumEntries)).map((key) => cache.delete(key)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: "reload" });
            if (response.ok) await cache.put(url, response);
          } catch {
            // Optional precache entries should not block service worker install.
          }
        }),
      ),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const obsolete = keys.filter((key) => /^pull-(?:static|map)-v\d+$/.test(key) && ![STATIC_CACHE, MAP_CACHE].includes(key));
      await Promise.all(obsolete.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.hostname.endsWith(".tile.openstreetmap.org")) {
    event.respondWith(
      caches.open(MAP_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const response = await fetch(event.request);
        if (response.ok) {
          await cache.put(event.request, response.clone());
          await trimCache(cache, 150);
        }
        return response;
      }),
    );
    return;
  }

  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(offlineResponse));
    return;
  }

  if (url.origin === self.location.origin && ["image", "font", "style", "script"].includes(event.request.destination)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
  }
});
