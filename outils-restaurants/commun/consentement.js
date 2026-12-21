/* Consentement aux cookies — commun aux sites du groupe. Aucune dépendance.
   Fichier copié par outils-restaurants/configurer.mjs : modifiez la source, pas la copie.

   Règles (CNIL, lignes directrices et recommandation du 17 septembre 2020) :
   - aucun traceur soumis au consentement n'est déposé ni chargé avant un choix ;
   - « Tout refuser » est aussi visible et aussi simple que « Tout accepter » ;
   - le choix est gardé 6 mois, puis redemandé ; il se modifie à tout moment (« Gérer mes cookies ») ;
   - sans outil de mesure configuré, aucun bandeau : le site ne dépose alors aucun traceur soumis au consentement.

   Catégories :
   - mesure : Google Tag Manager ou Google Analytics 4, si un identifiant est renseigné (config « mesure ») ;
   - contenus : contenus de tiers (le plan OpenStreetMap). Il se charge aussi d'un simple clic sur le plan. */
(() => {
  'use strict';
  const conf = (() => { try { return JSON.parse(document.getElementById('config-site').textContent); } catch (e) { return {}; } })();
  const mesure = conf.mesure || {};
  const aMesure = !!(mesure.gtm || mesure.ga4);
  const CLE = 'consentement-v1', DUREE = 182 * 864e5;
  const w = window;
  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  w.gtag = w.gtag || gtag;

  // Google Consent Mode v2 : tout est refusé par défaut, avant le moindre chargement
  if (aMesure) {
    w.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', functionality_storage: 'granted', security_storage: 'granted', wait_for_update: 500 });
  }

  const lire = () => {
    try {
      const v = JSON.parse(localStorage.getItem(CLE));
      if (v && Date.now() - v.date < DUREE) return v;
    } catch (e) { /* stockage indisponible */ }
    return null;
  };
  const ecrire = (choix) => {
    const v = { mesure: !!choix.mesure, contenus: !!choix.contenus, date: Date.now() };
    try { localStorage.setItem(CLE, JSON.stringify(v)); } catch (e) { /* ignore */ }
    return v;
  };

  let mesureChargee = false;
  function chargerMesure() {
    if (mesureChargee || !aMesure) return;
    mesureChargee = true;
    w.gtag('consent', 'update', { analytics_storage: 'granted' });
    const s = document.createElement('script');
    s.async = true;
    if (mesure.gtm) {
      w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(mesure.gtm)}`;
    } else {
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(mesure.ga4)}`;
      w.gtag('js', new Date());
      w.gtag('config', mesure.ga4, { anonymize_ip: true });
    }
    document.head.append(s);
  }
  function chargerContenus() {
    document.querySelectorAll('[data-contenu-tiers]').forEach(ouvrirContenu);
  }
  function ouvrirContenu(boite) {
    const f = boite.querySelector('iframe[data-src]');
    if (f && !f.src) { f.src = f.dataset.src; boite.classList.add('est-charge'); }
  }
  function appliquer(v) {
    if (v.mesure) chargerMesure();
    if (v.contenus) chargerContenus();
    document.dispatchEvent(new CustomEvent('consentement', { detail: v }));
  }

  // Le plan : un clic suffit à le charger (c'est une demande explicite du visiteur)
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-contenu-tiers] [data-contenu-ouvrir]');
    if (!b) return;
    ouvrirContenu(b.closest('[data-contenu-tiers]'));
    const v = lire();
    ecrire({ mesure: v ? v.mesure : false, contenus: true });
  });

  /* ---------- Le bandeau ---------- */
  let bandeau = null;
  function construire() {
    if (bandeau) return bandeau;
    bandeau = document.createElement('section');
    bandeau.className = 'cs';
    bandeau.setAttribute('role', 'region');
    bandeau.setAttribute('aria-label', 'Vos choix sur les cookies');
    bandeau.innerHTML = `
      <div class="cs__in">
        <p class="cs__titre">Vos choix, simplement</p>
        <p class="cs__texte">Avec votre accord, nous mesurons la fréquentation du site pour l’améliorer. Les cookies nécessaires (réservation, vos préférences) restent actifs. Vous pouvez changer d’avis à tout moment depuis « Gérer mes cookies », en bas de page. <a href="/politique-cookies/">En savoir plus</a></p>
        <div class="cs__details" hidden>
          <label class="cs__ligne"><span><b>Nécessaires</b><small>Réservation, sécurité, mémorisation de vos choix. Toujours actifs.</small></span><input type="checkbox" checked disabled></label>
          <label class="cs__ligne"><span><b>Mesure d’audience</b><small>Statistiques de visite anonymisées (Google Analytics), pour améliorer le site.</small></span><input type="checkbox" data-cs="mesure"></label>
          <label class="cs__ligne"><span><b>Contenus de tiers</b><small>Le plan d’accès (OpenStreetMap).</small></span><input type="checkbox" data-cs="contenus"></label>
        </div>
        <div class="cs__actions">
          <button type="button" class="cs__btn" data-cs-refuser>Tout refuser</button>
          <button type="button" class="cs__btn cs__btn--lien" data-cs-perso aria-expanded="false">Personnaliser</button>
          <button type="button" class="cs__btn cs__btn--valider" data-cs-valider hidden>Enregistrer mes choix</button>
          <button type="button" class="cs__btn" data-cs-accepter>Tout accepter</button>
        </div>
      </div>`;
    document.body.append(bandeau);
    const details = bandeau.querySelector('.cs__details');
    const perso = bandeau.querySelector('[data-cs-perso]');
    const valider = bandeau.querySelector('[data-cs-valider]');
    const cases = (k) => bandeau.querySelector(`[data-cs="${k}"]`);
    if (!document.querySelector('[data-contenu-tiers]')) cases('contenus').closest('.cs__ligne').remove();
    const fermer = (v) => { appliquer(ecrire(v)); bandeau.classList.remove('est-ouvert'); bandeau.hidden = true; };
    bandeau.querySelector('[data-cs-refuser]').addEventListener('click', () => fermer({ mesure: false, contenus: false }));
    bandeau.querySelector('[data-cs-accepter]').addEventListener('click', () => fermer({ mesure: true, contenus: true }));
    valider.addEventListener('click', () => fermer({ mesure: cases('mesure').checked, contenus: cases('contenus') ? cases('contenus').checked : false }));
    perso.addEventListener('click', () => {
      const ouvert = details.hidden;
      details.hidden = !ouvert; valider.hidden = !ouvert;
      perso.setAttribute('aria-expanded', String(ouvert));
    });
    return bandeau;
  }
  function ouvrir() {
    const b = construire();
    const v = lire();
    const m = b.querySelector('[data-cs="mesure"]'), c = b.querySelector('[data-cs="contenus"]');
    if (m) m.checked = !!(v && v.mesure);
    if (c) c.checked = !!(v && v.contenus);
    b.hidden = false;
    requestAnimationFrame(() => b.classList.add('est-ouvert'));
    b.querySelector('[data-cs-refuser]').focus({ preventScroll: true });
  }

  const pret = () => {
    const v = lire();
    if (v) appliquer(v);
    else if (aMesure) ouvrir();
    // « Gérer mes cookies » n'apparaît que s'il y a quelque chose à gérer
    document.querySelectorAll('[data-consentement-ouvrir]').forEach((a) => {
      if (!aMesure) return;
      a.hidden = false;
      a.addEventListener('click', (e) => { e.preventDefault(); ouvrir(); });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pret); else pret();
})();
