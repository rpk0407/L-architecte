// « Installer l’appli »: the public site and Mon espace offer to put L’Architecte on the phone's home screen (the web
// app of /app.webmanifest, no store). Android gives an install button; iPhone and iPad have none to give, so the steps
// are written out. A file, not an inline script: the CSP is script-src 'self'.
// It opens by itself on a phone after a while, once the cookie notice and the tour bubble are gone, and not again for
// 30 days after « Plus tard ». Any [data-install] link, or the address /?installer (the salon's QR poster), opens it.
(function () {
  var KEY = 'lx-install', LATER = 30 * 864e5, WAIT = 20000;
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var installed = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  // links opened inside Instagram, Facebook, TikTok or Snapchat stay in their browser, which installs nothing
  var inApp = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat/i.test(ua);
  var prompt = null, card = null;

  var store = function (v) { try { if (v === undefined) return Number(window.localStorage.getItem(KEY)) || 0; window.localStorage.setItem(KEY, String(v)); } catch (e) { return Date.now(); } };
  var never = function () { store(Date.now() + 3650 * 864e5); };

  var css = '.lx-inst{position:fixed;z-index:95;left:12px;right:12px;bottom:calc(88px + env(safe-area-inset-bottom,0px));max-width:460px;margin:0 auto;padding:16px;border-radius:18px;background:#1b1917;color:#ece8e0;box-shadow:0 12px 40px rgba(0,0,0,.45);font:400 14.5px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:left}'
    + '.lx-inst-h{display:flex;align-items:center;gap:12px}.lx-inst-h img{width:44px;height:44px;border-radius:11px;flex:none}.lx-inst-h b{font-size:16px;line-height:1.25}'
    + '.lx-inst p{margin:10px 0 0}.lx-inst ol{margin:10px 0 0;padding-left:20px}.lx-inst li{margin:5px 0}'
    + '.lx-inst-r{display:flex;align-items:center;gap:14px;margin-top:12px}'
    + '.lx-inst button{min-height:44px;border:0;border-radius:999px;cursor:pointer;font:600 14.5px/1 system-ui,-apple-system,"Segoe UI",sans-serif}'
    + '.lx-inst-go{padding:0 22px;background:#eb4639;color:#0f0e0d}.lx-inst-no{padding:0 6px;background:none;color:inherit;text-decoration:underline;text-underline-offset:3px}'
    + '@media (min-width:900px){.lx-inst{left:24px;right:auto;margin:0;bottom:24px}}';

  var icon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  function body() {
    if (inApp) return '<p>Ouvre d’abord le site dans ' + (ios ? 'Safari' : 'Chrome') + ' : touche <b>•••</b> en haut, puis <b>Ouvrir dans le navigateur</b>. Reviens ensuite sur ce message.</p>';
    if (ios) return '<ol><li>Touche <b>Partager</b> ' + icon + ' (sur les iPhone récents : <b>•••</b> en bas, puis Partager).</li><li>Fais défiler et touche <b>Sur l’écran d’accueil</b>.</li><li>Touche <b>Ajouter</b>.</li></ol>';
    if (prompt) return '<p>Réserve en un geste, avec l’icône du salon sur ton écran d’accueil. Rien à télécharger sur un store.</p>';
    if (android) return '<ol><li>Touche le menu <b>⋮</b> de ton navigateur.</li><li>Touche <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.</li></ol>';
    return '<p>Ouvre <b>barberlarchitecte.com/?installer</b> sur ton téléphone, puis suis les étapes affichées.</p>';
  }

  function close(remember) {
    if (card) card.remove();
    card = null;
    if (remember) store(Date.now());
  }
  function open() {
    close(false);
    if (!document.getElementById('lx-inst-css')) {
      var st = document.createElement('style');
      st.id = 'lx-inst-css'; st.textContent = css;
      document.head.appendChild(st);
    }
    card = document.createElement('div');
    card.className = 'lx-inst'; card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'Installer l’appli');
    card.innerHTML = '<div class="lx-inst-h"><img src="/app-icon-192.png?v=2" alt=""><b>L’Architecte sur ton écran d’accueil</b></div>' + body()
      + '<div class="lx-inst-r">' + (prompt && !inApp ? '<button type="button" class="lx-inst-go">Installer</button>' : '') + '<button type="button" class="lx-inst-no">' + (prompt && !inApp ? 'Plus tard' : 'Fermer') + '</button></div>';
    var go = card.querySelector('.lx-inst-go');
    if (go) go.addEventListener('click', function () {
      var p = prompt;
      prompt = null;
      store(Date.now());
      go.remove();
      // the card says what is happening: the phone takes a moment, and sometimes drops the icon in the apps list
      var said = card.querySelector('p'), no = card.querySelector('.lx-inst-no');
      var say = function (h) { if (said) said.innerHTML = h; if (no) no.textContent = 'Fermer'; };
      var byHand = function () { say('Pas installée. Touche le menu <b>⋮</b> de Chrome, puis <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.'); };
      try {
        p.prompt();
        if (p.userChoice) p.userChoice.then(function (r) {
          if (r && r.outcome === 'accepted') { never(); say('C’est lancé. Dans une minute, cherche l’icône <b>L’Architecte</b> sur ton écran d’accueil, ou dans la liste de tes applications.'); } else byHand();
        }, byHand);
      } catch (e) { byHand(); }
    });
    card.querySelector('.lx-inst-no').addEventListener('click', function () { close(true); });
    document.body.appendChild(card);
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    prompt = e;
    if (card) open();
  });
  window.addEventListener('appinstalled', function () { never(); });
  if (installed) {
    // already the app: the « Installer » links have nothing to offer
    var hide = document.createElement('style');
    hide.textContent = '[data-install]{display:none !important}';
    document.head.appendChild(hide);
    return;
  }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-install]') : null;
    if (!t) return;
    e.preventDefault();
    open();
  }, true);

  // by itself: never over the cookie notice, the tour, the menu, a booking under way or a field being typed in
  function busy() {
    var at = document.activeElement;
    return !!document.querySelector('.ck, .gd-bub, .gd-root, .bk.open, .mn') || /[?&](reserver|visite)(&|=|$)/.test(window.location.search) || !!(at && /^(INPUT|SELECT|TEXTAREA)$/.test(at.tagName));
  }
  function invite() {
    if (card || (!ios && !android) || inApp || Date.now() - store() < LATER) return;
    // Android says when it can install (and stays silent once installed): without that, nothing to offer by itself
    if (android && !prompt) return;
    if (busy()) return void setTimeout(invite, 4000);
    open();
  }
  var start = function () {
    if (/[?&]installer(&|=|$)/.test(window.location.search)) open();
    else setTimeout(invite, WAIT);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
