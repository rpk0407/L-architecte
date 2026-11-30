/* Kashmir Village — le tour du Village.
   L'heure qu'il est à Marseille, les cinq verbes, les lieux, et les gestes : demander au Feu, longer les Étals,
   refaire un tour, tendre l'assiette sous la Fontaine, allonger la table.
   Règle : rien ne bouge parce qu'on a fait défiler. Les choses arrivent une fois, ou répondent à une main. */
(() => {
  "use strict";
  const KV = window.KV;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rejouer = (e, classe) => { e.classList.remove(classe); void e.offsetWidth; e.classList.add(classe); };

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
  const grandPrix = (n) => { const [e, d] = n.toFixed(2).split("."); return `${e}<small>,${d} €</small>`; };
  const ordinal = (n) => ["Premier", "Deuxième", "Troisième", "Quatrième", "Cinquième", "Sixième", "Septième", "Huitième", "Neuvième", "Dixième"][n - 1] || `${n}ᵉ`;

  function etat() {
    const n = maintenant(), s = KV.services;
    const mo = enMinutes(s.midi.ouvre), mf = enMinutes(s.midi.ferme), so = enMinutes(s.soir.ouvre), sf = enMinutes(s.soir.ferme);
    if (n.minutes < mo) return { ouvert: false, service: "midi", texte: `Ouvre à ${heure(s.midi.ouvre)}` };
    if (n.minutes < mf) return { ouvert: true, service: "midi", texte: `Ouvert jusqu’à ${heure(s.midi.ferme)}` };
    if (n.minutes < so) return { ouvert: false, service: "soir", texte: `Le Feu reprend à ${heure(s.soir.ouvre)}` };
    if (n.minutes < sf) return { ouvert: true, service: "soir", texte: `Ouvert jusqu’à ${heure(s.soir.ferme)}` };
    return { ouvert: false, service: "midi", demain: true, texte: `Ouvre demain à ${heure(s.midi.ouvre)}` };
  }

  /* ───────── Midi ou soir : le prix, et la lumière de toute la page ───────── */
  let service = etat().service, dernierEtat = "", rafraichirIle = null;
  function peindre() {
    const n = maintenant(), e = etat();
    const jour = cleDe(n, e.demain ? 1 : 0), p = prix(jour, service);
    const racine = document.documentElement;
    racine.dataset.ouvert = e.ouvert ? "oui" : "non";
    racine.dataset.service = service;
    $('meta[name="theme-color"]').content = "#0B0E0C";
    $$("[data-h]").forEach((dd) => dd.classList.toggle("en-cours", e.ouvert && dd.dataset.h === e.service));
    $$("[data-service-btn]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.serviceBtn === service)));
    const leJour = (e.demain ? "demain, " : "") + new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" })
      .format(new Date(Date.now() + (e.demain ? 864e5 : 0)));
    $$("[data-jour]").forEach((x) => (x.textContent = leJour));
    $$("[data-etat-texte]").forEach((x) => (x.textContent = e.texte));
    $$("[data-prix-adulte]").forEach((x) => (x.textContent = euros(p)));
    $$("[data-prix-enfant]").forEach((x) => (x.textContent = euros(T().enfant)));
    dernierEtat = e.texte; rafraichirIle?.();
    $("[data-barre-texte]").textContent = `${euros(prix(jour, e.service))} ${e.demain ? "demain midi" : e.service === "midi" ? "ce midi" : "ce soir"}`;
    $("[data-prix-quand]").textContent = `${e.demain ? "Demain" : "Aujourd’hui"},`;
    $("[data-montant]").innerHTML = grandPrix(p);
    $$("[data-cellule]").forEach((td) => {
      const [t, s] = td.dataset.cellule.split("-"), ici = t === typeJour(jour, s) && s === service;
      const quand = `${t === "semaine" ? "en semaine" : "le week-end"}, ${s === "midi" ? "le midi" : "le soir"}`;
      td.innerHTML = `<button type="button" data-reserver data-preset='{"service":"${s}","type":"${t}"}' aria-label="${euros(T()[t][s])} ${quand} : réserver">${grandPrix(T()[t][s])}<span class="quels">${QUELS[td.dataset.cellule]}</span>`
        + (ici ? `<span class="ici">${e.demain ? "Demain" : "Aujourd’hui"}</span>` : "") + `<span class="aller">Réserver ${quand}</span></button>`;
      td.classList.toggle("est-ici", ici);
    });
    const tj = TF.type(jour, service), nomJour = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(TF.dateDe(jour));
    $("[data-tarif-jour]").textContent = `${e.demain ? "Demain" : "Aujourd’hui"}, ${nomJour}, ${service === "midi" ? "le midi" : "le soir"} : tarif ${tj.type === "weekend" ? "week-end" : "semaine"}${["semaine", "week-end"].includes(tj.raison) ? "" : ` (${tj.raison})`}.`;
    $("[data-naan-sup]").textContent = T().naanSup ? `, ${euros(T().naanSup)} pièce` : "";
    peindreQuinzaine(cleDe(n));
    peindreCadran(n);
  }
  const QUELS = { "semaine-midi": "lundi au vendredi", "weekend-midi": "samedi, dimanche, fériés, vacances", "semaine-soir": "lundi au jeudi", "weekend-soir": "vendredi au dimanche, fériés et veilles, vacances" };
  // Les quatorze prochains jours : le prix du midi et du soir, jour par jour. Un jour se touche pour réserver.
  function peindreQuinzaine(auj) {
    const f = (o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o });
    $("[data-quinzaine]").innerHTML = Array.from({ length: 14 }, (_, i) => {
      const k = TF.plus(auj, i), d = TF.dateDe(k), tm = TF.type(k, "midi"), ts = TF.type(k, "soir");
      const pourquoi = [tm.raison, ts.raison].find((r) => !["semaine", "week-end", "vendredi soir"].includes(r)) || "";
      return `<button type="button" class="qj${i === 0 ? " est-auj" : ""}" data-reserver data-preset='{"date":"${k}"}' aria-label="${f({ weekday: "long", day: "numeric", month: "long" }).format(d)} : ${euros(TF.prix(k, "midi"))} le midi, ${euros(TF.prix(k, "soir"))} le soir. Réserver">
        <b>${i === 0 ? "auj." : f({ weekday: "short" }).format(d)} ${d.getUTCDate()}</b>
        <span class="${tm.type === "weekend" ? "fort" : ""}"><i>Midi</i>${euros(TF.prix(k, "midi"))}</span>
        <span class="${ts.type === "weekend" ? "fort" : ""}"><i>Soir</i>${euros(TF.prix(k, "soir"))}</span>
        <small>${pourquoi}</small></button>`;
    }).join("");
  }
  // Le cadran : de 11 h à minuit, les deux services en laiton, un point pour l'heure qu'il est
  function peindreCadran(n) {
    const c = $("[data-cadran]"), d0 = 11 * 60, d1 = 24 * 60, pc = (m) => `${(Math.max(0, Math.min(1, (m - d0) / (d1 - d0))) * 100).toFixed(2)}%`;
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
    $$("[data-montant], [data-prix-adulte]").forEach((x) => rejouer(x, "roule")); // le prix change en glissant, pas d'un coup
    annoncer(service === "midi" ? "L’heure des ombres" : "L’heure des lampes");
  });

  /* ───────── Les verbes : chacun prend toute la place qu'on lui laisse, et se pose en arrivant ───────── */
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

  /* ───────── Les chapitres glissent les uns sur les autres, comme des feuilles ───────── */
  let lieu = "", chapitre = "entrez";
  const barre = $("[data-barre]"), chapitres = $$(".chapitre"), lieux = $$("[data-lieu]");
  const liensVerbes = $$(".verbes-nav a, .plan__verbe"), liensLieux = $$(".plan ol ol a");
  let hauts = [];
  function empiler() {
    let y = $("main").offsetTop; hauts = [];
    const cale = innerWidth > 720; // sur téléphone, pas de chapitres calés : voir la feuille de style
    chapitres.forEach((c) => { hauts.push(y); y += c.offsetHeight; c.style.top = cale ? `${Math.min(0, innerHeight - c.offsetHeight)}px` : ""; });
    surDefilement();
  }
  // Un chapitre calé sous un autre n'est plus à sa place d'origine : on calcule où il se trouve vraiment dans la page
  function hautNaturel(cible) {
    const c = cible.closest(".chapitre"); if (!c) return cible.getBoundingClientRect().top + scrollY;
    return hauts[chapitres.indexOf(c)] + (cible.getBoundingClientRect().top - c.getBoundingClientRect().top);
  }
  const allerA = (cible, marge = 0) => scrollTo({ top: Math.max(0, hautNaturel(cible) - marge), behavior: calme ? "auto" : "smooth" });
  let enAttente = false;
  function surDefilement() {
    if (!enAttente) { enAttente = true; requestAnimationFrame(() => { enAttente = false; deriver(); peindreDefile(); }); }
    barre.classList.toggle("est-la", etroit() || scrollY > innerHeight * 0.6);
    if (auto && scrollY > innerHeight) { auto = false; clearTimeout(relais); affiche.classList.remove("joue"); } // plus personne ne regarde l'ouverture
    let courant = chapitres[0];
    chapitres.forEach((c, i) => {
      if (hauts[i] <= scrollY + innerHeight * 0.5) courant = c;
      const suivant = chapitres[i + 1] || $(".pied");
      c.style.setProperty("--couvert", Math.max(0, Math.min(1, 1 - suivant.getBoundingClientRect().top / innerHeight)).toFixed(3));
    });
    let ici = lieux[0];
    for (const l of lieux) if (l.getBoundingClientRect().top <= innerHeight * 0.55 && chapitres.indexOf(l.closest(".chapitre")) <= chapitres.indexOf(courant)) ici = l;
    if (courant.id !== chapitre) {
      chapitre = courant.id;
      liensVerbes.forEach((a) => a.setAttribute("aria-current", String(a.hash === `#${chapitre}`)));
    }
    if (ici.dataset.lieu !== lieu) {
      lieu = ici.dataset.lieu;
      liensLieux.forEach((a) => a.setAttribute("aria-current", String(a.hash === `#${ici.id}`)));
      const plaque = $("[data-plaque]"); plaque.textContent = lieu; rejouer(plaque, "change");
      rafraichirIle?.();
    }
  }
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#"]'); if (!a) return;
    const but = document.getElementById(a.hash.slice(1)); if (!but || !but.closest(".chapitre")) return;
    ev.preventDefault(); allerA(but, but.classList.contains("chapitre") || but.id === "lieu-mur" || but.matches("[data-defile]") ? 0 : 84);
  });

  /* ───────── L'ouverture : cinq volets. Ils se relaient seuls ; dès qu'on y touche, c'est la main qui décide. ───────── */
  const affiche = $("[data-affiche]"), volets = $$("[data-volet]"), fils = $$("[data-fil] i"), DUREE_VOLET = 6000;
  let volet = 0, relais = null, auto = !calme;
  const etroit = () => innerWidth <= 720;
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
      if (i === volet) { const but = $(v.dataset.vers); return allerA(but, but.matches("[data-defile]") ? 0 : 84); } // le volet ouvert mène à sa suite, plus bas dans la page
      montrerVolet(i, true);
    });
    v.addEventListener("keydown", (ev) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return;
      ev.preventDefault(); montrerVolet(volet + d, true); volets[volet].focus();
    });
  });
  // on ne relaie pas ce que personne ne regarde
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(relais); else if (auto) montrerVolet(volet); });

  /* ───────── Les défilés (la salle, le buffet, les usages) : on descend, la photo suivante monte et recouvre la précédente. ───────── */
  const defiles = $$("[data-defile]").map((d) => ({ d, vues: $$(".defile__vue", d), traits: $$(".defile__fil i", d), ici: -1 }));
  const doux = (t) => t * t * (3 - 2 * t), borne = (v) => Math.max(0, Math.min(1, v));
  if (!calme) defiles.forEach(({ d, vues }) => { d.classList.add("est-anime"); d.style.setProperty("--n", vues.length); });
  function peindreDefile() {
    if (calme) return;
    for (const o of defiles) {
      const r = o.d.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      const idx = borne(-r.top / Math.max(1, r.height - innerHeight)) * (o.vues.length - 1);
      o.vues.forEach((v, k) => {
        // chaque photo monte pendant la première moitié de son pas, puis tient l'écran
        v.style.setProperty("--r", k === 0 ? "1" : doux(borne((idx - (k - 1)) / 0.55)).toFixed(3));
        v.style.setProperty("--s", doux(borne((idx - k) / 0.55)).toFixed(3));
      });
      const ici = Math.min(o.vues.length - 1, Math.floor(idx + 0.62));
      if (ici !== o.ici) {
        o.ici = ici;
        o.vues.forEach((v, k) => v.classList.toggle("est-la", k === ici));
        o.traits.forEach((t, k) => { t.classList.toggle("est-la", k <= ici); t.classList.toggle("est-ici", k === ici); });
      }
    }
  }

  /* ───────── Les photos dérivent un peu dans leur cadre, à mesure qu'elles traversent l'écran ───────── */
  const derives = $$("[data-derive], .vignette, .tuile__photo, .usage__photo");
  function deriver() {
    if (calme) return;
    for (const d of derives) {
      const r = d.getBoundingClientRect();
      if (r.bottom < -80 || r.top > innerHeight + 80) continue;
      d.style.setProperty("--d", Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)).toFixed(3));
      d.style.setProperty("--r", borne((innerHeight - r.top) / (innerHeight * 0.5)).toFixed(3)); // la part de la photo déjà découverte
    }
  }

  /* ───────── L'assiette : ce qu'on prend s'écrit sur son bord, à la suite du nom de la maison ───────── */
  let choisis = [], tours = 1, vientDePrendre = false;
  const assiette = $("[data-assiette]"), bord = $("[data-bord]"), ARC = 1340;
  const pleine = () => choisis.length >= KV.assiettePleine;
  function prendre(nom) {
    const i = choisis.indexOf(nom);
    if (i >= 0) choisis.splice(i, 1); else if (!pleine()) { choisis.push(nom); vientDePrendre = true; } else return false;
    peindreAssiette(); navigator.vibrate?.(8); rejouer(assiette, "touche");
    annoncer(pleine() ? "Assiette pleine" : choisis.length ? `Votre assiette · ${choisis.length}` : "Assiette vide");
    return true;
  }
  function peindreAssiette() {
    const n = choisis.length;
    bord.textContent = choisis.join("  ·  ");
    bord.removeAttribute("textLength");
    if (n && bord.getComputedTextLength() > ARC) { bord.setAttribute("textLength", ARC); bord.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
    $("[data-tour]").textContent = `${ordinal(tours)} tour`;
    $("[data-compte]").textContent = pleine() ? "Assiette pleine. Posez-la, refaites un tour."
      : n ? `${n} ${n > 1 ? "choses" : "chose"} dans l’assiette. Il reste de la place.`
      : tours > 1 ? "Une assiette propre. Elle est vide." : "Votre assiette est vide.";
    $("[data-autre-tour]").hidden = !pleine();
    const parts = $("[data-parts]");
    parts.replaceChildren(...choisis.map((nom, k) => {
      const i = el("i", "part"); i.style.setProperty("--img", `url(${JSON.stringify(new URL(photoDe[nom], document.baseURI).href)})`); i.style.setProperty("--a", `${k * 60}deg`);
      if (k < n - 1 || !vientDePrendre) i.style.animation = "none"; // seule la part qu'on vient de prendre se pose
      return i;
    }));
    assiette.classList.toggle("a-des-parts", n > 0); vientDePrendre = false;
    peindrePlats();
  }
  $("[data-autre-tour]").addEventListener("click", () => { nouveauTour(); allerA($("#lieu-pile"), 90); });

  /* ───────── La table tournante : une assiette par comptoir. On la tire, on clique, on pousse au clavier. ───────── */
  const plateau = $("[data-plateau]"), zone = $("[data-assiettes]"), onglets = $("[data-comptoirs]"), panneau = $("[data-comptoir]");
  const N = KV.stands.length, PAS = 360 / N, photoDe = {};
  let angle = 0, vitesse = 0, cible = 0, tire = false, enMarche = false, devant = 0, aBouge = false;
  const assiettes = KV.stands.map((st, i) => {
    st.plats.forEach((nom) => (photoDe[nom] = st.photo));
    const b = el("button", "assiette", `<img src="${st.photo}" alt="" draggable="false">`);
    b.type = "button"; b.tabIndex = -1; b.setAttribute("aria-hidden", "true");
    b.addEventListener("click", () => { if (!aBouge) aller(i); }); zone.append(b);
    const t = el("button"); t.type = "button"; t.id = `onglet-${st.id}`; t.textContent = st.enseigne;
    t.setAttribute("role", "tab"); t.setAttribute("aria-controls", "comptoir");
    t.addEventListener("click", () => aller(i));
    t.addEventListener("keydown", (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return; ev.preventDefault(); const k = (i + d + N) % N; aller(k); onglets.children[k].focus(); });
    onglets.append(t);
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
    devant = i; const st = KV.stands[i];
    [...onglets.children].forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    assiettes.forEach((b, k) => b.classList.toggle("est-devant", k === i));
    panneau.setAttribute("aria-labelledby", `onglet-${st.id}`);
    $("[data-c-titre]").textContent = st.enseigne; $("[data-c-phrase]").textContent = st.phrase;
    $("[data-c-rang]").textContent = `${String(i + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`;
    $("[data-c-compris]").textContent = st.id === "bar" ? "Les boissons sont en supplément." : "Compris dans le prix du buffet, à volonté.";
    peindrePlats(); rejouer(panneau, "change");
    const t = onglets.children[i];
    if (onglets.scrollWidth > onglets.clientWidth) onglets.scrollTo({ left: t.offsetLeft - onglets.offsetLeft - 20, behavior: calme ? "auto" : "smooth" });
  }
  function peindrePlats() {
    $("[data-plats]").replaceChildren(...KV.stands[devant].plats.map((nom) => {
      const pris = choisis.includes(nom), li = el("li"), b = el("button", "plat", `<span class="plat__case" aria-hidden="true">${pris ? "–" : "+"}</span><span class="plat__nom"></span>`);
      b.type = "button"; b.setAttribute("aria-pressed", String(pris)); b.disabled = pleine() && !pris; b.children[1].textContent = nom;
      b.addEventListener("click", () => { prendre(nom); $$("[data-plats] .plat")[KV.stands[devant].plats.indexOf(nom)]?.focus({ preventScroll: true }); });
      li.append(b); return li;
    }));
  }

  /* ───────── Les avis : ce que disent ceux qui sont venus ───────── */
  $$("[data-cinq]").forEach((x) => (x.textContent = KV.google.cinqEtoiles.toLocaleString("fr-FR")));
  $("[data-avis-total]").textContent = KV.google.avis.toLocaleString("fr-FR");
  $("[data-avis]").replaceChildren(...KV.avis.map((a) => {
    const c = el("figure", "avis__carte", `<blockquote></blockquote><p><b aria-hidden="true">★★★★★</b>Avis Google, ${a.date}</p>`);
    c.firstChild.textContent = `« ${a.texte} »`; return c;
  }));

  /* ───────── La Pile : chaque tour découvre une assiette de plus. Le prix, lui, ne bouge pas. ───────── */
  const MOTS = ["Faites dix tours. Le prix n’en fait qu’un.", "Deuxième tour. Même prix.", "Toujours le même.", "Vous voyez l’idée.", "On a arrêté de compter.", "Gardez une place pour la Fontaine."];
  function peindrePile() {
    $("[data-pile-photo]").style.setProperty("--tour", Math.min(tours - 1, 4));
    $("[data-rang]").textContent = `${ordinal(tours)} tour`;
    $("[data-preuve-mot]").textContent = MOTS[Math.min(tours, MOTS.length) - 1];
  }
  function nouveauTour() {
    tours++; choisis = []; peindreAssiette(); peindrePile(); navigator.vibrate?.(10);
    rejouer($("[data-montant]"), "refuse"); // le prix fait non de la tête
    annoncer(`${ordinal(tours)} tour · même prix`);
  }
  $$("[data-encore]").forEach((b) => b.addEventListener("click", nouveauTour));

  /* ───────── La Fontaine : on maintient, le chocolat descend. On relâche trop tôt, il remonte. ───────── */
  const coulee = $("[data-coulee]"), tremper = $("[data-tremper]"), DUREE = 1300;
  let p = 0, sens = 0, dernier = 0, trempe = false, enCours = false;
  function peindreFontaine() {
    coulee.style.setProperty("--p", p.toFixed(3)); tremper.style.setProperty("--p", trempe ? 0 : p.toFixed(3));
    $("[data-fontaine-mot]").textContent = trempe ? "Voilà." : p > 0.05 ? "Encore un peu…" : "Tenez-la dessous.";
    $("[data-tremper-texte]").textContent = trempe ? "Recommencer" : "Maintenir pour tendre l’assiette";
  }
  function couler(t) {
    const dt = Math.min(60, t - dernier); dernier = t;
    p = Math.max(0, Math.min(1, p + (sens * dt) / (sens > 0 ? DUREE : DUREE * 0.45)));
    if (p >= 1 && !trempe) { trempe = true; sens = 0; navigator.vibrate?.(14); annoncer("Le dernier tour est sucré"); }
    peindreFontaine();
    if (sens !== 0 && p > 0 && p < 1) requestAnimationFrame(couler); else enCours = false;
  }
  function tenir(oui) {
    if (trempe) return;
    if (calme) { if (oui) { p = 1; trempe = true; peindreFontaine(); } return; }
    sens = oui ? 1 : -1;
    if (!enCours) { enCours = true; dernier = performance.now(); requestAnimationFrame(couler); }
  }
  function remettre() { trempe = false; p = 0; sens = 0; peindreFontaine(); }
  for (const zone of [tremper, $("[data-fontaine]")]) {
    zone.addEventListener("pointerdown", (ev) => { if (trempe) return; zone.setPointerCapture?.(ev.pointerId); tenir(true); });
    zone.addEventListener("pointerup", () => tenir(false));
    zone.addEventListener("pointercancel", () => tenir(false));
    zone.addEventListener("contextmenu", (ev) => ev.preventDefault());
  }
  // Au clavier, Entrée ou Espace : on maintient la touche, ou un appui bref suffit et le geste va au bout
  tremper.addEventListener("keydown", (ev) => {
    if ((ev.key !== " " && ev.key !== "Enter") || ev.repeat) return;
    ev.preventDefault();
    if (trempe) return remettre();
    if (calme) return tenir(true);
    sens = 1; if (!enCours) { enCours = true; dernier = performance.now(); requestAnimationFrame(couler); }
  });
  // Une fois l'assiette servie, le bouton sert à recommencer — mais pas au moment où on relâche
  let pret = false;
  tremper.addEventListener("click", (ev) => { if (trempe && pret && ev.detail > 0) { pret = false; remettre(); } });
  tremper.addEventListener("pointerup", () => setTimeout(() => (pret = trempe), 60));

  /* ───────── La Grande Table : des modules de deux, bout à bout ───────── */
  let convives = 2, occasion = null;
  const plan = $("[data-plan]"), MAX = KV.reservation.maxEnLigne;
  function peindreTable(anime) {
    const modules = Math.ceil(convives / 2);
    const avant = plan.children.length;
    plan.replaceChildren(...Array.from({ length: modules }, (_, k) => {
      const m = el("div", "module", `<i></i><b></b><i class="${k === modules - 1 && convives % 2 ? "vide" : ""}"></i>`);
      if (!anime || k < avant) m.style.animation = "none"; // seule la table qu'on vient d'ajouter se pose
      return m;
    }));
    $("[data-convives-n]").textContent = convives;
    $('[data-convives="-1"]').disabled = convives <= 1; $('[data-convives="1"]').disabled = convives >= MAX;
    $("[data-table-plaque]").textContent = convives >= 9 ? "La Grande Table" : "Une table";
    $("[data-table-mot]").textContent = convives === 1 ? "Seul, et très bien. Une place sous la Treille."
      : convives === 2 ? "Une table de deux, sous la Treille."
      : convives >= MAX ? `${MAX} convives : c’est toute la Grande Table. Au-delà, on appelle.`
      : convives >= 9 ? `${modules} tables bout à bout : la Grande Table.`
      : `${modules} tables de deux, bout à bout.`;
    const b = $("[data-dresser]");
    b.textContent = `Dresser la table pour ${convives}`;
    const enfants = occasion?.enfants || 0;
    b.dataset.preset = JSON.stringify({ adultes: Math.max(1, convives - enfants), enfants, service: occasion?.service || service, anniversaire: !!occasion?.anniversaire });
    $$("[data-occasion]").forEach((o) => o.setAttribute("aria-pressed", String(!!occasion && o.dataset.occasion === JSON.stringify(occasion))));
  }
  $$("[data-convives]").forEach((b) => b.addEventListener("click", () => {
    convives = Math.max(1, Math.min(MAX, convives + +b.dataset.convives)); occasion = null; peindreTable(true); navigator.vibrate?.(6);
  }));
  $$("[data-occasion]").forEach((b) => b.addEventListener("click", () => {
    const o = JSON.parse(b.dataset.occasion); occasion = o; convives = o.n; peindreTable(true); annoncer(b.textContent);
  }));

  /* ───────── L'île : elle dit où l'on est, et ce qu'on vient de faire ───────── */
  const ile = $("[data-ile]"), ileBouton = $("[data-ile-bouton]"), ileTexte = $("[data-ile-texte]"), voletIle = $("[data-ile-volet]");
  const fond = Object.assign(document.createElement("div"), { className: "fond-ile" }); document.body.append(fond);
  let annonce = null, table = null, minuterie;
  function ecrireIle(texte) { if (ileTexte.textContent !== texte) { ileTexte.textContent = texte; rejouer(ileTexte, "change"); } }
  rafraichirIle = () => {
    if (annonce) return ecrireIle(annonce);
    if (table) return ecrireIle(`Table notée · ${table}`);
    ecrireIle(innerWidth > 720 || !lieu || lieu === "Kashmir Village" ? dernierEtat : `${lieu.replace(", côté sortie", "")} · ${dernierEtat.replace("Ouvert jusqu’à", "jusqu’à")}`);
  };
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

  /* ───────── Les verbes obéissent ───────── */
  const ORDRES = {
    entrez: () => allerA($("#lieu-treille"), 110),
    servez: () => allerA($("#lieu-feu"), 110),
    resservez: () => { nouveauTour(); const m = $("[data-montant]").getBoundingClientRect(); if (m.top < 60 || m.bottom > innerHeight) allerA($("#lieu-pile"), 90); },
    restez: () => allerA($("#lieu-fontaine"), 84),
  };
  $$("[data-ordre]").forEach((b) => b.addEventListener("click", () => ORDRES[b.dataset.ordre]()));
  $("[data-refaire]").addEventListener("click", () => scrollTo({ top: 0, behavior: calme ? "auto" : "smooth" }));

  /* ───────── L'adresse se copie d'un geste ───────── */
  $$("[data-copier]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copier); annoncer("Adresse copiée"); } catch { annoncer("252 route des Trois-Lucs"); }
  }));

  /* ───────── Mise en route ───────── */
  peindre(); setInterval(peindre, 60_000);
  placer(); montrer(0); peindreAssiette(); peindrePile(); peindreFontaine(); peindreTable(false);
  ajuster(); montrerVolet(0);
  document.fonts?.ready.then(() => { ajuster(); document.body.classList.add("est-entre"); });
  setTimeout(() => document.body.classList.add("est-entre"), 1200);
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { ajuster(); placer(); empiler(); }, 120); });
  addEventListener("scroll", surDefilement, { passive: true });
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(empiler); chapitres.forEach((c) => ro.observe(c)); }
  empiler(); peindreDefile();
  liensVerbes.forEach((a) => a.setAttribute("aria-current", String(a.hash === "#entrez")));
  rafraichirIle();
  // Ce qui arrive : une fois, quand on y est
  const aVoir = [...verbes, ...$$("[data-trio], .recit")];
  // Titres, cartes et photos montent en place en arrivant, avec un léger décalage entre voisins
  if ("IntersectionObserver" in window && !calme) {
    const ioM = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-monte"); ioM.unobserve(e.target); } }), { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
    $$("main .titre, .chapitre__chapo, .avis__carte, .notes > div, .feu__photo, .feu__phrase, .four, .fontaine__vue, .tablee__photo, .comptoirs, .grille, .pile__vue, .pile__prix, .occasions, .coeur, .tarifs__jour, .preuves li, .salle__texte, .vignette, .tuile, .usage, .appel").forEach((x) => {
      const rang = [...x.parentElement.children].indexOf(x);
      x.style.setProperty("--d", `${Math.min(rang, 4) * 0.08}s`); x.classList.add("a-monter"); ioM.observe(x);
    });
  }
  // la première fois qu'elle arrive à l'écran, la table fait un tiers de tour et s'arrête
  if ("IntersectionObserver" in window && !calme) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { angle = cible + PAS * 1.6; lancer(); o.disconnect(); } }, { threshold: 0.35 }).observe(plateau);
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-pose", "est-vu"); io.unobserve(e.target); } }), { threshold: 0.2 });
    aVoir.forEach((x) => io.observe(x));
  } else aVoir.forEach((x) => x.classList.add("est-pose", "est-vu"));

  /* ───────── Ce que la réservation a besoin de savoir ───────── */
  window.KVapp = { maintenant, enMinutes, heure, euros, prix, typeJour, tarifs: T, service: () => service, calme };
  addEventListener("storage", peindre); // le patron change un tarif sur l'écran de l'équipe : le site suit
})();
