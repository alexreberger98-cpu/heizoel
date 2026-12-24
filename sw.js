// Service Worker: speichert die App-Dateien, damit sie auch ohne Internet startet.
// Bei Änderungen an der App die Versionsnummer erhöhen (v1 -> v2).
const CACHE = "heizoel-v12";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", e => {
  // cache:"reload" holt die Dateien frisch vom Server, nicht aus dem Zwischenspeicher von Safari
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: "reload"}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if(e.request.method !== "GET") return;
  if(e.request.mode === "navigate"){
    // Die App selbst: zuerst online nach der neuesten Fassung fragen.
    // Ohne Internet oder wenn es länger als 3 Sekunden dauert: gespeicherte Fassung zeigen.
    e.respondWith(caches.open(CACHE).then(async cache => {
      const cached = () => cache.match(e.request).then(r => r || cache.match("./index.html"));
      const network = fetch(e.request, {cache: "no-cache"}).then(res => {
        if(res.ok){
          // Startseite unter beiden Adressen ablegen, damit offline immer die neueste Fassung kommt
          const path = new URL(e.request.url).pathname;
          if(/\/(index\.html)?$/.test(path)){ cache.put("./", res.clone()); cache.put("./index.html", res.clone()); }
          else cache.put(e.request, res.clone());
        }
        return res;
      });
      const slow = new Promise(res => setTimeout(res, 3000)).then(cached);
      try {
        return await Promise.race([network, slow.then(r => r || network)]);
      } catch(err) {
        return (await cached()) || Response.error();
      }
    }));
    return;
  }
  // Symbole usw.: erst aus dem Speicher (schnell, offline), im Hintergrund nach neuer Version schauen
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request);
    const network = fetch(e.request).then(res => { if(res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => cached);
    return cached || network;
  }));
});
