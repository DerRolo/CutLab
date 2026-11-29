// Service Worker: App funktioniert nach dem ersten Laden auch offline. Netz zuerst, damit Updates sofort ankommen.
const CACHE = 'cutlab-shell-v2';
const SHELL = ['./', 'index.html', 'style.css', 'version.js', 'manifest.webmanifest', 'js/main.js', 'js/model.js', 'js/db.js', 'js/painter.js', 'js/engine.js', 'js/state.js', 'js/ui.js', 'js/timeline.js', 'js/panels.js', 'js/subs.js', 'js/exporter.js', 'js/updater.js', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); return res; }).catch(() => caches.match(r)));
});
