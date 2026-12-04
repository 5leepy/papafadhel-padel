// Lightweight Service Worker for PWA installability without caching live Supabase API traffic
const CACHE_NAME = "papafadhel-padel-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", () => {
  // Network-first pass-through so live scores & Realtime stay 100% fresh
});
