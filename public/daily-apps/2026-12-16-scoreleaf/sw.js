const prefix = "draftco-2026-12-16-scoreleaf-", version = prefix + "v2";
const files = ["./","./index.html","./app.js","./styles.css","./mark.svg",
  "../assets/instrument-sans.ttf","../assets/studio-v1.css","../assets/studio-v1.js"];
const urls = files.map(path=>new URL(path,self.registration.scope).href);
self.addEventListener("install",event=>event.waitUntil(
  caches.open(version).then(cache=>cache.addAll(urls)).then(()=>self.skipWaiting())
));
self.addEventListener("activate",event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener("fetch",event=>{
  const url = new URL(event.request.url);
  url.search="";
  if(event.request.method!=="GET" || !urls.includes(url.href)) return;
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(url.href))||fetch(event.request)));
});
