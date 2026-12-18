/* Coq en Stock · la page du client : sa commande, l'heure à changer, l'annulation.
   Le lien reçu par SMS porte un code signé par le serveur : lui seul ouvre cette page, sans compte ni mot de passe. */
(function () {
  'use strict';
  var Coq = window.Coq, $ = function (s) { return document.querySelector(s); }, P = Coq.propre, H = Coq.heure;
  var page = $('[data-page]'), jeton = (/[?&]c=([^&#]+)/.exec(location.search) || [])[1];
  jeton = jeton ? decodeURIComponent(jeton) : '';
  var o = null, jours = [], vue = 'ticket', choix = { jour: null, creneau: null }, souci = '', bravo = '', envoi = false;
  var TEL = '<a href="tel:+33491911840">04 91 91 18 40</a>';
  var MOTS = {
    pending: ['En attente de notre confirmation', 'Pour une commande de cette taille, on vous confirme très vite par SMS.'],
    todo: ['Réservé au comptoir', ''],
    ready: ['C’est prêt', 'Votre commande vous attend au comptoir. On vous la garde au chaud.'],
    done: ['Remise', 'Merci, et à bientôt.'],
    cancelled: ['Annulée', 'Cette commande est annulée. Rien n’est dû.'],
    noshow: ['Non retirée', 'On vous a attendu. Si c’est une erreur, appelez-nous.']
  };
  var chemin = function (suite) { return '/public/orders/' + encodeURIComponent(jeton) + (suite || ''); };

  function charger(silence) {
    if (!jeton) { perdu(); return; }
    Coq.api('GET', chemin()).then(function (r) { o = r.order; jours = r.days || []; if (vue === 'ticket' || !o.mayChange) { vue = 'ticket'; } peindre(); }, function (e) {
      if (e.status === 404) perdu(); else if (!silence || !o) page.innerHTML = '<p class="suivi__note">' + P(e.message) + ' Vous pouvez aussi appeler le ' + TEL + '.</p>';
    });
    Coq.api('GET', '/public/vitrine').then(function (v) { var e = $('[data-etat]'); e.classList.toggle('est-ouvert', v.shop.open); $('[data-etat-court]').textContent = v.shop.short; }, function () {});
  }
  function perdu() { page.innerHTML = '<h1 class="suivi__titre">Ce lien <em>n’est plus valable.</em></h1><p class="suivi__note">Vérifiez le lien reçu par SMS. Une question sur une commande ? Appelez le ' + TEL + '.</p><div class="suivi__actions"><a class="btn btn--plein" href="index.html">Revenir au site</a></div>'; }

  function ticket() {
    var m = MOTS[o.status] || MOTS.todo, clos = o.status === 'cancelled' || o.status === 'noshow';
    var mot = m[1] || 'Retrait ' + P(o.when) + ' à ' + H(o.slot) + ', au comptoir, ' + P(o.shop.address.split(',')[0]) + '.';
    if (o.delay && (o.status === 'todo' || o.status === 'pending')) mot += ' La broche a pris ' + o.delay + ' minutes de retard : comptez plutôt ' + H(o.slot + o.delay) + '.';
    return '<div class="ticket' + (clos ? ' est-clos' : '') + '"><p class="label">' + m[0] + '</p><p class="ticket__heure">' + H(o.slot) + '</p>' +
      '<p class="fin__mot">' + P(o.date) + '<em>.</em></p><p class="fin__quand">' + mot + '</p>' +
      '<ul class="ticket__lignes">' + o.lines.map(function (l) { return '<li><span>' + l.q + ' × ' + P(l.n) + (l.k === 'entier' && o.cut === 'decoupe' ? ' · découpé' : '') + '</span><span>' + Coq.euro(l.q * l.p) + '</span></li>'; }).join('') + '</ul>' +
      '<p class="ticket__total"><span class="label">' + (o.status === 'done' ? 'Réglé sur place' : clos ? 'Total' : 'À régler sur place') + '</span><b>' + Coq.euro(o.total) + '</b></p></div>' +
      '<p class="fin__code">Votre code <b>' + P(o.code) + '</b><span>' + P(o.name) + '</span></p>';
  }
  function peindre() {
    var h = '', vivant = o.status === 'pending' || o.status === 'todo';
    if (vue === 'heure') {
      var visibles = jours.filter(function (j) { return j.slots.length && !j.problems.length; }).slice(0, 3);
      if (!visibles.some(function (j) { return j.day === choix.jour; })) { choix.jour = visibles.length ? (visibles.filter(function (j) { return j.day === o.day; })[0] || visibles[0]).day : null; choix.creneau = null; }
      var j = visibles.filter(function (x) { return x.day === choix.jour; })[0];
      var groupe = function (titre, liste) {
        return !liste.length ? '' : '<p class="creneaux__titre">' + titre + '</p><div class="creneaux" role="radiogroup" aria-label="' + titre + '">' + liste.map(function (x) {
          var ici = j.day === o.day && x.m === o.slot;
          return '<button type="button" role="radio" aria-checked="' + (x.m === choix.creneau) + '" data-creneau="' + x.m + '"' + (x.ok && !ici ? '' : ' disabled') + '>' + H(x.m) + '</button>';
        }).join('') + '</div>';
      };
      h = '<h1 class="suivi__titre">Une autre <em>heure ?</em></h1><p class="panier__lieu">Aujourd’hui : ' + P(o.when) + ' à ' + H(o.slot) + '.</p>' +
        (!j ? '<p class="suivi__note">Pas d’autre créneau en ligne pour cette commande. Appelez le ' + TEL + '.</p>' :
          '<div class="jours" role="radiogroup" aria-label="Jour du retrait">' + visibles.map(function (x) { return '<button type="button" role="radio" aria-checked="' + (x.day === choix.jour) + '" data-jour="' + x.day + '">' + P(x.label.split(' ')[0]) + '</button>'; }).join('') + '</div>' +
          groupe('Pour le déjeuner', j.slots.filter(function (x) { return x.m < 900; })) + groupe('Pour le soir', j.slots.filter(function (x) { return x.m >= 900; }))) +
        (souci ? '<p class="panier__alerte" role="alert">' + P(souci) + '</p>' : '') +
        '<div class="suivi__actions"><button class="btn btn--plein btn--large" type="button" data-deplacer' + (choix.creneau === null || envoi ? ' disabled' : '') + '>' + (envoi ? 'Un instant…' : choix.creneau === null ? 'Choisissez une heure' : 'Déplacer à ' + H(choix.creneau)) + '</button>' +
        '<button class="lien" type="button" data-retour>Garder ' + H(o.slot) + '</button></div>';
    } else if (vue === 'annuler') {
      h = '<h1 class="suivi__titre">Annuler <em>cette commande ?</em></h1>' + ticket() + (souci ? '<p class="panier__alerte" role="alert">' + P(souci) + '</p>' : '') +
        '<div class="suivi__actions suivi__actions--2"><button class="btn" type="button" data-retour>Non, je la garde</button><button class="btn btn--plein" type="button" data-oui' + (envoi ? ' disabled' : '') + '>' + (envoi ? 'Un instant…' : 'Oui, annuler') + '</button></div>';
    } else {
      var titre = { pending: 'Bien <em>reçu.</em>', todo: 'C’est <em>noté.</em>', ready: 'C’est <em>prêt.</em>', done: 'Bon <em>appétit.</em>', cancelled: 'Commande <em>annulée.</em>', noshow: 'On vous a <em>attendu.</em>' }[o.status] || 'Votre <em>commande.</em>';
      h = '<h1 class="suivi__titre">' + titre + '</h1>' + (bravo ? '<p class="panier__alerte" role="status">' + P(bravo) + '</p>' : '') + ticket();
      if (vivant && o.mayChange) h += '<div class="suivi__actions suivi__actions--2"><button class="btn" type="button" data-heure>Changer l’heure</button><button class="btn" type="button" data-annuler>Annuler</button></div>';
      else if (vivant) h += '<p class="suivi__note">À moins de ' + o.cancelUntil + ' minutes du retrait, un changement se fait par téléphone : ' + TEL + '.</p>';
      if (o.status !== 'cancelled' && o.status !== 'noshow' && o.status !== 'done') h += '<div class="suivi__actions"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=95+rue+de+la+R%C3%A9publique+13002+Marseille" target="_blank" rel="noopener">Itinéraire</a></div>';
      else h += '<div class="suivi__actions"><a class="btn btn--plein" href="index.html#aujourdhui">Commander à nouveau</a></div>';
      if (Coq.demo()) h += '<p class="suivi__note">Démonstration : cette commande vit dans la boutique d’essai, elle n’arrive pas chez Coq en Stock.</p>';
    }
    page.innerHTML = h;
  }
  function refus(e) { envoi = false; souci = e.message; if (e.status === 404) { perdu(); return; } charger(true); peindre(); }

  page.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !o) return;
    if (b.hasAttribute('data-heure')) { vue = 'heure'; souci = bravo = ''; choix = { jour: null, creneau: null }; peindre(); }
    if (b.hasAttribute('data-annuler')) { vue = 'annuler'; souci = bravo = ''; peindre(); }
    if (b.hasAttribute('data-retour')) { vue = 'ticket'; souci = ''; peindre(); }
    if (b.hasAttribute('data-jour')) { choix.jour = b.getAttribute('data-jour'); choix.creneau = null; souci = ''; peindre(); }
    if (b.hasAttribute('data-creneau')) { choix.creneau = +b.getAttribute('data-creneau'); souci = ''; peindre(); }
    if (b.hasAttribute('data-deplacer') && choix.creneau !== null && !envoi) {
      envoi = true; peindre();
      Coq.api('POST', chemin('/move'), { day: choix.jour, slot: choix.creneau }).then(function () { envoi = false; vue = 'ticket'; bravo = 'C’est déplacé. Un SMS vous le confirme.'; charger(); }, refus);
    }
    if (b.hasAttribute('data-oui') && !envoi) {
      envoi = true; peindre();
      Coq.api('POST', chemin('/cancel'), {}).then(function () { envoi = false; vue = 'ticket'; bravo = ''; charger(); }, refus);
    }
    window.scrollTo(0, 0);
  });
  charger();
  setInterval(function () { if (document.visibilityState !== 'hidden' && vue === 'ticket' && o) charger(true); }, 45000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState !== 'hidden' && vue === 'ticket' && o) charger(true); });
})();
