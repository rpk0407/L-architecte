/* Coq en Stock — le site. Aucune dépendance. La page se dessine seule, puis demande à la boutique (js/api.js) ce qui est
   vrai maintenant : ouvert ou fermé, les prix, ce qui est épuisé, la carte du jour, les créneaux encore libres. */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var euro = function (n) { return n.toFixed(2).replace('.', ',') + ' €'; };
  var Coq = window.Coq, boutique = null; /* la dernière vitrine reçue du serveur */
  var propre = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var heure = function (m) { var h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? (r < 10 ? '0' : '') + r : ''); };

  /* ───── Les données : la carte et les horaires relevés sur le site et la vitrine ───── */
  var CARTE = {
    entier:     { nom: 'Poulet rôti entier', prix: 18.90, photo: 'img/p-entier.webp', rayon: true },
    demi:       { nom: 'Demi-poulet rôti', prix: 9.95, photo: 'img/p-demi.webp', rayon: true },
    grenailles: { nom: 'Pommes grenailles', prix: 3.00, photo: 'img/p-grenailles.webp', rayon: true },
    legumes:    { nom: 'Légumes de saison', prix: 3.00, photo: 'img/p-legumes.webp', rayon: true },
    decoupe:    { nom: 'Poulet rôti à la découpe', detail: 'Le morceau', prix: 4.95, photo: 'img/vitrine.webp' }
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
    if (boutique) return { ouvert: boutique.shop.open, court: boutique.shop.short, long: boutique.shop.long };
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

  /* ───── Le travelling : une photo plus large que son cadre se montre en entier et se parcourt de gauche à droite ───── */
  function cadrer() {
    $$('[data-volet],[data-pano]').forEach(function (b) {
      var im = $('img', b); if (!im) return;
      var r = b.getBoundingClientRect(), ratio = (+im.getAttribute('width')) / (+im.getAttribute('height'));
      if (!r.width || !r.height || !ratio) return;
      var course = Math.round(r.height * ratio - r.width), oui = !calme && course > r.width * .12;
      course = Math.round(course * (+b.getAttribute('data-course') || 1));
      b.classList.toggle('est-pano', oui);
      b.style.setProperty('--course', (oui ? course : 0) + 'px');
      if (b.hasAttribute('data-volet')) {
        var d = oui ? Math.round(Math.max(7000, Math.min(12000, 5000 + course * 6))) : 0;
        if (d) { b.setAttribute('data-duree', d); b.style.setProperty('--duree-v', d + 'ms'); } else { b.removeAttribute('data-duree'); }
      }
    });
  }
  cadrer();
  (function () { var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(cadrer, 150); }); })();

  /* ───── L'ouverture : les volets se relaient ───── */
  (function () {
    var affiche = $('[data-affiche]'); if (!affiche) return;
    var volets = $$('[data-volet]', affiche), fil = $('[data-fil]', affiche), pastilles = $$('[data-index] button', affiche);
    var n = 0, minuterie = null, DUREE = 6000;
    var duree = function () { return +volets[n].getAttribute('data-duree') || DUREE; };
    volets.forEach(function (v, i) {
      fil.appendChild(document.createElement('i'));
      pastilles[i].addEventListener('click', function () { aller(i); });
      v.addEventListener('click', function () {
        if (glisse) return;
        var c = $(v.getAttribute('data-vers')); if (c) c.scrollIntoView({ behavior: calme ? 'auto' : 'smooth' });
      });
    });
    var traits = $$('i', fil);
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
      affiche.style.setProperty('--duree', duree() + 'ms'); affiche.classList.add('joue');
      minuterie = setTimeout(function () { aller(n + 1); }, duree());
    }
    function pause() { clearTimeout(minuterie); affiche.classList.remove('joue'); }
    if (!calme) { volets[0].classList.remove('est-vu'); void volets[0].offsetWidth; volets[0].classList.add('est-vu'); }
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

  /* ───── La carte : la ligne au milieu de l'écran, ou sous la souris, allume sa photo ───── */
  var carteDefile = (function () {
    var zone = $('[data-carte-zone]'); if (!zone) return function () {};
    var lignes = $$('li[data-photo]', zone), photos = {}, legende = $('[data-carte-legende]'), active = null, vue = null, souris = false;
    $$('.carte__scene img', zone).forEach(function (im) { photos[im.getAttribute('data-k')] = im; if (im.classList.contains('est-vue')) vue = im; });
    function allumer(li) {
      if (!li || li === active) return;
      if (active) active.classList.remove('est-active');
      active = li; li.classList.add('est-active');
      legende.textContent = $('b', li).textContent;
      var im = photos[li.getAttribute('data-photo')];
      if (!im || im === vue) return;
      Object.keys(photos).forEach(function (k) { photos[k].classList.remove('sort'); });
      if (vue) { vue.classList.remove('est-vue'); vue.classList.add('sort'); }
      im.classList.add('est-vue'); vue = im;
    }
    lignes.forEach(function (li) { li.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { souris = true; allumer(li); } }); });
    zone.addEventListener('pointerleave', function () { souris = false; });
    window.addEventListener('wheel', function () { souris = false; }, { passive: true });
    allumer(lignes[0]);
    return function (h) {
      var r = zone.getBoundingClientRect(); if (souris || r.bottom < 0 || r.top > h) return;
      var cible = h * (window.innerWidth <= 760 ? .64 : .5), mieux = null, ecart = 1e9;
      lignes.forEach(function (li) { var q = li.getBoundingClientRect(), d = Math.abs((q.top + q.bottom) / 2 - cible); if (d < ecart) { ecart = d; mieux = li; } });
      allumer(mieux);
    };
  })();

  /* ───── L'en-tête, le fil de lecture, la peau qui grandit ───── */
  (function () {
    var tete = $('[data-tete]'), barre = $('.barre'), affiche = $('[data-affiche]'), peau = $('[data-peau]'), paras = $$('[data-para]'), ruban = $('[data-ruban]');
    var faits = $$('.peau__faits li'), y0 = 0, attente = false;
    var panos = $$('[data-pano="defile"]');
    var fil = $('[data-convictions]'), chaps = $$('[data-chap]'), filLiens = fil ? $$('a', fil) : [], borneFil = $('[data-ruban]');
    if (fil) fil.hidden = false;
    /* les rubriques : dans chaque menu, la dernière dont le haut est passé s'allume */
    var onglets = $('[data-onglets]'), actives = '';
    var menus = $$('[data-nav]').map(function (n) {
      return $$('a[href^="#"]', n).map(function (a) { return { a: a, s: $(a.getAttribute('href')) }; }).filter(function (l) { return l.s; });
    });
    var etroit = function () { return window.innerWidth <= 760; };
    function rubriques(y, h) {
      var seuil = tete.offsetHeight + (etroit() && onglets ? onglets.offsetHeight : 0) + 70;
      var bout = y + h >= document.documentElement.scrollHeight - 4;
      var ici = menus.map(function (m) {
        var n = -1; m.forEach(function (l, i) { if (l.s.getBoundingClientRect().top <= seuil) n = i; });
        return bout ? m.length - 1 : n;
      });
      if (ici.join() === actives) return;
      actives = ici.join();
      menus.forEach(function (m, k) { m.forEach(function (l, i) { l.a.setAttribute('aria-current', String(i === ici[k])); }); });
      var o = onglets && $('a[aria-current="true"]', onglets);
      if (o && onglets.scrollWidth > onglets.clientWidth) onglets.scrollTo({ left: o.offsetLeft - 16, behavior: calme ? 'auto' : 'smooth' });
    }
    /* un onglet touché ne garde pas le focus : sinon l'en-tête ne se retirerait plus en descendant */
    if (onglets) onglets.addEventListener('click', function (ev) {
      var a = ev.target.closest('a'); if (a && ev.detail) a.blur();
    });
    var borne = function (v) { return Math.max(0, Math.min(1, v)); };
    var doux = function (v) { return v * v * (3 - 2 * v); };
    function lire() {
      attente = false;
      var y = window.scrollY, h = window.innerHeight, fin = affiche.offsetHeight - 80;
      tete.classList.toggle('est-pleine', y > fin);
      tete.classList.toggle('est-cachee', y > fin + 200 && y > y0 + 6 && !tete.contains(document.activeElement));
      if (y < y0 - 6) tete.classList.remove('est-cachee');
      if (barre) barre.classList.toggle('est-la', y > fin);
      y0 = y;
      rubriques(y, h);
      if (fil) {
        var ici = 0; chaps.forEach(function (s) { if (s.getBoundingClientRect().top < h * .55) ici = +s.getAttribute('data-chap'); });
        var finFil = borneFil ? borneFil.getBoundingClientRect().top < h * .6 : false;
        fil.classList.toggle('est-la', ici > 0 && !finFil);
        filLiens.forEach(function (l) { var oui = +l.getAttribute('data-chapitre') === ici; l.classList.toggle('est-ici', oui); if (oui) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
      }
      tete.style.setProperty('--lu', borne(y / (document.documentElement.scrollHeight - h)).toFixed(4));
      if (peau && !calme) {
        var r = peau.getBoundingClientRect(), course = r.height - h, a = borne(-r.top / course);
        peau.style.setProperty('--p', doux(borne(a / .32)).toFixed(4));
        peau.style.setProperty('--q', a.toFixed(4));
        peau.style.setProperty('--t', doux(borne((a - .2) / .14)).toFixed(4));
        faits.forEach(function (f, i) { f.style.setProperty('--o', doux(borne((a - .4 - i * .13) / .1)).toFixed(4)); });
        peau.style.setProperty('--b', doux(borne((a - .82) / .1)).toFixed(4));
        peau.classList.toggle('est-finie', a > .86);
        tete.classList.toggle('est-nuit', r.top < h * .5 && r.bottom > 80);
      }
      carteDefile(h);
      if (!calme) {
        paras.forEach(function (im) {
          var t = im.parentNode.getBoundingClientRect();
          if (t.bottom > 0 && t.top < h) im.style.setProperty('--dy', Math.max(-5, Math.min(5, (t.top / h) * -5)).toFixed(2) + '%');
        });
        panos.forEach(function (b) {
          var t = b.getBoundingClientRect();
          if (t.bottom > 0 && t.top < h) b.style.setProperty('--k', borne((h - t.top) / (h + t.height)).toFixed(4));
        });
      }
    }
    window.addEventListener('scroll', function () { if (!attente) { attente = true; requestAnimationFrame(lire); } }, { passive: true });
    window.addEventListener('resize', lire); lire();
  })();

  /* ───── La porte : à la première visite de la session ───── */
  (function () {
    var porte = $('[data-porte]'); if (!porte || calme) return;
    try { if (sessionStorage.getItem('porte')) return; sessionStorage.setItem('porte', '1'); } catch (e) {}
    porte.classList.add('joue');
    setTimeout(function () { porte.classList.remove('joue'); }, 2100);
  })();

  /* ───── La journée de la maison ───── */
  function peindreFrise(plages) {
    var frise = $('[data-frise]'); if (!frise) return;
    var t = boutique ? { min: boutique.now.min } : paris(), liste = $('[data-frise-temps]');
    frise.hidden = !plages.length; if (!plages.length) return;
    var debut = plages[0][0] - 30, fin = plages[plages.length - 1][1] + 30, duree = fin - debut;
    var pc = function (m) { return ((m - debut) / duree * 100).toFixed(2) + '%'; };
    var arrets = ['transparent 0'];
    plages.forEach(function (p) { arrets.push('transparent ' + pc(p[0]), '#000 ' + pc(p[0]), '#000 ' + pc(p[1]), 'transparent ' + pc(p[1])); });
    $('.frise__ligne', frise).style.setProperty('--plages', 'linear-gradient(90deg,' + arrets.join(',') + ')');
    var temps = []; plages.forEach(function (p) { temps.push(p[0], p[1]); });
    liste.innerHTML = temps.map(function (m) { return '<li style="--x:' + pc(m) + '">' + heure(m) + '</li>'; }).join('');
    var rep = $('[data-maintenant]');
    rep.hidden = !(t.min >= debut && t.min <= fin); if (!rep.hidden) rep.style.setProperty('--x', pc(t.min));
  }
  peindreFrise(HORAIRES[paris().jour]);

  /* ───── Le sac ───── */
  var sac = {}, etape = 1, retrait = { jour: null, creneau: null }, coupe = 'Entier';
  /* jours : les créneaux reçus du serveur pour ce sac · essai : le numéro de la tentative, gardé tant qu'elle n'a pas de réponse · commande : la réponse */
  var jours = null, tour = 0, essai = null, envoi = false, commande = null, souci = '';
  try { var garde = JSON.parse(sessionStorage.getItem('sac') || '{}'); Object.keys(garde).forEach(function (k) { if (CARTE[k] && garde[k] > 0) sac[k] = garde[k]; }); } catch (e) {}
  var articles = function (n) { return n + (n > 1 ? ' articles' : ' article'); };
  var panier = $('[data-panier]'), voile = $('[data-voile]'), dernierFocus = null;
  function total() { return Object.keys(sac).reduce(function (s, k) { return s + sac[k] * CARTE[k].prix; }, 0); }
  function nombre() { return Object.keys(sac).reduce(function (s, k) { return s + sac[k]; }, 0); }
  function ajouter(k, q) {
    q = q || 1;
    if (q > 0 && CARTE[k].epuise) return;
    var max = boutique ? boutique.limits.maxPerLine : 10;
    sac[k] = Math.min(max, (sac[k] || 0) + q); if (sac[k] <= 0) delete sac[k];
    jours = null; souci = ''; peindreSac();
  }
  function lignesSac() { return Object.keys(sac).map(function (k) { return { k: k, q: sac[k] }; }); }

  function peindreSac() {
    var cles = Object.keys(sac), n = nombre();
    $$('[data-compte]').forEach(function (c) { c.textContent = n; });
    $('[data-vide]').hidden = !!cles.length;
    try { sessionStorage.setItem('sac', JSON.stringify(etape === 3 ? {} : sac)); } catch (e) {}
    $('[data-lignes]').innerHTML = cles.map(function (k) {
      return '<li><img src="' + CARTE[k].photo + '" alt="" width="52" height="52"><div><b>' + CARTE[k].nom + '</b><small>' + euro(CARTE[k].prix) + '</small></div>' +
        '<span class="qte"><button type="button" data-moins="' + k + '" aria-label="Retirer un ' + CARTE[k].nom + '">−</button><span>' + sac[k] + '</span><button type="button" data-plus="' + k + '" aria-label="Ajouter un ' + CARTE[k].nom + '">+</button></span>' +
        '<span>' + euro(sac[k] * CARTE[k].prix) + '</span></li>';
    }).join('');
    var reste = Object.keys(CARTE).filter(function (k) { return !sac[k]; });
    $('[data-sur]').hidden = !cles.length || !reste.length;
    $('[data-ajouts]').innerHTML = reste.map(function (k) {
      return '<li><img src="' + CARTE[k].photo + '" alt="" width="132" height="132"><b>' + CARTE[k].nom + '</b><small>' + euro(CARTE[k].prix) + '</small><button type="button" data-plus="' + k + '" aria-label="Ajouter ' + CARTE[k].nom + '">+</button></li>';
    }).join('');
    peindreBarre();
    $('[data-total]').textContent = euro(total());
    peindreEtape();
  }

  function peindreBarre() {
    var b = $('[data-sacbar]'), n = nombre(); if (!b) return;
    b.hidden = !n || !panier.hidden;
    $('[data-sacbar-n]').textContent = articles(n); $('[data-sacbar-total]').textContent = euro(total());
  }
  /* Les créneaux viennent du serveur : il sait l'heure, les fermetures, les créneaux pleins et les poulets déjà promis. */
  function chargerCreneaux() {
    var moi = ++tour;
    return Coq.api('POST', '/public/slots', { lines: lignesSac() }).then(function (r) { if (moi !== tour) return; jours = r.days; }, function (e) { if (moi !== tour) return; jours = []; souci = e.message; })
      .then(function () { if (moi === tour && etape === 2) peindreEtape(); });
  }
  function jourChoisi() { return (jours || []).filter(function (j) { return j.day === retrait.jour; })[0] || null; }
  function attente(texte) { return '<p class="panier__attente">' + texte + '</p>'; }
  function peindreRetrait() {
    var barre = $('[data-jours]'), zone = $('[data-creneaux]'), tel = '<a href="tel:+33491911840">04 91 91 18 40</a>';
    $('[data-decoupe]').hidden = !sac.entier;
    if (!jours) { barre.innerHTML = ''; zone.innerHTML = attente('Un instant, on regarde la broche…'); return; }
    var ferme = boutique && !boutique.online.on && !boutique.online.paused;
    var visibles = jours.filter(function (j) { return j.slots.length || j.problems.length; }).slice(0, 3);
    if (ferme || !visibles.length) { barre.innerHTML = ''; retrait.creneau = null; zone.innerHTML = attente((ferme ? propre(boutique.online.message) : 'Pas de créneau en ligne pour le moment.') + ' Le plus simple : ' + tel + '.'); return; }
    var libre = function (j) { return !j.problems.length && !(boutique && boutique.online.paused && j.day === boutique.now.day) && j.slots.some(function (x) { return x.ok; }); };
    if (!jourChoisi() || visibles.indexOf(jourChoisi()) < 0) { retrait.jour = (visibles.filter(libre)[0] || visibles[0]).day; retrait.creneau = null; }
    var j = jourChoisi(), pause = boutique && boutique.online.paused && j.day === boutique.now.day;
    barre.innerHTML = visibles.map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (x.day === retrait.jour) + '" data-jour="' + x.day + '">' + propre(x.label.split(' ')[0]) + '</button>';
    }).join('');
    if (!j.slots.some(function (x) { return x.m === retrait.creneau && x.ok; }) || pause) retrait.creneau = null;
    var groupe = function (titre, liste) {
      return !liste.length ? '' : '<p class="creneaux__titre">' + titre + '</p><div class="creneaux" role="radiogroup" aria-label="' + titre + '">' + liste.map(function (x) {
        return '<button type="button" role="radio" aria-checked="' + (x.m === retrait.creneau) + '" data-creneau="' + x.m + '"' + (x.ok && !pause ? '' : ' disabled aria-label="' + heure(x.m) + ', complet"') + '>' + heure(x.m) + '</button>';
      }).join('') + '</div>';
    };
    var mot = '';
    if (j.problems.length) mot = j.problems.map(function (x) { return propre(x.name) + (x.why === 'left' ? ' : il n’en reste pas assez' : ' : épuisé') + ' ' + propre(j.label.toLowerCase()) + '.'; }).join(' ') + ' Choisissez un autre jour, ou retirez-le du sac.';
    else if (pause) mot = propre(boutique.online.message) + ' Vous pouvez réserver pour un autre jour, ou appeler le ' + tel + '.';
    else if (!j.slots.length) mot = 'Plus de créneau ' + propre(j.label.toLowerCase()) + '.';
    else if (!libre(j)) mot = 'Plus de créneau ' + propre(j.label.toLowerCase()) + ' pour ce sac. Essayez un autre jour, ou appelez le ' + tel + '.';
    zone.innerHTML = (mot ? attente(mot) : '') + (j.problems.length ? '' : groupe('Pour le déjeuner', j.slots.filter(function (x) { return x.m < 900; })) + groupe('Pour le soir', j.slots.filter(function (x) { return x.m >= 900; })));
  }
  function pret() { return retrait.creneau !== null && !!$('[data-prenom]').value.trim() && $('[data-tel]').value.replace(/\D/g, '').length >= 10; }
  function quand(c) { var j = (jours || []).filter(function (x) { return x.day === (c ? c.day : retrait.jour); })[0]; return j ? j.label.toLowerCase() : ''; }
  /* Le rendez-vous dans l'agenda : un fichier .ics, fabriqué dans la page */
  function agenda() {
    if (!commande) return;
    var z = function (n) { return (n < 10 ? '0' : '') + n; };
    var jour = commande.day.replace(/-/g, ''), m = commande.slot, hm = function (v) { return z(Math.floor(v / 60)) + z(v % 60) + '00'; };
    var quoi = commande.lines.map(function (l) { return l.q + ' x ' + l.n; }).join(', ') + ' · code ' + commande.code;
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Coq en Stock//Retrait//FR', 'BEGIN:VEVENT', 'UID:' + jour + hm(m) + '@coqenstock', 'DTSTAMP:' + jour + 'T' + hm(m),
      'DTSTART;TZID=Europe/Paris:' + jour + 'T' + hm(m), 'DTEND;TZID=Europe/Paris:' + jour + 'T' + hm(m + 15), 'SUMMARY:Retrait Coq en Stock',
      'LOCATION:95 rue de la République\\, 13002 Marseille', 'DESCRIPTION:' + quoi.replace(/,/g, '\\,'), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'retrait-coq-en-stock.ics';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }
  function peindreEtape() {
    $$('[data-vue]').forEach(function (v) { v.hidden = v.getAttribute('data-vue') !== String(etape); });
    $$('[data-etapes] li').forEach(function (l, i) { l.classList.toggle('fait', i < etape); });
    var suite = $('[data-suite]'), retour = $('[data-retour]'), pied = $('.panier__total');
    $('[data-panier-titre]').textContent = etape === 3 ? 'C’est noté' : 'Votre sac';
    retour.hidden = etape !== 2; pied.hidden = false;
    if (etape === 1) { suite.textContent = 'Choisir l’heure du retrait'; suite.disabled = !nombre(); }
    var alerte = $('[data-alerte]'); alerte.hidden = etape !== 2 || !souci; alerte.textContent = souci;
    if (etape === 2) { peindreRetrait(); suite.textContent = envoi ? 'Un instant…' : 'Réserver · ' + euro(total()); suite.disabled = envoi || !pret(); }
    if (etape === 3 && commande) {
      var c = commande, nom = quand(c), attend = c.status === 'pending';
      $('[data-panier-titre]').textContent = attend ? 'Bien reçu' : 'C’est noté';
      $('[data-fin-label]').textContent = attend ? 'En attente de notre confirmation' : 'Réservé au comptoir';
      $('[data-fin-heure]').textContent = heure(c.slot);
      $('[data-fin-prenom]').textContent = c.name ? c.name + '.' : 'à bientôt.';
      $('.fin__mot').firstChild.textContent = nom === 'aujourd’hui' ? 'À tout à l’heure, ' : 'À ' + nom + ', ';
      $('[data-fin-quand]').textContent = attend ? 'Pour une commande de cette taille, on vous confirme très vite par SMS. Retrait demandé ' + nom + ' à ' + heure(c.slot) + '.'
        : 'Retrait ' + nom + ' à ' + heure(c.slot) + ', au comptoir, 95 rue de la République.';
      $('[data-fin-lignes]').innerHTML = c.lines.map(function (l) {
        return '<li><span>' + l.q + ' × ' + propre(l.n) + (l.k === 'entier' && coupe !== 'Entier' ? ' · découpé' : '') + '</span><span>' + euro(l.q * l.p / 100) + '</span></li>';
      }).join('');
      $('[data-fin-total]').textContent = euro(c.total / 100);
      $('[data-fin-code]').textContent = c.code; $('[data-fin-lien]').href = 'commande.html?c=' + encodeURIComponent(c.token);
      $('[data-fin-demo]').hidden = !Coq.demo();
      suite.textContent = 'Fermer'; suite.disabled = false; pied.hidden = true;
    }
  }
  /* La réservation part au serveur. Sans réponse (réseau coupé), le même numéro de tentative repart : jamais deux commandes. */
  function reserver() {
    if (envoi || !pret()) return;
    envoi = true; souci = ''; essai = essai || Coq.numero(); peindreEtape();
    Coq.api('POST', '/public/orders', { lines: lignesSac(), day: retrait.jour, slot: retrait.creneau, name: $('[data-prenom]').value.trim(), phone: $('[data-tel]').value.trim(), cut: coupe === 'Entier' ? 'entier' : 'decoupe' }, { rid: essai })
      .then(function (r) {
        envoi = false; essai = null; commande = r; etape = 3; try { sessionStorage.removeItem('sac'); } catch (e) {} peindreEtape(); $('.panier__corps').scrollTop = 0; rafraichir();
      }, function (e) {
        envoi = false; souci = e.message;
        if (e.status >= 400 && e.status < 500) essai = null;                       /* refusée pour de bon : la prochaine est une autre tentative */
        if (e.status === 409 || e.status === 403) { if (/^(stock|full|past|slot|day|items|paused|offline)$/.test(e.code)) retrait.creneau = null; rafraichir(); chargerCreneaux(); }
        peindreEtape();
        if (e.code === 'phone') $('[data-tel]').focus(); if (e.code === 'name') $('[data-prenom]').focus();
      });
  }
  function ouvrir() {
    dernierFocus = document.activeElement; etape = etape === 3 ? 1 : etape;
    panier.hidden = false; voile.hidden = false; document.body.style.overflow = 'hidden';
    peindreSac(); peindreBarre(); $('.fermer', panier).focus();
  }
  function fermer() {
    panier.hidden = true; voile.hidden = true; document.body.style.overflow = '';
    if (etape === 3) { sac = {}; etape = 1; retrait = { jour: null, creneau: null }; jours = null; commande = null; souci = ''; peindreSac(); }
    peindreBarre();
    if (dernierFocus) dernierFocus.focus();
  }
  $$('[data-ouvrir-sac]').forEach(function (b) { b.addEventListener('click', ouvrir); });
  $('[data-fermer-sac]').addEventListener('click', fermer); voile.addEventListener('click', fermer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panier.hidden) fermer(); });
  panier.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-plus')) ajouter(b.getAttribute('data-plus'), 1);
    if (b.hasAttribute('data-moins')) ajouter(b.getAttribute('data-moins'), -1);
    if (b.hasAttribute('data-jour')) { retrait.jour = b.getAttribute('data-jour'); retrait.creneau = null; souci = ''; peindreEtape(); }
    if (b.hasAttribute('data-creneau')) { retrait.creneau = +b.getAttribute('data-creneau'); souci = ''; peindreEtape(); }
    if (b.hasAttribute('data-retour')) { etape = 1; souci = ''; peindreEtape(); }
    if (b.hasAttribute('data-coupe')) { coupe = b.getAttribute('data-coupe'); $$('[data-coupe]').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); }
    if (b.hasAttribute('data-agenda')) agenda();
    if (b.hasAttribute('data-suite')) {
      if (etape === 3) fermer();
      else if (etape === 2) reserver();
      else { etape = 2; souci = ''; jours = null; peindreEtape(); chargerCreneaux(); $('.panier__corps').scrollTop = 0; }
    }
  });

  /* ───── La boutique, telle qu'elle est maintenant : prix, épuisés, carte du jour, ouvert ou fermé ───── */
  var repeindreTable = function () {};
  function peindrePrix() {
    Object.keys(CARTE).forEach(function (k) {
      var p = CARTE[k];
      $$('[data-ajout="' + k + '"]').forEach(function (b) {
        var fiche = b.closest('.produit'), ligne = b.closest('li');
        if (fiche) { $('.produit__prix', fiche).textContent = p.epuise ? 'Épuisé aujourd’hui' : euro(p.prix); b.hidden = !!p.epuise; }
        else if (ligne && $('.prix', ligne)) { $('.prix', ligne).textContent = p.epuise ? 'Épuisé' : euro(p.prix); ligne.classList.toggle('est-absent', !!p.epuise); b.hidden = !!p.epuise; }
        else b.disabled = !!p.epuise;
      });
    });
  }
  function peindreCarteDuJour(c) {
    var plats = {}; (c.plats || []).forEach(function (p) { plats[p.name] = p; });
    var mot = function (nom) { var p = plats[nom]; return !c.published ? { absent: false, prix: '' } : !p ? { absent: true, prix: 'Pas aujourd’hui' } : !p.on ? { absent: true, prix: 'Épuisé' } : { absent: false, prix: p.price ? euro(p.price / 100) : '' }; };
    $$('.carte li[data-plat]').forEach(function (li) { var m = mot($('b', li).textContent); li.classList.toggle('est-absent', m.absent); $('.prix', li).textContent = m.prix; });
    $$('[data-vitrine] figure').forEach(function (f) { f.hidden = mot($('figcaption', f).lastChild.textContent.trim()).absent; });
  }
  function appliquer(v) {
    boutique = v;
    (v.items || []).forEach(function (it) { var p = CARTE[it.id]; if (p) { p.prix = it.price / 100; p.epuise = !it.on; } });
    Object.keys(sac).forEach(function (k) { if (CARTE[k].epuise && etape === 1) delete sac[k]; });
    afficherEtat(); peindreFrise(v.today || []); peindrePrix(); peindreCarteDuJour(v.carte || {}); repeindreTable();
    if (etape !== 3) peindreSac();
  }
  function rafraichir() { if (Coq && document.visibilityState !== 'hidden') Coq.api('GET', '/public/vitrine').then(appliquer, function () {}); }
  rafraichir(); setInterval(rafraichir, 60000);
  document.addEventListener('visibilitychange', rafraichir);

  [$('[data-prenom]'), $('[data-tel]')].forEach(function (c) { c.addEventListener('input', function () { if (etape === 2) $('[data-suite]').disabled = envoi || !pret(); }); });

  /* ───── Le rayon, et la photo qui vole jusqu'au sac ───── */
  function voler(depuis) {
    var cible = $$('[data-cible-sac]').filter(function (b) { return b.offsetParent !== null; })[0];
    $$('[data-compte]').forEach(function (c) { c.classList.add('saute'); setTimeout(function () { c.classList.remove('saute'); }, 500); });
    if (!depuis || !cible || calme || !depuis.animate) return;
    var a = depuis.getBoundingClientRect(), b = cible.getBoundingClientRect(), v = depuis.cloneNode();
    v.className = 'vol'; v.removeAttribute('loading'); v.alt = '';
    v.style.cssText = 'left:' + a.left + 'px;top:' + a.top + 'px;width:' + a.width + 'px;height:' + a.height + 'px';
    document.body.appendChild(v);
    var s = 34 / a.width, dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    var anim = v.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + dx * .55 + 'px,' + (dy * .9 - 30) + 'px) scale(' + (s * 3) + ')', opacity: 1, offset: .6 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')', opacity: 0 }],
      { duration: 760, easing: 'cubic-bezier(.5,0,.2,1)' });
    anim.onfinish = function () { document.body.removeChild(v); };
  }
  (function () {
    var rayon = $('[data-rayon]'), lignes = $('[data-carte]');
    rayon.innerHTML = Object.keys(CARTE).filter(function (k) { return CARTE[k].rayon; }).map(function (k) {
      var p = CARTE[k];
      return '<article class="produit" data-reveal><div class="produit__photo"><img src="' + p.photo + '" alt="" loading="lazy">' +
        '<button class="plus" type="button" data-ajout="' + k + '" aria-label="Ajouter ' + p.nom + ' au sac"><span aria-hidden="true">+</span></button></div>' +
        '<span class="produit__marque">Coq en Stock</span><h3 class="produit__nom">' + p.nom + '</h3><p class="produit__prix">' + euro(p.prix) + '</p></article>';
    }).join('');
    if (lignes) lignes.innerHTML = Object.keys(CARTE).filter(function (k) { return !CARTE[k].rayon; }).map(function (k) {
      var p = CARTE[k];
      return '<li><b>' + p.nom + '</b><span class="gris">' + p.detail + '</span><span class="prix">' + euro(p.prix) + '</span><button class="plus" type="button" data-ajout="' + k + '" aria-label="Ajouter ' + p.nom + ' au sac"><span aria-hidden="true">+</span></button></li>';
    }).join('') + '<li><b>Formules du midi</b><span class="gris">À composer au comptoir</span><span class="prix">de 9,90\u00a0€ à 13,90\u00a0€</span><span></span></li>';
    $$('[data-reveal]', rayon).forEach(function (n) { voir.observe(n); });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ajout]'); if (!b) return;
      ajouter(b.getAttribute('data-ajout'), 1);
      var img = b.closest('.carte') ? $('.carte__scene img.est-vue') : b.classList.contains('plus') ? $('img', b.parentNode) : $('.peau__cadre img');
      voler(img && img.tagName === 'IMG' ? img : null);
      if (b.classList.contains('plus')) { b.classList.add('est-mis'); setTimeout(function () { b.classList.remove('est-mis'); }, 1200); }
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
      $('[data-compo-pers]').textContent = n > 1 ? euro(somme / n) + ' par personne' : 'pour vous';
      boutons.forEach(function (b) { b.setAttribute('aria-checked', String(+b.getAttribute('data-n') === n)); });
    }
    boutons.forEach(function (b) { b.addEventListener('click', function () { n = +b.getAttribute('data-n'); peindre(); }); });
    repeindreTable = peindre;
    $('[data-compo-ajouter]').addEventListener('click', function () { TABLES[n].forEach(function (x) { ajouter(x[0], x[1]); }); voler(null); ouvrir(); });
    peindre();
  })();

  /* ───── La vitrine : on la fait glisser à la souris ───── */
  (function () {
    var v = $('[data-vitrine]'); if (!v) return; var x0 = null, s0 = 0;
    v.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; x0 = e.clientX; s0 = v.scrollLeft; v.classList.add('glisse'); v.setPointerCapture(e.pointerId); });
    v.addEventListener('pointermove', function (e) { if (x0 !== null) v.scrollLeft = s0 - (e.clientX - x0); });
    ['pointerup', 'pointercancel'].forEach(function (t) { v.addEventListener(t, function () { x0 = null; v.classList.remove('glisse'); }); });
  })();

  /* ───── Le curseur : un point jaune qui dit quoi faire, à la souris seulement ───── */
  (function () {
    if (calme || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    var c = document.createElement('div'); c.className = 'curseur'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c);
    var x = 0, y = 0, cx = 0, cy = 0, la = false, tour = null;
    function pas() {
      cx += (x - cx) * .2; cy += (y - cy) * .2;
      c.style.transform = 'translate(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px)';
      tour = (la || Math.abs(x - cx) > .5 || Math.abs(y - cy) > .5) ? requestAnimationFrame(pas) : null;
    }
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      var z = e.target.closest && e.target.closest('[data-curseur]');
      if (z) { c.textContent = z.getAttribute('data-curseur'); if (!la) { la = true; cx = x; cy = y; } c.classList.add('est-la'); }
      else { la = false; c.classList.remove('est-la'); }
      if (!tour) tour = requestAnimationFrame(pas);
    }, { passive: true });
    document.addEventListener('pointerdown', function () { c.classList.remove('est-la'); la = false; });
    window.addEventListener('scroll', function () { if (la) { la = false; c.classList.remove('est-la'); } }, { passive: true });
  })();

  peindreSac();
})();
