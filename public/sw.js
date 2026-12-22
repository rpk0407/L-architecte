/* L'Architecte's service worker: shows the salon's notifications, and keeps the app's home and an offline page for when
   the network is gone. Everything else goes to the network untouched: no booking, price or slot is ever served old. */
var V = 'lx-app-1';
var OFFLINE = '/offline.html';
/* what the offline page shows itself with */
var SHELL = [OFFLINE, '/app-icon-192.png', '/fonts/instrument-serif-latin-400-italic.woff2', '/fonts/instrument-serif-latin-400-normal.woff2',
  '/fonts/instrument-sans-latin-400-normal.woff2', '/fonts/instrument-sans-latin-600-normal.woff2'];

/* the server answers /offline.html with a redirect to /offline: a redirected answer cannot serve a page, so only its
   content is kept */
function store(c, url) {
  return fetch(url, { cache: 'reload' }).then(function (res) {
    if (!res.ok) throw new Error(url + ' ' + res.status);
    if (!res.redirected) return c.put(url, res);
    return res.blob().then(function (body) { return c.put(url, new Response(body, { status: 200, headers: res.headers })); });
  });
}
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return Promise.all(SHELL.map(function (u) { return store(c, u); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('lx-app-') === 0 && k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function keep(key, res) {
  if (res && res.ok) { var copy = res.clone(); caches.open(V).then(function (c) { c.put(key, copy); trim(c); }); }
  return res;
}
/* hashed files of older deploys go first, never what the offline page needs */
function trim(c) {
  c.keys().then(function (k) {
    if (k.length <= 80) return;
    var old = k.filter(function (r) { return new URL(r.url).pathname.indexOf('/assets/') === 0; })[0];
    if (old) c.delete(old);
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname.indexOf('/assets/') === 0 || url.pathname.indexOf('/fonts/') === 0) {
    e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req).then(function (res) { return keep(req, res); }); }));
    return;
  }
  if (req.mode !== 'navigate') return;
  var home = url.pathname === '/app';
  e.respondWith(fetch(req).then(function (res) { return home ? keep('/app', res) : res; }, function () {
    return caches.match(home ? '/app' : OFFLINE).then(function (hit) { return hit || caches.match(OFFLINE); });
  }));
});

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data.json(); } catch (x) { /* a push without words still shows something: iOS requires it */ }
  var ours = team(new URL(d.url || '/app', self.location.origin).href);
  var shown = self.registration.showNotification(d.title || 'L’Architecte', {
    body: d.body || '', tag: d.tag, renotify: !!d.tag, lang: 'fr', icon: d.icon || (ours ? '/team-icon-192.png' : '/app-icon-192.png'), badge: '/app-badge-96.png', data: { url: d.url || '/app' }
  });
  // a dot on the team member's icon until he opens his app (cleared there)
  var dot = ours && self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(function () {}) : null;
  e.waitUntil(Promise.all([shown, dot]));
});

/* the Comptoir has its own side: a client's page never takes it over, nor the reverse */
function team(u) { return /^\/comptoir(\/|$)/.test(new URL(u).pathname); }
/* asks an open Comptoir to go there itself: no reload, so the till keeps its ticket. false when nobody answers */
function hand(win, path) {
  return new Promise(function (done) {
    var ch = new MessageChannel(), end = function (ok) { clearTimeout(t); ch.port1.close(); done(ok); };
    var t = setTimeout(function () { end(false); }, 700);
    ch.port1.onmessage = function () { end(true); };
    win.postMessage({ type: 'lx-open', url: path }, [ch.port2]);
  });
}
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || '/app', self.location.origin);
  // a link from elsewhere is never opened: its path on the salon's site is
  if (url.origin !== self.location.origin) url = new URL(url.pathname + url.search, self.location.origin);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (wins) {
    for (var i = 0; i < wins.length; i++) if (wins[i].url === url.href) return wins[i].focus();
    var win = wins.filter(function (w) { return team(w.url) === team(url.href); })[0];
    if (!win) return self.clients.openWindow(url.href);
    return win.focus().then(function () {
      if (!team(url.href)) return win.navigate(url.href);
      return hand(win, url.pathname + url.search).then(function (ok) { return ok ? null : win.navigate(url.href); });
    }).catch(function () { return self.clients.openWindow(url.href); });
  }));
});
