/* Le Comptoir de Coq en Stock — maquette. Rien n'est envoyé : tout vit dans le navigateur.
   Les commandes passées sur la maquette du site (même navigateur) arrivent ici. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var euro = function (n) { return n.toFixed(2).replace('.', ',') + ' €'; };
  var heure = function (m) { var h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? (r < 10 ? '0' : '') + r : ''); };
  var propre = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var pluriel = function (n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); };

  var CARTE = {
    entier: { nom: 'Poulet rôti entier', court: 'poulet entier', prix: 18.90, photo: '../img/p-entier.webp', poulets: 1 },
    demi: { nom: 'Demi-poulet rôti', court: 'demi-poulet', prix: 9.95, photo: '../img/p-demi.webp', poulets: .5 },
    decoupe: { nom: 'Poulet rôti à la découpe', court: 'morceau', prix: 4.95, photo: '../img/vitrine.webp', poulets: 0 },
    grenailles: { nom: 'Pommes grenailles', court: 'grenailles', prix: 3.00, photo: '../img/p-grenailles.webp', poulets: 0 },
    legumes: { nom: 'Légumes de saison', court: 'légumes', prix: 3.00, photo: '../img/p-legumes.webp', poulets: 0 }
  };
  var PLATS = [['Poulet aux olives et poivrons', 'poulet-olives'], ['Gratin de pommes de terre', 'gratin'], ['Ratatouille', 'ratatouille'], ['Purée maison', 'puree'],
    ['Aubergines gratinées', 'aubergines'], ['Épinards à la crème', 'epinards'], ['Salade de pois chiches', 'pois-chiches']];
  var HORAIRES = { 0: [], 1: [[570, 840], [960, 1170]], 2: [[570, 840], [960, 1170]], 3: [[570, 840], [960, 1170]], 4: [[570, 840], [960, 1170]], 5: [[570, 840], [960, 1170]], 6: [[600, 1140]] };
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var CUISSON = 75; /* minutes à la broche : à confirmer avec la maison */

  /* ───── L'heure de Paris, ou celle demandée par ?heure=11:40 pour la démonstration ───── */
  var force = /[?&]heure=(\d{1,2})[:h](\d{2})/.exec(location.search);
  function maintenant() {
    var p = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var t = { jour: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: (parseInt(p.hour, 10) % 24) * 60 + parseInt(p.minute, 10), date: p.year + '-' + p.month + '-' + p.day };
    t.texte = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    if (force) { t.min = +force[1] * 60 + +force[2]; if (!HORAIRES[t.jour].length) { t.jour = 2; t.texte = 'mardi, en démonstration'; } }
    return t;
  }

  /* ───── La mémoire de la session ───── */
  var memoire = { statuts: {}, ajoutees: [], fournees: null, comptoir: 3, vues: {} };
  try { var m = JSON.parse(sessionStorage.getItem('coq-comptoir') || 'null'); if (m && m.jour === maintenant().date) memoire = m; } catch (e) {}
  function garder() { memoire.jour = maintenant().date; try { sessionStorage.setItem('coq-comptoir', JSON.stringify(memoire)); } catch (e) {} }
  var vitrine = { plats: {}, fixes: {}, date: null }, brouillon = false;
  try { var v = JSON.parse(localStorage.getItem('coq-vitrine') || 'null'); if (v && v.plats) vitrine = v; } catch (e) {}

  /* ───── Les commandes : celles d'exemple, celles prises au téléphone ici, celles venues du site ───── */
  var EXEMPLES = [
    [705, 'Sophie', '06 •• •• 41 12', { entier: 1, grenailles: 1 }, 'Site'], [720, 'Marc', '06 •• •• 08 77', { demi: 1, legumes: 1 }, 'Téléphone'],
    [735, 'Inès', '07 •• •• 63 20', { entier: 2, grenailles: 2, legumes: 1 }, 'Site'], [750, 'Thomas', '06 •• •• 95 03', { decoupe: 3, grenailles: 1 }, 'Téléphone'],
    [765, 'Léa', '06 •• •• 27 58', { entier: 1, legumes: 1 }, 'Site'], [780, 'Karim', '07 •• •• 14 66', { demi: 2, grenailles: 2 }, 'Site'],
    [795, 'Julie', '06 •• •• 80 31', { entier: 1 }, 'Téléphone'], [1020, 'Nadia', '06 •• •• 52 49', { entier: 1, grenailles: 2, legumes: 1 }, 'Site'],
    [1050, 'Paul', '07 •• •• 36 90', { entier: 2 }, 'Téléphone'], [1080, 'Chloé', '06 •• •• 71 15', { demi: 1, legumes: 1 }, 'Site'],
    [1110, 'Mehdi', '06 •• •• 09 84', { entier: 1, grenailles: 1 }, 'Site'], [1125, 'Anne', '07 •• •• 45 22', { entier: 3, grenailles: 3, legumes: 3 }, 'Site'],
    [1140, 'Hugo', '06 •• •• 68 37', { decoupe: 4 }, 'Téléphone']
  ];
  function ouvertA(t, min) { return HORAIRES[t.jour].some(function (p) { return min >= p[0] && min < p[1]; }); }
  function commandes(t) {
    var liste = EXEMPLES.filter(function (e) { return ouvertA(t, e[0]); }).map(function (e, i) { return { id: 'ex' + i, creneau: e[0], prenom: e[1], tel: e[2], lignes: e[3], source: e[4] }; });
    liste = liste.concat(memoire.ajoutees);
    try {
      (JSON.parse(localStorage.getItem('coq-commandes') || '[]') || []).forEach(function (c) {
        if (c && c.date === t.date && c.lignes) liste.push({ id: 'site' + c.id, creneau: +c.creneau, prenom: c.prenom || 'Sans prénom', tel: c.tel || '', lignes: c.lignes, source: 'Site', coupe: c.coupe, nouvelle: true });
      });
    } catch (e) {}
    liste.forEach(function (c) {
      c.total = 0; c.poulets = 0;
      Object.keys(c.lignes).forEach(function (k) { if (CARTE[k]) { c.total += CARTE[k].prix * c.lignes[k]; c.poulets += CARTE[k].poulets * c.lignes[k]; } });
      c.statut = memoire.statuts[c.id] || (c.nouvelle || c.ajoutee ? (c.creneau <= t.min - 5 ? 'pret' : 'a-preparer') : c.creneau <= t.min - 5 ? 'remis' : c.creneau <= t.min + 20 ? 'pret' : 'a-preparer');
      c.quoi = Object.keys(c.lignes).filter(function (k) { return CARTE[k]; }).map(function (k) { return c.lignes[k] + ' × ' + CARTE[k].court; }).join(', ') + (c.coupe && c.coupe !== 'Entier' ? ' · découpé' : '');
    });
    return liste.sort(function (a, b) { return a.creneau - b.creneau; });
  }
  var ETATS = { 'a-preparer': ['○', 'À préparer', 'Marquer prête'], pret: ['●', 'Prête', 'Remise au client'], remis: ['✓', 'Remise', ''] };
  var etiquette = function (c) { return '<span class="etat etat--' + c.statut + '"><i aria-hidden="true">' + ETATS[c.statut][0] + '</i>' + ETATS[c.statut][1] + '</span>'; };
  var bouton = function (c, plein) { return ETATS[c.statut][2] ? '<button class="btn btn--petit' + (plein ? ' btn--plein' : '') + '" type="button" data-avance="' + c.id + '">' + ETATS[c.statut][2] + '</button>' : ''; };

  /* ───── La broche ───── */
  function fournees(t) {
    if (!memoire.fournees) memoire.fournees = [[585, 12], [660, 12], [975, 10], [1050, 10]].filter(function (f) { var p = HORAIRES[t.jour]; return p.length && f[0] >= p[0][0] - 15 && f[0] < p[p.length - 1][1]; }).map(function (f) { return { debut: f[0], nb: f[1] }; });
    return memoire.fournees.map(function (f) {
      var fin = f.debut + CUISSON, e = t.min >= fin ? 'sortie' : t.min >= f.debut ? 'cours' : 'prevue';
      return { debut: f.debut, fin: fin, nb: f.nb, etat: e, part: e === 'sortie' ? 100 : e === 'cours' ? Math.round((t.min - f.debut) / CUISSON * 100) : 0 };
    }).sort(function (a, b) { return a.debut - b.debut; });
  }
  function stock(t, cmd, four) {
    var sortis = four.filter(function (f) { return f.etat === 'sortie'; }).reduce(function (s, f) { return s + f.nb; }, 0);
    var partis = Math.ceil(cmd.filter(function (c) { return c.statut === 'remis'; }).reduce(function (s, c) { return s + c.poulets; }, 0)) + memoire.comptoir;
    var reserves = Math.ceil(cmd.filter(function (c) { return c.statut !== 'remis' && c.creneau <= t.min + 150; }).reduce(function (s, c) { return s + c.poulets; }, 0));
    return { sortis: sortis, partis: partis, reserves: reserves, libres: Math.max(0, sortis - partis - reserves) };
  }
  function ligneFournee(f) {
    var titre = f.etat === 'sortie' ? 'Sortie à ' + heure(f.fin) : f.etat === 'cours' ? 'En train de tourner · sortie à ' + heure(f.fin) : 'Prévue à ' + heure(f.debut);
    return '<li class="est-' + f.etat + '"><div><b>' + pluriel(f.nb, 'poulet') + '</b><small>' + titre + '</small></div><span>' + (f.etat === 'cours' ? f.part + ' %' : f.etat === 'sortie' ? '✓ prête' : 'à lancer') + '</span><div class="jauge" role="img" aria-label="' + f.part + ' % de la cuisson"><i style="--v:' + f.part + '%"></i></div></li>';
  }

  /* ───── Tout repeindre ───── */
  var filtre = 'toutes';
  function peindre() {
    var t = maintenant(), cmd = commandes(t), four = fournees(t), st = stock(t, cmd, four), plages = HORAIRES[t.jour];
    var ouvert = ouvertA(t, t.min), prochaine = plages.filter(function (p) { return t.min < p[0]; })[0], enCours = plages.filter(function (p) { return t.min >= p[0] && t.min < p[1]; })[0];
    var reste = cmd.filter(function (c) { return c.statut !== 'remis'; }), remises = cmd.filter(function (c) { return c.statut === 'remis'; });
    var somme = function (l) { return l.reduce(function (s, c) { return s + c.total; }, 0); };
    var encaisse = somme(remises) + memoire.comptoir * CARTE.entier.prix;

    $('[data-date]').textContent = t.texte.charAt(0).toUpperCase() + t.texte.slice(1);
    $('[data-etat]').textContent = ouvert ? 'Ouvert jusqu’à ' + heure(enCours[1]) : prochaine ? 'Fermé, on rouvre à ' + heure(prochaine[0]) : 'Fermé pour aujourd’hui';
    $('[data-point]').classList.toggle('est-ouvert', ouvert);
    $('[data-heure]').textContent = 'lu à ' + heure(t.min);
    $('[data-t-encaisse]').textContent = euro(encaisse); $('[data-t-prevu]').textContent = euro(somme(reste)); $('[data-t-libres]').textContent = st.libres;

    var ligne = function (c, large) {
      return '<li class="' + (c.statut === 'remis' ? 'est-remis' : '') + '"><time>' + heure(c.creneau) + '</time><div><b>' + propre(c.prenom) + '</b>' + (large ? '<small>' + propre(c.tel) + ' · <span class="source">' + c.source + (c.nouvelle ? ' · nouveau' : '') + '</span></small>' : '<small>' + propre(c.quoi) + '</small>') + '</div>' +
        (large ? '<div class="lignes">' + propre(c.quoi) + '</div>' : '') + '<div class="fin">' + (large ? '<span class="prix"><b>' + euro(c.total) + '</b></span>' : '') + etiquette(c) + (large ? bouton(c) : '') + '</div></li>';
    };
    var p = reste[0];
    $('[data-prochain]').innerHTML = p ? '<div class="prochain"><span class="prochain__heure">' + heure(p.creneau) + '</span><div><b>' + propre(p.prenom) + ' · ' + euro(p.total) + '</b><span>' + propre(p.quoi) + '</span></div>' + bouton(p) + '</div>'
      : '<p class="vide">' + (cmd.length ? 'Tout est remis. Plus de retrait prévu aujourd’hui.' : 'Pas de retrait prévu aujourd’hui.') + '</p>';
    $('[data-suivants]').innerHTML = reste.slice(1, 7).map(function (c) { return ligne(c, false); }).join('');
    $('[data-commandes]').innerHTML = cmd.filter(function (c) { return filtre === 'toutes' || c.statut === filtre; }).map(function (c) { return ligne(c, true); }).join('') || '<li><span></span><div>Rien ici pour l’instant.</div></li>';

    var bientot = reste.filter(function (c) { return c.statut === 'a-preparer' && c.creneau <= t.min + 45; }), neuves = cmd.filter(function (c) { return c.nouvelle && !memoire.vues[c.id]; }), taches = [];
    if (neuves.length) taches.push('<li><div><b>' + pluriel(neuves.length, 'nouvelle') + ' ' + (neuves.length > 1 ? 'commandes' : 'commande') + ' du site</b><small>' + neuves.map(function (c) { return propre(c.prenom) + ' à ' + heure(c.creneau); }).join(', ') + '</small></div><a class="btn btn--petit btn--plein" href="#commandes">Voir</a></li>');
    if (bientot.length) taches.push('<li><div><b>' + pluriel(bientot.length, 'commande') + ' à préparer avant ' + heure(bientot[bientot.length - 1].creneau) + '</b><small>' + bientot.map(function (c) { return propre(c.prenom); }).join(', ') + '</small></div><a class="btn btn--petit" href="#commandes">Préparer</a></li>');
    if (ouvert && st.libres <= 3 && !four.some(function (f) { return f.etat === 'cours'; })) taches.push('<li><div><b>Plus que ' + pluriel(st.libres, 'poulet') + ' libre' + (st.libres > 1 ? 's' : '') + '</b><small>Aucune fournée ne tourne en ce moment.</small></div><a class="btn btn--petit" href="#broche">La broche</a></li>');
    if (vitrine.date !== t.date) taches.push('<li><div><b>La carte du jour n’est pas publiée</b><small>Le site affiche encore celle d’hier.</small></div><a class="btn btn--petit" href="#carte">Ouvrir</a></li>');
    $('[data-taches]').innerHTML = taches.join('') || '<li class="ok">✓ Rien à traiter. Tout va bien.</li>';
    $('[data-broche-mini]').innerHTML = four.filter(function (f) { return f.etat !== 'sortie'; }).slice(0, 2).map(ligneFournee).join('') || '<li class="est-prevue"><div><small>Plus de fournée prévue aujourd’hui.</small></div></li>';

    var nb = $('[data-nb-commandes]'), aFaire = reste.filter(function (c) { return c.statut === 'a-preparer'; }).length;
    nb.hidden = !aFaire; nb.textContent = aFaire; $('[data-nb-carte]').hidden = !brouillon;

    $('[data-b-sortis]').textContent = st.sortis; $('[data-b-reserves]').textContent = st.reserves; $('[data-b-partis]').textContent = st.partis; $('[data-b-libres]').textContent = st.libres;
    $('[data-cpt-n]').textContent = memoire.comptoir;
    $('[data-fournees]').innerHTML = four.map(ligneFournee).join('') || '<li class="est-prevue"><div><small>Pas de fournée aujourd’hui.</small></div></li>';

    /* Les chiffres : la journée vient des commandes ci-dessus, le reste est un exemple */
    var EXEMPLE_JOUR = { 1: 548, 2: 612, 3: 590, 4: 655, 5: 823, 6: 934 }, jours = [], d = t.jour, total = somme(cmd) + memoire.comptoir * CARTE.entier.prix;
    while (jours.length < 6) { d = (d + 6) % 7; if (HORAIRES[d].length) jours.unshift({ nom: JOURS[d].slice(0, 3), v: EXEMPLE_JOUR[d] }); }
    jours.push({ nom: 'en cours', v: Math.round(encaisse), jour: true });
    var max = Math.max.apply(null, jours.map(function (j) { return j.v; })) || 1;
    $('[data-barres]').innerHTML = jours.map(function (j) { return '<div class="' + (j.jour ? 'est-jour' : '') + '" style="--v:' + (j.v / max * 100).toFixed(1) + '%"><em>' + j.v + ' €</em><i></i><span>' + j.nom + '</span></div>'; }).join('');
    $('[data-barres-table]').innerHTML = '<caption>Chiffre d’affaires par jour</caption>' + jours.map(function (j) { return '<tr><th scope="row">' + j.nom + '</th><td>' + j.v + ' €</td></tr>'; }).join('');
    $('[data-c-jour]').textContent = euro(encaisse); $('[data-c-panier]').textContent = cmd.length ? euro(somme(cmd) / cmd.length) : '—';
    $('[data-c-site]').textContent = cmd.filter(function (c) { return c.source === 'Site'; }).length + ' sur ' + cmd.length;
    $('[data-c-poulets]').textContent = st.partis;
    var rang = function (l) { var m = Math.max.apply(null, l.map(function (x) { return x[1]; })); return l.map(function (x) { return '<li><span>' + x[0] + '</span><span>' + x[1] + (x[2] || '') + '</span><i style="--v:' + (x[1] / m * 100).toFixed(0) + '%"></i></li>'; }).join(''); };
    $('[data-classement]').innerHTML = rang([['Poulet rôti entier', 148], ['Pommes grenailles', 121], ['Demi-poulet rôti', 64], ['Légumes de saison', 58], ['Poulet à la découpe', 43]]);
    $('[data-moments]').innerHTML = rang([['Le déjeuner', 58, ' %'], ['Le soir', 42, ' %']]);
    void total; garder();
  }

  /* ───── La carte du jour ───── */
  function peindreCarte() {
    var bascule = function (attr, on, texte) { return '<label class="bascule"><input type="checkbox" ' + attr + (on ? ' checked' : '') + '><i></i><span>' + texte + '</span></label>'; };
    $('[data-plats]').innerHTML = PLATS.map(function (p) {
      var e = vitrine.plats[p[0]] || {}, on = e.on !== false;
      return '<li class="' + (on ? '' : 'est-absent') + '"><img src="../img/' + p[1] + '.webp" alt="" loading="lazy"><b>' + p[0] + '</b><div class="plats__reglages">' + bascule('data-plat="' + p[0] + '"', on, on ? 'En vitrine' : 'Pas aujourd’hui') +
        '<input type="text" inputmode="decimal" placeholder="prix" aria-label="Prix de ' + p[0] + '" data-prix="' + p[0] + '" value="' + propre(e.prix || '') + '"></div></li>';
    }).join('');
    $('[data-fixes]').innerHTML = Object.keys(CARTE).map(function (k) {
      var on = (vitrine.fixes[k] || {}).on !== false;
      return '<li class="' + (on ? '' : 'est-absent') + '"><img src="' + CARTE[k].photo + '" alt="" loading="lazy"><b>' + CARTE[k].nom + ' · ' + euro(CARTE[k].prix) + '</b><div class="plats__reglages">' + bascule('data-fixe="' + k + '"', on, on ? 'Disponible' : 'Épuisé') + '</div></li>';
    }).join('');
  }
  var toastT;
  function toast(texte) { var n = $('[data-toast]'); n.textContent = texte; n.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { n.hidden = true; }, 3200); }

  document.addEventListener('change', function (e) {
    var c = e.target;
    if (c.hasAttribute('data-plat')) { var n = c.getAttribute('data-plat'); vitrine.plats[n] = vitrine.plats[n] || {}; vitrine.plats[n].on = c.checked; brouillon = true; peindreCarte(); peindre(); }
    if (c.hasAttribute('data-fixe')) { vitrine.fixes[c.getAttribute('data-fixe')] = { on: c.checked }; brouillon = true; peindreCarte(); peindre(); }
    if (c.hasAttribute('data-prix')) { var p = c.getAttribute('data-prix'); vitrine.plats[p] = vitrine.plats[p] || {}; vitrine.plats[p].prix = c.value.trim().slice(0, 12); brouillon = true; peindre(); }
  });

  /* ───── Les gestes ───── */
  var boite = $('[data-boite]'), panier = {};
  function peindreBoite() {
    $('[data-boite-lignes]').innerHTML = Object.keys(CARTE).map(function (k) {
      return '<p><span>' + CARTE[k].nom + ' · ' + euro(CARTE[k].prix) + '</span><span class="qte"><button type="button" data-b="' + k + '" data-d="-1" aria-label="Moins">−</button><b>' + (panier[k] || 0) + '</b><button type="button" data-b="' + k + '" data-d="1" aria-label="Plus">+</button></span></p>';
    }).join('');
    $('[data-boite-total]').textContent = euro(Object.keys(panier).reduce(function (s, k) { return s + panier[k] * CARTE[k].prix; }, 0));
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button,a'); if (!b) return;
    if (b.hasAttribute('data-avance')) {
      var id = b.getAttribute('data-avance'), c = commandes(maintenant()).filter(function (x) { return x.id === id; })[0]; if (!c) return;
      memoire.statuts[id] = c.statut === 'a-preparer' ? 'pret' : 'remis'; memoire.vues[id] = 1;
      toast(memoire.statuts[id] === 'pret' ? 'Commande de ' + c.prenom + ' prête.' : 'Remise à ' + c.prenom + ' · ' + euro(c.total) + ' encaissés.'); peindre();
    }
    if (b.hasAttribute('data-f')) { filtre = b.getAttribute('data-f'); $$('[data-f]').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); peindre(); }
    if (b.hasAttribute('data-cpt')) { memoire.comptoir = Math.max(0, memoire.comptoir + +b.getAttribute('data-cpt')); peindre(); }
    if (b.hasAttribute('data-fournee')) { var t = maintenant(); fournees(t); memoire.fournees.push({ debut: t.min, nb: 12 }); toast('Fournée de 12 lancée · sortie à ' + heure(t.min + CUISSON) + '.'); peindre(); }
    if (b.hasAttribute('data-publier')) { vitrine.date = maintenant().date; try { localStorage.setItem('coq-vitrine', JSON.stringify(vitrine)); } catch (err) {} brouillon = false; toast('C’est publié. Le site est à jour.'); peindre(); }
    if (b.hasAttribute('data-nouvelle')) {
      var n = maintenant(), opts = [];
      HORAIRES[n.jour].forEach(function (p) { for (var m = p[0] + 30; m <= p[1] - 15; m += 15) if (m >= n.min + 10) opts.push(m); });
      if (!opts.length) { toast('Plus de créneau de retrait aujourd’hui.'); return; }
      $('[data-creneaux]').innerHTML = opts.map(function (m) { return '<option value="' + m + '">' + heure(m) + '</option>'; }).join('');
      panier = { entier: 1 }; $('[data-form]').reset(); peindreBoite(); boite.showModal();
    }
    if (b.hasAttribute('data-b')) { var k = b.getAttribute('data-b'); panier[k] = Math.max(0, (panier[k] || 0) + +b.getAttribute('data-d')); if (!panier[k]) delete panier[k]; peindreBoite(); }
    if (b.hasAttribute('data-annuler')) boite.close('non');
  });
  $('[data-form]').addEventListener('submit', function (e) {
    var f = e.target; if (!Object.keys(panier).length) { e.preventDefault(); toast('Ajoutez au moins un article.'); return; }
    memoire.ajoutees.push({ id: 'tel' + Date.now(), creneau: +f.creneau.value, prenom: f.prenom.value.trim(), tel: f.tel.value.trim(), lignes: panier, source: 'Téléphone', ajoutee: true });
    toast('Commande de ' + f.prenom.value.trim() + ' enregistrée pour ' + heure(+f.creneau.value) + '.'); peindre();
  });

  /* ───── Les onglets ───── */
  function onglet() {
    var nom = (location.hash || '#accueil').slice(1); if (!$('[data-vue="' + nom + '"]')) nom = 'accueil';
    $$('[data-vue]').forEach(function (v) { v.hidden = v.getAttribute('data-vue') !== nom; });
    $$('[data-onglet]').forEach(function (a) { if (a.getAttribute('data-onglet') === nom) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (nom === 'commandes') { commandes(maintenant()).forEach(function (c) { if (c.nouvelle) memoire.vues[c.id] = 1; }); }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { onglet(); peindre(); });
  window.addEventListener('storage', peindre);
  if (force) { $$('a[href^="#"]').forEach(function (a) { a.addEventListener('click', function () { /* garde ?heure= */ }); }); $('[data-plein]').textContent = 'revenir à l’heure réelle'; $('[data-plein]').href = location.pathname; }
  peindreCarte(); onglet(); peindre(); setInterval(peindre, 30000);
})();
