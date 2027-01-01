const version = "prague-__VERSION__";
const assets = [
  "/",
  "/app.js",
  "/app.css",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/app.webmanifest",
  "/font.woff2",
  "/ext.woff2",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) => c.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("prague-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin !== self.location.origin ||
    e.request.method !== "GET" ||
    (!assets.includes(u.pathname) && u.pathname !== "/api/reports")
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then(async (r) => {
        if (r.ok && u.pathname === "/api/reports")
          await (await caches.open(version)).put(e.request, r.clone());
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
