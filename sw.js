/* Chantis Finanzen – Service Worker: App-Dateien offline verfügbar. */
var CACHE = 'chantis-finanzen-v10';
var DATEIEN = [
  './',
  'index.html',
  'style.css',
  'logik.js',
  'app.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', function (ereignis) {
  ereignis.waitUntil(
    caches.open(CACHE).then(function (cache) {
      /* { cache: 'reload' }: alle Dateien frisch vom Server holen statt aus dem
         HTTP-Zwischenspeicher. Sonst kann eine gemischte Hülle entstehen
         (z. B. alte index.html ohne Filter-Knöpfe + neues app.js), die eine
         Ansicht leer laufen lässt. */
      return cache.addAll(DATEIEN.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ereignis) {
  ereignis.waitUntil(
    caches.keys().then(function (namen) {
      return Promise.all(namen.map(function (name) {
        return name !== CACHE ? caches.delete(name) : Promise.resolve();
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ereignis) {
  if (ereignis.request.method !== 'GET') { return; }
  ereignis.respondWith(
    /* Nur im aktuellen Cache suchen – Treffer aus alten Cache-Versionen
       könnten eine gemischte App-Hülle ergeben. */
    caches.match(ereignis.request, { cacheName: CACHE }).then(function (treffer) {
      if (treffer) { return treffer; }
      return fetch(ereignis.request).then(function (antwort) {
        var kopie = antwort.clone();
        caches.open(CACHE).then(function (cache) { cache.put(ereignis.request, kopie); });
        return antwort;
      });
    })
  );
});
