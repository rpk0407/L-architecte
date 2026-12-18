/* Le Comptoir de Coq en Stock : l'écran de l'équipe, pensé d'abord pour le téléphone.
   Tout passe par l'API (js/api.js). Ici, aucune règle de métier : le serveur décide, l'écran montre et propose. */
(function () {
  'use strict';
  var Coq = window.Coq, P = Coq.propre, hm = Coq.heure;
  var euro = function (c) { return Coq.euro(c).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ───── Ce que l'écran sait ───── */
  var E = { qui: null, boot: null, auj: null, jour: null, tableau: null, vue: 'accueil', v: 0, chargeA: 0,
    filtre: 'toutes', rFiltre: 'encours', periode: 28, demandes: null, clients: null, qClients: '', rapport: null, messages: null, articles: null,
    connues: null, nouvelles: {}, trouvees: null };

  var ETATS = { pending: 'À confirmer', todo: 'À préparer', ready: 'Prête', done: 'Remise', cancelled: 'Annulée', noshow: 'Pas venu' };
  var SOURCES = { site: 'Site', tel: 'Téléphone', comptoir: 'Comptoir' };
  var PAIEMENTS = { cb: 'Carte bancaire', especes: 'Espèces', ticket: 'Titre-restaurant', autre: 'Autre', 'non précisé': 'Non précisé' };
  var FOURNEES = { planned: 'Prévue', turning: 'À la broche', out: 'Sortie', cancelled: 'Annulée' };
  var DEMANDES = { 'new': 'Nouvelle', quoted: 'Devis envoyé', accepted: 'Acceptée', deposit: 'Acompte reçu', done: 'Terminée', declined: 'Refusée', cancelled: 'Annulée' };
  var GENRES = { reception: 'Réception', buffet: 'Buffet, cocktail', plateaux: 'Plateaux repas', tablee: 'Grande tablée', entreprise: 'Entreprise', autre: 'Autre' };
  var RAYONS = { rotisserie: 'Rôtisserie', accompagnement: 'Accompagnements', traiteur: 'Traiteur', epicerie: 'Épicerie', cave: 'Cave', dessert: 'Desserts' };
  var ENVOIS = { confirm: 'Confirmation de commande', pending: 'Commande à confirmer', accepted: 'Commande acceptée', refused: 'Commande refusée', ready: 'Commande prête', reminder: 'Rappel du matin',
    moved: 'Commande déplacée', cancelled: 'Commande annulée', cancelledByClient: 'Annulation par le client', delay: 'Retard annoncé', inquiry: 'Demande de réception reçue', quote: 'Devis', inquiryDeclined: 'Demande refusée', digest: 'Résumé du matin', nudge: 'Relance d’une demande' };
  var SEMAINE = [[1, 'Lundi'], [2, 'Mardi'], [3, 'Mercredi'], [4, 'Jeudi'], [5, 'Vendredi'], [6, 'Samedi'], [0, 'Dimanche']];
  var GROUPE_PLUS = { receptions: 1, clients: 1, chiffres: 1, messages: 1, reglages: 1, plus: 1 };

  /* ───── Petits outils ───── */
  function nombre(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function poulets(q) { return nombre(q / 4); }
  function pl(n, un, des) { return n + ' ' + (n > 1 ? des || un + 's' : un); }
  function peut(cap) { var c = (E.boot && E.boot.caps) || []; return c.indexOf('*') >= 0 || c.indexOf(cap) >= 0; }
  function peutUn(caps) { return !caps || caps.split(' ').some(peut); }
  function dateDe(jour) { return new Date(jour + 'T12:00:00Z'); }
  function jourPlus(jour, n) { var d = dateDe(jour); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function maj(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }
  function jourLong(jour) { return maj(dateDe(jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })); }
  function jourCourt(jour) { return maj(dateDe(jour).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '')); }
  function jourMot(jour) { var a = E.auj ? E.auj.day : ''; return jour === a ? 'Aujourd’hui' : jour === jourPlus(a, 1) ? 'Demain' : jourCourt(jour); }
  function quand(ts) { return ts ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts)).replace(':', 'h') : ''; }
  function leJour(ts) { return ts ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ts)) : ''; }
  function enHeure(m) { return m == null || m === '' ? '' : ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  function enMinutes(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; }
  function enEuros(c) { return c ? (c / 100).toFixed(2).replace('.', ',') : ''; }
  function enCentimes(t) { var n = parseFloat(String(t || '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) : null; }
  function entier(t) { var n = parseInt(t, 10); return isFinite(n) ? n : null; }
  function message(e) { return (e && e.message) || 'Une erreur est survenue. Réessayez.'; }
  function refus(texte) { return { message: texte }; }

  /* ───── Les petits mots en bas de l'écran ───── */
  function dire(texte, genre) {
    if (!texte) return;
    var p = document.createElement('p');
    p.className = 'toast' + (genre ? ' toast--' + genre : '');
    p.textContent = texte;
    var z = $('[data-toasts]');
    while (z.children.length >= 3) z.firstChild.remove();
    z.appendChild(p);
    setTimeout(function () { p.remove(); }, genre === 'erreur' ? 7000 : 4200);
  }

  /* ───── Parler au serveur ───── */
  function appel(methode, chemin, corps) {
    return Coq.api(methode, chemin, corps).catch(function (e) {
      if (e && e.status === 401 && chemin.indexOf('/auth/') !== 0 && E.boot) { E.boot = null; fermer(); entree(); }
      throw e;
    });
  }
  /** Un geste : le bouton attend la réponse, l'écran se remet à jour, l'erreur se dit. */
  function faire(bouton, geste, ok) {
    if (bouton && bouton.disabled) return Promise.resolve();
    if (bouton) { bouton.disabled = true; bouton.setAttribute('aria-busy', 'true'); }
    return geste().then(function (r) {
      var t = typeof ok === 'function' ? ok(r) : ok;
      if (t) dire(t);
      return recharger().then(function () { return r; });
    }).catch(function (e) { if (!(e && e.status === 401)) dire(message(e), 'erreur'); })
      .then(function (r) { if (bouton && bouton.isConnected) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); } return r; });
  }

  /* ───── La boîte : une seule, son contenu change ───── */
  var boite = $('[data-boite]'), bForm = $('[data-form]'), bSoumettre = null, bOuvreur = null;
  function erreurBoite(t) { var p = $('[data-boite-erreur]'); p.textContent = t || ''; p.hidden = !t; }
  function ouvrir(titre, corps, o) {
    o = o || {};
    if (!boite.open) bOuvreur = document.activeElement;
    $('[data-boite-titre]').textContent = titre;
    $('[data-boite-corps]').innerHTML = corps;
    erreurBoite('');
    $('[data-boite-actions]').innerHTML = '<button class="btn" type="button" data-a="fermer">' + P(o.fermer || 'Fermer') + '</button>' +
      (o.ok ? '<button class="btn btn--plein' + (o.danger ? ' btn--danger' : '') + '" type="submit">' + P(o.ok) + '</button>' : '');
    boite.classList.toggle('boite--large', !!o.large);
    bSoumettre = o.soumettre || null;
    if (!boite.open) boite.showModal();
    $('[data-boite-corps]').scrollTop = 0;
    $('[data-boite-titre]').focus();
    if (o.pret) o.pret(bForm);
  }
  function fermer() { if (boite.open) boite.close(); }
  boite.addEventListener('close', function () { bSoumettre = null; $('[data-boite-corps]').innerHTML = ''; if (bOuvreur && bOuvreur.isConnected) bOuvreur.focus(); bOuvreur = null; });
  boite.addEventListener('click', function (ev) { if (ev.target === boite) fermer(); });
  function lire(form) {
    var d = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') { if (el.hasAttribute('data-liste')) { (d[el.name] = d[el.name] || []); if (el.checked) d[el.name].push(el.value); } else d[el.name] = el.checked; }
      else if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; }
      else d[el.name] = el.value.trim();
    });
    return d;
  }
  function soumettre(form, geste, bouton) {
    if (bouton && bouton.disabled) return;
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var p;
    try { p = geste(lire(form), form); } catch (e) { p = Promise.reject(e); }
    if (!p || !p.then) return;
    if (bouton) { bouton.disabled = true; bouton.setAttribute('aria-busy', 'true'); }
    return p.then(function (r) { return { ok: true, r: r }; }, function (e) { return { ok: false, e: e }; }).then(function (x) {
      if (bouton && bouton.isConnected) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); }
      return x;
    });
  }
  bForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!bSoumettre) return;
    erreurBoite('');
    var p = soumettre(bForm, bSoumettre, $('button[type=submit]', bForm));
    if (p) p.then(function (x) {
      if (!x.ok) { if (!(x.e && x.e.status === 401)) erreurBoite(message(x.e)); return; }
      if (x.r !== false) fermer();
      recharger();
    });
  });

  /* ───── Des morceaux de formulaire ───── */
  function champ(label, nom, val, o) {
    o = o || {};
    return '<label class="champ' + (o.classe ? ' ' + o.classe : '') + '">' + P(label) + '<input name="' + nom + '" value="' + P(val == null ? '' : val) + '"' + (o.type ? ' type="' + o.type + '"' : '') +
      (o.req ? ' required' : '') + ' ' + (o.attrs || 'autocomplete="off"') + '>' + (o.aide ? '<small>' + P(o.aide) + '</small>' : '') + '</label>';
  }
  function zone(label, nom, val, o) { o = o || {}; return '<label class="champ">' + P(label) + '<textarea name="' + nom + '" rows="' + (o.rangs || 3) + '"' + (o.req ? ' required' : '') + ' maxlength="' + (o.max || 600) + '">' + P(val || '') + '</textarea>' + (o.aide ? '<small>' + P(o.aide) + '</small>' : '') + '</label>'; }
  function liste(label, nom, options, val, o) {
    o = o || {};
    return '<label class="champ">' + P(label) + '<select name="' + nom + '" ' + (o.attrs || '') + '>' + options.map(function (x) { return '<option value="' + P(x[0]) + '"' + (String(x[0]) === String(val) ? ' selected' : '') + (x[2] ? ' disabled' : '') + '>' + P(x[1]) + '</option>'; }).join('') + '</select>' + (o.aide ? '<small>' + P(o.aide) + '</small>' : '') + '</label>';
  }
  function bascule(label, nom, oui, attrs) { return '<label class="bascule"><input type="checkbox" name="' + nom + '"' + (oui ? ' checked' : '') + ' ' + (attrs || '') + '><i aria-hidden="true"></i><span>' + P(label) + '</span></label>'; }
  function etat(code, texte) { return '<span class="etat etat--' + code + '">' + P(texte) + '</span>'; }
  function puce(texte, genre) { return '<span class="puce' + (genre ? ' puce--' + genre : '') + '">' + P(texte) + '</span>'; }
  function vide(texte) { return '<li class="vide">' + P(texte) + '</li>'; }

  /* ═════ L'entrée ═════ */
  var eCorps = $('[data-e-corps]'), codeTape = '', codePour = null;
  function entree() {
    document.body.classList.add('est-ferme');
    $('[data-toasts]').innerHTML = '';
    arreterVeille();
    return Coq.api('GET', '/auth/who').then(function (q) {
      E.qui = q;
      $('[data-e-boutique]').textContent = q.shop || 'Coq en Stock';
      if (q.signedIn) return ouvrirComptoir();
      dEntree(q.setup ? 'installation' : q.device && q.people.length ? 'personnes' : 'email');
    }).catch(function (e) { eCorps.innerHTML = '<p class="entree__erreur" role="alert">' + P(message(e)) + '</p><button class="btn btn--clair" type="button" data-a="entree-reessayer">Réessayer</button>'; });
  }
  function dEntree(mode, erreur) {
    var q = E.qui || {}, h = '', demo = q.demo;
    if (mode === 'installation') {
      h = '<form data-f="installer" novalidate><h1>Installation</h1><p class="entree__aide">Le premier compte est celui d’un gérant. La clé d’installation vous a été remise avec le site.</p>' +
        champ('Clé d’installation', 'key', '', { req: true, type: 'password', attrs: 'autocomplete="off"' }) + champ('Votre prénom', 'name', '', { req: true, attrs: 'autocomplete="given-name"' }) +
        champ('E-mail', 'email', '', { req: true, type: 'email', attrs: 'autocomplete="username" inputmode="email"' }) + champ('Mot de passe', 'password', '', { req: true, type: 'password', attrs: 'autocomplete="new-password" minlength="10"', aide: 'Au moins 10 caractères.' }) +
        '<p class="entree__erreur" role="alert" data-e-erreur hidden></p><button class="btn btn--clair" type="submit">Ouvrir la boutique</button></form>';
    } else if (mode === 'personnes') {
      h = '<h1>Qui êtes-vous ?</h1><p class="entree__aide">' + P(q.device.label) + '</p><ul class="entree__noms">' + q.people.map(function (p) { return '<li><button type="button" data-a="entree-personne" data-id="' + P(p.id) + '" data-nom="' + P(p.name) + '">' + P(p.name) + '</button></li>'; }).join('') + '</ul>' +
        '<p><button class="entree__lien" type="button" data-a="entree-email">Se connecter avec un e-mail</button></p>';
    } else if (mode === 'code') {
      h = '<form data-f="entrer-code" novalidate><h1>' + P(codePour.nom) + '</h1><p class="entree__aide" id="aide-code">Votre code, 4 à 6 chiffres.</p>' +
        '<p class="code__points" data-code-points aria-hidden="true"></p><input class="sr" name="pin" inputmode="numeric" autocomplete="off" aria-describedby="aide-code" aria-label="Code" maxlength="6" data-code-champ>' +
        '<div class="code__touches">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button type="button" data-a="code-touche" data-n="' + n + '">' + n + '</button>'; }).join('') +
        '<button type="button" data-a="code-effacer" aria-label="Effacer le dernier chiffre">Effacer</button><button type="button" data-a="code-touche" data-n="0">0</button><button type="submit" class="code__ok">Entrer</button></div>' +
        '<p class="entree__erreur" role="alert" data-e-erreur hidden></p><p><button class="entree__lien" type="button" data-a="entree-personnes">Ce n’est pas moi</button></p></form>';
    } else {
      h = '<form data-f="entrer" novalidate><h1>Connexion</h1>' + champ('E-mail', 'email', '', { req: true, type: 'email', attrs: 'autocomplete="username" inputmode="email"' }) +
        champ('Mot de passe', 'password', '', { req: true, type: 'password', attrs: 'autocomplete="current-password"' }) +
        '<p class="entree__erreur" role="alert" data-e-erreur hidden></p><button class="btn btn--clair" type="submit">Entrer</button></form>' +
        (q.device && q.people && q.people.length ? '<p><button class="entree__lien" type="button" data-a="entree-personnes">Entrer avec un code</button></p>' : '');
    }
    if (demo && mode !== 'installation') {
      h += '<div class="entree__demo"><p><b>Démonstration.</b> Une boutique fictive, avec des commandes inventées. Aucun message n’est envoyé, rien n’est encaissé.</p>' +
        '<button class="btn btn--clair" type="button" data-a="entree-demo">Entrer comme Alex, gérant</button>' +
        (q.device && demo.pin ? '<p class="entree__indice">Sur ce poste, le code de ' + P(demo.pinName) + ' est ' + P(demo.pin) + '.</p>' : '') + '</div>';
    }
    eCorps.innerHTML = h;
    if (erreur) erreurEntree(erreur);
    if (mode === 'code') { codeTape = ''; dCode(); }
    var t = $('h1', eCorps); if (t) { t.tabIndex = -1; t.focus(); }
  }
  function erreurEntree(t) { var p = $('[data-e-erreur]', eCorps); if (p) { p.textContent = t || ''; p.hidden = !t; } else if (t) dire(t, 'erreur'); }
  function dCode() {
    var p = $('[data-code-points]'); if (!p) return;
    var h = ''; for (var i = 0; i < Math.max(4, codeTape.length); i++) h += '<i' + (i < codeTape.length ? ' class="est-la"' : '') + '></i>';
    p.innerHTML = h; $('[data-code-champ]').value = codeTape;
  }
  function entrer(geste, bouton) {
    if (bouton) bouton.disabled = true;
    return geste().then(ouvrirComptoir).catch(function (e) { erreurEntree(message(e)); codeTape = ''; dCode(); }).then(function () { if (bouton && bouton.isConnected) bouton.disabled = false; });
  }
  function ouvrirComptoir() {
    return Coq.api('GET', '/v1/bootstrap').then(function (b) {
      E.boot = b; E.connues = null; E.jour = null;
      document.body.classList.remove('est-ferme');
      eCorps.innerHTML = '';
      $('[data-demo]').hidden = !Coq.demo();
      dMoi(); droits(); aller(); veiller();
    });
  }
  function dMoi() {
    var m = E.boot.me;
    $('[data-moi-nom]').textContent = m.name; $('[data-moi-role]').textContent = m.roleLabel;
    $('[data-moi-initiales]').textContent = m.name.slice(0, 2).toUpperCase();
  }
  /** Ce que le compte n'ouvre pas ne s'affiche pas (le serveur le refuse de toute façon). */
  function droits() { $$('[data-cap]').forEach(function (el) { el.hidden = !peutUn(el.getAttribute('data-cap')); }); }

  /* ═════ Les onglets ═════ */
  var CAPS_VUE = { receptions: 'inquiries.read', clients: 'clients.read', chiffres: 'figures.read', messages: 'messages.read', reglages: 'settings.write hours.write team.write' };
  function aller() {
    if (!E.boot) return;
    var v = (location.hash || '#accueil').slice(1).replace(/[^a-z]/g, '');
    if (!$('[data-vue="' + v + '"]') || !peutUn(CAPS_VUE[v])) v = 'accueil';
    var change = v !== E.vue;
    E.vue = v;
    $$('[data-vue]').forEach(function (s) { s.hidden = s.getAttribute('data-vue') !== v; });
    $$('.cote [data-onglet]').forEach(function (a) { if (a.getAttribute('data-onglet') === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $$('.bas [data-onglet]').forEach(function (a) { var o = a.getAttribute('data-onglet'); if (o === v || (o === 'plus' && GROUPE_PLUS[v])) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (change) { window.scrollTo(0, 0); E.nouvelles = {}; E.trouvees = null; }
    if (E.auj) dessiner(v, true);
    recharger();
  }
  window.addEventListener('hashchange', aller);

  /* ═════ Charger ═════ */
  function chargerTableaux() {
    return appel('GET', '/v1/board').then(function (b) {
      E.auj = b; E.v = b.v; E.chargeA = Date.now();
      if (!E.jour || E.jour <= b.day) { E.jour = null; E.tableau = b; return; }
      return appel('GET', '/v1/board?day=' + E.jour).then(function (t) { E.tableau = t; });
    }).then(function () {
      // une commande du site arrivée depuis le dernier passage : on le dit, où que l'on soit dans le Comptoir
      var ici = {}, neuves = [];
      E.auj.orders.concat(E.tableau === E.auj ? [] : E.tableau.orders).forEach(function (o) { if (o.source === 'site') { ici[o.id] = 1; if (E.connues && !E.connues[o.id] && o.isNew) neuves.push(o); } });
      if (E.connues) { Object.keys(E.connues).forEach(function (k) { ici[k] = 1; }); }
      E.connues = ici;
      neuves.slice(0, 2).forEach(function (o) { dire('Nouvelle commande du site : ' + o.name + ', ' + jourMot(o.day).toLowerCase() + ' ' + hm(o.slot)); });
    });
  }
  function chargerVue(v) {
    var p = [chargerTableaux()];
    if (v === 'receptions') p.push(appel('GET', '/v1/inquiries').then(function (r) { E.demandes = r.inquiries; }));
    if (v === 'clients') p.push(appel('GET', '/v1/clients?q=' + encodeURIComponent(E.qClients)).then(function (r) { E.clients = r.clients; }));
    if (v === 'messages') p.push(appel('GET', '/v1/messages').then(function (r) { E.messages = r; }));
    if (v === 'carte' && peut('catalog.write')) p.push(appel('GET', '/v1/items').then(function (r) { E.articles = r.items; }));
    if (v === 'reglages' || v === 'plus') p.push(appel('GET', '/v1/bootstrap').then(function (b) { E.boot = b; }));
    return Promise.all(p).then(function () {
      if (v !== 'chiffres') return;
      var a = E.auj.day;
      return appel('GET', '/v1/report?from=' + jourPlus(a, 1 - E.periode) + '&to=' + a).then(function (r) { E.rapport = r; });
    });
  }
  var enCours = null;
  function recharger() {
    if (!E.boot) return Promise.resolve();
    var v = E.vue;
    var p = chargerVue(v).then(function () { if (E.vue === v) dessiner(v); pastilles(); }, function (e) { if (!(e && e.status === 401)) dire(message(e), 'erreur'); });
    enCours = p;
    return p;
  }
  /** Une vue où quelqu'un est en train d'écrire ne se redessine pas sous ses doigts. */
  function occupee(v) {
    var s = $('[data-vue="' + v + '"]'), a = document.activeElement;
    if (s.hasAttribute('data-sale')) return true;
    return !!(a && s.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'search' && a.type !== 'checkbox');
  }
  function dessiner(v, force) {
    if (!E.auj || !DESSINS[v]) return;
    if (!force && occupee(v)) return;
    DESSINS[v]();
    droits();
  }
  function pastilles() {
    var t = E.auj ? E.auj.tasks : [], n = { commandes: {}, receptions: {}, broche: 0, carte: 0, messages: 0, reglages: 0 };
    t.forEach(function (x) {
      if (x.level === 'info') return;
      if (x.go === 'commandes' || x.go === 'receptions') (x.ids || [x.key]).forEach(function (id) { n[x.go][id] = 1; });
      else if (n[x.go] != null) n[x.go] += 1;
    });
    n.commandes = Object.keys(n.commandes).length; n.receptions = Object.keys(n.receptions).length;
    n.plus = (peut('inquiries.read') ? n.receptions : 0) + (peut('messages.read') ? n.messages : 0);
    $$('[data-nb]').forEach(function (b) { var k = b.getAttribute('data-nb'), x = n[k] || 0; b.hidden = !x; b.textContent = k === 'carte' || k === 'reglages' ? '' : x; b.setAttribute('aria-label', x ? x + ' à traiter' : ''); });
  }

  /* ───── La veille : toutes les 5 secondes, le Comptoir demande s'il y a du nouveau ───── */
  var veille = null;
  function veiller() {
    arreterVeille();
    veille = setInterval(function () {
      if (document.hidden || !E.boot) return;
      if (Date.now() - E.chargeA > 60000) return void recharger();
      Coq.api('GET', '/v1/pulse').then(function (r) { if (r.v !== E.v) recharger(); }, function (e) { if (e && e.status === 401 && E.boot) { E.boot = null; fermer(); entree(); } });
    }, 5000);
  }
  function arreterVeille() { if (veille) clearInterval(veille); veille = null; }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && E.boot) recharger(); });

  var DESSINS = {}, A = {}, F = {};

  /* ═════ Accueil ═════ */
  function trouver(id) { var l = (E.tableau ? E.tableau.orders : []).concat(E.auj ? E.auj.orders : []); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function bouton(a, texte, id, classe, plus) { return '<button class="btn ' + (classe || '') + '" type="button" data-a="' + a + '"' + (id ? ' data-id="' + P(id) + '"' : '') + ' ' + (plus || '') + '>' + P(texte) + '</button>'; }
  /** Le geste qui vient, selon l'état de la commande. */
  function gestes(o, sansDetail) {
    var h = '', w = peut('orders.write'), c = peut('orders.cancel');
    if (o.status === 'pending') h += c ? bouton('accepter', 'Accepter', o.id, 'btn--plein btn--petit') + bouton('refuser', 'Refuser', o.id, 'btn--petit') : '';
    else if (o.status === 'todo') h += w ? bouton('prete', 'Prête', o.id, 'btn--plein btn--petit') : '';
    else if (o.status === 'ready') h += w ? bouton('remise', 'Remise', o.id, 'btn--plein btn--petit') : '';
    else h += w ? bouton('defaire', 'Annuler ce geste', o.id, 'btn--petit') : '';
    if (!sansDetail) h += bouton('detail', 'Détail', o.id, 'btn--petit', 'aria-label="Détail de la commande de ' + P(o.name) + '"');
    return h;
  }
  function pucesDe(o) {
    var h = '', c = o.client;
    if ((o.isNew || E.nouvelles[o.id]) && o.source === 'site' && o.status !== 'cancelled') h += puce('Nouveau', 'soleil');
    if (o.late) h += puce('En retard', 'alerte');
    if (o.short) h += puce('Manque de poulets', 'alerte');
    if (o.delay && (o.status === 'todo' || o.status === 'pending')) h += puce('Retard annoncé, ' + o.delay + ' min');
    if (o.moved) h += puce('Déplacée');
    if (c) {
      if (c.blocked) h += puce('Client bloqué', 'alerte');
      if (c.noShows) h += puce(pl(c.noShows, 'absence'), 'alerte');
      if (c.orders > 1) h += puce(c.orders + ' commandes');
    }
    return h;
  }
  function notesDe(o) {
    var h = '';
    if (o.note) h += '<small class="note">Client : ' + P(o.note) + '</small>';
    if (o.staffNote) h += '<small class="note">Équipe : ' + P(o.staffNote) + '</small>';
    if (o.client && o.client.note) h += '<small class="note">Fiche : ' + P(o.client.note) + '</small>';
    if (o.status === 'cancelled' && o.why) h += '<small class="note">Motif : ' + P(o.why) + '</small>';
    return h;
  }
  DESSINS.accueil = function () {
    var b = E.auj, f = b.figures, o = b.orders;
    $('[data-date]').textContent = b.label;
    $('[data-point]').classList.toggle('est-ouvert', !!b.shop.open);
    $('[data-etat]').textContent = b.shop.long + ' · ' + hm(b.now.min) + (b.pause ? ' · commandes en ligne en pause jusqu’à ' + b.pause.until : '');
    var nb = function (s) { return o.filter(function (x) { return s.indexOf(x.status) >= 0; }).length; };
    var t = f ? [['encaissé', euro(f.revenue)], ['encore à venir', euro(f.expected)], ['poulets libres', poulets(b.broche.free)]]
      : [['à préparer', nb(['todo', 'pending'])], ['prêtes', nb(['ready'])], ['poulets libres', poulets(b.broche.free)]];
    $('[data-a-tuiles]').innerHTML = t.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + P(x[1]) + '</dd></div>'; }).join('');
    $('[data-a="pause-ouvrir"]').textContent = b.pause ? 'En pause jusqu’à ' + b.pause.until : 'Pause des commandes en ligne';

    $('[data-taches]').innerHTML = b.tasks.length ? b.tasks.map(function (x) {
      var g = '';
      if (x.act && x.act.do === 'batch.start' && peut('broche.write')) g += bouton('fournee-lancee', 'Lancée', x.act.id, 'btn--plein btn--petit');
      if (x.act && x.act.do === 'orders.pause' && peut('orders.pause')) g += bouton('pause-fin', 'Reprendre', '', 'btn--plein btn--petit');
      return '<li class="tache tache--' + P(x.level) + '"><a href="#' + P(x.go) + '" data-a="tache" data-go="' + P(x.go) + '" data-jour="' + P(x.day || '') + '" data-cle="' + P(x.key) + '"><b>' + P(x.title) + '</b><small>' + P(x.detail) + '</small></a>' +
        '<span class="tache__gestes">' + g + '<button class="tache__masquer" type="button" data-a="tache-masquer" data-cle="' + P(x.key) + '" aria-label="Masquer pour aujourd’hui : ' + P(x.title) + '">Masquer</button></span></li>';
    }).join('') : '<li class="ok">Rien à traiter pour l’instant.</li>';

    var ouvertes = o.filter(function (x) { return x.status === 'pending' || x.status === 'todo' || x.status === 'ready'; }), p = ouvertes[0];
    $('[data-prochain]').innerHTML = p ? '<div class="prochain"><span class="prochain__heure">' + hm(p.slot) + '</span><div><b>' + P(p.name) + '</b><span>' + P(p.what) + ' · ' + euro(p.total) + '</span><span class="prochain__puces">' + etat(p.status, ETATS[p.status]) + pucesDe(p) + '</span></div><span class="prochain__gestes">' + gestes(p) + '</span></div>'
      : '<p class="vide">' + (o.length ? 'Plus de retrait à venir aujourd’hui.' : 'Aucune commande pour aujourd’hui.') + '</p>';
    $('[data-suivants]').innerHTML = ouvertes.slice(1, 7).map(function (x) {
      return '<li><time>' + hm(x.slot) + '</time><div><b>' + P(x.name) + '</b><small>' + P(x.what) + '</small></div><span class="fin">' + etat(x.status, ETATS[x.status]) + gestes(x, true) + '</span></li>';
    }).join('') || vide('Rien d’autre pour l’instant.');

    var br = b.broche, vivantes = br.batches.filter(function (x) { return x.st === 'turning' || x.st === 'planned'; }).slice(0, 2);
    $('[data-broche-mini]').innerHTML = '<p class="resume"><b>' + poulets(br.free) + '</b> ' + (br.free > 4 ? 'poulets libres' : 'poulet libre') + ' · ' + poulets(br.reservedAll) + ' réservés' + (br.turning ? ' · ' + poulets(br.turning) + ' à la broche, sortie ' + hm(br.nextOut) : '') + '</p>' +
      '<ul class="fournees fournees--mini">' + vivantes.map(function (x) { return fournee(x, true); }).join('') + '</ul><p class="apres"><a class="lien" href="#broche">La broche</a></p>';
  };
  A.tache = function (el) { var j = el.getAttribute('data-jour'), go = el.getAttribute('data-go'); if (j && (go === 'commandes' || go === 'broche')) E.jour = j; if (go === 'reglages') E.pliVoulu = el.getAttribute('data-cle').indexOf('holiday:') === 0 ? 'fermetures' : 'commandes'; location.hash = '#' + go; if (E.vue === go) aller(); };
  A['tache-masquer'] = function (el) { faire(el, function () { return appel('POST', '/v1/tasks/dismiss', { key: el.getAttribute('data-cle') }); }); };
  A['pause-fin'] = function (el) { faire(el, function () { return appel('POST', '/v1/pause', { minutes: 0 }); }, 'Les commandes en ligne ont repris.'); };
  A['pause-ouvrir'] = function () {
    var p = E.auj.pause;
    if (p) return ouvrir('Commandes en ligne en pause', '<p>Le site ne prend plus de commande pour aujourd’hui jusqu’à <b>' + P(p.until) + '</b>' + (p.why ? ' (' + P(p.why) + ')' : '') + '. Elles reprennent toutes seules.</p><p class="boite__aide">Le téléphone et le comptoir ne sont pas concernés.</p>',
      { ok: 'Reprendre maintenant', soumettre: function () { return appel('POST', '/v1/pause', { minutes: 0 }).then(function () { dire('Les commandes en ligne ont repris.'); }); } });
    ouvrir('Pause des commandes en ligne', '<p>Coup de feu ? Le site arrête de prendre des commandes pour aujourd’hui, puis reprend tout seul. Les commandes déjà prises ne bougent pas.</p>' +
      '<fieldset class="segment"><legend>Pendant combien de temps</legend><label><input type="radio" name="minutes" value="30" checked><span>30 min</span></label><label><input type="radio" name="minutes" value="60"><span>1 heure</span></label><label><input type="radio" name="minutes" value="1440"><span>Jusqu’à la fermeture</span></label></fieldset>' +
      champ('Raison, pour l’équipe (facultatif)', 'why', '', { attrs: 'maxlength="80" autocomplete="off"' }),
      { ok: 'Mettre en pause', soumettre: function (d) { return appel('POST', '/v1/pause', { minutes: +d.minutes, why: d.why || undefined }).then(function (r) { dire(r.text || 'Commandes en ligne en pause.'); }); } });
  };
  A['retard-ouvrir'] = function () {
    ouvrir('On a du retard', '<p>Les clients des prochaines commandes reçoivent un message : leur commande sera prête un peu plus tard. Rien d’autre ne change.</p>' +
      '<div class="grille2">' + liste('Retard', 'minutes', [[10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min'], [45, '45 min']], 15) + liste('Pour les retraits des', 'within', [[30, '30 prochaines minutes'], [60, '60 prochaines minutes'], [120, '2 prochaines heures']], 60) + '</div>',
      { ok: 'Prévenir les clients', soumettre: function (d) { return appel('POST', '/v1/orders/delay', { minutes: +d.minutes, within: +d.within }).then(function (r) { dire(r.told ? pl(r.told, 'client prévenu', 'clients prévenus') + '.' : 'Aucune commande concernée dans ce délai.'); }); } });
  };

  /* ═════ Le choix du jour (commandes, broche, carte) ═════ */
  function dJours() {
    var a = E.auj.day, choisi = E.jour || a, jours = [], compte = {};
    for (var i = 0; i < 7; i++) jours.push(jourPlus(a, i));
    E.auj.upcoming.forEach(function (u) { compte[u.day] = u.n; if (jours.indexOf(u.day) < 0) jours.push(u.day); });
    if (jours.indexOf(choisi) < 0) jours.push(choisi);
    jours.sort();
    var h = jours.map(function (j) { return '<button type="button" data-a="jour" data-jour="' + j + '" aria-pressed="' + (j === choisi) + '">' + P(jourMot(j)) + (compte[j] ? '<b>' + compte[j] + '</b>' : '') + '</button>'; }).join('');
    $$('[data-jours]').forEach(function (d) { d.innerHTML = h; });
  }
  A.jour = function (el) {
    var j = el.getAttribute('data-jour');
    E.jour = j === E.auj.day ? null : j; E.nouvelles = {};
    $('[data-vue="carte"]').removeAttribute('data-sale');
    $$('[data-jours] button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-jour') === j)); });
    recharger().then(function () { dessiner(E.vue, true); });
  };

  /* ═════ Commandes ═════ */
  var FILTRES = [['toutes', 'Toutes', null], ['pending', 'À confirmer', ['pending']], ['todo', 'À préparer', ['todo']], ['ready', 'Prêtes', ['ready']], ['done', 'Remises', ['done']], ['fin', 'Annulées, absents', ['cancelled', 'noshow']]];
  DESSINS.commandes = function () {
    var b = E.tableau, o = b.orders;
    dJours();
    $('[data-c-sous]').textContent = b.label + ' · ' + (b.hours.ranges.length ? b.hours.ranges.map(function (r) { return hm(r[0]) + ' à ' + hm(r[1]); }).join(', ') : 'fermé' + (b.hours.label ? ' (' + b.hours.label + ')' : ''));
    var f = FILTRES.filter(function (x) { return x[0] === E.filtre; })[0] || FILTRES[0];
    $('[data-filtres]').innerHTML = FILTRES.map(function (x) {
      var n = x[2] ? o.filter(function (c) { return x[2].indexOf(c.status) >= 0; }).length : o.length;
      return x[2] && !n && x[0] !== E.filtre ? '' : '<button type="button" data-a="filtre" data-filtre="' + x[0] + '" aria-pressed="' + (x[0] === f[0]) + '">' + x[1] + ' <span>' + n + '</span></button>';
    }).join('');
    var vues = o.filter(function (c) { return !f[2] || f[2].indexOf(c.status) >= 0; });
    $('[data-commandes]').innerHTML = vues.map(function (c) {
      return '<li class="cmd cmd--' + c.status + '" data-id="' + P(c.id) + '"><time>' + hm(c.slot) + '</time>' +
        '<div class="cmd__qui"><b>' + P(c.name) + '</b>' + etat(c.status, ETATS[c.status]) + '<small>' + (c.tel ? '<a href="tel:' + P(c.tel) + '">' + P(c.phone) + '</a> · ' : '') + P(SOURCES[c.source] || c.source) + ' · <span class="sans-coupe">' + P(c.code) + '</span></small></div>' +
        '<div class="cmd__quoi">' + P(c.what) + notesDe(c) + '<span class="puces">' + pucesDe(c) + '</span></div>' +
        '<div class="prix">' + euro(c.total) + (c.pay ? '<small>' + P(PAIEMENTS[c.pay] || c.pay) + '</small>' : '') + '</div><div class="fin">' + gestes(c) + '</div></li>';
    }).join('') || vide(o.length ? 'Aucune commande dans ce filtre.' : 'Aucune commande ce jour-là.');
    dTrouvees();
    // ce qui vient d'être montré n'est plus « nouveau » pour la maison ; l'étiquette reste le temps de la visite
    var neuves = o.filter(function (c) { return c.isNew; }).map(function (c) { E.nouvelles[c.id] = 1; return c.id; });
    if (neuves.length && peut('orders.write') && !document.hidden) appel('POST', '/v1/orders/seen', { ids: neuves }).then(function () { return chargerTableaux(); }).then(pastilles, function () {});
  };
  A.filtre = function (el) { E.filtre = el.getAttribute('data-filtre'); DESSINS.commandes(); };
  function dTrouvees() {
    var z = $('[data-trouvees]'), t = E.trouvees;
    z.hidden = !t;
    if (!t) return;
    z.innerHTML = '<h2 class="label">' + (t.length ? pl(t.length, 'commande trouvée', 'commandes trouvées') : 'Aucune commande trouvée') + ' <button class="entree__lien lien--encre" type="button" data-a="recherche-fin">Effacer la recherche</button></h2><ul class="liste">' +
      t.map(function (c) { return '<li><time>' + hm(c.slot) + '</time><div><b>' + P(c.name || 'Sans nom') + '</b><small>' + P(jourLong(c.day)) + ' · ' + P(c.code) + ' · ' + euro(c.total) + '</small></div><span class="fin">' + etat(c.status, ETATS[c.status]) + bouton('voir', 'Voir', c.id, 'btn--petit', 'data-jour="' + c.day + '"') + '</span></li>'; }).join('') + '</ul>';
  }
  F.chercher = function (form) {
    var q = form.q.value.trim();
    if (q.length < 2) { E.trouvees = null; return dTrouvees(); }
    appel('GET', '/v1/orders/search?q=' + encodeURIComponent(q)).then(function (r) { E.trouvees = r.orders; dTrouvees(); }, function (e) { dire(message(e), 'erreur'); });
  };
  A['recherche-fin'] = function () { E.trouvees = null; $('#q-commandes').value = ''; dTrouvees(); };
  A.voir = function (el) {
    var id = el.getAttribute('data-id'), j = el.getAttribute('data-jour');
    E.jour = j === E.auj.day ? null : j; E.filtre = 'toutes';
    if (E.vue !== 'commandes') location.hash = '#commandes';
    recharger().then(function () { dessiner('commandes', true); if (trouver(id)) A.detail(null, id); });
  };

  /* ───── Les gestes sur une commande ───── */
  function surCommande(el, chemin, corps, ok) {
    var id = el.getAttribute('data-id');
    return faire(el, function () { return appel('POST', '/v1/orders/' + id + '/' + chemin, corps || {}); }, ok).then(function (r) { if (r) fermer(); return r; });
  }
  A.accepter = function (el) { surCommande(el, 'accept', null, 'Commande acceptée. Le client est prévenu.'); };
  A.prete = function (el) { surCommande(el, 'ready', null, 'Prête.'); };
  A.defaire = function (el) { surCommande(el, 'revert', null, 'Geste annulé.'); };
  A['pas-venu'] = function (el) { surCommande(el, 'noshow', null, 'Noté : pas venu. Les poulets sont remis en vente.'); };
  A.remise = function (el) {
    var o = trouver(el.getAttribute('data-id')); if (!o) return;
    ouvrir('Remise à ' + o.name, '<p class="boite__total"><span class="label">' + P(o.what) + '</span><b>' + euro(o.total) + '</b></p><p class="boite__aide">Comment le client a-t-il réglé ? Le Comptoir le note pour vos chiffres ; l’encaissement se fait à votre caisse.</p>' +
      '<div class="choix">' + E.boot.payments.map(function (p) { return bouton('payer', PAIEMENTS[p] || p, o.id, '', 'data-pay="' + P(p) + '"'); }).join('') + bouton('payer', 'Sans préciser', o.id, 'btn--discret', 'data-pay=""') + '</div>');
  };
  A.payer = function (el) { var p = el.getAttribute('data-pay'); surCommande(el, 'done', p ? { pay: p } : {}, 'Remise.'); };
  function annulation(el, refuser) {
    var o = trouver(el.getAttribute('data-id')); if (!o) return;
    ouvrir(refuser ? 'Refuser la commande de ' + o.name : 'Annuler la commande de ' + o.name, '<p>' + P(o.what) + ', ' + P(jourMot(o.day).toLowerCase()) + ' à ' + hm(o.slot) + '.</p>' +
      champ('Motif (le client le lit)', 'why', '', { attrs: 'maxlength="140" list="motifs" autocomplete="off"' }) + '<datalist id="motifs"><option value="Nous n’avons plus assez de poulets à cette heure-là"><option value="Fermeture exceptionnelle"><option value="À la demande du client"></datalist>' +
      (o.tel ? bascule('Prévenir le client par SMS', 'tell', true) : '<p class="boite__aide">Pas de numéro : pensez à prévenir le client.</p>'),
      { ok: refuser ? 'Refuser la commande' : 'Annuler la commande', danger: true, fermer: 'Retour', soumettre: function (d) { return appel('POST', '/v1/orders/' + o.id + '/cancel', { why: d.why || undefined, tell: d.tell !== false }).then(function () { dire(refuser ? 'Commande refusée.' : 'Commande annulée.'); }); } });
  }
  A.annuler = function (el) { annulation(el, false); };
  A.refuser = function (el) { annulation(el, true); };
  A.detail = function (el, id) {
    var o = trouver(id || el.getAttribute('data-id')); if (!o) return;
    var w = peut('orders.write'), c = peut('orders.cancel'), g = '', k = o.client, ouverte = o.status === 'pending' || o.status === 'todo' || o.status === 'ready';
    if (o.status === 'pending' && c) g += bouton('accepter', 'Accepter', o.id, 'btn--plein') + bouton('refuser', 'Refuser', o.id);
    if (o.status === 'todo' && w) g += bouton('prete', 'Prête', o.id, 'btn--plein');
    if ((o.status === 'todo' || o.status === 'ready') && w) g += bouton('remise', 'Remise', o.id, o.status === 'ready' ? 'btn--plein' : '');
    if (ouverte && w) g += bouton('modifier', 'Modifier', o.id);
    if ((o.status === 'todo' || o.status === 'ready') && c && (o.late || (o.day === E.auj.day && o.slot <= E.auj.now.min))) g += bouton('pas-venu', 'Pas venu', o.id);
    if ((o.status === 'todo' || o.status === 'ready') && c) g += bouton('annuler', 'Annuler', o.id);
    if (!ouverte && w) g += bouton('defaire', o.status === 'cancelled' ? 'Rétablir la commande' : o.status === 'noshow' ? 'Finalement venu' : 'Pas encore remise', o.id);
    else if (o.status === 'ready' && w) g += bouton('defaire', 'Pas encore prête', o.id);
    var suite = 'Prise le ' + quand(o.at) + (o.readyAt ? ' · prête le ' + quand(o.readyAt) : '') + (o.doneAt ? ' · remise le ' + quand(o.doneAt) + (o.pay ? ' (' + (PAIEMENTS[o.pay] || o.pay).toLowerCase() + ')' : '') : '');
    ouvrir(o.name, '<p class="fiche__tete">' + etat(o.status, ETATS[o.status]) + '<b>' + P(jourMot(o.day)) + ' à ' + hm(o.slot) + '</b><span>' + P(o.code) + ' · ' + P(SOURCES[o.source] || o.source) + '</span></p>' +
      (o.tel ? '<p><a class="lien" href="tel:' + P(o.tel) + '">' + P(o.phone) + '</a></p>' : '') +
      '<ul class="fiche__lignes">' + o.lines.map(function (l) { return '<li><span>' + l.q + ' × ' + P(l.n) + '</span><span>' + euro(l.q * l.p) + '</span></li>'; }).join('') + (o.cut === 'decoupe' ? '<li><span>Poulet entier découpé</span><span></span></li>' : '') + '</ul>' +
      '<p class="boite__total"><span class="label">Total</span><b>' + euro(o.total) + '</b></p>' +
      '<p class="puces">' + pucesDe(o) + '</p><p class="fiche__notes">' + notesDe(o) + (o.status === 'cancelled' && o.cancelledBy ? '<small class="note">Annulée par ' + (o.cancelledBy === 'client' ? 'le client' : o.cancelledBy === 'system' ? 'le Comptoir (sans réponse à temps)' : 'la maison') + '</small>' : '') + '</p>' +
      '<p class="boite__aide">' + P(suite) + '</p>' +
      (k && peut('clients.read') ? '<p><button class="entree__lien lien--encre" type="button" data-a="client" data-id="' + P(k.id) + '">Voir la fiche du client</button></p>' : '') +
      '<div class="choix">' + g + '</div>');
  };

  /* ───── Prendre ou modifier une commande ───── */
  var C = null, cTimer = null;
  function formulaireCommande(o) {
    var articles = E.auj.carte.items.filter(function (i) { return i.orderable; }).map(function (i) { return { k: i.id, n: i.name, p: i.price, on: i.on }; });
    C = { id: o ? o.id : null, lignes: {}, jour: o ? o.day : (E.jour || E.auj.day), creneau: o ? o.slot : null, jours: [], forcer: false };
    if (o) o.lines.forEach(function (l) { C.lignes[l.k] = l.q; if (!articles.some(function (a) { return a.k === l.k; })) articles.push({ k: l.k, n: l.n, p: l.p, on: true }); });
    var h = '';
    if (!o) h += '<fieldset class="segment"><legend>Commande prise</legend><label><input type="radio" name="source" value="tel" checked><span>Au téléphone</span></label><label><input type="radio" name="source" value="comptoir"><span>Au comptoir</span></label></fieldset>';
    h += '<div class="boite__lignes">' + articles.map(function (a) {
      return '<p><span>' + P(a.n) + '<small>' + euro(a.p) + (a.on ? '' : ' · épuisé aujourd’hui') + '</small></span><span class="qte"><button type="button" data-a="c-qte" data-k="' + P(a.k) + '" data-d="-1" aria-label="Retirer un ' + P(a.n) + '">−</button><b data-c-q="' + P(a.k) + '" aria-live="polite">' + (C.lignes[a.k] || 0) + '</b><button type="button" data-a="c-qte" data-k="' + P(a.k) + '" data-d="1" aria-label="Ajouter un ' + P(a.n) + '">+</button></span></p>';
    }).join('') + '</div>';
    h += '<fieldset class="segment" data-c-coupe hidden><legend>Le poulet entier</legend><label><input type="radio" name="cut" value="entier"' + (!o || o.cut !== 'decoupe' ? ' checked' : '') + '><span>Entier</span></label><label><input type="radio" name="cut" value="decoupe"' + (o && o.cut === 'decoupe' ? ' checked' : '') + '><span>Découpé</span></label></fieldset>';
    h += '<div class="grille2"><label class="champ">Jour<select name="day" data-ch="c-jour"></select></label><label class="champ">Heure du retrait<select name="slot" data-ch="c-creneau"></select></label></div><p class="boite__aide" data-c-aide role="status"></p>';
    if (!o) h += '<div class="grille2">' + champ('Prénom', 'name', '', { req: true, attrs: 'maxlength="60" autocomplete="off"' }) + champ('Téléphone', 'phone', '', { type: 'tel', attrs: 'maxlength="30" autocomplete="off" inputmode="tel"' }) + '</div>';
    h += zone(o ? 'Note du client' : 'Note (cuisson, allergie, « sonnez en arrivant »…)', 'note', o ? o.note : '', { rangs: 2, max: 300 });
    if (o) h += zone('Note de l’équipe (le client ne la voit pas)', 'staffNote', o.staffNote, { rangs: 2, max: 300 });
    h += bascule(o ? 'Prévenir le client par SMS si le jour ou l’heure change' : 'Envoyer la confirmation par SMS', 'tell', true);
    h += '<p class="boite__total"><span class="label">Total</span><b data-c-total>0,00 €</b></p><p data-c-forcer hidden><button class="btn" type="button" data-a="c-forcer">Prendre quand même cette commande</button></p>';
    ouvrir(o ? 'Modifier la commande de ' + o.name : 'Nouvelle commande', h, { ok: o ? 'Enregistrer' : 'Enregistrer la commande', large: true, fermer: 'Annuler', soumettre: envoyerCommande });
    creneaux();
  }
  function lignesC() { return Object.keys(C.lignes).filter(function (k) { return C.lignes[k] > 0; }).map(function (k) { return { k: k, q: C.lignes[k] }; }); }
  function creneaux() {
    var l = lignesC(), aide = $('[data-c-aide]', boite), sj = bForm.day, sc = bForm.slot;
    if (!aide) return;
    $('[data-c-coupe]', boite).hidden = !(C.lignes.entier > 0);
    if (!l.length) { sj.innerHTML = ''; sc.innerHTML = ''; aide.textContent = 'Ajoutez au moins un article pour voir les heures possibles.'; $('[data-c-total]', boite).textContent = euro(0); return; }
    var corps = { lines: l }; if (C.id) corps.exclude = C.id;
    var moi = C;
    appel('POST', '/v1/slots', corps).then(function (r) {
      if (C !== moi || !boite.open) return;
      C.jours = r.days;
      var j = r.days.filter(function (d) { return d.day === C.jour; })[0] || r.days[0];
      if (!j) { aide.textContent = 'Aucun jour ouvert à la commande.'; return; }
      C.jour = j.day;
      sj.innerHTML = r.days.map(function (d) { return '<option value="' + d.day + '"' + (d.day === j.day ? ' selected' : '') + '>' + P(d.label === d.date ? d.date : d.label + ' · ' + d.date) + '</option>'; }).join('');
      var ok = j.slots.filter(function (s) { return s.ok; });
      if (C.creneau == null || !j.slots.some(function (s) { return s.m === C.creneau; })) C.creneau = (ok[0] || j.slots[0] || {}).m;
      sc.innerHTML = j.slots.map(function (s) { return '<option value="' + s.m + '"' + (s.m === C.creneau ? ' selected' : '') + '>' + hm(s.m) + (s.why === 'stock' ? ' · plus assez de poulets' : s.why === 'full' ? ' · complet' : s.n ? ' · ' + pl(s.n, 'commande') : '') + '</option>'; }).join('') || '<option value="">Plus d’heure possible ce jour-là</option>';
      var soucis = j.problems.map(function (p) { return p.name + ' : ' + (p.why === 'left' ? 'il n’en reste pas assez' : p.why === 'soldout' ? 'épuisé ce jour-là' : 'plus à la carte'); });
      var choisi = j.slots.filter(function (s) { return s.m === C.creneau; })[0];
      aide.textContent = soucis.join(' · ') || (choisi && choisi.why === 'stock' ? 'À cette heure-là, la broche ne suffit pas. Choisissez une autre heure, ou prévoyez une fournée.' : '');
      $('[data-c-total]', boite).textContent = euro(j.total);
    }, function (e) { aide.textContent = message(e); });
  }
  A['c-qte'] = function (el) {
    var k = el.getAttribute('data-k'), q = Math.max(0, Math.min(99, (C.lignes[k] || 0) + +el.getAttribute('data-d')));
    C.lignes[k] = q; $('[data-c-q="' + k + '"]', boite).textContent = q;
    $('[data-c-forcer]', boite).hidden = true; C.forcer = false;
    clearTimeout(cTimer); cTimer = setTimeout(creneaux, 180);
  };
  var CH = {};
  CH['c-jour'] = function (el) { C.jour = el.value; C.creneau = null; creneaux(); };
  CH['c-creneau'] = function (el) { C.creneau = +el.value; creneaux(); };
  A['c-forcer'] = function () { C.forcer = true; bForm.requestSubmit(); };
  function envoyerCommande(d) {
    var l = lignesC();
    if (!l.length) throw refus('Ajoutez au moins un article.');
    if (!d.day || d.slot === '' || d.slot == null) throw refus('Choisissez le jour et l’heure du retrait.');
    var corps = { lines: l, day: d.day, slot: +d.slot, note: d.note, tell: !!d.tell };
    if (C.lignes.entier > 0 && d.cut) corps.cut = d.cut;
    if (C.forcer) corps.force = true;
    var p;
    if (C.id) { corps.staffNote = d.staffNote; p = appel('POST', '/v1/orders/' + C.id + '/edit', corps).then(function () { dire('Commande modifiée.'); }); }
    else { corps.name = d.name; corps.source = d.source; if (d.phone) corps.phone = d.phone; if (!corps.note) delete corps.note;
      p = appel('POST', '/v1/orders', corps).then(function (r) { dire('Commande ' + r.code + ' enregistrée pour ' + hm(r.slot) + (r.status === 'pending' ? ', à confirmer.' : '.')); }); }
    return p.catch(function (e) { if (e && (e.code === 'stock' || e.code === 'full') && peut('orders.write')) { var z = $('[data-c-forcer]', boite); if (z) z.hidden = false; } throw e; });
  }
  A.nouvelle = function () { formulaireCommande(null); };
  A.modifier = function (el) { var o = trouver(el.getAttribute('data-id')); if (o) formulaireCommande(o); };

  /* ═════ La broche ═════ */
  function fournee(x, mini) {
    var auj = mini || E.tableau.isToday, w = peut('broche.write') && !mini, g = '';
    var quoi = x.st === 'out' ? 'Sortie à ' + hm(x.out) : x.st === 'turning' ? 'Lancée à ' + hm(x.start) + ', sortie vers ' + hm(x.out) : x.st === 'planned' ? 'Prévue à ' + hm(x.start) + ', sortie vers ' + hm(x.out) : 'Ne sera pas lancée';
    var compte = x.st === 'cancelled' ? '' : ' · ' + poulets(x.reserved) + ' réservés' + (x.st === 'out' ? ' · ' + poulets(x.left) + ' libres' : '') + (x.temp ? ' · ' + x.temp + ' °C à cœur' : '');
    if (w && auj && x.st === 'planned') g += bouton('fournee-lancee', 'Lancée', x.id, 'btn--plein btn--petit');
    if (w && auj && x.st === 'turning') g += bouton('fournee-sortie', 'Sortie', x.id, 'btn--plein btn--petit');
    if (w && auj && x.st === 'out' && !x.temp) g += bouton('fournee-sortie', 'Température', x.id, 'btn--petit', 'data-deja="1"');
    if (w && (x.st === 'planned' || x.st === 'turning')) g += bouton('fournee-changer', 'Modifier', x.id, 'btn--petit') + bouton('fournee-annuler', 'Annuler', x.id, 'btn--petit');
    return '<li class="est-' + x.st + '"><div><b>' + pl(x.n, 'poulet') + '</b>' + etat('f-' + x.st, FOURNEES[x.st]) + (x.late ? puce('En retard', 'alerte') : '') + '<small>' + P(quoi + compte) + '</small></div>' +
      (g ? '<span class="fin">' + g + '</span>' : '') + (x.st === 'cancelled' ? '' : '<span class="jauge"><i style="--v:' + x.pct + '%"></i></span>') + '</li>';
  }
  function trouverFournee(id) { return E.tableau.broche.batches.concat(E.auj.broche.batches).filter(function (x) { return x.id === id; })[0]; }
  DESSINS.broche = function () {
    var b = E.tableau, br = b.broche, w = peut('broche.write'), t;
    dJours();
    $('[data-b-sous]').textContent = b.label + ' · ' + (br.auto ? 'les fournées prévues sont comptées à l’heure, ' + br.cook + ' min de cuisson' : 'chaque fournée se confirme ici, ' + br.cook + ' min de cuisson');
    if (b.isToday) t = [['sortis de broche', poulets(br.cooked)], ['réservés', poulets(br.reservedAll)], ['vendus au comptoir', poulets(br.counter)], ['libres à la vente', poulets(br.free), 1], ['à la broche' + (br.turning ? ', sortie ' + hm(br.nextOut) : ''), poulets(br.turning)]];
    else t = [['poulets prévus', poulets(br.planned)], ['réservés', poulets(br.reservedAll)], ['il en manque', poulets(br.unmet), br.unmet > 0]];
    var tz = $('[data-b-tuiles]'); tz.className = 'tuiles tuiles--' + t.length;
    tz.innerHTML = t.map(function (x) { return '<div' + (x[2] ? ' class="tuiles__fort"' : '') + '><dt>' + P(x[0]) + '</dt><dd>' + P(x[1]) + '</dd></div>'; }).join('');
    $('[data-b-comptoir]').innerHTML = b.isToday && w ? '<div class="comptoir-vente"><p><b>Vendu au comptoir, sans commande</b><small>Un geste à chaque poulet qui part : le site sait ce qu’il reste vraiment.</small></p>' +
      '<p class="choix choix--ligne">' + bouton('comptoir', '− 1', '', '', 'data-q="-4" aria-label="Retirer un poulet vendu au comptoir"') + bouton('comptoir', '+ ½', '', '', 'data-q="2" aria-label="Un demi-poulet vendu au comptoir"') + bouton('comptoir', '+ 1 poulet', '', 'btn--plein', 'data-q="4"') + '</p>' +
      '<p class="comptoir-vente__perte">' + (br.lost ? poulets(br.lost) + ' en perte aujourd’hui · ' : '') + (br.stale ? poulets(br.stale) + ' sortis depuis trop longtemps · ' : '') + '<button class="entree__lien lien--encre" type="button" data-a="perte">Déclarer une perte</button></p></div>' : '';
    $('[data-b-manque]').innerHTML = br.short.length ? '<div class="alerte" role="status"><b>Il manque ' + poulets(br.unmet) + (br.unmet >= 8 ? ' poulets' : ' poulet') + ' pour les commandes de ce jour</b><ul>' + br.short.map(function (x) { var o = trouver(x.id); return '<li>' + hm(x.t) + ' · ' + P(o ? o.name : 'Commande') + ' · il manque ' + poulets(x.q) + '</li>'; }).join('') + '</ul><p>Lancez ou prévoyez une fournée, ou déplacez ces commandes.</p></div>' : '';
    $('[data-fournees]').innerHTML = br.batches.map(function (x) { return fournee(x); }).join('') || vide(b.hours.ranges.length ? 'Aucune fournée prévue ce jour-là.' : 'La boutique est fermée ce jour-là.');
    $('[data-a="fournee-lancer"]').hidden = !b.isToday || !w;
  };
  A['fournee-lancee'] = function (el) { faire(el, function () { return appel('POST', '/v1/broche/batches/' + el.getAttribute('data-id') + '/start', {}); }, function (r) { return 'Fournée lancée, sortie vers ' + hm(r.out) + '.'; }); };
  A['fournee-sortie'] = function (el) {
    var id = el.getAttribute('data-id');
    ouvrir(el.hasAttribute('data-deja') ? 'Température à cœur' : 'Fournée sortie', '<p>' + (el.hasAttribute('data-deja') ? 'Relevé de la fournée, pour votre suivi d’hygiène.' : 'Les poulets de cette fournée sont en vente dès maintenant.') + '</p>' +
      champ('Température à cœur, en °C (facultatif)', 'temp', '', { type: 'number', attrs: 'min="40" max="110" inputmode="numeric" autocomplete="off"' }),
      { ok: 'Enregistrer', soumettre: function (d) { return appel('POST', '/v1/broche/batches/' + id + '/out', d.temp ? { temp: +d.temp } : {}).then(function () { dire('Noté.'); }); } });
  };
  A['fournee-annuler'] = function (el) {
    var x = trouverFournee(el.getAttribute('data-id')); if (!x) return;
    ouvrir('Annuler cette fournée', '<p>' + pl(x.n, 'poulet') + ', ' + (x.st === 'turning' ? 'lancée à ' : 'prévue à ') + hm(x.start) + '. Les commandes qui comptaient dessus apparaîtront en manque.</p>',
      { ok: 'Annuler la fournée', danger: true, fermer: 'Retour', soumettre: function () { return appel('POST', '/v1/broche/batches/' + x.id + '/cancel', { day: E.tableau.day }).then(function () { dire('Fournée annulée.'); }); } });
  };
  A['fournee-changer'] = function (el) {
    var x = trouverFournee(el.getAttribute('data-id')); if (!x) return;
    ouvrir('Modifier la fournée', champ('Nombre de poulets', 'n', x.n, { type: 'number', req: true, attrs: 'min="1" max="60" inputmode="numeric"' }) + (x.st === 'planned' ? champ('Heure de lancement', 'start', enHeure(x.start), { type: 'time', req: true }) : ''),
      { ok: 'Enregistrer', soumettre: function (d) { var c = { day: E.tableau.day, n: +d.n }; if (d.start) c.start = enMinutes(d.start); return appel('POST', '/v1/broche/batches/' + x.id + '/change', c).then(function () { dire('Fournée modifiée.'); }); } });
  };
  A['fournee-lancer'] = function () {
    ouvrir('Lancer une fournée', '<p>Elle part maintenant et sortira dans ' + E.auj.broche.cook + ' minutes.</p>' + champ('Nombre de poulets', 'n', E.auj.broche.batch, { type: 'number', req: true, attrs: 'min="1" max="60" inputmode="numeric"' }),
      { ok: 'Lancer', soumettre: function (d) { return appel('POST', '/v1/broche/batches', { n: +d.n }).then(function (r) { dire('Fournée de ' + pl(r.n, 'poulet') + ' lancée, sortie vers ' + hm(r.out) + '.'); }); } });
  };
  A['fournee-prevoir'] = function () {
    var a = E.auj.day, jours = []; for (var i = 0; i < 8; i++) jours.push([jourPlus(a, i), i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : jourLong(jourPlus(a, i))]);
    ouvrir('Prévoir une fournée', liste('Jour', 'day', jours, E.jour || a) + '<div class="grille2">' + champ('Heure de lancement', 'start', '', { type: 'time', req: true }) + champ('Nombre de poulets', 'n', E.auj.broche.batch, { type: 'number', req: true, attrs: 'min="1" max="60" inputmode="numeric"' }) + '</div>',
      { ok: 'Prévoir', soumettre: function (d) { var m = enMinutes(d.start); if (m == null) throw refus('L’heure de lancement.'); return appel('POST', '/v1/broche/batches', { day: d.day, start: m, n: +d.n }).then(function (r) { dire('Fournée prévue, sortie vers ' + hm(r.out) + '.'); }); } });
  };
  A.comptoir = function (el) {
    faire(el, function () { return appel('POST', '/v1/broche/counter', { q: +el.getAttribute('data-q') }); }, function (r) { if (r.warn) { dire(r.warn, 'erreur'); return ''; } return 'Comptoir : ' + poulets(r.counter) + ' · ' + poulets(Math.max(0, r.free)) + ' libres.'; });
  };
  A.perte = function () {
    ouvrir('Déclarer une perte', '<p>Des poulets sortis qui ne seront pas vendus : ils quittent le stock du site.</p>' + liste('Combien', 'q', [[1, 'Un quart'], [2, 'Un demi'], [4, '1 poulet'], [8, '2 poulets'], [12, '3 poulets'], [16, '4 poulets'], [24, '6 poulets'], [32, '8 poulets']], 4) +
      champ('Pourquoi (facultatif)', 'why', '', { attrs: 'maxlength="140" list="pertes" autocomplete="off"' }) + '<datalist id="pertes"><option value="Invendu en fin de service"><option value="Trop cuit"><option value="Tombé"></datalist>',
      { ok: 'Déclarer', soumettre: function (d) { return appel('POST', '/v1/broche/loss', { q: +d.q, why: d.why || undefined }).then(function () { dire('Perte notée.'); }); } });
  };

  /* ═════ La carte du jour ═════ */
  function photo(it) { return it.photo ? '<img src="../img/' + P(it.photo) + '" alt="" width="72" height="72" loading="lazy">' : '<span class="plats__sans" aria-hidden="true"></span>'; }
  DESSINS.carte = function () {
    var b = E.tableau, c = b.carte, w = peut('carte.write'), ro = w ? '' : ' disabled';
    dJours();
    $('[data-k-sous]').textContent = b.label + ' · ' + (c.published ? 'publiée le ' + quand(c.at) + '. Republiez après un changement.' : 'pas encore publiée : le site montre la carte fixe.');
    var plats = c.items.filter(function (i) { return !i.fixed; }), fixes = c.items.filter(function (i) { return i.fixed; });
    $('[data-plats]').innerHTML = plats.map(function (i) {
      var la = i.inCarte && i.on;
      return '<li data-plat="' + P(i.id) + '" class="' + (la ? '' : 'est-absent') + '">' + photo(i) + '<b>' + P(i.name) + (i.allergens.length ? '<small>' + P(i.allergens.join(', ')) + '</small>' : '') + '</b><div class="plats__reglages">' +
        '<label class="bascule"><input type="checkbox" data-plat-la' + (la ? ' checked' : '') + ro + '><i aria-hidden="true"></i><span>À la carte</span></label>' +
        '<label class="mini">Prix<input type="text" inputmode="decimal" data-plat-prix value="' + enEuros(i.price) + '" placeholder="0,00" aria-label="Prix de ' + P(i.name) + ' en euros"' + ro + '></label>' +
        '<label class="mini">Portions<input type="text" inputmode="numeric" data-plat-reste value="' + (i.left == null ? '' : i.left) + '" placeholder="libre" aria-label="Portions de ' + P(i.name) + '"' + ro + '></label></div></li>';
    }).join('') || vide('Aucun plat du jour dans vos articles.');
    $('[data-fixes]').innerHTML = fixes.map(function (i) {
      return '<li class="' + (i.on ? '' : 'est-absent') + '">' + photo(i) + '<b>' + P(i.name) + '<small>' + euro(i.price) + '</small></b><div class="plats__reglages">' + bascule(b.isToday ? 'Épuisé aujourd’hui' : 'Épuisé ce jour-là', 'off', i.off, 'data-ch="epuise" data-id="' + P(i.id) + '"' + ro) + '</div></li>';
    }).join('');
    var z = $('[data-catalogue]');
    if (peut('catalog.write') && E.articles) {
      var ouverts = {}; $$('details[open]', z).forEach(function (d) { ouverts[d.getAttribute('data-groupe')] = 1; });
      var ligne = function (i, sous) { return '<li class="' + (i.active ? '' : 'est-remis') + '"><div><b>' + P(i.name) + '</b><small>' + sous + (i.active ? '' : ' · retiré de la vente') + '</small></div><span class="fin">' + bouton(i.menu ? 'article-traiteur' : 'article', 'Modifier', i.id, 'btn--petit', 'aria-label="Modifier ' + P(i.name) + '"') + '</span></li>'; };
      var groupes = [], parNom = {};
      E.articles.filter(function (i) { return i.menu === 'evenement'; }).forEach(function (i) { var g = parNom[i.group]; if (!g) { g = parNom[i.group] = { titre: i.group, items: [] }; groupes.push(g); } g.items.push(i); });
      z.innerHTML = '<h2 class="label">Tous vos articles</h2><p class="apres apres--haut">' + bouton('article', '+ Nouvel article', '', '') + '</p><ul class="liste liste--duo">' + E.articles.filter(function (i) { return !i.menu; }).map(function (i) {
        return ligne(i, P(RAYONS[i.cat] || i.cat) + ' · ' + (i.price ? euro(i.price) : 'prix du jour') + (i.orderable ? ' · se commande en ligne' : ''));
      }).join('') + '</ul>' +
        '<h2 class="label">La carte traiteur</h2><p class="boite__aide apres--haut">Buffets, cocktails, événements : ce que le site propose sur devis. ' + pl(groupes.reduce(function (n, g) { return n + g.items.filter(function (i) { return i.active; }).length; }, 0), 'article') + ' en vente.</p><p class="apres apres--haut">' + bouton('article-traiteur', '+ Article traiteur', '', '') + '</p><div class="plis">' +
        groupes.map(function (g) { return '<details class="repli" data-groupe="' + P(g.titre) + '"' + (ouverts[g.titre] ? ' open' : '') + '><summary><span><b>' + P(g.titre) + '</b><small>' + pl(g.items.filter(function (i) { return i.active; }).length, 'article') + '</small></span></summary><ul class="liste liste--duo">' + g.items.map(function (i) { return ligne(i, P(unite(i.unit)) + ' · ' + euro(i.price)); }).join('') + '</ul></details>'; }).join('') + '</div>';
    } else z.innerHTML = '';
  };
  function unite(u) { return /^\d+$/.test(u || '') ? (u === '1' ? 'la pièce' : 'les ' + u) : u || ''; }
  document.addEventListener('input', function (ev) { if (ev.target.closest && ev.target.closest('[data-plats]')) { $('[data-vue="carte"]').setAttribute('data-sale', ''); var li = ev.target.closest('li'); if (ev.target.hasAttribute('data-plat-la')) li.classList.toggle('est-absent', !ev.target.checked); } });
  A['carte-publier'] = function (el) {
    var items = {}, faux = '';
    $$('[data-plat]').forEach(function (li) {
      if (!$('[data-plat-la]', li).checked) return;
      var e = { on: true }, p = $('[data-plat-prix]', li).value.trim(), r = $('[data-plat-reste]', li).value.trim();
      if (p) { var c = enCentimes(p); if (c == null) faux = 'Un prix n’est pas lisible : ' + p; else if (c) e.price = c; }
      if (r) { var n = entier(r); if (n == null || n < 0) faux = 'Un nombre de portions n’est pas lisible : ' + r; else e.left = n; }
      items[li.getAttribute('data-plat')] = e;
    });
    if (faux) return dire(faux, 'erreur');
    $('[data-vue="carte"]').removeAttribute('data-sale');
    faire(el, function () { return appel('POST', '/v1/carte/publish', { day: E.tableau.day, items: items }); }, function (r) { return r.count ? 'Carte publiée : ' + pl(r.count, 'plat') + ' sur le site.' : 'Carte publiée, sans plat du jour.'; });
  };
  CH.epuise = function (el) {
    faire(null, function () { return appel('POST', '/v1/items/' + el.getAttribute('data-id') + '/availability', { on: !el.checked, day: E.tableau.day }); }, el.checked ? 'Noté épuisé : le site ne le propose plus ce jour-là.' : 'De nouveau en vente.');
  };
  A.article = function (el) {
    var id = el.getAttribute('data-id'), i = id ? E.articles.filter(function (x) { return x.id === id; })[0] : null, b = E.boot;
    var h = champ('Nom', 'name', i ? i.name : '', { req: true, attrs: 'maxlength="80" autocomplete="off"' }) +
      '<div class="grille2">' + champ('Prix, en euros', 'price', i ? enEuros(i.price) : '', { attrs: 'inputmode="decimal" autocomplete="off"', aide: 'Vide pour un plat dont le prix se fixe chaque jour.' }) + liste('Rayon', 'cat', b.categories.map(function (c) { return [c, RAYONS[c] || c]; }), i ? i.cat : 'traiteur') + '</div>' +
      '<fieldset class="segment"><legend>Où il apparaît</legend><label><input type="radio" name="fixed" value="1"' + (i && i.fixed ? ' checked' : '') + '><span>Carte fixe</span></label><label><input type="radio" name="fixed" value=""' + (i && i.fixed ? '' : ' checked') + '><span>Plat du jour</span></label></fieldset>' +
      bascule('Se commande en ligne', 'orderable', i ? i.orderable : false) +
      liste('Dans le compte de la broche', 'quarters', [[0, 'Ne compte pas'], [1, 'Un quart de poulet'], [2, 'Un demi-poulet'], [4, 'Un poulet entier']], i ? i.quarters : 0) +
      '<fieldset class="cases"><legend>Allergènes</legend>' + b.allergens.map(function (a) { return '<label><input type="checkbox" name="allergens" data-liste value="' + P(a) + '"' + (i && i.allergens.indexOf(a) >= 0 ? ' checked' : '') + '><span>' + P(a) + '</span></label>'; }).join('') + '</fieldset>' +
      '<div class="grille2">' + champ('En vente à partir du (facultatif)', 'from', i ? i.from || '' : '', { type: 'date' }) + champ('Jusqu’au (facultatif)', 'until', i ? i.until || '' : '', { type: 'date' }) + '</div>' +
      champ('À commander combien d’heures à l’avance', 'notice', i && i.notice ? i.notice : '', { type: 'number', attrs: 'min="0" max="720" inputmode="numeric"', aide: 'Pour une pièce sur commande (chapon, plateau). Vide : pas de délai.' }) +
      bascule('En vente', 'active', i ? i.active : true);
    ouvrir(i ? 'Modifier ' + i.name : 'Nouvel article', h, { ok: 'Enregistrer', large: true, fermer: 'Annuler', soumettre: function (d) {
      var prix = d.price ? enCentimes(d.price) : 0;
      if (prix == null) throw refus('Le prix n’est pas lisible.');
      var c = { name: d.name, price: prix, cat: d.cat, fixed: !!d.fixed, orderable: !!d.orderable, quarters: +d.quarters, allergens: d.allergens || [], active: !!d.active, notice: d.notice ? +d.notice : 0 };
      if (i) c.id = i.id; if (d.from || (i && i.from)) c.from = d.from || ''; if (d.until || (i && i.until)) c.until = d.until || '';
      return appel('POST', '/v1/items', c).then(function () { dire('Article enregistré.'); });
    } });
  };
  A['article-traiteur'] = function (el) {
    var id = el.getAttribute('data-id'), i = id ? E.articles.filter(function (x) { return x.id === id; })[0] : null, groupes = {};
    E.articles.forEach(function (x) { if (x.menu === 'evenement') groupes[x.group] = 1; });
    ouvrir(i ? 'Modifier ' + i.name : 'Nouvel article traiteur', champ('Nom', 'name', i ? i.name : '', { req: true, attrs: 'maxlength="80" autocomplete="off"' }) +
      champ('Rubrique', 'group', i ? i.group : '', { req: true, attrs: 'maxlength="60" list="rubriques" autocomplete="off"' }) + '<datalist id="rubriques">' + Object.keys(groupes).map(function (g) { return '<option value="' + P(g) + '">'; }).join('') + '</datalist>' +
      '<div class="grille2">' + champ('Vendu par', 'unit', i ? i.unit : '1', { req: true, attrs: 'maxlength="20" autocomplete="off"', aide: '« 1 », « 12 », « 200 g », « 20 parts »…' }) + champ('Prix, en euros', 'price', i ? enEuros(i.price) : '', { req: true, attrs: 'inputmode="decimal" autocomplete="off"' }) + '</div>' + bascule('En vente', 'active', i ? i.active : true),
      { ok: 'Enregistrer', fermer: 'Annuler', soumettre: function (d) {
        var prix = enCentimes(d.price); if (!prix) throw refus('Le prix n’est pas lisible.');
        var c = { name: d.name, price: prix, menu: 'evenement', group: d.group, unit: d.unit, active: !!d.active }; if (i) c.id = i.id;
        return appel('POST', '/v1/items', c).then(function () { dire('Article enregistré.'); });
      } });
  };

  /* ═════ Réceptions ═════ */
  var R_FILTRES = [['encours', 'En cours', ['new', 'quoted', 'accepted', 'deposit']], ['faites', 'Terminées', ['done']], ['closes', 'Refusées, annulées', ['declined', 'cancelled']]];
  function infosDemande(q, sansDate) { return [GENRES[q.kind] || q.kind, sansDate ? '' : q.dateLabel, q.guests ? q.guests + ' personnes' : '', q.budget ? 'budget ' + euro(q.budget) : '', q.code].filter(Boolean).join(' · '); }
  function choisi(q) {
    var h = '', g = {}, ordre = [];
    (q.lines || []).forEach(function (l) { if (!g[l.g]) { g[l.g] = []; ordre.push(l.g); } g[l.g].push(l); });
    h += ordre.map(function (t) { return '<h3 class="label">' + P(t) + '</h3><ul class="fiche__lignes">' + g[t].map(function (l) { return '<li><span>' + l.q + ' × ' + P(l.n) + ' <small>' + P(unite(l.u)) + '</small></span><span>' + euro(l.q * l.p) + '</span></li>'; }).join('') + '</ul>'; }).join('');
    if ((q.trays || []).length) h += '<h3 class="label">Plateaux repas</h3><ul class="fiche__lignes">' + q.trays.map(function (t) { return '<li><span>' + t.q + ' × plateau : ' + P([t.p, t.e, t.d, t.b].join(' · ')) + '</span><span>' + euro(t.q * t.price) + '</span></li>'; }).join('') + '</ul>';
    if (q.estimate) h += '<p class="boite__total"><span class="label">Estimation, avant devis</span><b>' + euro(q.estimate) + '</b></p>';
    if (q.address || q.time != null) h += '<p class="fiche__livraison"><b>' + (q.address ? 'Livraison' : 'Heure souhaitée') + '</b> ' + P([q.address, q.time != null ? 'à ' + hm(q.time) : ''].filter(Boolean).join(' · ')) + '</p>';
    return h;
  }
  DESSINS.receptions = function () {
    var l = E.demandes || [], f = R_FILTRES.filter(function (x) { return x[0] === E.rFiltre; })[0];
    $('[data-r-filtres]').innerHTML = R_FILTRES.map(function (x) { var n = l.filter(function (q) { return x[2].indexOf(q.status) >= 0; }).length; return '<button type="button" data-a="r-filtre" data-filtre="' + x[0] + '" aria-pressed="' + (x === f) + '">' + x[1] + ' <span>' + n + '</span></button>'; }).join('');
    $('[data-receptions]').innerHTML = l.filter(function (q) { return f[2].indexOf(q.status) >= 0; }).map(function (q) {
      return '<li class="fiche"><button type="button" class="fiche__ouvrir" data-a="demande" data-id="' + P(q.id) + '"><span class="fiche__haut"><b>' + P(q.name || 'Sans nom') + '</b>' + etat('d-' + q.status, DEMANDES[q.status]) + '</span><small>' + P(infosDemande(q)) + '</small>' +
        (q.quote ? '<small>Devis ' + euro(q.quote.amount) + (q.quote.deposit ? ', acompte ' + euro(q.quote.deposit) : '') + '</small>' : q.estimate ? '<small>Estimation ' + euro(q.estimate) + ' · ' + pl((q.lines || []).length + (q.trays || []).length, 'ligne') + '</small>' : '') + '<span class="fiche__texte">' + P(q.message) + '</span></button></li>';
    }).join('') || vide(E.demandes ? 'Aucune demande ici.' : 'Chargement…');
  };
  A['r-filtre'] = function (el) { E.rFiltre = el.getAttribute('data-filtre'); DESSINS.receptions(); };
  function laDemande(id) { return (E.demandes || []).filter(function (q) { return q.id === id; })[0]; }
  A.demande = function (el, id) {
    var q = laDemande(id || el.getAttribute('data-id')); if (!q) return;
    var w = peut('inquiries.write'), g = '', e = function (statut, texte, classe) { g += bouton('demande-etape', texte, q.id, classe || '', 'data-statut="' + statut + '"'); };
    if (w) {
      if (q.status === 'new') { e('quoted', 'Envoyer un devis', 'btn--plein'); e('accepted', 'Accepter sans devis'); e('declined', 'Refuser'); e('cancelled', 'Le client renonce'); }
      if (q.status === 'quoted') { e('accepted', 'Devis accepté', 'btn--plein'); e('quoted', 'Refaire le devis'); e('declined', 'Refuser'); e('cancelled', 'Le client renonce'); }
      if (q.status === 'accepted') { e('deposit', 'Acompte reçu', 'btn--plein'); e('done', 'Terminée'); e('quoted', 'Refaire le devis'); e('cancelled', 'Annuler'); }
      if (q.status === 'deposit') { e('done', 'Terminée', 'btn--plein'); e('cancelled', 'Annuler'); }
      if (q.status === 'declined' || q.status === 'cancelled') e('new', 'Rouvrir la demande');
    }
    ouvrir(q.name || 'Demande', '<p class="fiche__tete">' + etat('d-' + q.status, DEMANDES[q.status]) + '<b>' + P(q.dateLabel || 'Date à fixer') + '</b><span>' + P(infosDemande(q, true)) + '</span></p>' +
      '<p class="fiche__contact">' + (q.tel ? '<a class="lien" href="tel:' + P(q.tel) + '">' + P(q.phone) + '</a>' : '') + (q.email ? '<a class="lien" href="mailto:' + P(q.email) + '">' + P(q.email) + '</a>' : '') + '</p>' +
      (q.message ? '<blockquote class="fiche__message">' + P(q.message) + '</blockquote>' : '') + choisi(q) +
      (q.quote ? '<p class="fiche__devis"><b>Devis : ' + euro(q.quote.amount) + '</b>' + (q.quote.deposit ? ' · acompte demandé ' + euro(q.quote.deposit) : '') + ' · envoyé le ' + quand(q.quote.at) + (q.quote.text ? '<small>' + P(q.quote.text) + '</small>' : '') + '</p>' : '') +
      (q.why ? '<p class="boite__aide">Motif : ' + P(q.why) + '</p>' : '') +
      '<p class="boite__aide">Reçue le ' + quand(q.at) + (q.source === 'site' ? ', par le site' : ', notée par la maison') + '.</p>' +
      (q.notes.length ? '<ul class="fiche__suite">' + q.notes.map(function (n) { return '<li><small>' + P(n.by || 'La maison') + ' · ' + quand(n.at) + '</small>' + P(n.text) + '</li>'; }).join('') + '</ul>' : '') +
      (w ? zone('Ajouter une note (un appel, un détail du menu…)', 'note', '', { rangs: 2 }) : '') + '<div class="choix">' + g + '</div>',
      { ok: w ? 'Ajouter la note' : '', large: true, soumettre: function (d) {
        if (!d.note) throw refus('Écrivez la note d’abord.');
        return appel('POST', '/v1/inquiries/' + q.id + '/note', { note: d.note }).then(recharger).then(function () { A.demande(null, q.id); return false; });
      } });
  };
  A['demande-etape'] = function (el) {
    var q = laDemande(el.getAttribute('data-id')), statut = el.getAttribute('data-statut'); if (!q) return;
    var etape = function (corps, ok) { return appel('POST', '/v1/inquiries/' + q.id + '/status', corps).then(function () { dire(ok); }); };
    if (statut === 'quoted') return ouvrir('Devis pour ' + q.name, '<div class="grille2">' + champ('Montant, en euros', 'amount', enEuros(q.quote ? q.quote.amount : q.estimate), { req: true, attrs: 'inputmode="decimal" autocomplete="off"', aide: !q.quote && q.estimate ? 'Repris de l’estimation : ajustez-le.' : '' }) + champ('Acompte demandé, en euros', 'deposit', q.quote ? enEuros(q.quote.deposit) : '', { attrs: 'inputmode="decimal" autocomplete="off"' }) + '</div>' +
      '<div class="grille2">' + champ('Date de la réception', 'date', q.date, { type: 'date' }) + champ('Nombre de personnes', 'guests', q.guests || '', { type: 'number', attrs: 'min="1" max="2000" inputmode="numeric"' }) + '</div>' +
      zone('Ce que le devis comprend', 'text', q.quote ? q.quote.text : '', { rangs: 4, max: 600 }) + bascule('Envoyer le devis au client', 'tell', true),
      { ok: 'Enregistrer le devis', large: true, fermer: 'Retour', soumettre: function (d) {
        var m = enCentimes(d.amount), a = d.deposit ? enCentimes(d.deposit) : 0;
        if (!m) throw refus('Le montant du devis.'); if (a == null) throw refus('L’acompte n’est pas lisible.');
        var c = { status: 'quoted', amount: m, deposit: a, text: d.text || undefined, tell: !!d.tell }; if (d.date) c.date = d.date; if (d.guests) c.guests = +d.guests;
        return etape(c, d.tell ? 'Devis enregistré et envoyé.' : 'Devis enregistré.');
      } });
    if (statut === 'declined') return ouvrir('Refuser la demande de ' + q.name, champ('Motif (le client le lit)', 'why', '', { attrs: 'maxlength="140" list="refus" autocomplete="off"' }) + '<datalist id="refus"><option value="Nous sommes déjà pris ce jour-là"><option value="Nous ne faisons pas ce type de prestation"></datalist>' + bascule('Prévenir le client', 'tell', true),
      { ok: 'Refuser la demande', danger: true, fermer: 'Retour', soumettre: function (d) { return etape({ status: 'declined', why: d.why || undefined, tell: !!d.tell }, 'Demande refusée.'); } });
    faire(el, function () { return etape({ status: statut }, 'Demande : ' + DEMANDES[statut].toLowerCase() + '.'); }).then(fermer);
  };
  var D = null;
  function totalDemande() {
    if (!D || !D.t) return;
    var n = 0, total = 0;
    D.t.groups.forEach(function (g) { g.items.forEach(function (i) { var q = D.lignes[i.id] || 0; if (q) { n += 1; total += q * i.price; } }); });
    D.plateaux.forEach(function (t) { total += t.q * D.t.plateau.price; });
    var r = $('[data-d-resume]', boite); if (r) r.textContent = n ? pl(n, 'article choisi', 'articles choisis') : 'Rien de choisi';
    var l = $('[data-d-plateaux-liste]', boite);
    if (l) l.innerHTML = D.plateaux.map(function (t, i) { return '<li><span>' + t.q + ' × ' + P([t.p, t.e, t.d, t.b].join(' · ')) + '</span><button type="button" class="tache__masquer" data-a="d-plateau-retirer" data-i="' + i + '">Retirer</button></li>'; }).join('');
    var z = $('[data-d-total]', boite); if (z) { z.hidden = !total; $('b', z).textContent = euro(total); }
  }
  A['d-qte'] = function (el) { var k = el.getAttribute('data-k'), q = Math.max(0, Math.min(500, (D.lignes[k] || 0) + +el.getAttribute('data-d'))); D.lignes[k] = q; $('[data-d-q="' + k + '"]', boite).textContent = q; totalDemande(); };
  A['d-plateau'] = function () {
    var f = bForm, q = entier(f.tq.value) || 0;
    if (q < 1) return erreurBoite('Combien de plateaux ?');
    erreurBoite(''); D.plateaux.push({ e: f.te.value, p: f.tp.value, d: f.td.value, b: f.tb.value, q: q }); totalDemande();
  };
  A['d-plateau-retirer'] = function (el) { D.plateaux.splice(+el.getAttribute('data-i'), 1); totalDemande(); };
  A['demande-nouvelle'] = function () {
    D = { lignes: {}, plateaux: [], t: null };
    var moi = D;
    ouvrir('Nouvelle demande', '<div class="grille2">' + champ('Nom', 'name', '', { req: true, attrs: 'maxlength="60" autocomplete="off"' }) + liste('Type', 'kind', Object.keys(GENRES).map(function (k) { return [k, GENRES[k]]; }), 'reception') + '</div>' +
      '<div class="grille2">' + champ('Téléphone', 'phone', '', { type: 'tel', attrs: 'maxlength="30" autocomplete="off" inputmode="tel"' }) + champ('E-mail', 'email', '', { type: 'email', attrs: 'maxlength="190" autocomplete="off" inputmode="email"' }) + '</div>' +
      '<div class="grille2">' + champ('Date souhaitée', 'date', '', { type: 'date' }) + champ('Nombre de personnes', 'guests', '', { type: 'number', attrs: 'min="1" max="2000" inputmode="numeric"' }) + '</div>' +
      '<div class="grille2">' + champ('Heure souhaitée', 'time', '', { type: 'time' }) + champ('Adresse de livraison', 'address', '', { attrs: 'maxlength="200" autocomplete="off"' }) + '</div>' +
      '<div data-d-traiteur><p class="boite__aide">Chargement de la carte traiteur…</p></div><p class="boite__total" data-d-total hidden><span class="label">Estimation, avant devis</span><b></b></p>' + zone('Ce qui est demandé', 'message', '', { rangs: 3, max: 1500 }),
      { ok: 'Enregistrer la demande', large: true, fermer: 'Annuler', soumettre: function (d) {
        if (!d.phone && !d.email) throw refus('Un numéro ou un e-mail, pour répondre.');
        var c = { name: d.name, kind: d.kind }; ['phone', 'email', 'date', 'message', 'address'].forEach(function (k) { if (d[k]) c[k] = d[k]; }); if (d.guests) c.guests = +d.guests;
        if (d.time) c.time = enMinutes(d.time);
        var l = Object.keys(D.lignes).filter(function (k) { return D.lignes[k] > 0; }).map(function (k) { return { k: k, q: D.lignes[k] }; });
        if (l.length) c.lines = l; if (D.plateaux.length) c.trays = D.plateaux;
        if ((l.length || D.plateaux.length) && (d.kind === 'reception')) delete c.kind;
        return appel('POST', '/v1/inquiries', c).then(function (r) { dire('Demande ' + r.code + ' enregistrée' + (r.estimate ? ', estimation ' + euro(r.estimate) + '.' : '.')); });
      } });
    appel('GET', '/public/traiteur').then(function (t) {
      var z = $('[data-d-traiteur]', boite); if (D !== moi || !z) return;
      D.t = t;
      var op = function (l) { return l.map(function (x) { return '<option>' + P(x) + '</option>'; }).join(''); }, p = t.plateau;
      z.innerHTML = (t.groups.length ? '<details class="repli"><summary><span><b>Carte traiteur</b><small data-d-resume>Rien de choisi</small></span></summary><div class="repli__corps">' + t.groups.map(function (g) {
        return '<h3 class="label">' + P(g.title) + '</h3><div class="boite__lignes">' + g.items.map(function (i) { return '<p><span>' + P(i.name) + '<small>' + P(unite(i.unit)) + ' · ' + euro(i.price) + '</small></span><span class="qte"><button type="button" data-a="d-qte" data-k="' + P(i.id) + '" data-d="-1" aria-label="Retirer ' + P(i.name) + '">−</button><b data-d-q="' + P(i.id) + '" aria-live="polite">0</b><button type="button" data-a="d-qte" data-k="' + P(i.id) + '" data-d="1" aria-label="Ajouter ' + P(i.name) + '">+</button></span></p>'; }).join('') + '</div>';
      }).join('') + '</div></details>' : '') +
        (p ? '<details class="repli"><summary><span><b>Plateaux repas</b><small>' + euro(p.price) + ' le plateau' + (p.includes ? ' · ' + P(p.includes) : '') + '</small></span></summary><div class="repli__corps"><ul class="fiche__lignes" data-d-plateaux-liste></ul><div class="grille2">' +
          '<label class="champ">Entrée<select name="te">' + op(p.entrees) + '</select></label><label class="champ">Plat<select name="tp">' + op(p.plats) + '</select></label><label class="champ">Dessert<select name="td">' + op(p.desserts) + '</select></label><label class="champ">Boisson<select name="tb">' + op(p.boissons) + '</select></label>' +
          champ('Combien', 'tq', 1, { type: 'number', attrs: 'min="1" max="500" inputmode="numeric"' }) + '<button class="btn" type="button" data-a="d-plateau">Ajouter ces plateaux</button></div></div></details>' : '');
    }, function () { var z = $('[data-d-traiteur]', boite); if (z) z.innerHTML = ''; });
  };

  /* ═════ Clients ═════ */
  DESSINS.clients = function () {
    var l = E.clients;
    $('[data-clients]').innerHTML = !l ? vide('Chargement…') : l.map(function (c) {
      return '<li><div><b>' + P(c.name || 'Sans nom') + '</b><small>' + P(c.phone || c.email || '') + (c.last ? ' · dernière commande le ' + leJour(c.last) : '') + '</small></div>' +
        '<div class="prix">' + pl(c.orders, 'commande') + '<small>' + euro(c.spent) + '</small></div><span class="fin">' + (c.blocked ? puce('Bloqué', 'alerte') : '') + (c.noShows ? puce(pl(c.noShows, 'absence'), 'alerte') : '') + bouton('client', 'Fiche', c.id, 'btn--petit', 'aria-label="Fiche de ' + P(c.name) + '"') + '</span></li>';
    }).join('') || vide(E.qClients ? 'Personne à ce nom ou ce numéro.' : 'Aucun client pour l’instant.');
  };
  F['clients-chercher'] = function (form) { E.qClients = form.q.value.trim(); recharger(); };
  A.client = function (el, id) {
    id = id || el.getAttribute('data-id');
    appel('GET', '/v1/clients/' + id).then(function (r) {
      var c = r.client, w = peut('clients.write'), g = '';
      if (w) g += bouton('client-drapeau', c.blocked ? 'Débloquer' : 'Bloquer les commandes en ligne', c.id, '', 'data-cle="blocked" data-val="' + (c.blocked ? '' : '1') + '"') + (c.noShows ? bouton('client-drapeau', 'Pardonner les absences', c.id, '', 'data-cle="forgive" data-val="1"') : '');
      if (peut('clients.erase')) g += bouton('client-effacer', 'Effacer ce client', c.id, 'btn--danger-clair', 'data-nom="' + P(c.name) + '"');
      ouvrir(c.name || 'Client', '<p class="fiche__contact">' + (c.phone ? '<a class="lien" href="tel:' + P(c.phone.replace(/\s/g, '')) + '">' + P(c.phone) + '</a>' : '') + (c.email ? '<a class="lien" href="mailto:' + P(c.email) + '">' + P(c.email) + '</a>' : '') + (c.blocked ? puce('Bloqué : doit appeler pour commander', 'alerte') : '') + '</p>' +
        '<dl class="tuiles tuiles--4 tuiles--fines"><div><dt>' + (c.orders > 1 ? 'commandes' : 'commande') + '</dt><dd>' + c.orders + '</dd></div><div><dt>dépensé</dt><dd>' + euro(c.spent) + '</dd></div><div><dt>' + (c.noShows > 1 ? 'absences' : 'absence') + '</dt><dd>' + c.noShows + '</dd></div><div><dt>' + (c.cancels > 1 ? 'annulations' : 'annulation') + '</dt><dd>' + c.cancels + '</dd></div></dl>' +
        '<p class="boite__aide">Client depuis le ' + leJour(c.first) + '.</p>' +
        (w ? zone('Note de la maison', 'note', c.note, { rangs: 2, aide: 'Elle s’affiche sur ses prochaines commandes.' }) : c.note ? '<p class="fiche__notes"><small class="note">' + P(c.note) + '</small></p>' : '') +
        '<h3 class="label">Ses commandes</h3><ul class="liste liste--fine">' + ((c.history || []).map(function (o) { return '<li><time>' + hm(o.slot) + '</time><div><b>' + P(jourLong(o.day)) + '</b><small>' + P(o.what) + '</small></div><span class="fin">' + euro(o.total) + ' ' + etat(o.status, ETATS[o.status]) + '</span></li>'; }).join('') || vide('Aucune commande.')) + '</ul><div class="choix">' + g + '</div>',
        { ok: w ? 'Enregistrer la note' : '', large: true, soumettre: function (d) { return appel('POST', '/v1/clients/' + c.id + '/note', { note: d.note || '' }).then(function () { dire('Note enregistrée.'); }); } });
    }, function (e) { dire(message(e), 'erreur'); });
  };
  A['client-drapeau'] = function (el) {
    var id = el.getAttribute('data-id'), c = {}; c[el.getAttribute('data-cle')] = !!el.getAttribute('data-val');
    faire(el, function () { return appel('POST', '/v1/clients/' + id + '/flag', c); }, 'C’est noté.').then(function (r) { if (r) A.client(null, id); });
  };
  A['client-effacer'] = function (el) {
    var id = el.getAttribute('data-id'), nom = el.getAttribute('data-nom') || 'ce client';
    ouvrir('Effacer ' + nom + ' ?', '<p>Son nom, son numéro, son e-mail et ses notes sont retirés pour de bon, y compris du journal. Ses commandes restent dans vos chiffres, sans nom.</p><p><b>Ce geste ne s’annule pas.</b></p>',
      { ok: 'Effacer définitivement', danger: true, fermer: 'Garder ce client', soumettre: function () { return appel('DELETE', '/v1/clients/' + id).then(function () { dire('Client effacé.'); }); } });
  };

  /* ═════ Chiffres ═════ */
  DESSINS.chiffres = function () {
    var r = E.rapport, f = E.auj.figures, z = $('[data-chiffres]');
    $('[data-x-periodes]').innerHTML = [[7, '7 jours'], [28, '28 jours'], [90, '90 jours']].map(function (x) { return '<button type="button" data-a="periode" data-n="' + x[0] + '" aria-pressed="' + (x[0] === E.periode) + '">' + x[1] + '</button>'; }).join('');
    var csv = $('[data-csv]');
    csv.hidden = Coq.mode() === 'demo' || !r;
    if (r) csv.href = Coq.racine + 'api/v1/report.csv?from=' + r.from + '&to=' + r.to;
    if (!r || !f) { z.innerHTML = '<p class="vide">Chargement…</p>'; return; }
    var t = r.total, max = Math.max.apply(null, r.days.map(function (d) { return d.revenue; }).concat([1])), pas = r.days.length > 31 ? 7 : r.days.length > 14 ? 2 : 1;
    var tuile = function (k, v, fort) { return '<div' + (fort ? ' class="tuiles__fort"' : '') + '><dt>' + k + '</dt><dd>' + v + '</dd></div>'; };
    var rang = function (nom, val, part) { return '<li><span>' + P(nom) + '</span><span>' + P(val) + '</span><i style="--v:' + Math.round(part * 100) + '%"></i></li>'; };
    var maxArticle = Math.max.apply(null, r.items.map(function (i) { return i.total; }).concat([1])), heures = Object.keys(r.hours).map(Number).sort(function (a, b) { return a - b; }), maxHeure = Math.max.apply(null, heures.map(function (h) { return r.hours[h]; }).concat([1]));
    var paie = Object.keys(r.pay).sort(function (a, b) { return r.pay[b] - r.pay[a]; }), maxPaie = Math.max.apply(null, paie.map(function (k) { return r.pay[k]; }).concat([1]));
    z.innerHTML = '<h2 class="label">Aujourd’hui</h2><dl class="tuiles tuiles--4">' + tuile('encaissé', euro(f.revenue), 1) + tuile('encore à venir', euro(f.expected)) + tuile('commandes', f.orders) + tuile('poulets vendus', poulets(f.sold)) + '</dl>' +
      '<h2 class="label">Du ' + P(jourLong(r.from).toLowerCase()) + ' au ' + P(jourLong(r.to).toLowerCase()) + '</h2>' +
      '<dl class="tuiles tuiles--4">' + tuile('encaissé sur les commandes', euro(t.revenue), 1) + tuile('panier moyen', euro(t.basket)) + tuile('commandes remises', t.done) + tuile('prises sur le site', t.siteShare + ' %') +
      tuile('poulets vendus', poulets(t.sold)) + tuile('poulets restés', poulets(t.waste)) + tuile('clients pas venus', t.noshow + ' · ' + nombre(t.noShowRate) + ' %') + tuile('comptoir, estimation', euro(t.counterEst)) + '</dl>' +
      '<div class="deux deux--chiffres"><figure class="graphe"><figcaption class="label">Encaissé sur les commandes, par jour</figcaption>' +
      (r.days.length ? '<div class="barres" style="--n:' + r.days.length + '" role="img" aria-label="Montant des commandes remises, jour par jour. Le tableau en dessous donne les valeurs.">' + r.days.map(function (d, i) {
        return '<div class="' + (d.day === E.auj.day ? 'est-jour' : '') + '" title="' + P(jourLong(d.day)) + ' : ' + euro(d.revenue) + '"><em>' + euro(d.revenue) + '</em><i style="--v:' + Math.round((d.revenue / max) * 100) + '%"></i>' + ((r.days.length - 1 - i) % pas === 0 ? '<span>' + +d.day.slice(8) + '</span>' : '') + '</div>';
      }).join('') + '</div>' : '<p class="vide">Aucune journée sur cette période.</p>') +
      '<details class="tableau"><summary>Le tableau, jour par jour</summary><div class="defile"><table><thead><tr><th scope="col">Jour</th><th scope="col">Commandes</th><th scope="col">Remises</th><th scope="col">Encaissé</th><th scope="col">Poulets vendus</th><th scope="col">Restés</th><th scope="col">Pas venus</th></tr></thead><tbody>' +
      r.days.slice().reverse().map(function (d) { return '<tr><th scope="row">' + P(jourCourt(d.day)) + ' ' + P(d.day.slice(5, 7)) + '</th><td>' + d.orders + '</td><td>' + d.done + '</td><td>' + euro(d.revenue) + '</td><td>' + poulets(d.sold) + '</td><td>' + poulets(d.waste) + '</td><td>' + d.noshow + '</td></tr>'; }).join('') + '</tbody></table></div></details></figure>' +
      '<div><h2 class="label label--haut">Ce qui part le mieux</h2><ol class="classement">' + (r.items.slice(0, 8).map(function (i) { return rang(i.n, i.q + ' · ' + euro(i.total), i.total / maxArticle); }).join('') || vide('Rien sur cette période.')) + '</ol>' +
      '<h2 class="label">À quelle heure ils viennent</h2><ol class="classement">' + heures.map(function (h) { return rang(h + 'h à ' + (h + 1) + 'h', pl(r.hours[h], 'commande'), r.hours[h] / maxHeure); }).join('') + '</ol>' +
      '<h2 class="label">Comment ils règlent</h2><ol class="classement">' + (paie.map(function (k) { return rang(PAIEMENTS[k] || k, euro(r.pay[k]), r.pay[k] / maxPaie); }).join('') || vide('Aucune remise sur cette période.')) + '</ol></div></div>' +
      '<p class="boite__aide">Le Comptoir n’est pas une caisse : « encaissé » additionne les commandes que l’équipe a marquées remises. Les ventes au comptoir sont une estimation (poulets comptés × prix du poulet entier). Votre caisse reste la référence comptable.</p>';
  };
  A.periode = function (el) { E.periode = +el.getAttribute('data-n'); E.rapport = null; DESSINS.chiffres(); recharger(); };

  /* ═════ Messages ═════ */
  DESSINS.messages = function () {
    var m = E.messages; if (!m) { $('[data-messages]').innerHTML = vide('Chargement…'); return; }
    var sim = /simul/i.test(m.provider.sms + m.provider.mail);
    $('[data-m-sous]').textContent = 'SMS : ' + m.provider.sms + ' · e-mails : ' + m.provider.mail + (sim ? '. En mode simulé, rien ne part réellement.' : '.');
    var noms = { queued: 'En attente', sent: 'Envoyé', failed: 'Non parti', dropped: 'Abandonné' };
    $('[data-messages]').innerHTML = m.messages.map(function (x) {
      var s = x.status === 'sent' && x.sim ? 'Simulé' : noms[x.status] || x.status;
      return '<li class="fiche fiche--plat"><span class="fiche__haut"><b>' + P(ENVOIS[x.kind] || x.kind) + '</b>' + etat('m-' + x.status, s) + '</span><small>' + (x.channel === 'sms' ? 'SMS' : 'E-mail') + ' à ' + P(x.to || 'destinataire effacé') + ' · ' + quand(x.sentAt || x.at) + '</small><span class="fiche__texte fiche__texte--tout">' + P(x.text) + '</span>' + (x.error ? '<small class="note">' + P(x.error) + '</small>' : '') + '</li>';
    }).join('') || vide('Aucun message pour l’instant.');
  };

  /* ═════ Réglages ═════ */
  function nb(label, nom, val, o) { o = o || {}; return champ(label, nom, val, { type: 'number', req: true, aide: o.aide, attrs: 'min="' + (o.min || 0) + '" max="' + (o.max || 999) + '" step="' + (o.pas || 1) + '" inputmode="' + (o.pas ? 'decimal' : 'numeric') + '" autocomplete="off"' }); }
  function plages(r, nom, jour) {
    var a = r[0] || [], b = r[1] || [];
    return '<span class="plage"><input type="time" name="a' + nom + '" value="' + enHeure(a[0]) + '" aria-label="' + jour + ', ouverture">à<input type="time" name="b' + nom + '" value="' + enHeure(a[1]) + '" aria-label="' + jour + ', fermeture"></span>' +
      '<span class="plage"><small>puis</small><input type="time" name="c' + nom + '" value="' + enHeure(b[0]) + '" aria-label="' + jour + ', réouverture">à<input type="time" name="d' + nom + '" value="' + enHeure(b[1]) + '" aria-label="' + jour + ', fermeture du soir"></span>';
  }
  function lirePlages(d, nom, qui) {
    var a = enMinutes(d['a' + nom]), b = enMinutes(d['b' + nom]), c = enMinutes(d['c' + nom]), e = enMinutes(d['d' + nom]), r = [];
    if (a == null || b == null || a >= b) throw refus(qui + ' : l’heure d’ouverture et celle de fermeture.');
    r.push([a, b]);
    if (c != null || e != null) { if (c == null || e == null || c <= b || c >= e) throw refus(qui + ' : la deuxième plage commence après la première et finit après son début.'); r.push([c, e]); }
    return r;
  }
  function enregistrer(texte) { return '<p class="pli__actions"><button class="btn btn--plein" type="submit">' + (texte || 'Enregistrer') + '</button></p>'; }
  function lot(h, n) { return '<span class="lot"><input type="time" data-plan-h value="' + enHeure(h) + '" aria-label="Heure de lancement"><input type="number" data-plan-n value="' + (n || '') + '" min="1" max="60" inputmode="numeric" aria-label="Nombre de poulets"><button type="button" data-a="plan-retirer" aria-label="Retirer cette fournée">Retirer</button></span>'; }
  var PLIS = [
    { cle: 'horaires', titre: 'Horaires de la semaine', cap: 'settings.write', resume: function (s) { return 'Ce que le site affiche et les heures où l’on peut commander.'; }, corps: function (s) {
      return '<form data-f="reglage" data-partie="horaires" novalidate>' + SEMAINE.map(function (j) {
        var r = s.hours[j[0]] || [];
        return '<fieldset class="jour-h"><legend>' + j[1] + '</legend>' + bascule('Ouvert', 'o' + j[0], r.length > 0) + plages(r, j[0], j[1]) + '</fieldset>';
      }).join('') + liste('Un jour férié, tant que vous n’avez rien décidé', 'holidays', [['closed', 'Fermé : le site ne prend pas de commande ce jour-là'], ['open', 'Ouvert aux horaires habituels']], s.holidays) + enregistrer() + '</form>';
    } },
    { cle: 'fermetures', titre: 'Fermetures et jours spéciaux', cap: 'hours.write', resume: function () { var n = E.boot.exceptions.length; return n ? pl(n, 'jour particulier', 'jours particuliers') + ' à venir.' : 'Congés, jours fériés, horaires d’un soir.'; }, corps: function () {
      var feries = E.auj.tasks.filter(function (t) { return t.key.indexOf('holiday:') === 0; });
      return (feries.length ? '<ul class="taches">' + feries.map(function (t) { return '<li class="tache tache--todo"><span><b>' + P(t.title) + '</b><small>' + P(t.detail) + '</small></span><span class="tache__gestes">' + bouton('ferie', 'Fermé', '', 'btn--petit', 'data-jour="' + P(t.day) + '" data-nom="' + P(t.title) + '"') + bouton('ferie', 'Ouvert', '', 'btn--petit', 'data-jour="' + P(t.day) + '" data-ouvert="1" data-nom="' + P(t.title) + '"') + '</span></li>'; }).join('') + '</ul>' : '') +
        '<ul class="liste liste--duo">' + (E.boot.exceptions.map(function (x) { return '<li><div><b>' + P(x.label) + '</b><small>' + P(x.name ? x.name + ' · ' : '') + (x.closed ? 'Fermé' : (x.hours || []).map(function (r) { return hm(r[0]) + ' à ' + hm(r[1]); }).join(', ')) + '</small></div><span class="fin">' + bouton('exception-retirer', 'Retirer', '', 'btn--petit', 'data-jour="' + P(x.day) + '"') + '</span></li>'; }).join('') || vide('Aucune fermeture ni horaire particulier à venir.')) + '</ul>' +
        '<form data-f="exception" novalidate><h3 class="label">Ajouter un jour</h3><div class="grille2">' + champ('Date', 'day', '', { type: 'date', req: true, attrs: 'min="' + E.auj.day + '"' }) + champ('Raison, affichée sur le site (facultatif)', 'label', '', { attrs: 'maxlength="60" autocomplete="off"' }) + '</div>' +
        '<fieldset class="segment"><legend>Ce jour-là</legend><label><input type="radio" name="genre" value="ferme" data-ch="genre-jour" checked><span>Fermé</span></label><label><input type="radio" name="genre" value="autre" data-ch="genre-jour"><span>Autres horaires</span></label></fieldset>' +
        '<p class="jour-h jour-h--seul" data-autres hidden>' + plages([], 'x', 'Ce jour-là') + '</p>' + enregistrer('Ajouter') + '</form>';
    } },
    { cle: 'commandes', titre: 'Commandes en ligne', cap: 'settings.write', resume: function (s) { return s.orders.online ? 'Ouvertes · un créneau toutes les ' + s.orders.step + ' min, ' + s.orders.perSlot + ' commandes au plus.' : 'Fermées : le site dit d’appeler.'; }, corps: function (s) {
      var o = s.orders;
      return '<form data-f="reglage" data-partie="commandes" novalidate>' + bascule('Le site prend des commandes', 'online', o.online) + '<div class="grille2">' +
        liste('Un créneau de retrait toutes les', 'step', [5, 10, 15, 20, 30].map(function (n) { return [n, n + ' minutes']; }), o.step) + nb('Commandes par créneau, au plus', 'perSlot', o.perSlot, { min: 1, max: 50 }) +
        nb('Délai minimum avant un retrait, en minutes', 'lead', o.lead, { max: 240 }) + nb('Jours d’avance ouverts à la commande', 'daysAhead', o.daysAhead, { max: 30 }) +
        nb('Premier créneau, minutes après l’ouverture', 'firstAfterOpen', o.firstAfterOpen, { max: 120 }) + nb('Dernier créneau, minutes avant la fermeture', 'lastBeforeClose', o.lastBeforeClose, { max: 120 }) +
        nb('Quantité maximale d’un même article', 'maxPerLine', o.maxPerLine, { min: 1, max: 50 }) + nb('Au-delà de combien de poulets le site dit d’appeler', 'maxPoulets', o.maxQuarters / 4, { min: 1, max: 100, pas: 0.25 }) +
        nb('À partir de combien de poulets la commande attend votre accord', 'confirmPoulets', o.confirmQuarters / 4, { min: 0.25, max: 100, pas: 0.25 }) + nb('… ou à partir de quel montant, en euros', 'confirmEuros', o.confirmTotal / 100, { min: 1, max: 100000 }) +
        nb('Le client modifie ou annule jusqu’à, en minutes avant', 'cancelUntil', o.cancelUntil, { max: 1440 }) + nb('« En retard » après, en minutes', 'lateAfter', o.lateAfter, { min: 5, max: 240 }) +
        nb('Pas venu : poulets remis en vente après, en minutes', 'releaseAfter', o.releaseAfter, { min: 10, max: 600 }) + nb('Après combien d’absences un client doit appeler', 'blockAfterNoShows', o.blockAfterNoShows, { max: 20, aide: '0 : jamais.' }) + '</div>' + enregistrer() + '</form>';
    } },
    { cle: 'broche', titre: 'La broche', cap: 'settings.write', resume: function (s) { return s.broche.cook + ' min de cuisson · fournées de ' + s.broche.batch + ' poulets.'; }, corps: function (s) {
      var b = s.broche;
      return '<form data-f="reglage" data-partie="broche" novalidate>' + bascule('Compter les fournées prévues à l’heure, sans confirmation', 'auto', b.auto) + '<p class="boite__aide">Décoché : chaque fournée se confirme d’un geste (« Lancée », « Sortie »), et le Comptoir prévient si l’une tarde.</p><div class="grille2">' +
        nb('Cuisson, en minutes', 'cook', b.cook, { min: 20, max: 240 }) + nb('Fournée lancée d’un geste, en poulets', 'batch', b.batch, { min: 1, max: 60 }) +
        nb('Poulets de chaque fournée gardés pour le comptoir', 'walkin', b.walkin, { max: 30 }) + nb('Prévenir quand il reste combien de poulets libres', 'low', b.low, { max: 30 }) +
        nb('Un poulet sorti reste en vente combien de minutes', 'keep', b.keep, { max: 720, aide: '0 : jusqu’à la fermeture.' }) + '</div>' +
        '<h3 class="label">La journée type</h3><p class="boite__aide">Les fournées prévues chaque jour de la semaine. Un jour précis se change dans La broche.</p>' +
        SEMAINE.map(function (j) { return '<fieldset class="plan" data-plan="' + j[0] + '"><legend>' + j[1] + '</legend><span class="plan__lots">' + (b.plan[j[0]] || []).map(function (x) { return lot(x[0], x[1]); }).join('') + '</span><button class="btn btn--petit" type="button" data-a="plan-ajouter">+ Fournée</button></fieldset>'; }).join('') + enregistrer() + '</form>';
    } },
    { cle: 'messages', titre: 'Messages aux clients', cap: 'settings.write', resume: function (s) { return s.messages.on ? 'Activés.' : 'Coupés : aucun message ne part.'; }, corps: function (s) {
      var m = s.messages;
      return '<form data-f="reglage" data-partie="messages" novalidate>' + bascule('Envoyer des messages aux clients', 'on', m.on) + bascule('Confirmation de commande, avec le lien pour modifier ou annuler', 'confirm', m.confirm) + bascule('« Votre commande est prête »', 'ready', m.ready) +
        bascule('Rappel le matin du retrait, pour une commande prise la veille ou avant', 'reminder', m.reminder) + '<div class="grille2">' + champ('Heure du rappel', 'reminderAt', enHeure(m.reminderAt), { type: 'time', req: true }) + '<span></span>' +
        champ('Aucun SMS après', 'quietFrom', enHeure(m.quietFrom), { type: 'time', req: true }) + champ('ni avant', 'quietTo', enHeure(m.quietTo), { type: 'time', req: true }) + '</div>' +
        bascule('Résumé du matin, par e-mail aux gérants', 'digest', m.digest) + '<div class="grille2">' + champ('Heure du résumé', 'digestAt', enHeure(m.digestAt), { type: 'time', req: true }) + '</div>' + enregistrer() + '</form>';
    } },
    { cle: 'traiteur', titre: 'Traiteur et plateaux repas', cap: 'settings.write', resume: function (s) { var t = s.traiteur || {}; return t.on ? 'Demandes en ligne ouvertes · ' + t.notice + ' h à l’avance au moins.' : 'Demandes en ligne fermées : le site dit d’appeler.'; }, corps: function (s) {
      var t = s.traiteur || { plateau: {} }, p = t.plateau || {}, lignes = function (l) { return (l || []).join('\n'); };
      return '<form data-f="reglage" data-partie="traiteur" novalidate>' + bascule('Le site prend les demandes traiteur (buffet, cocktail, événement)', 'on', t.on) + bascule('Livraison comprise', 'delivery', t.delivery) +
        '<div class="grille2">' + nb('Délai minimum avant l’événement, en heures', 'notice', t.notice == null ? 24 : t.notice, { max: 336 }) + '</div>' +
        '<p class="boite__aide">Les articles de la carte traiteur et leurs prix se changent dans Carte du jour, sous « La carte traiteur ».</p>' +
        '<h3 class="label">Les plateaux repas</h3>' + bascule('Proposer les plateaux repas', 'pOn', p.on) + '<div class="grille2">' + champ('Prix du plateau, en euros', 'pPrix', enEuros(p.price), { req: true, attrs: 'inputmode="decimal" autocomplete="off"' }) + champ('Compris dans chaque plateau', 'includes', p.includes || '', { attrs: 'maxlength="120" autocomplete="off"' }) + '</div>' +
        '<div class="grille2">' + zone('Les entrées, une par ligne', 'entrees', lignes(p.entrees), { rangs: 5, max: 2400 }) + zone('Les plats, un par ligne', 'plats', lignes(p.plats), { rangs: 5, max: 2400 }) + zone('Les desserts, un par ligne', 'desserts', lignes(p.desserts), { rangs: 5, max: 2400 }) + zone('Les boissons, une par ligne', 'boissons', lignes(p.boissons), { rangs: 5, max: 2400 }) + '</div>' + enregistrer() + '</form>';
    } },
    { cle: 'boutique', titre: 'La boutique', cap: 'settings.write', resume: function (s) { return s.shop.address; }, corps: function (s) {
      var b = s.shop;
      return '<form data-f="reglage" data-partie="boutique" novalidate>' + champ('Nom', 'name', b.name, { req: true, attrs: 'maxlength="60" autocomplete="off"' }) + champ('Adresse', 'address', b.address, { attrs: 'maxlength="160" autocomplete="off"' }) +
        '<div class="grille2">' + champ('Téléphone', 'phone', b.phone, { type: 'tel', attrs: 'maxlength="30" autocomplete="off"' }) + champ('E-mail', 'email', b.email, { type: 'email', attrs: 'maxlength="190" autocomplete="off"' }) + '</div>' +
        champ('Adresse du site', 'url', b.url, { type: 'url', attrs: 'maxlength="120" autocomplete="off" placeholder="https://"', aide: 'Elle sert aux liens dans les messages.' }) +
        nb('Effacer un client sans commande depuis combien de mois', 'keepMonths', s.data.keepMonths, { max: 120, aide: '0 : ne jamais effacer automatiquement.' }) + enregistrer() + '</form>';
    } },
    { cle: 'equipe', titre: 'L’équipe', cap: 'team.write', resume: function () { return pl(E.boot.team.filter(function (p) { return p.active; }).length, 'personne') + '.'; }, corps: function () {
      return '<ul class="liste liste--duo">' + E.boot.team.map(function (p) {
        return '<li class="' + (p.active ? '' : 'est-remis') + '"><div><b>' + P(p.name) + '</b><small>' + P(E.boot.roles[p.role] || p.role) + (p.email ? ' · ' + P(p.email) : '') + ' · ' + (p.hasPin ? 'code' : 'pas de code') + (p.hasPwd ? ', mot de passe' : '') + (p.active ? '' : ' · compte fermé') + '</small></div><span class="fin">' + bouton('equipe-modifier', 'Modifier', p.id, 'btn--petit', 'aria-label="Modifier ' + P(p.name) + '"') + '</span></li>';
      }).join('') + '</ul><p class="pli__actions">' + bouton('equipe-ajouter', '+ Ajouter une personne', '', 'btn--plein') + '</p>' +
        '<p class="boite__aide">Gérant : tout. Responsable : le service, la carte, les clients, les chiffres, les fermetures. Équipe : les commandes, la broche et la carte du jour.</p>';
    } },
    { cle: 'appareils', titre: 'Les postes de la boutique', cap: 'team.write', resume: function () { return pl(E.boot.devices.length, 'poste') + '.'; }, corps: function () {
      return '<p class="boite__aide">Sur un poste de la boutique (la tablette du comptoir, le téléphone de la maison), l’équipe entre avec son prénom et son code, sans e-mail ni mot de passe.</p><ul class="liste liste--duo">' +
        (E.boot.devices.map(function (d) { return '<li><div><b>' + P(d.label) + '</b><small>Ajouté le ' + quand(d.at) + '</small></div><span class="fin">' + bouton('poste-retirer', 'Retirer', d.id, 'btn--petit') + '</span></li>'; }).join('') || vide('Aucun poste pour l’instant.')) + '</ul>' +
        '<form data-f="poste" novalidate>' + champ('Nom de cet appareil', 'label', '', { attrs: 'maxlength="40" autocomplete="off" placeholder="Tablette du comptoir"' }) + enregistrer('Faire de cet appareil un poste de la boutique') + '</form>';
    } },
    { cle: 'donnees', titre: 'Données et journal', cap: 'data.read', resume: function () { return 'Chaque geste est inscrit dans un journal qui ne se réécrit pas.'; }, corps: function () {
      return '<p class="boite__aide">Le journal garde chaque commande, chaque geste et son auteur, chaînés les uns aux autres : une modification après coup se voit.</p><p class="choix choix--ligne">' + bouton('journal-verifier', 'Vérifier le journal', '', '') +
        (Coq.mode() === 'demo' ? '' : '<a class="btn" href="' + P(Coq.racine) + 'api/v1/journal/export" download>Exporter le journal</a>') + (Coq.demo() ? bouton('demo-recommencer', 'Recommencer la démonstration', '', '') : '') + '</p><p data-journal role="status"></p>';
    } }
  ];
  DESSINS.reglages = function () {
    var z = $('[data-reglages]'), s = E.boot.settings;
    PLIS.forEach(function (p) {
      if (!peutUn(p.cap)) return;
      var d = $('[data-pli="' + p.cle + '"]', z);
      if (!d) { d = document.createElement('details'); d.className = 'pli'; d.setAttribute('data-pli', p.cle); d.innerHTML = '<summary><span><b>' + P(p.titre) + '</b><small></small></span></summary><div class="pli__corps"></div>'; z.appendChild(d); }
      if (d.hasAttribute('data-sale')) return;
      $('summary small', d).textContent = p.resume(s);
      $('.pli__corps', d).innerHTML = p.corps(s);
    });
    if (E.pliVoulu) { var v = $('[data-pli="' + E.pliVoulu + '"]', z); if (v) { v.open = true; v.scrollIntoView({ block: 'start' }); } E.pliVoulu = null; }
  };
  document.addEventListener('input', function (ev) { var p = ev.target.closest && ev.target.closest('.pli'); if (p && ev.target.closest('form')) p.setAttribute('data-sale', ''); });
  var PARTIES = {
    horaires: function (d) {
      var h = {}; SEMAINE.forEach(function (j) { h[j[0]] = d['o' + j[0]] ? lirePlages(d, j[0], j[1]) : []; });
      return { hours: h, holidays: d.holidays };
    },
    commandes: function (d) {
      var o = { online: !!d.online, step: +d.step, maxQuarters: Math.round(parseFloat(d.maxPoulets) * 4), confirmQuarters: Math.round(parseFloat(d.confirmPoulets) * 4), confirmTotal: Math.round(parseFloat(d.confirmEuros) * 100) };
      ['perSlot', 'lead', 'daysAhead', 'firstAfterOpen', 'lastBeforeClose', 'maxPerLine', 'cancelUntil', 'lateAfter', 'releaseAfter', 'blockAfterNoShows'].forEach(function (k) { o[k] = +d[k]; });
      return { orders: o };
    },
    broche: function (d, form) {
      var b = { auto: !!d.auto, plan: {} };
      ['cook', 'batch', 'walkin', 'low', 'keep'].forEach(function (k) { b[k] = +d[k]; });
      $$('[data-plan]', form).forEach(function (f) {
        b.plan[f.getAttribute('data-plan')] = $$('.lot', f).map(function (l) {
          var h = enMinutes($('[data-plan-h]', l).value), n = entier($('[data-plan-n]', l).value);
          if (h == null || !n) throw refus($('legend', f).textContent + ' : chaque fournée a une heure et un nombre de poulets.');
          return [h, n];
        }).sort(function (a, c) { return a[0] - c[0]; });
      });
      return { broche: b };
    },
    messages: function (d) {
      var m = { on: !!d.on, confirm: !!d.confirm, ready: !!d.ready, reminder: !!d.reminder, digest: !!d.digest };
      ['reminderAt', 'quietFrom', 'quietTo', 'digestAt'].forEach(function (k) { var v = enMinutes(d[k]); if (v == null) throw refus('Une heure manque.'); m[k] = v; });
      return { messages: m };
    },
    traiteur: function (d) {
      var prix = enCentimes(d.pPrix), l = function (t) { return String(t || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
      if (!prix) throw refus('Le prix du plateau n’est pas lisible.');
      return { traiteur: { on: !!d.on, delivery: !!d.delivery, notice: +d.notice, plateau: { on: !!d.pOn, price: prix, includes: d.includes, entrees: l(d.entrees), plats: l(d.plats), desserts: l(d.desserts), boissons: l(d.boissons) } } };
    },
    boutique: function (d) { var b = { name: d.name, address: d.address, phone: d.phone, email: d.email }; if (d.url) b.url = d.url; return { shop: b, data: { keepMonths: +d.keepMonths } }; }
  };
  /** Un formulaire hors de la boîte : même attente, même façon de dire l'erreur. */
  function envoyer(form, bouton, geste, ok) {
    var p = soumettre(form, geste, bouton);
    if (p) p.then(function (x) {
      if (!x.ok) { if (!(x.e && x.e.status === 401)) dire(message(x.e), 'erreur'); return; }
      var pli = form.closest('.pli'); if (pli) pli.removeAttribute('data-sale');
      dire(typeof ok === 'function' ? ok(x.r) : ok);
      recharger();
    });
  }
  F.reglage = function (form, b) { envoyer(form, b, function (d, f) { return appel('POST', '/v1/settings', PARTIES[f.getAttribute('data-partie')](d, f)); }, 'Enregistré.'); };
  F.exception = function (form, b) {
    envoyer(form, b, function (d) {
      if (!d.day) throw refus('La date.');
      var c = { day: d.day, label: d.label || undefined };
      if (d.genre === 'autre') c.hours = lirePlages(d, 'x', 'Ce jour-là'); else c.closed = true;
      return appel('POST', '/v1/exceptions', c);
    }, function (r) { return r.message || 'Jour ajouté.'; });
  };
  A.ferie = function (el) {
    var jour = el.getAttribute('data-jour'), nom = (/\((.+)\)/.exec(el.getAttribute('data-nom')) || [])[1] || 'Jour férié';
    if (!el.hasAttribute('data-ouvert')) return faire(el, function () { return appel('POST', '/v1/exceptions', { day: jour, closed: true, label: nom }); }, function (r) { return r.message || 'Fermé ce jour-là.'; });
    faire(el, function () {
      return (E.boot.settings.hours ? Promise.resolve(E.boot.settings.hours) : appel('GET', '/public/vitrine').then(function (v) { return v.hours; })).then(function (h) {
        var r = h[dateDe(jour).getUTCDay()] || [];
        if (!r.length) throw refus('Ce jour de la semaine est fermé d’habitude : ajoutez ses horaires ci-dessous.');
        return appel('POST', '/v1/exceptions', { day: jour, hours: r, label: nom });
      });
    }, 'Ouvert ce jour-là, aux horaires habituels.');
  };
  CH['genre-jour'] = function (el) { $('[data-autres]', el.form).hidden = el.value !== 'autre'; };
  A['exception-retirer'] = function (el) { faire(el, function () { return appel('DELETE', '/v1/exceptions/' + el.getAttribute('data-jour')); }, 'Jour retiré : les horaires habituels s’appliquent.'); };
  A['plan-ajouter'] = function (el) { var f = el.closest('[data-plan]'); $('.plan__lots', f).insertAdjacentHTML('beforeend', lot(null, E.boot.settings.broche.batch)); f.closest('.pli').setAttribute('data-sale', ''); $('.lot:last-child [data-plan-h]', f).focus(); };
  A['plan-retirer'] = function (el) { var p = el.closest('.pli'); el.closest('.lot').remove(); p.setAttribute('data-sale', ''); };
  function formPersonne(p) {
    var roles = Object.keys(E.boot.roles).map(function (k) { return [k, E.boot.roles[k]]; });
    return '<div class="grille2">' + champ('Prénom', 'name', p ? p.name : '', { req: true, attrs: 'maxlength="60" autocomplete="off"' }) + liste('Rôle', 'role', roles, p ? p.role : 'equipe') + '</div>' +
      '<div class="grille2">' + champ('E-mail', 'email', p ? p.email : '', { type: 'email', attrs: 'maxlength="190" autocomplete="off"', aide: 'Obligatoire pour un gérant ou un responsable.' }) + champ('Téléphone', 'phone', p ? p.phone : '', { type: 'tel', attrs: 'maxlength="30" autocomplete="off"' }) + '</div>';
  }
  A['equipe-ajouter'] = function () {
    ouvrir('Ajouter une personne', formPersonne(null) + '<div class="grille2">' + champ('Code, 4 à 6 chiffres', 'pin', '', { attrs: 'inputmode="numeric" maxlength="6" autocomplete="off"', aide: 'Pour entrer sur un poste de la boutique.' }) +
      champ('Mot de passe', 'password', '', { type: 'password', attrs: 'autocomplete="new-password" maxlength="200"', aide: 'Au moins 10 caractères. Pour entrer avec son e-mail.' }) + '</div>',
      { ok: 'Ajouter', large: true, fermer: 'Annuler', soumettre: function (d) {
        var c = { name: d.name, role: d.role }; ['email', 'phone', 'pin', 'password'].forEach(function (k) { if (d[k]) c[k] = d[k]; });
        return appel('POST', '/v1/team', c).then(function () { dire(d.name + ' fait partie de l’équipe.'); });
      } });
  };
  A['equipe-modifier'] = function (el) {
    var p = E.boot.team.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; if (!p) return;
    ouvrir(p.name, formPersonne(p) + bascule('Compte ouvert', 'active', p.active) + '<div class="choix">' + bouton('secret', p.hasPin ? 'Changer son code' : 'Lui donner un code', p.id, '', 'data-genre="pin" data-nom="' + P(p.name) + '"') +
      bouton('secret', p.hasPwd ? 'Changer son mot de passe' : 'Lui donner un mot de passe', p.id, '', 'data-genre="password" data-nom="' + P(p.name) + '"') + bouton('deconnecter', 'Le déconnecter partout', p.id, '') + '</div>',
      { ok: 'Enregistrer', large: true, fermer: 'Annuler', soumettre: function (d) {
        var c = { name: d.name, active: !!d.active, email: d.email, phone: d.phone }; if (d.role !== p.role) c.role = d.role;
        return appel('POST', '/v1/team/' + p.id, c).then(function () { dire('Enregistré.'); });
      } });
  };
  A.secret = function (el) {
    var id = el.getAttribute('data-id'), pin = el.getAttribute('data-genre') === 'pin', moi = id === E.boot.me.id, nom = el.getAttribute('data-nom');
    ouvrir(pin ? (moi ? 'Mon code' : 'Code de ' + nom) : (moi ? 'Mon mot de passe' : 'Mot de passe de ' + nom),
      pin ? champ('Nouveau code, 4 à 6 chiffres', 'pin', '', { req: true, attrs: 'inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" autocomplete="off"', aide: 'Il sert sur les postes de la boutique.' })
        : (moi && E.boot.me.email ? champ('Mot de passe actuel', 'current', '', { type: 'password', attrs: 'autocomplete="current-password"' }) : '') + champ('Nouveau mot de passe', 'next', '', { req: true, type: 'password', attrs: 'autocomplete="new-password" minlength="10" maxlength="200"', aide: 'Au moins 10 caractères. Les autres appareils sont déconnectés.' }),
      { ok: 'Enregistrer', fermer: 'Annuler', soumettre: function (d) {
        return (pin ? appel('POST', '/v1/team/' + id + '/pin', { pin: d.pin }) : appel('POST', '/v1/team/' + id + '/password', { current: d.current || undefined, next: d.next })).then(function () { dire(pin ? 'Code enregistré.' : 'Mot de passe enregistré.'); });
      } });
  };
  A.deconnecter = function (el) { var id = el.getAttribute('data-id'); faire(el, function () { return appel('POST', '/v1/team/' + id + '/signout', {}); }, 'Déconnecté de tous les appareils.').then(function () { fermer(); if (id === E.boot.me.id) { E.boot = null; entree(); } }); };
  F.poste = function (form, b) { envoyer(form, b, function (d) { return appel('POST', '/v1/devices', { label: d.label || undefined }); }, 'Cet appareil est un poste de la boutique : l’équipe peut y entrer avec son code.'); };
  A['poste-retirer'] = function (el) { faire(el, function () { return appel('DELETE', '/v1/devices/' + el.getAttribute('data-id')); }, 'Poste retiré.'); };
  A['journal-verifier'] = function (el) {
    var z = $('[data-journal]');
    el.disabled = true;
    appel('GET', '/v1/journal/verify').then(function (r) { z.textContent = r.ok ? 'Journal intact : ' + pl(r.count, 'entrée') + ', chaîne vérifiée.' : 'Le journal a été modifié à l’entrée ' + r.brokenAt + ' (' + r.reason + '). Prévenez la personne qui s’occupe du site.'; z.className = r.ok ? 'bon' : 'mauvais'; },
      function (e) { dire(message(e), 'erreur'); }).then(function () { el.disabled = false; });
  };
  A['demo-recommencer'] = function (el) { el.disabled = true; Coq.recommencer().then(function () { location.hash = ''; location.reload(); }, function (e) { el.disabled = false; dire(message(e), 'erreur'); }); };

  /* ═════ Plus : le reste du Comptoir sur téléphone, et son propre compte ═════ */
  DESSINS.plus = function () {
    var m = E.boot.me;
    $('[data-plus-titre]').textContent = m.name;
    $('[data-plus-sous]').textContent = m.roleLabel + (m.email ? ' · ' + m.email : '');
    $('[data-compte]').innerHTML = '<h2 class="label">Mon compte</h2><div class="choix">' + bouton('secret', m.hasPin ? 'Changer mon code' : 'Choisir mon code', m.id, '', 'data-genre="pin"') + (m.email ? bouton('secret', 'Changer mon mot de passe', m.id, '', 'data-genre="password"') : '') +
      bouton('deconnecter', 'Me déconnecter de tous mes appareils', m.id, '') + bouton('sortir', 'Se déconnecter', '', 'btn--plein') + '</div>' +
      (Coq.demo() ? '<h2 class="label">Démonstration</h2><p class="boite__aide">Boutique fictive. Vous pouvez tout essayer, puis repartir de zéro.</p><div class="choix">' + bouton('demo-recommencer', 'Recommencer la démonstration', '', '') + '</div>' : '');
  };
  A.sortir = function (el) { el.disabled = true; Coq.api('POST', '/auth/logout', {}).then(function () { E.boot = null; E.auj = null; location.hash = ''; entree(); }, function (e) { el.disabled = false; dire(message(e), 'erreur'); }); };

  /* ═════ L'entrée : les gestes ═════ */
  A['entree-reessayer'] = function () { eCorps.innerHTML = '<p class="entree__attente" role="status">Ouverture du Comptoir…</p>'; entree(); };
  A['entree-email'] = function () { dEntree('email'); };
  A['entree-personnes'] = function () { dEntree('personnes'); };
  A['entree-personne'] = function (el) { codePour = { id: el.getAttribute('data-id'), nom: el.getAttribute('data-nom') }; dEntree('code'); };
  A['entree-demo'] = function (el) { var d = E.qui.demo; entrer(function () { return Coq.api('POST', '/auth/login', { email: d.email, password: d.password }); }, el); };
  A['code-touche'] = function (el) { if (codeTape.length < 6) codeTape += el.getAttribute('data-n'); erreurEntree(''); dCode(); };
  A['code-effacer'] = function () { codeTape = codeTape.slice(0, -1); dCode(); };
  F.entrer = function (form, b) { if (!form.checkValidity()) return form.reportValidity(); entrer(function () { return Coq.api('POST', '/auth/login', { email: form.email.value.trim(), password: form.password.value }); }, b); };
  F['entrer-code'] = function (form, b) { if (codeTape.length < 4) return erreurEntree('Le code fait 4 à 6 chiffres.'); entrer(function () { return Coq.api('POST', '/auth/pin', { id: codePour.id, pin: codeTape }); }, b); };
  F.installer = function (form, b) { if (!form.checkValidity()) return form.reportValidity(); entrer(function () { return Coq.api('POST', '/auth/setup', { key: form.key.value, name: form.name.value.trim(), email: form.email.value.trim(), password: form.password.value }); }, b); };
  document.addEventListener('keydown', function (ev) {
    if (!$('[data-code-points]') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/^\d$/.test(ev.key)) { if (codeTape.length < 6) codeTape += ev.key; erreurEntree(''); dCode(); ev.preventDefault(); }
    else if (ev.key === 'Backspace') { codeTape = codeTape.slice(0, -1); dCode(); ev.preventDefault(); }
  });

  /* ═════ Les gestes, tous par délégation ═════ */
  A.fermer = fermer;
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-a]');
    if (!el) return;
    var f = A[el.getAttribute('data-a')];
    if (!f) return;
    ev.preventDefault();
    f(el);
  });
  document.addEventListener('submit', function (ev) {
    var n = ev.target.getAttribute('data-f');
    if (!n || !F[n]) return;
    ev.preventDefault();
    F[n](ev.target, ev.submitter || $('button[type=submit]', ev.target));
  });
  document.addEventListener('change', function (ev) { var n = ev.target.getAttribute && ev.target.getAttribute('data-ch'); if (n && CH[n]) CH[n](ev.target); });

  entree();
})();
