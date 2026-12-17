const cacheName = "daily-lab:2026-12-12-pulseclick-metronome:f5a5defcfaba926d";
const files = ["./", "./app.js", "./register.js", "./styles.css"];
// The factory prepends cacheName and files for this release.
const scope = self.registration.scope;
const cachePrefix = cacheName.slice(0, cacheName.lastIndexOf(":") + 1);
const assetUrls = new Set(files.map(file => new URL(file, scope).href));
const badgePath = "/.netlify/scripts/hud?variant=public";
const badgeUrl = new URL(badgePath, scope).href;

async function fetchPublicBadge(cache) {
  const response = await fetch(badgeUrl, {credentials: "omit", redirect: "error", cache: "no-store"});
  const policy = (response.headers.get("Cache-Control") || "").toLowerCase().split(",").map(s => s.trim());
  const type = response.headers.get("Content-Type") || "";
  if (response.status === 200 && /^(application|text)\/javascript\b/i.test(type) &&
      policy.includes("public") && !policy.some(directive => /^(private|no-store)\b/.test(directive))) {
    await cache.put(badgeUrl, response.clone());
  }
  return response;
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(file => new Request(new URL(file, scope), {
      cache: "reload", credentials: "omit", headers: file === "./" ? {Accept: "text/html"} : {}
    })));
    // Cache the real host badge when the anonymous HTML needs it. A static host
    // without this tag makes no extra request. The optional asset cannot block install.
    const page = await cache.match(scope, {ignoreVary: true});
    if (page && (await page.text()).includes('src="' + badgePath + '"')) {
      try { await fetchPublicBadge(cache); } catch { /* Retry on the next online visit. */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(cachePrefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.href === badgeUrl && event.request.destination === "script") {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        return await fetchPublicBadge(cache);
      } catch (error) {
        const stored = await cache.match(badgeUrl);
        if (stored) return stored;
        throw error;
      }
    })());
    return;
  }
  url.search = "";
  if (url.href === scope || url.href === new URL("./index.html", scope).href) {
    url.href = scope;
  }
  if (!assetUrls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(url.href, {ignoreVary: true})) || fetch(event.request);
  })());
});
