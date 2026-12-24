// Service worker: rende TraveMaestra installabile e utilizzabile senza rete dopo il primo avvio.
// Prima la rete (così si ha sempre la versione nuova), poi la copia salvata se la rete manca.
const CASSA = "travemaestra-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CASSA).then((c) => c.addAll(["lavoro.html", "lavoro.css", "lavoro.js", "stile.css", "logo.svg", "manifest.webmanifest"]))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CASSA).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || !r.url.startsWith("http")) return;
  e.respondWith(fetch(r).then((risposta) => {
    if (risposta.ok || risposta.type === "opaque") { const copia = risposta.clone(); caches.open(CASSA).then((c) => c.put(r, copia)); }
    return risposta;
  }).catch(() => caches.match(r).then((x) => x ?? Response.error())));
});
