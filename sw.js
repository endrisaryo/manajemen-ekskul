/* Service worker: HANYA menyimpan cangkang aplikasi (HTML, CSS, JS, ikon). Tidak pernah menyimpan panggilan API,
   data siswa, atau sesi (Prompt Master 5.1). Naikkan VERSI_CACHE setiap rilis agar pembaruan terdeteksi. */
const VERSI_CACHE = "sme-cangkang-0.1.3";
const CANGKANG = ["./", "index.html", "app.css", "app.js", "config.js", "manifest.webmanifest", "logo-sme.png", "logo-sekolah.png", "ikon/ikon-192.png", "ikon/ikon-512.png", "ikon/apple-touch-icon.png", "ikon/favicon-32.png"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSI_CACHE).then((c) => c.addAll(CANGKANG))); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("sme-cangkang-") && n !== VERSI_CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "LEWATI_MENUNGGU") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;        // lintas-asal (API) tidak disentuh
  if (r.mode === "navigate") {                                                  // jaringan dulu, cangkang bila offline
    e.respondWith(fetch(r).catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r)));
});
