/* Notifications on this phone: window.LXPush for the client pages, LXPush.team for the Comptoir. The service worker
   (sw.js) shows them; this turns them on and off and tells the salon what this phone follows (the signed links of the
   bookings made on it, or the signed-in space). Nothing leaves before the person asks. */
(function () {
  'use strict';
  if (window.LXPush) return;
  var nav = navigator, ua = nav.userAgent || '';
  var IOS = /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  var INAPP = /FBAN|FBAV|Instagram|Snapchat|TikTok|musical_ly|Line\//.test(ua);
  var FLAG = { client: 'lx-push', team: 'lx-push-team' };
  var BASE = { client: '/api/public/push', team: '/api/v1/push' };

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage off */ } }
  function json(k, d) { try { return JSON.parse(get(k) || '') || d; } catch (e) { return d; } }
  function standalone() { return !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || nav.standalone === true; }
  /* 'yes' | 'install' (an iPhone outside the installed app) | 'inapp' (Instagram, …) | 'denied' | 'no' */
  function support() {
    if (INAPP) return 'inapp';
    if (!('serviceWorker' in nav) || !('PushManager' in window) || !('Notification' in window)) return IOS && !standalone() ? 'install' : 'no';
    return Notification.permission === 'denied' ? 'denied' : 'yes';
  }
  function call(path, body) {
    return fetch(path, body === undefined ? { credentials: 'same-origin', cache: 'no-store' } : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j.error && j.error.message) || 'Le salon ne répond pas. Réessaie.'); return j; }); });
  }
  function worker() { return nav.serviceWorker.register('/sw.js').then(function () { return nav.serviceWorker.ready; }); }
  function bytes(s) {
    var b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }
  function sameKey(sub, key) {
    var k = sub.options && sub.options.applicationServerKey;
    if (!k) return true;
    var a = new Uint8Array(k), b = bytes(key);
    return a.length === b.length && a.every(function (x, i) { return x === b[i]; });
  }
  function current() { return worker().then(function (reg) { return reg.pushManager.getSubscription(); }); }
  /* this browser's subscription to the salon's key, made if there is none (or if the key changed) */
  function subscription() {
    return Promise.all([worker(), call(BASE.client)]).then(function (x) {
      var pm = x[0].pushManager, key = x[1].key;
      return pm.getSubscription().then(function (sub) {
        if (sub && sameKey(sub, key)) return sub;
        return (sub ? sub.unsubscribe() : Promise.resolve()).then(function () { return pm.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); });
      });
    });
  }

  /* An iPhone's installed app starts with a copy of this site's cookies and nothing else: the links of the bookings to
     come are kept in one (lx-keep, sent to /app only, 7 days at most on Safari), and the app puts them back on opening. */
  function keep() {
    // nothing remembered here: leave the cookie, the installed app may be about to read it (« Oublier » removes it itself)
    if (get('lx-me') == null) return;
    var me = json('lx-me', {}), today = new Date().toLocaleDateString('sv-SE');
    var list = (me.bookings || []).filter(function (b) { return b && b.token && !b.cancelled && String(b.day) >= today; }).slice(-5)
      .map(function (b) { return [b.token, b.day, b.time, b.dur || 30]; });
    var v = list.length ? encodeURIComponent(JSON.stringify({ f: me.first || '', b: list })) : '';
    document.cookie = 'lx-keep=' + v + '; Path=/app; SameSite=Lax; Max-Age=' + (v ? 5184000 : 0) + (location.protocol === 'https:' ? '; Secure' : '');
  }

  /* the bookings and waiting-list entries this phone made (site.html keeps them in lx-me), plus the pages that asked */
  function follows(extra) {
    var me = json('lx-me', {}), today = new Date().toLocaleDateString('sv-SE');
    var mine = (me.bookings || []).filter(function (b) { return b && b.token && !b.cancelled && String(b.day) >= today; }).map(function (b) { return b.token; });
    var kept = json('lx-push-tokens', []).concat((extra && extra.tokens) || []).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).slice(-10);
    set('lx-push-tokens', JSON.stringify(kept));
    return { tokens: mine.concat(kept).filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(-10), waits: (me.waits || []).slice(-10) };
  }

  function side(kind) {
    var send = function (sub, extra) {
      var body = { sub: sub.toJSON() };
      if (kind === 'client') { var f = follows(extra); body.tokens = f.tokens; body.waits = f.waits; }
      return call(BASE[kind] + '/subscribe', body);
    };
    var api = {
      support: support,
      standalone: standalone,
      /* on: this person turned them on here and the phone still allows it */
      isOn: function () {
        if (!get(FLAG[kind]) || support() !== 'yes' || Notification.permission !== 'granted') return Promise.resolve(false);
        return current().then(function (sub) { return !!sub; }, function () { return false; });
      },
      /* must be called from a tap: the phone asks its own question. → 'on' | 'waiting' (nothing booked yet) | support() | 'refused' */
      enable: function (extra) {
        var s = support();
        if (s !== 'yes') return Promise.resolve(s);
        return Promise.resolve(Notification.requestPermission()).then(function (p) {
          if (p !== 'granted') return p === 'denied' ? 'denied' : 'refused';
          return subscription().then(function (sub) {
            return send(sub, extra).then(function (r) { set(FLAG[kind], '1'); changed(); return r.follows === false ? 'waiting' : 'on'; });
          });
        });
      },
      disable: function () {
        set(FLAG[kind], null);
        if (kind === 'client') set('lx-push-tokens', null);
        changed();
        if (!('serviceWorker' in nav)) return Promise.resolve();
        return current().then(function (sub) {
          if (!sub) return null;
          return call(BASE[kind] + '/unsubscribe', { endpoint: sub.endpoint }).catch(function () { /* the next send finds it gone */ })
            .then(function () { return get(FLAG[kind === 'client' ? 'team' : 'client']) ? null : sub.unsubscribe(); });
        });
      },
      /* a new booking, a new day: tell the salon again (it writes nothing when nothing changed) */
      sync: function (extra) {
        if (!get(FLAG[kind]) || support() !== 'yes' || Notification.permission !== 'granted') { if (extra) follows(extra); return Promise.resolve(); }
        return subscription().then(function (sub) { return send(sub, extra); }).catch(function () { /* offline: next time */ });
      },
      state: function () {
        return current().then(function (sub) { return sub ? call(BASE[kind] + '/state', { endpoint: sub.endpoint }).then(function (r) { return !!r.on; }) : false; });
      },
      test: function () {
        return current().then(function (sub) {
          if (!sub) throw new Error('Active d’abord les notifications.');
          // a client's phone may follow nothing yet: it says who it is by its whole subscription
          return call(BASE[kind] + '/test', kind === 'client' ? { sub: sub.toJSON() } : { endpoint: sub.endpoint });
        });
      }
    };
    return api;
  }
  function changed() { try { window.dispatchEvent(new Event('lx-push')); } catch (e) { /* old browser */ } }

  window.LXPush = side('client');
  window.LXPush.team = side('team');
  window.LXPush.standalone = standalone;
  window.LXPush.keep = keep;
  if (!/^\/comptoir/.test(location.pathname)) keep();

  /* the worker also gives the offline page: registered on every page that loads this, then the phone's follows are refreshed */
  if ('serviceWorker' in nav && !INAPP) {
    var later = window.requestIdleCallback || function (f) { setTimeout(f, 2500); };
    // (the Comptoir syncs its own once the person is signed in)
    window.addEventListener('load', function () { later(function () { worker().then(function () { if (!/^\/comptoir/.test(location.pathname)) window.LXPush.sync(); }).catch(function () { /* private window */ }); }); });
  }
})();
