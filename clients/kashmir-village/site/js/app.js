/* Kashmir Village — la page.
   L'heure qu'il est à Marseille, l'ouverture en six images, la carte des tarifs, la table tournante du buffet,
   les photos en grand, et l'île qui dit où l'on est.
   Règle : les choses arrivent une fois, ou répondent à une main. */
(() => {
  "use strict";
  const KV = window.KV;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rejouer = (e, classe) => { e.classList.remove(classe); void e.offsetWidth; e.classList.add(classe); };
  const borne = (v) => Math.max(0, Math.min(1, v));

  /* ───────── L'heure à Marseille ───────── */
  const JOURS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  let decalage = 0;
  function maintenant() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      second: "2-digit",
    }).formatToParts(new Date(Date.now() + decalage)).map((x) => [x.type, x.value]));
    return { jour: JOURS[p.weekday], minutes: +p.hour * 60 + +p.minute, sec: +p.hour * 3600 + +p.minute * 60 + +p.second, a: +p.year, m: +p.month, j: +p.day };
  }
  // Pour voir le site à une autre heure sans attendre : ?heure=18:29:50 (l'horloge continue de tourner)
  const voulue = new URLSearchParams(location.search).get("heure");
  if (voulue && /^\d{1,2}:\d{2}(:\d{2})?$/.test(voulue)) {
    const [h, m, s = 0] = voulue.split(":").map(Number);
    decalage = (h * 3600 + m * 60 + s - maintenant().sec) * 1000;
  }
  const enMinutes = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  const heure = (hhmm) => { const [h, m] = hhmm.split(":"); return `${+h}h${m === "00" ? "" : m}`; };
  const euros = (n) => `${n.toFixed(2).replace(".", ",")} €`;
  // Le tarif dépend du jour ET du service : week-end, jours fériés, veilles, vacances (voir tarifs.js)
  const TF = window.KVtarifs, T = () => TF.reglages();
  const cleDe = (n, plus = 0) => new Date(Date.UTC(n.a, n.m - 1, n.j + plus)).toISOString().slice(0, 10);
  const typeJour = (k, s) => TF.type(k, s).type;
  const prix = (k, s) => TF.prix(k, s);
  const dateFr = (k, o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(TF.dateDe(k));

  function etat() {
    const n = maintenant(), s = KV.services;
    const mo = enMinutes(s.midi.ouvre), mf = enMinutes(s.midi.ferme), so = enMinutes(s.soir.ouvre), sf = enMinutes(s.soir.ferme);
    if (n.minutes < mo) return { ouvert: false, service: "midi", texte: `Ouvre à ${heure(s.midi.ouvre)}` };
    if (n.minutes < mf) return { ouvert: true, service: "midi", texte: `Ouvert jusqu’à ${heure(s.midi.ferme)}` };
    if (n.minutes < so) return { ouvert: false, service: "soir", texte: `Ouvre à ${heure(s.soir.ouvre)}` };
    if (n.minutes < sf) return { ouvert: true, service: "soir", texte: `Ouvert jusqu’à ${heure(s.soir.ferme)}` };
    return { ouvert: false, service: "midi", demain: true, texte: `Rouvre demain à ${heure(s.midi.ouvre)}` };
  }

  /* ───────── Midi ou soir : le prix affiché, et la lumière de toute la page ───────── */
  let service = etat().service, dernierEtat = "", rafraichirIle = null;
  function peindre() {
    const n = maintenant(), e = etat();
    const jour = cleDe(n, e.demain ? 1 : 0), p = prix(jour, service);
    const racine = document.documentElement;
    racine.dataset.ouvert = e.ouvert ? "oui" : "non";
    racine.dataset.service = service;
    $$("[data-h]").forEach((dd) => dd.classList.toggle("en-cours", e.ouvert && dd.dataset.h === e.service));
    $$("[data-service-btn]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.serviceBtn === service)));
    const leJour = (e.demain ? "demain, " : "") + dateFr(jour, { weekday: "long", day: "numeric", month: "long" });
    $$("[data-jour]").forEach((x) => (x.textContent = leJour));
    $$("[data-etat-texte], [data-h-etat]").forEach((x) => (x.textContent = e.texte));
    $$("[data-prix-adulte]").forEach((x) => (x.textContent = euros(p)));
    $$("[data-prix-enfant]").forEach((x) => (x.textContent = euros(T().enfant)));
    dernierEtat = e.texte; rafraichirIle?.();
    // le prix du service en cours, ou du prochain : l'accroche de l'ouverture et la barre du bas
    $$("[data-prix-maintenant]").forEach((x) => (x.textContent = euros(prix(jour, e.service))));
    $$("[data-quand]").forEach((x) => (x.textContent = e.demain ? "demain midi" : e.service === "midi" ? "ce midi" : "ce soir"));
    peindreCarte(jour, e);
    peindreCadran(n);
  }

  /* ───────── La carte des tarifs : une ligne par cas, comme sur un menu. Une ligne se touche : la table se règle dessus. ───────── */
  const ORDRE = [1, 2, 3, 4, 5, 6, 0], NOMS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function enClair(jours) { // [1,2,3,4] → « du lundi au jeudi » ; [6,0] → « samedi et dimanche »
    if (!jours.length) return "";
    const rangs = jours.map((j) => ORDRE.indexOf(j)), suivis = rangs.every((r, i) => i === 0 || r === rangs[i - 1] + 1);
    if (suivis && jours.length >= 3) return `du ${NOMS[jours[0]]} au ${NOMS[jours.at(-1)]}`;
    const noms = jours.map((j) => NOMS[j]);
    return noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}`;
  }
  let choix = null; // la ligne qui correspond à la table en cours de réglage
  function peindreCarte(jour, e) {
    const t = T(), vacances = (t.vacances || []).filter((v) => v.au >= jour);
    const ligne = (type, s) => {
      const forts = s === "midi" ? t.fortMidi : t.fortSoir, fort = type === "weekend";
      const jours = ORDRE.filter((j) => forts.includes(j) === fort);
      const aussi = fort ? [t.feries && "jours fériés", s === "soir" && t.veilles && "veilles de jours fériés", vacances.length && "vacances scolaires"].filter(Boolean).join(", ")
        : (t.feries || vacances.length ? `hors ${[t.feries && "jours fériés", vacances.length && "vacances"].filter(Boolean).join(" et ")}` : "");
      const ici = type === typeJour(jour, s) && s === e.service, id = `${type}-${s}`;
      const quand = e.demain ? "Demain midi" : s === "midi" ? "Ce midi" : "Ce soir";
      return `<button type="button" class="ligne${ici ? " est-ici" : ""}${choix === id ? " est-choisie" : ""}" data-ligne="${id}" aria-label="${majuscule(enClair(jours))}, ${s === "midi" ? "le midi" : "le soir"} : ${euros(t[type][s])} par adulte. Régler la table sur ce tarif">
        <span class="ligne__quoi"><b>${majuscule(enClair(jours)) || (fort ? "Jours fériés" : "Tous les jours")}${ici ? ` <em class="ligne__ici">${quand}</em>` : ""}</b>${aussi ? `<small>${aussi}</small>` : ""}</span>
        <i class="ligne__points"></i><span class="ligne__prix">${euros(t[type][s])}</span></button>`;
    };
    const rubrique = (s) => `<section class="rubrique"><h3><span>Le ${s}</span><small>${heure(KV.services[s].ouvre)} – ${heure(KV.services[s].ferme)}</small></h3>${ligne("semaine", s)}${ligne("weekend", s)}</section>`;
    $("[data-carte-tarifs]").innerHTML = rubrique("midi") + rubrique("soir") + `
      <section class="rubrique"><h3><span>Les enfants</span></h3>
        <p class="ligne"><span class="ligne__quoi"><b>Tarif enfant</b><small>midi et soir, tous les jours</small></span><i class="ligne__points"></i><span class="ligne__prix">${euros(t.enfant)}</span></p>
        <p class="ligne"><span class="ligne__quoi"><b>Moins de 3 ans</b></span><i class="ligne__points"></i><span class="ligne__mot">offert</span></p>
      </section>`;
    $("[data-naan-sup]").textContent = t.naanSup ? euros(t.naanSup) : "payant";
    const tj = TF.type(jour, e.service), special = !["semaine", "week-end", "vendredi soir"].includes(tj.raison);
    $("[data-tarif-jour]").textContent = special ? `${e.demain ? "Demain" : "Aujourd’hui"}, ${dateFr(jour, { weekday: "long", day: "numeric", month: "long" })} : tarif week-end (${tj.raison}).` : "";
    const periode = (v) => `${v.nom} (du ${dateFr(v.du, { day: "numeric", month: "long" })} au ${dateFr(v.au, { day: "numeric", month: "long" })})`;
    $("[data-tarif-regles]").textContent = vacances.length ? `Vacances scolaires au tarif week-end : ${vacances.map(periode).join(", ")}.` : "";
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ligne]"); if (!b) return;
    const [type, s] = b.dataset.ligne.split("-");
    window.KVresa?.regler({ type, service: s });
    if (innerWidth <= 1100) allerA($("#reserver"), marge());
  });
  // La table se règle : la ligne de la carte qui lui correspond s'encadre
  document.addEventListener("kv:express", (ev) => {
    choix = `${ev.detail.type}-${ev.detail.service}`;
    $$("[data-ligne]").forEach((l) => l.classList.toggle("est-choisie", l.dataset.ligne === choix));
  });

  // Le cadran : de 11 h à minuit, les deux services en laiton, un point pour l'heure qu'il est
  function peindreCadran(n) {
    const c = $("[data-cadran]"), d0 = 11 * 60, d1 = 24 * 60, pc = (m) => `${(borne((m - d0) / (d1 - d0)) * 100).toFixed(2)}%`;
    if (!c.children.length) {
      for (const s of [KV.services.midi, KV.services.soir]) {
        const i = el("i"); i.style.left = pc(enMinutes(s.ouvre)); i.style.width = `calc(${pc(enMinutes(s.ferme))} - ${pc(enMinutes(s.ouvre))})`; c.append(i);
      }
      c.append(el("b"));
    }
    c.lastElementChild.style.left = pc(n.minutes);
    c.lastElementChild.hidden = n.minutes < d0;
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-service-btn]"); if (!b || service === b.dataset.serviceBtn) return;
    service = b.dataset.serviceBtn; peindre();
    $$("[data-prix-adulte]").forEach((x) => rejouer(x, "roule")); // le prix change en glissant, pas d'un coup
    annoncer(service === "midi" ? "Tarif du midi" : "Tarif du soir");
  });

  /* ───────── Les verbes (Entrez, À volonté, Revenez) prennent toute la place qu'on leur laisse ───────── */
  const verbes = $$("[data-verbe]");
  function ajuster() {
    for (const v of verbes) {
      v.style.setProperty("--corps", "100px");
      const cs = getComputedStyle(v), dispo = v.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const morceaux = $$("span", v), enLigne = getComputedStyle(morceaux[0]).display !== "block";
      v.style.fontSize = "100px"; // on mesure à corps connu, quelle que soit la limite posée par la feuille de style
      const larges = morceaux.map((s) => s.getBoundingClientRect().width);
      v.style.fontSize = "";
      const total = enLigne ? larges.reduce((a, b) => a + b, 0) : Math.max(...larges);
      v.style.setProperty("--corps", `${Math.floor((dispo / total) * 100 * 0.985)}px`);
    }
  }

  /* ───────── Où l'on est dans la page : la rubrique en cours s'allume dans l'île ───────── */
  const ile = $("[data-ile]"), barre = $("[data-barre]"), affiche = $("[data-affiche]"), accroche = $("[data-accroche]");
  const liens = $$("[data-nav] a"), onglets = $("[data-onglets]");
  const rubriques = [...new Set(liens.map((a) => a.hash))].map((h) => $(h)).filter(Boolean);
  const etroit = () => innerWidth <= 720;
  const marge = () => (innerWidth <= 1100 ? 128 : 92);
  const allerA = (cible, m = 0) => scrollTo({ top: Math.max(0, cible.getBoundingClientRect().top + scrollY - m), behavior: calme ? "auto" : "smooth" });
  let enAttente = false, actives = "";
  function surDefilement() {
    if (!enAttente) { enAttente = true; requestAnimationFrame(() => { enAttente = false; deriver(); }); }
    // sur téléphone, la barre du bas ne vient qu'une fois passé le bouton de l'ouverture : jamais deux boutons à la fois
    const entre = document.body.classList.contains("est-entre"), pastille = accroche.getBoundingClientRect();
    const pastilleVue = etroit() && pastille.height > 0 && pastille.bottom > 72 && pastille.top < innerHeight;
    barre.classList.toggle("est-la", entre && (etroit() ? !pastilleVue : scrollY > innerHeight * 0.6));
    ile.classList.toggle("a-passe", scrollY > affiche.offsetHeight - 140);
    if (auto && scrollY > innerHeight) { auto = false; clearTimeout(relais); affiche.classList.remove("joue"); } // plus personne ne regarde l'ouverture
    // la rubrique la plus basse dont le haut a passé le seuil ; deux rubriques côte à côte s'allument ensemble
    const seuil = marge() + 60; let haut = -Infinity;
    const hauts = rubriques.map((r) => r.getBoundingClientRect().top);
    hauts.forEach((t) => { if (t <= seuil && t > haut) haut = t; });
    const ici = rubriques.filter((_, i) => hauts[i] <= seuil && Math.abs(hauts[i] - haut) < 40).map((r) => `#${r.id}`);
    if (ici.join() !== actives) {
      actives = ici.join();
      liens.forEach((a) => a.setAttribute("aria-current", String(ici.includes(a.hash))));
      const o = $('a[aria-current="true"]', onglets);
      if (o && onglets.scrollWidth > onglets.clientWidth) onglets.scrollTo({ left: o.offsetLeft - 16, behavior: calme ? "auto" : "smooth" });
    }
  }
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#"]'); if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const but = document.getElementById(a.hash.slice(1)); if (!but) return;
    if (but.matches('details')) but.open = true; // « Modifier ou annuler » : on arrive sur la réponse, déjà ouverte
    ev.preventDefault(); allerA(but, but.id === "entrez" ? 0 : marge());
    // activé au clavier : la tabulation suivante repart de la rubrique, pas du haut de la page
    if (!ev.detail) { if (!but.hasAttribute("tabindex")) but.tabIndex = -1; but.focus({ preventScroll: true }); }
  });

  /* ───────── L'ouverture : six volets. Ils se relaient seuls ; dès qu'on y touche, c'est la main qui décide. ───────── */
  const volets = $$("[data-volet]"), fils = $$("[data-fil] i"), DUREE_VOLET = 6000;
  let volet = 0, relais = null, auto = !calme;
  // une colonne de pastilles rondes, une par image, pour passer de l'une à l'autre
  const rail = el("div", "affiche__rail"); affiche.append(rail);
  const pastilles = volets.map((v, i) => {
    const b = el("button", "", `<img alt="">`);
    b.type = "button"; b.setAttribute("aria-label", $(".plaque", v).textContent);
    b.addEventListener("click", () => montrerVolet(i, true)); rail.append(b); return b;
  });
  // Les images 2 à 6 et les pastilles attendent que la page soit chargée : la première image passe devant.
  // Sur téléphone la colonne de pastilles est cachée : ses images ne sont demandées que si l'écran s'élargit.
  const telephone = matchMedia("(max-width:720px)");
  let attendu = false;
  const vignettes = () => {
    if (!attendu || telephone.matches) return;
    pastilles.forEach((b, i) => { const img = $("img", volets[i]), p = $("img", b); if (!p.getAttribute("src")) p.src = img.getAttribute("src") || img.dataset.src; });
  };
  const charger = () => {
    attendu = true; vignettes();
    volets.forEach((v) => { const i = $("img[data-src]", v); if (i) { i.src = i.dataset.src; delete i.dataset.src; } });
  };
  if (document.readyState === "complete") charger(); else addEventListener("load", charger);
  telephone.addEventListener?.("change", vignettes);
  let sortie;
  function montrerVolet(i, parLaMain) {
    if (parLaMain) charger(); // feuilletée avant la fin du chargement : jamais de diapositive vide
    const avant = volet; volet = (i + volets.length) % volets.length;
    if (avant !== volet) { // l'image qu'on quitte reste dessous, le temps que la nouvelle la recouvre
      volets.forEach((v) => v.classList.remove("sort")); volets[avant].classList.add("sort");
      clearTimeout(sortie); sortie = setTimeout(() => volets[avant].classList.remove("sort"), 1300);
    }
    volets.forEach((v, k) => { v.classList.toggle("est-vu", k === volet); v.setAttribute("aria-pressed", String(k === volet)); });
    pastilles.forEach((b, k) => b.classList.toggle("est-la", k === volet));
    fils.forEach((f, k) => { f.classList.toggle("fait", k < volet); f.classList.remove("en-cours"); });
    void affiche.offsetWidth; fils[volet].classList.add("en-cours");
    if (parLaMain && !etroit()) auto = false; // sur grand écran, celui qui choisit garde la main
    const duree = (etroit() && +volets[volet].dataset.duree) || DUREE_VOLET; // la tablée prend le temps de défiler en entier
    affiche.style.setProperty("--duree", `${duree}ms`);
    clearTimeout(relais); affiche.classList.toggle("joue", auto);
    if (auto) relais = setTimeout(() => montrerVolet(volet + 1), duree);
  }
  affiche.style.setProperty("--duree", `${DUREE_VOLET}ms`);
  volets.forEach((v, i) => {
    v.addEventListener("click", (ev) => {
      if (etroit()) { // comme une story : à droite on avance, au bord gauche on revient
        const r = v.getBoundingClientRect();
        return montrerVolet(volet + (ev.clientX - r.left < r.width * 0.3 ? -1 : 1), true);
      }
      if (i === volet) return allerA($(v.dataset.vers), marge()); // le volet ouvert mène à sa suite, plus bas dans la page
      montrerVolet(i, true);
    });
    v.addEventListener("keydown", (ev) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return;
      ev.preventDefault(); montrerVolet(volet + d, true); volets[volet].focus();
    });
  });
  // on ne relaie pas ce que personne ne regarde
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(relais); else if (auto) montrerVolet(volet); });
  $('[data-ordre="entrez"]').addEventListener("click", () => allerA($("#tarifs"), marge()));

  /* ───────── Au défilement : les deux tablées dérivent dans leur cadre, la devise s'allume mot à mot ───────── */
  const enseignes = $$("[data-enseigne]"), devise = $("[data-devise]"), motsDevise = devise ? $$("a", devise) : [];
  function deriver() {
    if (calme) return;
    const H = innerHeight;
    for (const d of enseignes) {
      const r = d.getBoundingClientRect(); if (r.bottom < -80 || r.top > H + 80) continue;
      d.style.setProperty("--d", Math.max(-1, Math.min(1, (r.top + r.height / 2 - H / 2) / H)).toFixed(3));
    }
    if (devise) {
      const r = devise.getBoundingClientRect();
      if (r.bottom > -40 && r.top < H + 40) {
        const avance = borne((H * 0.88 - r.top) / (H * 0.5));
        motsDevise.forEach((m, i) => m.classList.toggle("allume", avance >= (i + 1) / (motsDevise.length + 0.5)));
      }
    }
  }

  /* ───────── La table tournante : une assiette par comptoir. On la tire, on clique, on pousse au clavier. ───────── */
  const plateau = $("[data-plateau]"), zone = $("[data-assiettes]"), tablist = $("[data-comptoirs]"), panneau = $("[data-comptoir]"), etiquette = $("[data-c-tag]");
  const N = KV.stands.length, PAS = 360 / N;
  let angle = 0, vitesse = 0, cible = 0, tire = false, enMarche = false, devant = -1, aBouge = false;
  const assiettes = KV.stands.map((st, i) => {
    const b = el("button", "assiette", `<img loading="lazy" src="${st.photo}" alt="" draggable="false">`);
    b.type = "button"; b.tabIndex = -1; b.setAttribute("aria-hidden", "true");
    b.addEventListener("click", () => { if (!aBouge) aller(i); }); zone.append(b);
    const t = el("button"); t.type = "button"; t.id = `onglet-${st.id}`; t.textContent = st.enseigne;
    t.setAttribute("role", "tab"); t.setAttribute("aria-controls", "comptoir");
    t.addEventListener("click", () => aller(i));
    t.addEventListener("keydown", (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return; ev.preventDefault(); const k = (i + d + N) % N; aller(k); tablist.children[k].focus(); });
    tablist.append(t);
    return b;
  });
  const norme = (a) => ((a + 180) % 360 + 360) % 360 - 180;
  function placer() {
    const rayon = $(".plateau__cercle", plateau).offsetWidth / 2;
    assiettes.forEach((b, i) => {
      const phi = norme(i * PAS + angle), rad = (phi * Math.PI) / 180, pres = Math.max(0, Math.cos(rad));
      const x = rayon * Math.sin(rad), y = rayon * (1 - Math.cos(rad)), s = 0.46 + 0.54 * Math.pow(pres, 2.4);
      b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(3)}) rotate(${(phi * 0.9).toFixed(2)}deg)`;
      b.style.zIndex = String(Math.round(pres * 10));
      b.style.filter = `brightness(${(0.5 + 0.5 * Math.pow(pres, 5)).toFixed(3)})`;
      b.style.visibility = Math.abs(phi) > 118 ? "hidden" : "visible";
    });
  }
  function tic() {
    if (!tire) {
      const ecart = cible - angle; vitesse += ecart * 0.085; vitesse *= 0.72; angle += vitesse;
      if (Math.abs(ecart) < 0.02 && Math.abs(vitesse) < 0.02) { angle = cible; vitesse = 0; enMarche = false; }
    }
    placer();
    const i = ((Math.round(-angle / PAS) % N) + N) % N; if (i !== devant) montrer(i);
    if (enMarche || tire) requestAnimationFrame(tic);
  }
  const lancer = () => { if (!enMarche) { enMarche = true; requestAnimationFrame(tic); } };
  function aller(i) {
    i = ((i % N) + N) % N; cible = angle + norme(-i * PAS - angle);
    if (calme) { angle = cible; placer(); montrer(i); return; }
    lancer();
  }
  $$("[data-tourner]").forEach((b) => b.addEventListener("click", () => aller(devant + +b.dataset.tourner)));
  let x0 = 0, a0 = 0, xDernier = 0, tDernier = 0;
  plateau.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest(".plateau__fleche")) return;
    tire = true; aBouge = false; x0 = xDernier = ev.clientX; a0 = angle; tDernier = ev.timeStamp; vitesse = 0; plateau.classList.add("se-tire"); lancer();
  });
  addEventListener("pointermove", (ev) => {
    if (!tire) return;
    const dx = ev.clientX - x0, taille = assiettes[0].offsetWidth || 300, rayon = $(".plateau__cercle", plateau).offsetWidth / 2;
    if (Math.abs(dx) > 6) aBouge = true;
    angle = a0 + (dx / (taille * 0.8)) * PAS; // tirer d'une largeur d'assiette fait avancer d'un comptoir
    vitesse = ((ev.clientX - xDernier) / rayon) * 57.3 * (16 / Math.max(1, ev.timeStamp - tDernier));
    xDernier = ev.clientX; tDernier = ev.timeStamp;
  });
  const lacher = () => {
    if (!tire) return;
    tire = false; plateau.classList.remove("se-tire");
    let pas = Math.round((angle + vitesse * 6) / PAS); const depart = Math.round(a0 / PAS), dx = xDernier - x0;
    if (pas === depart && Math.abs(dx) > 50) pas += Math.sign(dx); // un geste net fait toujours tourner d'un cran
    cible = pas * PAS; lancer(); setTimeout(() => (aBouge = false), 60);
  };
  addEventListener("pointerup", lacher); addEventListener("pointercancel", lacher);
  let repos;
  plateau.addEventListener("wheel", (ev) => { // deux doigts sur le pavé tactile, de côté : la table tourne ; de haut en bas, la page défile
    if (Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return;
    ev.preventDefault(); tire = true; angle -= (ev.deltaX / ((assiettes[0].offsetWidth || 300) * 0.9)) * PAS; lancer();
    clearTimeout(repos); repos = setTimeout(() => { tire = false; cible = Math.round(angle / PAS) * PAS; lancer(); }, 110);
  }, { passive: false });
  panneau.addEventListener("keydown", (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (d && ev.target === panneau) { ev.preventDefault(); aller(devant + d); } });
  function montrer(i) {
    devant = i; const st = KV.stands[i], auBar = st.id === "bar";
    [...tablist.children].forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    assiettes.forEach((b, k) => b.classList.toggle("est-devant", k === i));
    panneau.setAttribute("aria-labelledby", `onglet-${st.id}`);
    $("[data-c-titre]").textContent = st.enseigne; $("[data-c-phrase]").textContent = st.phrase;
    $("[data-c-rang]").textContent = `${String(i + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`;
    $("[data-c-compris]").textContent = auBar ? "Les boissons sont en supplément." : st.id === "four" ? "Un naan par personne est compris. Les suivants sont payants." : "Compris dans le prix du buffet, à volonté.";
    $("[data-plats]").replaceChildren(...st.plats.map((nom) => { const li = el("li", "", `<span></span><i></i><em>${auBar ? "à la carte" : st.id === "four" ? "1 compris" : "à volonté"}</em>`); li.firstChild.textContent = nom; return li; }));
    etiquette.textContent = st.tag || ""; etiquette.hidden = !st.tag;
    montrerFond(st);
    rejouer(panneau, "change"); rejouer(etiquette, "change");
    const t = tablist.children[i];
    if (tablist.scrollWidth > tablist.clientWidth) tablist.scrollTo({ left: t.offsetLeft - tablist.offsetLeft - 20, behavior: calme ? "auto" : "smooth" });
  }
  $$("[data-n-comptoirs]").forEach((x) => (x.textContent = N));
  $$("[data-max-table]").forEach((x) => (x.textContent = KV.reservation.maxEnLigne));

  /* ───────── Les avis : un paquet de cartes. On tire celle du dessus, elle s'envole et passe dessous ; les pastilles vont droit à un avis. ───────── */
  $$("[data-cinq]").forEach((x) => (x.textContent = KV.google.cinqEtoiles.toLocaleString("fr-FR")));
  $("[data-avis-total]").textContent = KV.google.avis.toLocaleString("fr-FR");
  const paquet = $("[data-paquet]"), pile = $("[data-paquet-cartes]"), filAvis = $("[data-paquet-fil]"), rangAvis = $("[data-paquet-rang]");
  const NA = KV.avis.length, DUREE_AVIS = 6500;
  let dessus = 0, avisAuto = !calme, avisRelais = null, avisVisible = false, enVol = false;
  // les mots qui comptent, surlignés au feutre de laiton
  const surligner = (texte, mots) => {
    const frag = document.createDocumentFragment();
    if (!mots?.length) { frag.append(texte); return frag; }
    const motif = mots.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), re = new RegExp(`(${motif})`, "gi");
    texte.split(re).forEach((bout, i) => bout && frag.append(i % 2 ? Object.assign(document.createElement("mark"), { textContent: bout }) : bout));
    return frag;
  };
  const cartes = KV.avis.map((a, i) => {
    const c = el("article", "carte-avis", `<p class="carte-avis__etoiles" aria-label="Cinq étoiles sur cinq">★★★★★</p><blockquote></blockquote><p class="carte-avis__pied"><span>Avis Google, ${a.date}</span>${a.theme ? `<span class="carte-avis__theme">${a.theme}</span>` : ""}</p>`);
    $("blockquote", c).append("« ", surligner(a.texte, a.mots), " »");
    c.setAttribute("aria-label", `Avis ${i + 1} sur ${NA}`);
    pile.append(c); return c;
  });
  const pastillesAvis = KV.avis.map((a, i) => {
    const b = el("button"); b.type = "button"; b.textContent = a.theme || `Avis ${i + 1}`;
    b.addEventListener("click", () => { arreterAvis(); rangerPaquet(i); });
    $("[data-themes]").append(b); return b;
  });
  function rangerPaquet(nouveau) {
    if (nouveau != null) dessus = (nouveau + NA) % NA;
    cartes.forEach((c, i) => {
      const prof = (i - dessus + NA) % NA;
      c.style.setProperty("--prof", prof); c.style.zIndex = String(NA - prof);
      c.classList.toggle("est-dessus", prof === 0); c.setAttribute("aria-hidden", String(prof !== 0));
    });
    pastillesAvis.forEach((b, i) => b.setAttribute("aria-pressed", String(i === dessus)));
    rangAvis.textContent = `${dessus + 1} / ${NA}`;
    relancerAvis();
  }
  // la carte du dessus s'envole d'un côté, puis repasse sous le paquet
  function envoyer(sens = -1) {
    if (enVol) return;
    const c = cartes[dessus];
    if (calme) return rangerPaquet(dessus + 1);
    enVol = true; c.classList.add("part");
    c.style.transform = `translate(${sens * 125}%, -6%) rotate(${sens * 18}deg)`; c.style.opacity = "0";
    setTimeout(() => {
      c.classList.remove("part"); c.style.transition = "none"; c.style.transform = ""; c.style.opacity = "";
      rangerPaquet(dessus + 1); void c.offsetWidth; c.style.transition = ""; enVol = false;
    }, 480);
    navigator.vibrate?.(6);
  }
  // la dernière carte revient par la gauche et se pose sur le paquet
  function rappeler() {
    if (enVol) return;
    const i = (dessus - 1 + NA) % NA, c = cartes[i];
    if (calme) return rangerPaquet(i);
    c.style.transition = "none"; c.style.transform = "translate(-125%, -6%) rotate(-18deg)"; c.style.opacity = "0";
    rangerPaquet(i); void c.offsetWidth;
    c.style.transition = ""; c.style.transform = ""; c.style.opacity = "";
  }
  function relancerAvis() {
    clearTimeout(avisRelais); paquet.classList.remove("joue"); void filAvis.offsetWidth;
    if (!avisAuto || !avisVisible || document.hidden) return;
    paquet.style.setProperty("--duree", `${DUREE_AVIS}ms`); paquet.classList.add("joue");
    avisRelais = setTimeout(() => envoyer(-1), DUREE_AVIS);
  }
  function arreterAvis() { avisAuto = false; clearTimeout(avisRelais); paquet.classList.remove("joue"); }
  // du doigt ou à la souris : on tire la carte, au-delà d'un certain élan elle part
  let ax0 = 0, ay0 = 0, adx = 0, at0 = 0, tient = false;
  pile.addEventListener("pointerdown", (ev) => {
    const c = ev.target.closest(".carte-avis");
    if (!c || c !== cartes[dessus] || enVol || ev.button > 0) return;
    tient = true; ax0 = ev.clientX; ay0 = ev.clientY; adx = 0; at0 = ev.timeStamp;
    c.setPointerCapture?.(ev.pointerId); c.classList.add("se-tire");
  });
  pile.addEventListener("pointermove", (ev) => {
    if (!tient) return;
    adx = ev.clientX - ax0; const ady = ev.clientY - ay0;
    if (Math.abs(ady) > Math.abs(adx) + 6 && Math.abs(adx) < 12) { // la main veut faire défiler la page : on la laisse
      tient = false; cartes[dessus].classList.remove("se-tire"); cartes[dessus].style.transform = ""; return;
    }
    if (Math.abs(adx) > 6) arreterAvis();
    cartes[dessus].style.transform = `translate(${adx}px, ${ady * 0.15}px) rotate(${adx / 16}deg)`;
  });
  const lacherCarte = (ev) => {
    if (!tient) return;
    tient = false; const c = cartes[dessus]; c.classList.remove("se-tire");
    const elan = adx / Math.max(1, ev.timeStamp - at0);
    if (Math.abs(adx) > 90 || (Math.abs(adx) > 30 && Math.abs(elan) > 0.6)) envoyer(Math.sign(adx) || -1);
    else c.style.transform = "";
  };
  pile.addEventListener("pointerup", lacherCarte); pile.addEventListener("pointercancel", lacherCarte);
  $$("[data-paquet-aller]").forEach((b) => b.addEventListener("click", () => { arreterAvis(); +b.dataset.paquetAller > 0 ? envoyer(-1) : rappeler(); }));
  paquet.addEventListener("keydown", (ev) => {
    if (ev.target !== paquet) return;
    const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return;
    ev.preventDefault(); arreterAvis(); d > 0 ? envoyer(-1) : rappeler();
  });
  // à la souris, survoler le paquet le met en pause
  paquet.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") { clearTimeout(avisRelais); paquet.classList.remove("joue"); } });
  paquet.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse") relancerAvis(); });
  document.addEventListener("visibilitychange", relancerAvis);
  rangerPaquet(0);

  /* ───────── Les photos en grand : on touche une photo, on passe à la suivante d'une flèche ou d'un geste ───────── */
  const visio = $("[data-visio]"), photos = $$("[data-photo]");
  if (visio?.showModal) {
    const image = $("[data-visio-img]"); let vue = 0;
    const voir = (i) => {
      vue = (i + photos.length) % photos.length; const src = $("img", photos[vue]);
      image.src = src.currentSrc || src.src; image.alt = src.alt; rejouer(image, "change");
      $("[data-visio-rang]").textContent = `${vue + 1} / ${photos.length}`;
      $("[data-visio-mot]").textContent = photos[vue].dataset.legende || "";
    };
    photos.forEach((b, i) => b.addEventListener("click", () => { voir(i); visio.showModal(); }));
    $$("[data-voir-photo]").forEach((b) => b.addEventListener("click", () => { voir(+b.dataset.voirPhoto); visio.showModal(); }));
    $$("[data-visio-aller]").forEach((b) => b.addEventListener("click", () => voir(vue + +b.dataset.visioAller)));
    $("[data-visio-fermer]").addEventListener("click", () => visio.close());
    visio.addEventListener("click", (ev) => { if (ev.target === visio) visio.close(); });
    visio.addEventListener("keydown", (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (d) { ev.preventDefault(); voir(vue + d); } });
    let gx = null; // d'un doigt, de côté
    visio.addEventListener("pointerdown", (ev) => (gx = ev.clientX));
    visio.addEventListener("pointerup", (ev) => { if (gx != null && Math.abs(ev.clientX - gx) > 50) voir(vue + (ev.clientX < gx ? 1 : -1)); gx = null; });
  }

  /* ───────── L'île : elle dit l'heure qu'il est au Village, et ce qu'on vient de faire ───────── */
  const ileBouton = $("[data-ile-bouton]"), ileTexte = $("[data-ile-texte]"), voletIle = $("[data-ile-volet]");
  const fond = Object.assign(document.createElement("div"), { className: "fond-ile" }); document.body.append(fond);
  let annonce = null, minuterie;
  function ecrireIle(texte) { if (ileTexte.textContent !== texte) { ileTexte.textContent = texte; rejouer(ileTexte, "change"); } }
  rafraichirIle = () => ecrireIle(annonce || dernierEtat);
  function annoncer(texte, duree = 2800) {
    annonce = texte; rafraichirIle();
    clearTimeout(minuterie); minuterie = setTimeout(() => { annonce = null; rafraichirIle(); }, duree);
  }
  function ouvrirIle(oui) {
    ile.classList.toggle("est-ouverte", oui); fond.classList.toggle("est-la", oui);
    ileBouton.setAttribute("aria-expanded", String(oui)); voletIle.inert = !oui;
  }
  ileBouton.addEventListener("click", () => ouvrirIle(!ile.classList.contains("est-ouverte")));
  fond.addEventListener("click", () => ouvrirIle(false));
  voletIle.addEventListener("click", (ev) => { if (ev.target.closest("a, [data-reserver]")) ouvrirIle(false); });
  addEventListener("keydown", (ev) => { if (ev.key === "Escape") ouvrirIle(false); });

  /* ───────── L'adresse se copie d'un geste ───────── */
  $$("[data-copier]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copier); annoncer("Adresse copiée"); } catch { annoncer("252 route des Trois-Lucs"); }
  }));

  /* ───────── Les chiffres qui roulent : chaque chiffre glisse jusqu'au nouveau, comme sur un compteur ───────── */
  function rouler(cible, avant, apres) {
    if (calme || !avant || avant === apres) { cible.textContent = apres; return; }
    const n = Math.max(avant.length, apres.length), a = avant.padStart(n, "\0"), b = apres.padStart(n, "\0");
    const vu = document.createElement("span"); vu.setAttribute("aria-hidden", "true");
    const bandes = [];
    [...b].forEach((c, i) => {
      if (c === "\0") return;
      if (!/\d/.test(c)) return vu.append(c);
      const cas = vu.appendChild(el("span", "rouleau__case")), bande = cas.appendChild(el("span", "rouleau__bande", "<i>0</i><i>1</i><i>2</i><i>3</i><i>4</i><i>5</i><i>6</i><i>7</i><i>8</i><i>9</i>"));
      bande.style.setProperty("--v", /\d/.test(a[i]) ? a[i] : 0); bande.style.transitionDelay = `${(n - i) * 40}ms`;
      bandes.push([bande, c]);
    });
    cible.replaceChildren(vu, el("span", "sr", apres));
    void cible.offsetWidth;
    bandes.forEach(([bande, c]) => bande.style.setProperty("--v", c));
  }

  /* ───────── Le comptoir en fond de scène : deux images qui se passent le relais ───────── */
  const fonds = $$("[data-fond] img"); let fondVu = 0;
  function montrerFond(st) {
    if (!st.grande || fonds[fondVu].getAttribute("src") === st.grande) return;
    const suivant = fonds[1 - fondVu];
    suivant.onload = () => { fonds[fondVu].classList.remove("est-la"); suivant.classList.add("est-la"); fondVu = 1 - fondVu; };
    suivant.src = st.grande;
  }

  /* ───────── L'horloge du service : avant, bientôt, ouvert, fin de service, fermé.
     Une phrase calme dit où l'on en est ; quand la phase change, toute la page le sait sans recharger. ───────── */
  const montre = $("[data-montre]");
  for (let i = 0; i < 12; i++) { const b = el("b"); b.style.setProperty("--i", i); montre.append(b); }
  function phase() {
    const n = maintenant(), s = KV.services, H = 3600;
    const mo = enMinutes(s.midi.ouvre) * 60, mf = enMinutes(s.midi.ferme) * 60, so = enMinutes(s.soir.ouvre) * 60, sf = enMinutes(s.soir.ferme) * 60;
    const avant = (ouvre, sv) => ({ nom: ouvre - n.sec <= H ? "bientot" : "avant", service: sv });
    const pendant = (ferme, sv) => ({ nom: ferme - n.sec <= H ? "dernier" : "ouvert", service: sv });
    if (n.sec < mo) return avant(mo, "midi");
    if (n.sec < mf) return pendant(mf, "midi");
    if (n.sec < so) return avant(so, "soir");
    if (n.sec < sf) return pendant(sf, "soir");
    return { nom: "ferme", service: "midi" };
  }
  const MOTS = {
    avant:   (s) => ({ mot: "On dresse le buffet.", phrase: `Ouverture à ${heure(s.ouvre)}.` }),
    bientot: (s) => ({ mot: "C’est presque l’heure.", phrase: `On ouvre à ${heure(s.ouvre)}.` }),
    ouvert:  (s) => ({ mot: "C’est servi.", phrase: `Jusqu’à ${heure(s.ferme)}.` }),
    dernier: (s) => ({ mot: "Le service se termine bientôt.", phrase: `On ferme à ${heure(s.ferme)}.` }),
    ferme:   (s) => ({ mot: "À demain midi.", phrase: `On rouvre demain à ${heure(s.ouvre)}.` }),
  };
  // Le bouton annonce le prochain service encore réservable en ligne, avec la même limite que la réservation :
  // jusqu’à 20 minutes avant la dernière table.
  function aReserver() {
    const n = maintenant(), jusque = (s) => n.minutes <= enMinutes(KV.services[s].derniereTable) - 20;
    return jusque("midi") ? "ce midi" : jusque("soir") ? "ce soir" : "demain midi";
  }
  function peindreAppel() {
    const texte = `Réserver pour ${aReserver()}`;
    $$("[data-cta]").forEach((x) => { if (x.textContent !== texte) x.textContent = texte; });
  }
  function peindreMontre(p) {
    const n = maintenant();
    $(".aig--h", montre).style.setProperty("--a", `${((n.sec / 3600) % 12) * 30}deg`);
    $(".aig--m", montre).style.setProperty("--a", `${((n.sec % 3600) / 3600) * 360}deg`);
    const s = KV.services[p.service], de = Math.floor(enMinutes(s.ouvre) / 60), a = Math.ceil(enMinutes(s.ferme) / 60);
    $$("b", montre).forEach((b, i) => { let oui = false; for (let x = de; x < a; x++) if (x % 12 === i) oui = true; b.classList.toggle("est-service", oui); });
  }
  let phaseVue = "";
  function battre() {
    peindreAppel();
    const p = phase();
    if (p.nom === phaseVue) return;
    const premiere = !phaseVue; phaseVue = p.nom;
    const t = MOTS[p.nom](KV.services[p.service]);
    document.documentElement.dataset.phase = p.nom;
    $$("[data-h-mot]").forEach((x) => (x.textContent = t.mot));
    $$("[data-h-phrase]").forEach((x) => (x.textContent = t.phrase));
    peindreMontre(p);
    if (!premiere) { // le service vient d'ouvrir ou de finir sous les yeux du visiteur : les prix et l'île suivent, la montre le marque
      service = etat().service; peindre();
      if (!calme) { rejouer($("[data-accroche]"), "bascule"); $$("[data-h-mot]").forEach((x) => rejouer(x, "roule")); }
      annoncer(t.mot);
    }
  }

  /* ───────── La lueur suit la main ───────── */
  const lueur = $(".lueur");
  if (!calme && matchMedia("(hover:hover)").matches) addEventListener("pointermove", (e) => {
    lueur.style.setProperty("--x", `${e.clientX}px`); lueur.style.setProperty("--y", `${e.clientY}px`); lueur.classList.add("est-la");
  }, { passive: true });

  /* ───────── Ce que la réservation a besoin de savoir ───────── */
  window.KVapp = { maintenant, enMinutes, heure, euros, prix, typeJour, tarifs: T, service: () => service, calme, rouler };

  /* ───────── Mise en route ───────── */
  // les petites photos des titres et du ruban ne se demandent qu'une fois la page chargée (voir style.css)
  const charge = () => document.documentElement.classList.add("charge");
  if (document.readyState === "complete") charge(); else addEventListener("load", charge);
  peindre(); setInterval(peindre, 60_000);
  battre(); setInterval(battre, 1000);
  // au réveil du téléphone ou au retour sur l'onglet, l'heure est refaite aussitôt
  const reveil = () => { if (!document.hidden) { peindre(); battre(); } };
  addEventListener("visibilitychange", reveil); addEventListener("pageshow", reveil); setInterval(() => peindreMontre(phase()), 30_000);
  placer(); montrer(0);
  ajuster(); montrerVolet(0);
  const entrer = () => { if (document.body.classList.contains("est-entre")) return; document.body.classList.add("est-entre"); surDefilement(); };
  document.fonts?.ready.then(() => { ajuster(); entrer(); });
  setTimeout(entrer, 1200);
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { ajuster(); placer(); surDefilement(); }, 120); });
  addEventListener("scroll", surDefilement, { passive: true });
  surDefilement(); rafraichirIle();
  // Titres, cartes et chiffres montent en place en arrivant, avec un léger décalage entre voisins
  if ("IntersectionObserver" in window && !calme) {
    const ioM = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-monte"); ioM.unobserve(e.target); } }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    $$("main .titre, .mot__tete, .etals__chapo, .comptoirs, .regles li, .maison__phrase, .vignettes, .reperes li, .devise, .avis__source, .themes, .paquet, .appel, .horaires, .faq").forEach((x) => {
      const rang = [...x.parentElement.children].indexOf(x);
      x.style.setProperty("--d", `${Math.min(rang, 4) * 0.08}s`); x.classList.add("a-monter"); ioM.observe(x);
    });
    // la première fois qu'elle arrive à l'écran, la table fait un tiers de tour et s'arrête
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { angle = cible + PAS * 1.6; lancer(); o.disconnect(); } }, { threshold: 0.35 }).observe(plateau);
  }
  // Les chiffres comptent jusqu'à leur valeur quand on les voit
  const compteurs = $$("[data-compter]");
  compteurs.forEach((x) => (x.dataset.cible = (x.textContent.match(/\d/g) || []).join("")));
  const compter = (x) => {
    const cible = +x.dataset.cible; if (!cible) return;
    const t0 = performance.now(), d = 1400;
    const pas = (t) => { const k = borne((t - t0) / d); x.textContent = Math.round(cible * (1 - Math.pow(1 - k, 3))).toLocaleString("fr-FR"); if (k < 1) requestAnimationFrame(pas); };
    requestAnimationFrame(pas);
  };
  // Les deux tablées s'ouvrent avec le geste de l'ouverture ; les étoiles s'allument une à une
  const aOuvrir = [...enseignes, ...$$("[data-etoiles]")];
  if ("IntersectionObserver" in window && !calme) {
    compteurs.forEach((x) => (x.textContent = "0"));
    const ioC = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { compter(e.target); ioC.unobserve(e.target); } }), { threshold: 0.6 });
    compteurs.forEach((x) => ioC.observe(x));
    const ioE = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-vu"); ioE.unobserve(e.target); } }), { threshold: 0.28 });
    aOuvrir.forEach((x) => ioE.observe(x));
  } else aOuvrir.forEach((x) => x.classList.add("est-vu"));
  // le paquet d'avis ne défile seul que lorsqu'on le regarde
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { avisVisible = e.isIntersecting; relancerAvis(); }, { threshold: 0.4 }).observe(paquet);
  // les deux verbes se posent en arrivant
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-pose"); io.unobserve(e.target); } }), { threshold: 0.2 });
    verbes.forEach((x) => io.observe(x));
  } else verbes.forEach((x) => x.classList.add("est-pose"));
})();
