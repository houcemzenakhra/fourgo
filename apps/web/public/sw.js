// Fourgo service worker: offline shell + network-first API.
const CACHE = "fourgo-v1";
const SHELL = ["/", "/app", "/driver", "/login", "/manifest.webmanifest"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // live data is never cached
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        if (res.ok && (e.request.mode === "navigate" || url.pathname.startsWith("/_next/static"))) caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("/app"))),
  );
});
self.addEventListener("push", (e) => {
  const data = e.data ? e.data.json() : { title: "Fourgo", body: "" };
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: "/pwa-icon/192", data: data.link }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data || "/app"));
});
