/* Coq en Stock — maquette. Aucune dépendance, aucun envoi : la commande reste dans la page. */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var euro = function (n) { return n.toFixed(2).replace('.', ',') + ' €'; };
  var heure = function (m) { var h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? (r < 10 ? '0' : '') + r : ''); };

  /* ───── Les données : la carte et les horaires relevés sur le site et la vitrine ───── */
  var CARTE = {
    entier:     { nom: 'Poulet rôti entier', detail: 'Fermier Label Rouge, rôti à la broche', prix: 18.90, photo: 'img/poulet.webp', pos: '50% 55%', rayon: true, plaque: 'La signature' },
    demi:       { nom: 'Demi-poulet rôti', detail: 'Fermier Label Rouge', prix: 9.95, photo: 'img/vitrine.webp', pos: '70% 58%', rayon: true },
    decoupe:    { nom: 'Poulet rôti à la découpe', detail: 'Le morceau', prix: 4.95 },
    grenailles: { nom: 'Pommes grenailles', detail: 'La portion', prix: 3.00 },
    legumes:    { nom: 'Légumes de saison', detail: 'La portion', prix: 3.00 }
  };
  /* 0 = dimanche. Minutes depuis minuit, heure de Paris. */
  var HORAIRES = { 0: [], 1: [[570, 840], [960, 1170]], 2: [[570, 840], [960, 1170]], 3: [[570, 840], [960, 1170]], 4: [[570, 840], [960, 1170]], 5: [[570, 840], [960, 1170]], 6: [[600, 1140]] };
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var TABLES = {
    1: [['demi', 1], ['grenailles', 1]],
    2: [['entier', 1], ['grenailles', 1], ['legumes', 1]],
    4: [['entier', 1], ['grenailles', 2], ['legumes', 2]],
    6: [['entier', 2], ['grenailles', 3], ['legumes', 3]]
  };

  function paris() {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var j = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    return { jour: j, min: (parseInt(p.hour, 10) % 24) * 60 + parseInt(p.minute, 10) };
  }

  /* ───── Ouvert, fermé, et jusqu'à quand ───── */
  function etat() {
    var t = paris(), plages = HORAIRES[t.jour], i;
    for (i = 0; i < plages.length; i++) {
      if (t.min >= plages[i][0] && t.min < plages[i][1]) return { ouvert: true, court: 'Ouvert', long: 'Ouvert jusqu’à ' + heure(plages[i][1]) };
    }
    for (i = 0; i < plages.length; i++) {
      if (t.min < plages[i][0]) return { ouvert: false, court: 'Ouvre à ' + heure(plages[i][0]), long: 'Fermé pour l’instant, on rouvre à ' + heure(plages[i][0]) };
    }
    for (var d = 1; d <= 7; d++) {
      var j = (t.jour + d) % 7;
      if (HORAIRES[j].length) {
        var quand = d === 1 ? 'demain' : JOURS[j];
        return { ouvert: false, court: 'Ouvre ' + quand, long: 'Fermé, on rouvre ' + quand + ' à ' + heure(HORAIRES[j][0][0]) };
      }
    }
    return { ouvert: false, court: 'Fermé', long: 'Fermé' };
  }
  function afficherEtat() {
    var e = etat();
    $$('[data-etat-court]').forEach(function (n) { n.textContent = e.court; });
    $$('[data-etat-long]').forEach(function (n) { n.textContent = e.long; });
    $$('[data-pastille]').forEach(function (n) { n.classList.toggle('est-ouvert', e.ouvert); });
    var chip = $('[data-etat]'); if (chip) chip.classList.toggle('est-ouvert', e.ouvert);
  }
  afficherEtat(); setInterval(afficherEtat, 30000);

  /* ───── L'ouverture : les volets se relaient ───── */
  (function () {
    var affiche = $('[data-affiche]'); if (!affiche) return;
    var volets = $$('[data-volet]', affiche), fil = $('[data-fil]', affiche), rail = $('[data-rail]', affiche);
    var n = 0, minuterie = null, DUREE = 6000;
    volets.forEach(function (v, i) {
      fil.appendChild(document.createElement('i'));
      var b = document.createElement('button'); b.type = 'button';
      b.setAttribute('aria-label', $('.plaque', v).textContent);
      var im = document.createElement('img'); im.src = $('img', v).getAttribute('src'); im.alt = ''; im.loading = 'lazy';
      b.appendChild(im); b.addEventListener('click', function () { aller(i); }); rail.appendChild(b);
      v.addEventListener('click', function () {
        if (glisse) return;
        var c = $(v.getAttribute('data-vers')); if (c) c.scrollIntoView({ behavior: calme ? 'auto' : 'smooth' });
      });
    });
    var traits = $$('i', fil), pastilles = $$('button', rail);
    function peindre() {
      traits.forEach(function (t, i) { t.classList.toggle('fait', i < n); t.classList.toggle('en-cours', i === n); });
      pastilles.forEach(function (p, i) { p.classList.toggle('est-la', i === n); });
    }
    function aller(i) {
      i = (i + volets.length) % volets.length;
      if (i !== n) {
        var avant = volets[n];
        volets.forEach(function (v) { v.classList.remove('sort'); });
        avant.classList.remove('est-vu'); avant.classList.add('sort');
        n = i; void volets[n].offsetWidth; volets[n].classList.add('est-vu');
        setTimeout(function () { avant.classList.remove('sort'); }, 1200);
      }
      affiche.classList.remove('joue'); void affiche.offsetWidth; peindre(); jouer();
    }
    function jouer() {
      clearTimeout(minuterie); if (calme) return;
      affiche.style.setProperty('--duree', DUREE + 'ms'); affiche.classList.add('joue');
      minuterie = setTimeout(function () { aller(n + 1); }, DUREE);
    }
    function pause() { clearTimeout(minuterie); affiche.classList.remove('joue'); }
    document.addEventListener('visibilitychange', function () { document.hidden ? pause() : jouer(); });
    new IntersectionObserver(function (e) { e[0].isIntersecting ? jouer() : pause(); }, { threshold: .25 }).observe(affiche);
    /* Le pouce : on feuillette */
    var x0 = null, glisse = false;
    affiche.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; glisse = false; }, { passive: true });
    affiche.addEventListener('touchend', function (e) {
      if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 44) { glisse = true; aller(n + (dx < 0 ? 1 : -1)); setTimeout(function () { glisse = false; }, 400); }
    }, { passive: true });
    affiche.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') aller(n + 1); if (e.key === 'ArrowLeft') aller(n - 1); });
    peindre();
  })();

  /* ───── Les verbes se posent, les sections arrivent ───── */
  var voir = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add(e.target.hasAttribute('data-verbe') ? 'est-pose' : 'est-la'); voir.unobserve(e.target); } });
  }, { threshold: .18, rootMargin: '0px 0px -6% 0px' });
  $$('[data-reveal],[data-verbe]').forEach(function (n) { voir.observe(n); });

  /* ───── L'île : elle s'efface quand on descend, revient quand on remonte ───── */
  (function () {
    var ile = $('[data-ile]'), y0 = 0, liens = $$('.ile__nav a'), banniere = $('.banniere img');
    var cibles = liens.map(function (a) { return $(a.getAttribute('href')); });
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      ile.classList.toggle('est-cachee', y > 500 && y > y0 + 4);
      if (y < y0 - 4 || y < 500) ile.classList.remove('est-cachee');
      y0 = y;
      var ici = -1; cibles.forEach(function (c, i) { if (c && c.getBoundingClientRect().top < window.innerHeight * .4) ici = i; });
      liens.forEach(function (a, i) { a.classList.toggle('est-la', i === ici); });
      if (banniere && !calme) {
        var r = banniere.parentNode.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight) banniere.style.setProperty('--dy', ((r.top / window.innerHeight) * -6).toFixed(2) + '%');
      }
    }, { passive: true });
  })();

  /* ───── La journée de la maison ───── */
  (function () {
    var frise = $('[data-frise]'); if (!frise) return;
    var t = paris(), plages = HORAIRES[t.jour], liste = $('[data-frise-temps]'), titre = $('[data-jour-titre]');
    if (!plages.length) {
      frise.classList.add('frise--ferme');
      titre.textContent = 'Le dimanche, la broche se repose.';
      liste.innerHTML = '<li style="--x:0%"><b>Lundi, 9h30</b><span>On rallume. Commandez dès maintenant pour demain.</span></li>';
      $('.frise__ligne', frise).hidden = true; return;
    }
    var debut = plages[0][0] - 30, fin = plages[plages.length - 1][1] + 30, duree = fin - debut;
    var pc = function (m) { return ((m - debut) / duree * 100).toFixed(2) + '%'; };
    var arrets = ['transparent 0'];
    plages.forEach(function (p) { arrets.push('transparent ' + pc(p[0]), '#000 ' + pc(p[0]), '#000 ' + pc(p[1]), 'transparent ' + pc(p[1])); });
    $('.frise__ligne', frise).style.setProperty('--plages', 'linear-gradient(90deg,' + arrets.join(',') + ')');
    var temps = plages.length === 2
      ? [[plages[0][0], 'On ouvre. Les premières volailles sortent de broche.'], [720, 'Le midi : formules, sandwichs, bols du jour.'], [plages[0][1], 'La pause.'], [plages[1][0], 'On rouvre pour le repas du soir.'], [plages[1][1], 'On ferme. À demain.']]
      : [[plages[0][0], 'On ouvre. Les premières volailles sortent de broche.'], [720, 'Le midi : formules, sandwichs, bols du jour.'], [960, 'L’après-midi : le repas du soir se prépare.'], [plages[0][1], 'On ferme. À lundi.']];
    liste.innerHTML = temps.map(function (x) { return '<li style="--x:' + pc(x[0]) + '"><b>' + heure(x[0]) + '</b><span>' + x[1] + '</span></li>'; }).join('');
    var rep = $('[data-maintenant]');
    if (t.min >= debut && t.min <= fin) { rep.hidden = false; rep.style.setProperty('--x', pc(t.min)); }
  })();

  /* ───── Le sac ───── */
  var sac = {}, etape = 1, retrait = { jour: null, creneau: null };
  var panier = $('[data-panier]'), voile = $('[data-voile]'), dernierFocus = null;
  function total() { return Object.keys(sac).reduce(function (s, k) { return s + sac[k] * CARTE[k].prix; }, 0); }
  function nombre() { return Object.keys(sac).reduce(function (s, k) { return s + sac[k]; }, 0); }
  function ajouter(k, q) { sac[k] = (sac[k] || 0) + (q || 1); if (sac[k] <= 0) delete sac[k]; peindreSac(); }

  function peindreSac() {
    var cles = Object.keys(sac), n = nombre();
    $$('[data-compte]').forEach(function (c) { c.hidden = !n; c.textContent = n; });
    $('[data-vide]').hidden = !!cles.length;
    $('[data-lignes]').innerHTML = cles.map(function (k) {
      return '<li><div><b>' + CARTE[k].nom + '</b><small>' + euro(CARTE[k].prix) + '</small></div>' +
        '<span class="qte"><button type="button" data-moins="' + k + '" aria-label="Retirer un ' + CARTE[k].nom + '">−</button><span>' + sac[k] + '</span><button type="button" data-plus="' + k + '" aria-label="Ajouter un ' + CARTE[k].nom + '">+</button></span>' +
        '<span>' + euro(sac[k] * CARTE[k].prix) + '</span></li>';
    }).join('');
    $('[data-ajouts]').innerHTML = Object.keys(CARTE).filter(function (k) { return !sac[k]; }).map(function (k) {
      return '<li><span>' + CARTE[k].nom + ' · ' + euro(CARTE[k].prix) + '</span><button type="button" data-plus="' + k + '">Ajouter</button></li>';
    }).join('');
    $('[data-total]').textContent = euro(total());
    peindreEtape();
  }

  function creneaux(decalage) {
    var t = paris(), j = (t.jour + decalage) % 7, plages = HORAIRES[j], out = [];
    plages.forEach(function (p) {
      for (var m = p[0] + 30; m <= p[1] - 15; m += 15) if (decalage > 0 || m >= t.min + 20) out.push(m);
    });
    return out;
  }
  function peindreRetrait() {
    var t = paris(), jours = [];
    for (var d = 0; d < 7 && jours.length < 3; d++) if (creneaux(d).length) jours.push(d);
    if (retrait.jour === null || jours.indexOf(retrait.jour) < 0) { retrait.jour = jours[0]; retrait.creneau = null; }
    $('[data-jours]').innerHTML = jours.map(function (d) {
      var nom = d === 0 ? 'Aujourd’hui' : d === 1 ? 'Demain' : JOURS[(t.jour + d) % 7];
      return '<button type="button" role="radio" aria-checked="' + (d === retrait.jour) + '" data-jour="' + d + '">' + nom.charAt(0).toUpperCase() + nom.slice(1) + '</button>';
    }).join('');
    $('[data-creneaux]').innerHTML = creneaux(retrait.jour).map(function (m) {
      return '<button type="button" role="radio" aria-checked="' + (m === retrait.creneau) + '" data-creneau="' + m + '">' + heure(m) + '</button>';
    }).join('');
  }
  function peindreEtape() {
    $$('[data-vue]').forEach(function (v) { v.hidden = v.getAttribute('data-vue') !== String(etape); });
    var suite = $('[data-suite]'), retour = $('[data-retour]'), pied = $('.panier__total');
    $('[data-panier-titre]').textContent = etape === 3 ? 'C’est noté' : 'Votre sac';
    retour.hidden = etape !== 2; pied.hidden = false;
    if (etape === 1) { suite.innerHTML = 'Choisir l’heure du retrait <span aria-hidden="true">→</span>'; suite.disabled = !nombre(); }
    if (etape === 2) { peindreRetrait(); suite.innerHTML = 'Valider le retrait <span aria-hidden="true">→</span>'; suite.disabled = retrait.creneau === null; }
    if (etape === 3) {
      var t = paris(), d = retrait.jour, nom = d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : JOURS[(t.jour + d) % 7];
      var prenom = $('[data-prenom]').value.trim();
      $('[data-fin-prenom]').textContent = prenom ? prenom + '.' : 'à bientôt.';
      $('.fin__mot').firstChild.textContent = d === 0 ? 'À tout à l’heure, ' : 'À ' + nom + ', ';
      $('[data-fin-quand]').textContent = 'Retrait ' + nom + ' à ' + heure(retrait.creneau) + ', au comptoir, 95 rue de la République.';
      $('[data-fin-lignes]').innerHTML = Object.keys(sac).map(function (k) { return '<li><div><b>' + sac[k] + ' × ' + CARTE[k].nom + '</b></div><span></span><span>' + euro(sac[k] * CARTE[k].prix) + '</span></li>'; }).join('');
      suite.innerHTML = 'Fermer'; suite.disabled = false;
    }
  }
  function ouvrir() {
    dernierFocus = document.activeElement; etape = etape === 3 ? 1 : etape;
    panier.hidden = false; voile.hidden = false; document.body.style.overflow = 'hidden';
    peindreSac(); $('.fermer', panier).focus();
  }
  function fermer() {
    panier.hidden = true; voile.hidden = true; document.body.style.overflow = '';
    if (etape === 3) { sac = {}; etape = 1; retrait = { jour: null, creneau: null }; peindreSac(); }
    if (dernierFocus) dernierFocus.focus();
  }
  $$('[data-ouvrir-sac]').forEach(function (b) { b.addEventListener('click', ouvrir); });
  $('[data-fermer-sac]').addEventListener('click', fermer); voile.addEventListener('click', fermer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panier.hidden) fermer(); });
  panier.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-plus')) ajouter(b.getAttribute('data-plus'), 1);
    if (b.hasAttribute('data-moins')) ajouter(b.getAttribute('data-moins'), -1);
    if (b.hasAttribute('data-jour')) { retrait.jour = +b.getAttribute('data-jour'); retrait.creneau = null; peindreEtape(); }
    if (b.hasAttribute('data-creneau')) { retrait.creneau = +b.getAttribute('data-creneau'); peindreEtape(); }
    if (b.hasAttribute('data-retour')) { etape = 1; peindreEtape(); }
    if (b.hasAttribute('data-suite')) { if (etape === 3) fermer(); else { etape += 1; peindreEtape(); $('.panier__corps').scrollTop = 0; } }
  });

  /* ───── Le rayon et la carte ───── */
  (function () {
    var rayon = $('[data-rayon]'), lignes = $('[data-carte]');
    rayon.innerHTML = Object.keys(CARTE).filter(function (k) { return CARTE[k].rayon; }).map(function (k) {
      var p = CARTE[k];
      return '<article class="produit" data-reveal>' + (p.plaque ? '<span class="plaque etiquette">' + p.plaque + '</span>' : '') +
        '<div class="produit__photo" style="--pos:' + p.pos + '"><img src="' + p.photo + '" alt="" loading="lazy"></div>' +
        '<div class="produit__bas"><h3 class="produit__nom">' + p.nom + '</h3><p class="produit__detail">' + p.detail + '</p>' +
        '<p class="produit__prix"><span>' + euro(p.prix) + '</span><button class="plus" type="button" data-ajout="' + k + '">Ajouter <span aria-hidden="true">+</span></button></p></div></article>';
    }).join('');
    lignes.innerHTML = Object.keys(CARTE).filter(function (k) { return !CARTE[k].rayon; }).map(function (k) {
      var p = CARTE[k];
      return '<li><div><b>' + p.nom + '</b><span>' + p.detail + '</span></div><span class="prix">' + euro(p.prix) + '</span><button class="plus" type="button" data-ajout="' + k + '">Ajouter <span aria-hidden="true">+</span></button></li>';
    }).join('');
    $$('[data-reveal]', rayon).forEach(function (n) { voir.observe(n); });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ajout]'); if (!b) return;
      ajouter(b.getAttribute('data-ajout'), 1);
      b.classList.add('est-mis'); b.firstChild.textContent = 'Dans le sac ';
      setTimeout(function () { b.classList.remove('est-mis'); b.firstChild.textContent = 'Ajouter '; }, 1600);
    });
  })();

  /* ───── Combien êtes-vous à table ? ───── */
  (function () {
    var boutons = $$('[data-convives] button'), liste = $('[data-compo]'), n = 4;
    function peindre() {
      var t = TABLES[n], somme = 0;
      liste.innerHTML = t.map(function (x, i) {
        var p = CARTE[x[0]]; somme += p.prix * x[1];
        return '<li style="--i:' + i + '"><span>' + x[1] + ' × ' + p.nom + '</span><span>' + euro(p.prix * x[1]) + '</span></li>';
      }).join('');
      $('[data-compo-total]').textContent = euro(somme);
      $('[data-compo-pers]').textContent = n > 1 ? 'soit ' + euro(somme / n) + ' par personne' : 'pour vous';
      boutons.forEach(function (b) { b.setAttribute('aria-checked', String(+b.getAttribute('data-n') === n)); });
    }
    boutons.forEach(function (b) { b.addEventListener('click', function () { n = +b.getAttribute('data-n'); peindre(); }); });
    $('[data-compo-ajouter]').addEventListener('click', function () { TABLES[n].forEach(function (x) { ajouter(x[0], x[1]); }); ouvrir(); });
    peindre();
  })();

  /* ───── La vitrine : on la fait glisser à la souris ───── */
  (function () {
    var v = $('[data-vitrine]'); if (!v) return; var x0 = null, s0 = 0;
    v.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; x0 = e.clientX; s0 = v.scrollLeft; v.classList.add('glisse'); v.setPointerCapture(e.pointerId); });
    v.addEventListener('pointermove', function (e) { if (x0 !== null) v.scrollLeft = s0 - (e.clientX - x0); });
    ['pointerup', 'pointercancel'].forEach(function (t) { v.addEventListener(t, function () { x0 = null; v.classList.remove('glisse'); }); });
  })();

  peindreSac();
})();
