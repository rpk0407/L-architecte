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
  function maintenant() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { jour: JOURS[p.weekday], minutes: +p.hour * 60 + +p.minute, a: +p.year, m: +p.month, j: +p.day };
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
    if (n.minutes < so) return { ouvert: false, service: "soir", texte: `Réouvre à ${heure(s.soir.ouvre)}` };
    if (n.minutes < sf) return { ouvert: true, service: "soir", texte: `Ouvert jusqu’à ${heure(s.soir.ferme)}` };
    return { ouvert: false, service: "midi", demain: true, texte: `Ouvre demain à ${heure(s.midi.ouvre)}` };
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
    $$("[data-etat-texte]").forEach((x) => (x.textContent = e.texte));
    $$("[data-prix-adulte]").forEach((x) => (x.textContent = euros(p)));
    $$("[data-prix-enfant]").forEach((x) => (x.textContent = euros(T().enfant)));
    dernierEtat = e.texte; rafraichirIle?.();
    $("[data-barre-texte]").textContent = `${euros(prix(jour, e.service))} ${e.demain ? "demain midi" : e.service === "midi" ? "ce midi" : "ce soir"}`;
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

  /* ───────── Les deux verbes (Entrez, Revenez) prennent toute la place qu'on leur laisse ───────── */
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
  const ile = $("[data-ile]"), barre = $("[data-barre]"), affiche = $("[data-affiche]");
  const liens = $$("[data-nav] a"), onglets = $("[data-onglets]");
  const rubriques = [...new Set(liens.map((a) => a.hash))].map((h) => $(h)).filter(Boolean);
  const etroit = () => innerWidth <= 720;
  const marge = () => (innerWidth <= 1100 ? 128 : 92);
  const allerA = (cible, m = 0) => scrollTo({ top: Math.max(0, cible.getBoundingClientRect().top + scrollY - m), behavior: calme ? "auto" : "smooth" });
  let enAttente = false, actives = "";
  function surDefilement() {
    if (!enAttente) { enAttente = true; requestAnimationFrame(() => { enAttente = false; deriver(); }); }
    barre.classList.toggle("est-la", etroit() || scrollY > innerHeight * 0.6);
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
    const a = ev.target.closest('a[href^="#"]'); if (!a) return;
    const but = document.getElementById(a.hash.slice(1)); if (!but) return;
    ev.preventDefault(); allerA(but, but.id === "entrez" ? 0 : marge());
  });

  /* ───────── L'ouverture : six volets. Ils se relaient seuls ; dès qu'on y touche, c'est la main qui décide. ───────── */
  const volets = $$("[data-volet]"), fils = $$("[data-fil] i"), DUREE_VOLET = 6000;
  let volet = 0, relais = null, auto = !calme;
  // une colonne de pastilles rondes, une par image, pour passer de l'une à l'autre
  const rail = el("div", "affiche__rail"); affiche.append(rail);
  const pastilles = volets.map((v, i) => {
    const b = el("button", "", `<img src="${$("img", v).getAttribute("src")}" alt="">`);
    b.type = "button"; b.setAttribute("aria-label", $(".plaque", v).textContent);
    b.addEventListener("click", () => montrerVolet(i, true)); rail.append(b); return b;
  });
  let sortie;
  function montrerVolet(i, parLaMain) {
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

  /* ───────── Les photos se découvrent du bas vers le haut en arrivant, puis dérivent un peu dans leur cadre ───────── */
  const derives = $$(".vignette");
  function deriver() {
    if (calme) return;
    for (const d of derives) {
      const r = d.getBoundingClientRect();
      if (r.bottom < -80 || r.top > innerHeight + 80) continue;
      d.style.setProperty("--d", Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)).toFixed(3));
      d.style.setProperty("--r", borne((innerHeight - r.top) / (innerHeight * 0.5)).toFixed(3)); // la part de la photo déjà découverte
    }
  }

  /* ───────── La table tournante : une assiette par comptoir. On la tire, on clique, on pousse au clavier. ───────── */
  const plateau = $("[data-plateau]"), zone = $("[data-assiettes]"), tablist = $("[data-comptoirs]"), panneau = $("[data-comptoir]"), etiquette = $("[data-c-tag]");
  const N = KV.stands.length, PAS = 360 / N;
  let angle = 0, vitesse = 0, cible = 0, tire = false, enMarche = false, devant = -1, aBouge = false;
  const assiettes = KV.stands.map((st, i) => {
    const b = el("button", "assiette", `<img src="${st.photo}" alt="" draggable="false">`);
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
    rejouer(panneau, "change"); rejouer(etiquette, "change");
    const t = tablist.children[i];
    if (tablist.scrollWidth > tablist.clientWidth) tablist.scrollTo({ left: t.offsetLeft - tablist.offsetLeft - 20, behavior: calme ? "auto" : "smooth" });
  }
  $$("[data-n-comptoirs]").forEach((x) => (x.textContent = N));
  $$("[data-max-table]").forEach((x) => (x.textContent = KV.reservation.maxEnLigne));

  /* ───────── Les avis : ce que disent ceux qui sont venus ───────── */
  $$("[data-cinq]").forEach((x) => (x.textContent = KV.google.cinqEtoiles.toLocaleString("fr-FR")));
  $("[data-avis-total]").textContent = KV.google.avis.toLocaleString("fr-FR");
  $("[data-avis]").replaceChildren(...KV.avis.map((a) => {
    const c = el("figure", "avis__carte", `<blockquote></blockquote><p><b aria-hidden="true">★★★★★</b>Avis Google, ${a.date}</p>`);
    c.firstChild.textContent = `«\u00A0${a.texte}\u00A0»`; return c;
  }));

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
  let annonce = null, table = null, minuterie;
  function ecrireIle(texte) { if (ileTexte.textContent !== texte) { ileTexte.textContent = texte; rejouer(ileTexte, "change"); } }
  rafraichirIle = () => ecrireIle(annonce || (table ? `Table notée · ${table}` : dernierEtat));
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
  document.addEventListener("kv:table", (ev) => { table = ev.detail; rafraichirIle(); });

  /* ───────── L'adresse se copie d'un geste ───────── */
  $$("[data-copier]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copier); annoncer("Adresse copiée"); } catch { annoncer("252 route des Trois-Lucs"); }
  }));

  /* ───────── Ce que la réservation a besoin de savoir ───────── */
  window.KVapp = { maintenant, enMinutes, heure, euros, prix, typeJour, tarifs: T, service: () => service, calme };

  /* ───────── Mise en route ───────── */
  peindre(); setInterval(peindre, 60_000);
  placer(); montrer(0);
  ajuster(); montrerVolet(0);
  document.fonts?.ready.then(() => { ajuster(); document.body.classList.add("est-entre"); });
  setTimeout(() => document.body.classList.add("est-entre"), 1200);
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { ajuster(); placer(); surDefilement(); }, 120); });
  addEventListener("scroll", surDefilement, { passive: true });
  surDefilement(); rafraichirIle();
  addEventListener("storage", peindre); // le patron change un tarif sur l'écran de l'équipe : le site suit
  // Titres, cartes et chiffres montent en place en arrivant, avec un léger décalage entre voisins
  if ("IntersectionObserver" in window && !calme) {
    const ioM = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-monte"); ioM.unobserve(e.target); } }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    $$("main .titre, .etals__chapo, .comptoirs, .regles li, .maison__phrase, .chiffres li, .devise, .avis__carte, .appel, .horaires, .faq").forEach((x) => {
      const rang = [...x.parentElement.children].indexOf(x);
      x.style.setProperty("--d", `${Math.min(rang, 4) * 0.08}s`); x.classList.add("a-monter"); ioM.observe(x);
    });
    // la première fois qu'elle arrive à l'écran, la table fait un tiers de tour et s'arrête
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { angle = cible + PAS * 1.6; lancer(); o.disconnect(); } }, { threshold: 0.35 }).observe(plateau);
  }
  // les deux verbes se posent en arrivant
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-pose"); io.unobserve(e.target); } }), { threshold: 0.2 });
    verbes.forEach((x) => io.observe(x));
  } else verbes.forEach((x) => x.classList.add("est-pose"));
})();
