/* Coq en Stock · le lien entre les pages et le serveur.
   Si un serveur répond sur /api, les pages lui parlent. Sinon (maquette ouverte sans serveur), le même moteur tourne
   dans la page avec une boutique de démonstration gardée dans ce navigateur : rien n'est envoyé nulle part. */
(function () {
  'use strict';
  var script = document.currentScript, racine = script.src.replace(/js\/api\.js.*$/, '');
  var mode = '', heure = /[?&]heure=(\d{1,2})[:h](\d{2})/.exec(location.search);

  function numero() { var a = new Uint8Array(12); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  function lire(res) {
    var type = res.headers.get('content-type') || '';
    if (type.indexOf('json') < 0) return res.ok ? res : Promise.reject({ status: res.status, code: 'server', message: 'Le service ne répond pas. Réessayez dans un instant.' });
    return res.json().then(function (j) { if (res.ok) return j; var e = j.error || {}; return Promise.reject({ status: res.status, code: e.code || 'server', message: e.message || 'Une erreur est survenue.', extra: e.extra }); });
  }
  function charger() {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = racine + 'js/moteur-demo.js'; s.onload = ok; s.onerror = function () { ko(new Error('moteur')); }; document.head.appendChild(s);
    }).then(function () {
      var decalage = 0;
      if (heure) { var d = new Date(), p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; }); decalage = ((+heure[1] * 60 + +heure[2]) - (+p.hour * 60 + +p.minute)) * 60000; }
      return window.CoqDemo.start({ origin: racine.replace(/\/$/, ''), offset: decalage });
    }).then(function () { mode = 'demo'; return mode; });
  }
  var pret = (location.protocol === 'file:' ? Promise.reject() : fetch(racine + 'api/public/ping', { headers: { accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }))
    .then(function (j) { if (j && j.coq) { mode = j.mode === 'demo' ? 'serveur-demo' : 'serveur'; return mode; } return charger(); }, charger);

  /* Coq.api('POST', '/public/orders', {…}, { rid: … }) → la réponse, ou une erreur { status, code, message, extra } */
  function api(methode, chemin, corps, o) {
    o = o || {};
    return pret.then(function () {
      var entetes = { 'content-type': 'application/json' };
      if (methode !== 'GET') entetes['x-request-id'] = o.rid || numero();
      if (mode === 'demo') return window.CoqDemo.request(methode, chemin, corps, entetes).then(lire);
      return fetch(racine + 'api' + chemin, { method: methode, headers: entetes, credentials: 'same-origin', body: corps == null || methode === 'GET' ? undefined : JSON.stringify(corps) }).then(lire, function () { return Promise.reject({ status: 0, code: 'offline', message: 'Pas de connexion. Vérifiez le réseau et réessayez.' }); });
    });
  }
  window.Coq = {
    pret: pret, api: api, racine: racine, numero: numero,
    mode: function () { return mode; },
    demo: function () { return mode === 'demo' || mode === 'serveur-demo'; },
    recommencer: function () { return mode === 'demo' ? window.CoqDemo.reset() : api('POST', '/demo/reset'); },
    euro: function (c) { return (Math.round(c) / 100).toFixed(2).replace('.', ',') + ' €'; },
    heure: function (m) { var h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? (r < 10 ? '0' : '') + r : ''); },
    propre: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  };
})();
