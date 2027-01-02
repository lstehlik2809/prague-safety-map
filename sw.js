const root = new URL("./", self.location.href);
const prefix = "prague-map:" + root.pathname + ":";
const version = prefix + "c937fe0262f2";
const assets = [
  "./",
  "app.js",
  "app.css",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "app.webmanifest",
  "text.woff2",
  "text-ext.woff2",
  "display.woff2",
  "display-ext.woff2",
].map((path) => new URL(path, root).href);
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  url.search = "";
  url.hash = "";
  if (event.request.method !== "GET" || !assets.includes(url.href)) return;
  event.respondWith(
    fetch(event.request).catch(async () => {
      const cache = await caches.open(version);
      return (await cache.match(url.href)) || Response.error();
    }),
  );
});
