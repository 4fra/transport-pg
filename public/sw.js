const CACHE_NAME = "tpg-static-v2";
const PRECACHE = [
  "/",
  "/radar",
  "/favicon.svg",
  "/manifest.webmanifest",
  "/katex/katex.min.css",
  "/katex/katex.min.js",
  "/katex/contrib/auto-render.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/media/") ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/health" ||
    url.pathname === "/radar.ics"
  ) {
    return;
  }

  const cacheFirst =
    url.pathname.startsWith("/_astro/") ||
    url.pathname.startsWith("/katex/") ||
    url.pathname.startsWith("/vendor/") ||
    url.pathname === "/favicon.svg" ||
    url.pathname === "/og-default.png";

  if (cacheFirst) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      }),
    );
    return;
  }

  // Network-first for HTML pages and lazy /data/*.json payloads (offline SKM fallback).
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/"))),
  );
});
