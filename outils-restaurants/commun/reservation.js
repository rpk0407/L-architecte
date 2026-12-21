/* Réservation Zenchef et mesure des actions — commun aux sites du groupe. Aucune dépendance.
   Fichier copié par outils-restaurants/configurer.mjs : modifiez la source, pas la copie.

   1. Mode « page » (par défaut) : les boutons « Réserver » ouvrent la page de réservation Zenchef dans la
      fenêtre du site, préremplie (personnes, jour). C'est le comportement de site.js : rien à faire ici.
   2. Mode « sdk » : le module officiel Zenchef (le code à copier depuis Paramètres › Widget de l'interface
      Zenchef, collé dans outils-restaurants/zenchef/<site>.html) s'ouvre à la place, sur chaque bouton.
   3. Sans identifiant Zenchef (rid) : les boutons « Réserver » appellent le restaurant. Aucune réservation
      ne part vers une page qui n'existe pas.
   4. Les actions qui comptent sont poussées dans dataLayer (Google Tag Manager les lit si le visiteur l'a
      accepté ; sinon rien ne quitte le navigateur) : reservation_ouverture, reservation_confirmee, appel,
      demande_sms, itineraire, menu, reseau_social. */
(() => {
  'use strict';
  const conf = (() => { try { return JSON.parse(document.getElementById('config-site').textContent); } catch (e) { return {}; } })();
  const z = conf.zenchef || {};
  const w = window;
  w.dataLayer = w.dataLayer || [];
  const suivre = (event, params) => {
    w.dataLayer.push(Object.assign({ event }, params || {}));
    if (!(conf.mesure && conf.mesure.gtm) && typeof w.gtag === 'function') w.gtag('event', event, params || {});
  };
  const section = (el) => { const s = el.closest('section[id], header, footer, dialog'); return s ? (s.id || s.tagName.toLowerCase()) : 'page'; };
  const RESA = '[data-book], [data-fete-resa], [data-reserver], a[href*="bookings.zenchef.com/results"]';

  // Mesure des actions (aucun effet sans outil de mesure accepté)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a, button');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (a.matches(RESA)) suivre('reservation_ouverture', { emplacement: section(a) });
    else if (href.startsWith('tel:')) suivre('appel', { emplacement: section(a) });
    else if (href.startsWith('sms:')) suivre('demande_sms', { emplacement: section(a) });
    else if (/google\.[a-z.]+\/maps|maps\.apple|openstreetmap/.test(href)) suivre('itineraire', { emplacement: section(a) });
    else if (/userdocs\.zenchef\.com|\.pdf($|\?)/.test(href)) suivre('menu', { emplacement: section(a) });
    else if (/instagram\.com|facebook\.com|tiktok\.com/.test(href)) suivre('reseau_social', { reseau: new URL(href, location.href).hostname });
  }, true);

  // Sans identifiant Zenchef : on appelle
  if (!z.rid && conf.telephone) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest(RESA);
      if (!a || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      location.href = `tel:${conf.telephone}`;
    }, true);
    document.querySelectorAll(RESA).forEach((a) => { if (a.tagName === 'A') a.href = `tel:${conf.telephone}`; });
    return;
  }

  // Mode « sdk » : le module officiel Zenchef s'ouvre sur chaque bouton « Réserver »
  if (z.mode === 'sdk') {
    const declencheur = document.createElement('button');
    declencheur.type = 'button';
    declencheur.hidden = true;
    declencheur.setAttribute('data-zc-action', 'open');
    document.body.append(declencheur);
    document.addEventListener('click', (e) => {
      const a = e.target.closest(RESA);
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      declencheur.click();
    }, true);
  }

  // Réservation confirmée dans le module officiel (événement du SDK Zenchef)
  // (le détail de l'événement peut contenir des données personnelles : il n'est jamais transmis)
  const confirmee = () => suivre('reservation_confirmee', { source: 'zenchef' });
  w.addEventListener('zc-widget-booking-completed', confirmee);
  document.addEventListener('zc-widget-booking-completed', confirmee);
})();
