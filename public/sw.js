/* Wordcraft service worker — offline shell cache */
// Every asset is self-hosted, so the precache never reaches out to a
// third-party CDN for the icon or to Google Fonts for the typefaces.
//
// BUILD_ASSETS and BUILD_ID are rewritten by the `wordcraft-sw-assets` plugin
// in vite.config.js with the real hashed bundle names. They must be precached:
// the browser fetches index.html's <script>/<link> before this worker takes
// control, so those requests never reach the fetch handler on a first visit
// and would otherwise be missing from the cache the moment the iPad goes
// offline.
const BUILD_ASSETS = [/* __BUILD_ASSETS__ */];
const BUILD_ID = "__BUILD_ID__";

// One durable cache rather than one per build: a redeploy prunes what is no
// longer referenced and re-fetches only what actually changed, so an unchanged
// Three.js chunk stays on the device instead of being downloaded again.
const CACHE = "wordcraft";

// Shell files live at stable URLs, so a redeploy can change their contents
// without changing their name — they must always be re-fetched.
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./fonts.css",
  "./fonts/nunito-600-900-latin.woff2",
  "./fonts/nunito-600-900-latin-ext.woff2",
  "./fonts/titan-one-400-latin.woff2",
  "./fonts/titan-one-400-latin-ext.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

const absolute = (url) => new URL(url, self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        // Hashed bundle names are content-addressed: if the URL is already
        // cached the bytes cannot have changed, so skip the download.
        const fresh = await Promise.all(
          BUILD_ASSETS.map(async (url) => ((await cache.match(url)) ? null : url))
        );
        const wanted = [...SHELL, ...fresh.filter(Boolean)];

        // One missing file must not abort the whole install.
        await Promise.all(wanted.map((url) => cache.add(url).catch(() => {})));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from the older per-build naming scheme.
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));

      // Evict entries the current build no longer references.
      const cache = await caches.open(CACHE);
      const keep = new Set([...SHELL, ...BUILD_ASSETS].map(absolute));
      const stale = (await cache.keys()).filter((req) => !keep.has(req.url));
      await Promise.all(stale.map((req) => cache.delete(req)));

      await self.clients.claim();
    })()
  );
});

// The page shell lives at a stable URL, so serving it cache-first would pin
// the iPad to whatever version it first installed: the cached index.html keeps
// referencing the old bundle, and a redeploy would never be picked up. Fetch
// navigations from the network first and fall back to the cache only when
// offline. Hashed bundles are content-addressed, so those stay cache-first.
async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
    }
    return res;
  } catch {
    return (await caches.match("./index.html")) ?? Response.error();
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === "opaque")) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy));
    }
    return res;
  } catch {
    return (await caches.match("./index.html")) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const isShell =
    req.mode === "navigate" || new URL(req.url).pathname.endsWith("/index.html");
  event.respondWith(isShell ? networkFirst(req) : cacheFirst(req));
});

// Referenced so the build id participates in this file's bytes; changing it is
// what makes the browser treat the worker as updated after a redeploy.
self.__WORDCRAFT_BUILD__ = BUILD_ID;
