/* Coq en Stock · la carte traiteur : on compose une demande (lignes de la carte, plateaux repas), le serveur la chiffre
   et elle arrive dans « Réceptions » du Comptoir. Ce n'est pas une commande ferme : l'équipe rappelle et confirme le devis. */
(function () {
  'use strict';
  var Coq = window.Coq, P = Coq.propre, E = function (c) { return Coq.euro(c).replace(' ', '\u00a0'); };
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var carte = null, parId = {}, etape = 1, envoi = false, essai = null, recu = null, souci = '', nPlateau = 1;
  var d = { lignes: {}, plateaux: [] };            /* la demande : { id: quantité }, [{ e, p, d, b, q }] */
  try { var garde = JSON.parse(sessionStorage.getItem('traiteur') || 'null'); if (garde && garde.lignes && garde.plateaux) d = garde; } catch (e) {}
  var panier = $('[data-panier]'), voile = $('[data-voile]'), dernier = null;

  var unite = function (u) { return /^\d+$/.test(u) ? (u === '1' ? 'l’unité' : 'par ' + u) : u; };
  var slug = function (t) { return 'r-' + t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'); };
  function nombre() { return Object.keys(d.lignes).reduce(function (n, k) { return n + d.lignes[k]; }, 0) + d.plateaux.reduce(function (n, x) { return n + x.q; }, 0); }
  function total() {
    return Object.keys(d.lignes).reduce(function (t, k) { return t + d.lignes[k] * parId[k].price; }, 0) + (carte.plateau ? d.plateaux.reduce(function (t, x) { return t + x.q * carte.plateau.price; }, 0) : 0);
  }
  function garder() { try { sessionStorage.setItem('traiteur', JSON.stringify(d)); } catch (e) {} }

  /* ───── La carte ───── */
  function pas(id) {
    var q = d.lignes[id] || 0, nom = P(parId[id].name);
    return q ? '<span class="t-pas"><button type="button" data-moins="' + id + '" aria-label="Retirer ' + nom + '">−</button><span>' + q + '</span><button type="button" data-plus="' + id + '" aria-label="Ajouter ' + nom + '">+</button></span>'
      : '<span class="t-pas t-pas--vide"><button type="button" data-plus="' + id + '" aria-label="Ajouter ' + nom + ' à ma demande">+</button></span>';
  }
  function peindreCarte() {
    $('[data-rubriques]').innerHTML = carte.groups.map(function (g) {
      var n = g.items.reduce(function (t, it) { return t + (d.lignes[it.id] || 0); }, 0);
      return '<a href="#' + slug(g.title) + '">' + P(g.title) + (n ? '<i>' + n + '</i>' : '') + '</a>';
    }).join('') + (carte.plateau ? '<a href="#plateaux">Plateaux repas' + (d.plateaux.length ? '<i>' + d.plateaux.reduce(function (n, x) { return n + x.q; }, 0) + '</i>' : '') + '</a>' : '');
    $('[data-carte]').innerHTML = carte.groups.map(function (g) {
      return '<div class="t-rubrique" id="' + slug(g.title) + '"><h2>' + P(g.title) + '<small>' + g.items.length + ' propositions</small></h2><ul>' + g.items.map(function (it) {
        return '<li data-ligne="' + it.id + '"' + (d.lignes[it.id] ? ' class="est-pris"' : '') + '><b>' + P(it.name) + '</b><span class="gris">' + P(unite(it.unit)) + '</span><span class="prix">' + E(it.price) + '</span>' + pas(it.id) + '</li>';
      }).join('') + '</ul></div>';
    }).join('') || '<p class="t-attente">La carte traiteur n’est pas en ligne pour le moment. Appelez le ' + P(carte.phone) + '.</p>';
  }
  function repeindreLigne(id) {
    var li = $('[data-ligne="' + id + '"]'); if (!li) return;
    li.classList.toggle('est-pris', !!d.lignes[id]); $('.t-pas', li).outerHTML = pas(id);
    var g = carte.groups.filter(function (x) { return x.items.some(function (it) { return it.id === id; }); })[0], a = $('[data-rubriques] a[href="#' + slug(g.title) + '"]');
    var n = g.items.reduce(function (t, it) { return t + (d.lignes[it.id] || 0); }, 0);
    a.innerHTML = P(g.title) + (n ? '<i>' + n + '</i>' : '');
  }
  function changer(id, pasDe) {
    var q = Math.max(0, Math.min(500, (d.lignes[id] || 0) + pasDe));
    if (q) d.lignes[id] = q; else delete d.lignes[id];
    essai = null; garder(); repeindreLigne(id); peindreBarre(); if (!panier.hidden) peindrePanier();
  }

  /* ───── Le plateau repas ───── */
  function peindrePlateau() {
    var pl = carte.plateau, zone = $('[data-plateau]');
    zone.hidden = !pl; if (!pl) return;
    $('[data-plateau-prix]').textContent = E(pl.price);
    $('[data-plateau-formule]').textContent = '1 entrée + 1 plat chaud + 1 dessert + 1 boisson' + (pl.includes ? ' + ' + pl.includes : '') + '.';
    [['e', pl.entrees], ['p', pl.plats], ['d', pl.desserts], ['b', pl.boissons]].forEach(function (x) {
      $('[data-choix="' + x[0] + '"]').innerHTML = (x[1] || []).map(function (n) { return '<option>' + P(n) + '</option>'; }).join('');
    });
    $('[data-marche-delai]').textContent = carte.notice >= 48 ? '48 heures avant, au plus tard.' : carte.notice > 0 ? '24 à 48 heures avant.' : 'La veille de préférence.';
  }

  /* ───── La demande ───── */
  function peindreBarre() {
    var n = nombre(), b = $('[data-barre]');
    b.hidden = !n || !panier.hidden;
    $('[data-barre-n]').textContent = n + (n > 1 ? ' articles' : ' article'); $('[data-barre-total]').textContent = E(total());
  }
  function lignesTexte() {
    return Object.keys(d.lignes).map(function (k) { var it = parId[k]; return { n: d.lignes[k] + ' × ' + it.name, s: unite(it.unit), t: d.lignes[k] * it.price, moins: 'data-moins="' + k + '"', plus: 'data-plus="' + k + '"', q: d.lignes[k] }; })
      .concat(d.plateaux.map(function (x, i) { return { n: x.q + ' × Plateau repas', s: [x.e, x.p, x.d, x.b].join(' · '), t: x.q * carte.plateau.price, moins: 'data-pmoins="' + i + '"', plus: 'data-pplus="' + i + '"', q: x.q }; }));
  }
  function pret() { return !!$('[data-jour]').value && !!$('[data-prenom]').value.trim() && $('[data-tel]').value.replace(/\D/g, '').length >= 10; }
  function peindrePanier() {
    var n = nombre(), suite = $('[data-suite]'), retour = $('[data-retour]'), pied = $('.panier__total'), alerte = $('[data-alerte]');
    $$('[data-vue]').forEach(function (v) { v.hidden = v.getAttribute('data-vue') !== String(etape); });
    $$('[data-etapes] li').forEach(function (l, i) { l.classList.toggle('fait', i < etape); });
    $('[data-panier-titre]').textContent = etape === 3 ? 'Bien reçu' : 'Votre demande';
    $('[data-vide]').hidden = !!n;
    $('[data-lignes]').innerHTML = lignesTexte().map(function (l) {
      return '<li><div><b>' + P(l.n.replace(/^\d+ × /, '')) + '</b><small>' + P(l.s) + '</small></div><span class="qte"><button type="button" ' + l.moins + ' aria-label="Un de moins">−</button><span>' + l.q + '</span><button type="button" ' + l.plus + ' aria-label="Un de plus">+</button></span><span>' + E(l.t) + '</span></li>';
    }).join('');
    $('[data-total]').textContent = E(total());
    retour.hidden = etape !== 2; pied.hidden = etape === 3;
    alerte.hidden = etape === 3 || !souci; alerte.textContent = souci;
    if (etape === 1) { suite.textContent = 'Où et quand ?'; suite.disabled = !n; }
    if (etape === 2) { suite.textContent = envoi ? 'Un instant…' : 'Envoyer la demande · ' + E(total()); suite.disabled = envoi || !n || !pret(); }
    if (etape === 3 && recu) {
      $('[data-fin-code]').textContent = recu.code; $('[data-fin-prenom]').textContent = recu.prenom + '.';
      $('[data-fin-quand]').textContent = 'Votre demande pour ' + recu.quand + ' est entre nos mains.';
      $('[data-fin-lignes]').innerHTML = recu.lignes.map(function (l) { return '<li><span>' + P(l.n) + '</span><span>' + E(l.t) + '</span></li>'; }).join('');
      $('[data-fin-total]').textContent = E(recu.estimate);
      $('[data-fin-demo]').hidden = !Coq.demo(); $('[data-fin-suite]').hidden = false;
      suite.textContent = 'Fermer'; suite.disabled = false;
    }
  }
  function ouvrir() { dernier = document.activeElement; if (etape === 3) etape = 1; panier.hidden = false; voile.hidden = false; document.body.style.overflow = 'hidden'; peindrePanier(); peindreBarre(); $('.fermer', panier).focus(); }
  function fermer() {
    panier.hidden = true; voile.hidden = true; document.body.style.overflow = '';
    if (etape === 3) { d = { lignes: {}, plateaux: [] }; etape = 1; recu = null; souci = ''; garder(); peindreCarte(); }
    peindreBarre(); if (dernier) dernier.focus();
  }
  function envoyer() {
    if (envoi || !pret()) return;
    var jour = $('[data-jour]').value, heure = $('[data-heure]').value, convives = parseInt($('[data-convives]').value, 10), prenom = $('[data-prenom]').value.trim(), lignes = lignesTexte();
    envoi = true; souci = ''; essai = essai || Coq.numero(); peindrePanier();
    Coq.api('POST', '/public/inquiries', {
      name: prenom, phone: $('[data-tel]').value.trim(), date: jour, time: heure ? +heure : undefined, guests: convives > 0 ? convives : undefined,
      address: $('[data-adresse]').value.trim() || undefined, message: $('[data-mot]').value.trim() || undefined,
      lines: Object.keys(d.lignes).map(function (k) { return { k: k, q: d.lignes[k] }; }), trays: d.plateaux
    }, { rid: essai }).then(function (r) {
      var quand = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(jour + 'T12:00:00Z')) + (heure ? ' à ' + Coq.heure(+heure) : '');
      envoi = false; essai = null; recu = { code: r.code, estimate: r.estimate, prenom: prenom, quand: quand, lignes: lignes }; etape = 3; peindrePanier(); $('.panier__corps').scrollTop = 0;
    }, function (e) {
      envoi = false; souci = e.message; if (e.status >= 400 && e.status < 500) essai = null;
      if (e.code === 'items') charger();                       /* la carte a changé entre-temps : on la relit */
      peindrePanier(); if (e.code === 'date' || e.code === 'notice') $('[data-jour]').focus(); if (e.code === 'contact') $('[data-tel]').focus();
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !carte) return;
    if (b.hasAttribute('data-plus')) changer(b.getAttribute('data-plus'), 1);
    else if (b.hasAttribute('data-moins')) changer(b.getAttribute('data-moins'), -1);
    else if (b.hasAttribute('data-pplus') || b.hasAttribute('data-pmoins')) {
      var i = +(b.getAttribute('data-pplus') || b.getAttribute('data-pmoins')), x = d.plateaux[i]; if (!x) return;
      x.q += b.hasAttribute('data-pplus') ? 1 : -1; if (x.q <= 0) d.plateaux.splice(i, 1);
      essai = null; garder(); peindreCarte(); peindrePanier(); peindreBarre();
    }
    else if (b.hasAttribute('data-plateau-plus')) { nPlateau = Math.min(500, nPlateau + 1); $('[data-plateau-n]').textContent = nPlateau; }
    else if (b.hasAttribute('data-plateau-moins')) { nPlateau = Math.max(1, nPlateau - 1); $('[data-plateau-n]').textContent = nPlateau; }
    else if (b.hasAttribute('data-plateau-ajouter')) {
      var c = { e: $('[data-choix="e"]').value, p: $('[data-choix="p"]').value, d: $('[data-choix="d"]').value, b: $('[data-choix="b"]').value };
      var meme = d.plateaux.filter(function (y) { return y.e === c.e && y.p === c.p && y.d === c.d && y.b === c.b; })[0];
      if (meme) meme.q += nPlateau; else { c.q = nPlateau; d.plateaux.push(c); }
      nPlateau = 1; $('[data-plateau-n]').textContent = 1; essai = null; garder(); peindreCarte(); peindreBarre();
      b.textContent = 'Ajouté'; setTimeout(function () { b.textContent = 'Ajouter à ma demande'; }, 1400);
    }
    else if (b.hasAttribute('data-barre')) ouvrir();
    else if (b.hasAttribute('data-fermer')) fermer();
    else if (b.hasAttribute('data-retour')) { etape = 1; souci = ''; peindrePanier(); }
    else if (b.hasAttribute('data-suite')) { if (etape === 3) fermer(); else if (etape === 2) envoyer(); else { etape = 2; souci = ''; peindrePanier(); $('.panier__corps').scrollTop = 0; } }
  });
  voile.addEventListener('click', fermer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panier.hidden) fermer(); });
  $$('[data-jour],[data-prenom],[data-tel]').forEach(function (c) { c.addEventListener('input', function () { if (etape === 2) $('[data-suite]').disabled = envoi || !nombre() || !pret(); }); });

  /* la rubrique à l'écran s'allume dans la barre */
  var vue = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (x) { if (x.isIntersecting) $$('[data-rubriques] a').forEach(function (a) { var ici = a.getAttribute('href') === '#' + x.target.id; a.classList.toggle('est-ici', ici); if (ici && a.scrollIntoView) a.parentNode.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' }); }); });
  }, { rootMargin: '-30% 0px -60% 0px' }) : null;

  function charger() {
    return Coq.api('GET', '/public/traiteur').then(function (c) {
      carte = c; parId = {};
      c.groups.forEach(function (g) { g.items.forEach(function (it) { parId[it.id] = it; }); });
      Object.keys(d.lignes).forEach(function (k) { if (!parId[k]) delete d.lignes[k]; });
      if (!c.plateau) d.plateaux = [];
      else d.plateaux = d.plateaux.filter(function (x) { return c.plateau.entrees.indexOf(x.e) >= 0 && c.plateau.plats.indexOf(x.p) >= 0 && c.plateau.desserts.indexOf(x.d) >= 0 && c.plateau.boissons.indexOf(x.b) >= 0; });
      garder(); peindreCarte(); peindrePlateau(); peindreBarre();
      $('[data-livraison]').hidden = !c.delivery;
      var j = $('[data-jour]'); j.min = c.first; j.max = c.last;
      if (vue) { vue.disconnect(); $$('.t-rubrique, .t-plateau').forEach(function (n) { vue.observe(n); }); }
      if (!c.on) { $('[data-barre]').hidden = true; $('[data-carte]').insertAdjacentHTML('afterbegin', '<p class="t-attente">Les demandes en ligne sont fermées pour le moment. Appelez le ' + P(c.phone) + ', on s’en occupe.</p>'); }
      if (!panier.hidden) peindrePanier();
      if (location.hash && $(location.hash)) $(location.hash).scrollIntoView();
    }, function (e) { $('[data-carte]').innerHTML = '<p class="t-attente">' + P(e.message) + ' Vous pouvez appeler le 04 91 91 18 40.</p>'; });
  }
  var h = $('[data-heure]'); for (var m = 480; m <= 1200; m += 30) h.insertAdjacentHTML('beforeend', '<option value="' + m + '">' + Coq.heure(m) + '</option>');
  charger();
})();
