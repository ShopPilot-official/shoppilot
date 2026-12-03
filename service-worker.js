const CACHE_NAME = "shoppilot-offline-v4";

const APP_FILES = [
  "./",
  "./index.html",
  "./Dashboard.html",
  "./manifest.webmanifest",
  "./offline.html",
  "./shoppilot-icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"
];

const FIREBASE_SCRIPT_HOST = "www.gstatic.com";

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async cache => {
        // Cache local app files as a group, then cache Firebase scripts
        // separately so a CDN hiccup does not prevent the worker installing.
        await cache.addAll(APP_FILES.filter(path => !/^https?:/.test(path)));
        await Promise.all(APP_FILES.filter(path => /^https?:/.test(path)).map(async path => {
          try {
            const response = await fetch(path, { mode: "cors", cache: "reload" });
            if (response.ok) await cache.put(path, response);
          } catch (error) {
            // The scripts will be cached on their first successful request.
          }
        }));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key.startsWith("shoppilot-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;

  const isFirebaseScript = url.hostname === FIREBASE_SCRIPT_HOST &&
    url.pathname.startsWith("/firebasejs/10.14.1/") &&
    url.pathname.endsWith("-compat.js");

  if (url.origin !== self.location.origin && !isFirebaseScript) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: false });

    if (isFirebaseScript) {
      if (cached) {
        // Return cached Firebase code immediately and refresh it in background.
        fetch(request).then(response => {
          if (response.ok) cache.put(request, response.clone());
        }).catch(() => {});
        return cached;
      }
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (_) {
        return new Response("Firebase library unavailable offline.", {
          status: 503, headers: { "Content-Type": "text/plain" }
        });
      }
    }

    // App navigation and assets: use the network when available, then cache.
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      if (cached) return cached;
      if (request.mode === "navigate") {
        const path = url.pathname.toLowerCase();
        if (path.endsWith("/dashboard.html")) {
          return (await cache.match("./Dashboard.html")) ||
            (await cache.match("./offline.html")) ||
            (await cache.match("./index.html"));
        }
        return (await cache.match("./index.html")) ||
          (await cache.match("./offline.html"));
      }
      return new Response("Offline", {
        status: 503, headers: { "Content-Type": "text/plain" }
      });
    }
  })());
});
