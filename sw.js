/* Hält nur die leere Oberfläche bereit, damit die App sofort und auch ohne Netz
   öffnet. Daten und Schlüssel laufen nie durch diesen Zwischenspeicher. */
const FACH = "oberflaeche-1.2.0-beta.1";
const DATEIEN = ["./", "app.css", "app.js", "schrift/ortica-light.woff2", "schrift/ortica-regular.woff2", "schrift/archivo.woff2", "bilder/symbol-180.png", "bilder/symbol-64.png"];

self.addEventListener("install", (ev) => ev.waitUntil(caches.open(FACH).then((f) => f.addAll(DATEIEN.map((d) => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (ev) => ev.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== FACH).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (ev) => {
  const u = new URL(ev.request.url);
  if (ev.request.method !== "GET" || u.origin !== location.origin) return;
  const fest = /\/(schrift|bilder)\//.test(u.pathname);
  ev.respondWith(caches.open(FACH).then(async (fach) => {
    const da = await fach.match(ev.request, { ignoreSearch: true });
    if (fest && da) return da;
    const netz = fetch(ev.request, { cache: "no-cache" }).then((r) => { if (r.ok) fach.put(ev.request, r.clone()); return r; });
    if (!da) return netz;
    netz.catch(() => {});
    // Neue Fassung, wenn sie rasch da ist; sonst sofort die gespeicherte
    return Promise.race([netz.catch(() => da), new Promise((f) => setTimeout(() => f(da), 1500))]);
  }));
});
