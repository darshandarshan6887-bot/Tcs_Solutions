/* COMP202 dashboard - offline support.
   Network first (so students always get your latest fixes), and the last good copy
   is used when the connection is slow or missing. Change VERSION to clear old copies. */
var VERSION = 'tcs-v4';
var CORE = ['./', 'index.html', 'section.html', 'viewer.html', 'manifest.json', 'search-index.json',
            'assets/style.css', 'assets/app.js', 'assets/enhance.js', 'assets/ref.css', 'assets/ref.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    var core = Promise.all(CORE.map(function (u) { return c.add(u).catch(function () {}); }));
    // also keep every solution page, so the whole site works offline after one visit
    var pages = fetch('manifest.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (m) {
      return Promise.all((m.pages || []).map(function (p) { return c.add(p.file).catch(function () {}); }));
    }).catch(function () {});
    return Promise.all([core, pages]);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function networkFirst(req, ms) {
  return caches.open(VERSION).then(function (cache) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        cache.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) { if (hit && !settled) { settled = true; resolve(hit); } });
      }, ms);
      fetch(req).then(function (res) {
        clearTimeout(timer);
        if (res && res.ok) cache.put(req, res.clone());
        if (!settled) { settled = true; resolve(res); }
      }).catch(function () {
        clearTimeout(timer);
        cache.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
          if (!settled) { settled = true; resolve(hit || Response.error()); }
        });
      });
    });
  });
}

function cacheFirst(req) {
  return caches.open(VERSION).then(function (cache) {
    return cache.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(req)); return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(networkFirst(req, 4000));
});
