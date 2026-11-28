/* Kashmir Village — Servez-vous.
   L'heure qu'il est, les cinq verbes, la table tournante, la pile d'assiettes. */
(() => {
  "use strict";
  const KV = window.KV;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  const euros = (n) => `${n.toFixed(2).replace(".", ",")} €`;
  const typeJour = (jour) => (KV.tarifs.joursWeekend.includes(jour) ? "weekend" : "semaine");
  const prix = (jour, service) => KV.tarifs[typeJour(jour)][service];
  const grandPrix = (n) => { const [e, d] = n.toFixed(2).split("."); return `${e}<small>,${d} €</small>`; };

  function etat() {
    const n = maintenant(), s = KV.services;
    const mo = enMinutes(s.midi.ouvre), mf = enMinutes(s.midi.ferme), so = enMinutes(s.soir.ouvre), sf = enMinutes(s.soir.ferme);
    if (n.minutes < mo) return { ouvert: false, service: "midi", texte: `Ouvre à ${heure(s.midi.ouvre)}` };
    if (n.minutes < mf) return { ouvert: true, service: "midi", texte: `Ouvert jusqu’à ${heure(s.midi.ferme)}` };
    if (n.minutes < so) return { ouvert: false, service: "soir", texte: `Réouvre à ${heure(s.soir.ouvre)}` };
    if (n.minutes < sf) return { ouvert: true, service: "soir", texte: `Ouvert jusqu’à ${heure(s.soir.ferme)}` };
    return { ouvert: false, service: "midi", demain: true, texte: `Ouvre demain à ${heure(s.midi.ouvre)}` };
  }

  /* ───────── Midi ou soir : tout ce qui dépend du jour et du service ───────── */
  let service = etat().service, dernierEtat = "", rafraichirIle = null;
  function peindre() {
    const n = maintenant(), e = etat();
    const jour = e.demain ? (n.jour + 1) % 7 : n.jour, p = prix(jour, service);
    document.documentElement.dataset.ouvert = e.ouvert ? "oui" : "non";
    document.documentElement.dataset.service = service;
    $$("[data-h]").forEach((dd) => dd.classList.toggle("en-cours", e.ouvert && dd.dataset.h === e.service));
    $$("[data-service-btn]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.serviceBtn === service)));
    const leJour = (e.demain ? "demain, " : "") + new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" })
      .format(new Date(Date.now() + (e.demain ? 864e5 : 0)));
    $$("[data-jour]").forEach((el) => (el.textContent = leJour));
    $$("[data-etat-texte]").forEach((el) => (el.textContent = e.texte));
    $$("[data-prix-adulte]").forEach((el) => (el.textContent = euros(p)));
    $$("[data-prix-enfant]").forEach((el) => (el.textContent = euros(KV.tarifs.enfant)));
    dernierEtat = e.texte; rafraichirIle?.();
    $("[data-barre-texte]").textContent = `${euros(prix(jour, e.service))} ${e.demain ? "demain midi" : e.service === "midi" ? "ce midi" : "ce soir"}`;
    $("[data-prix-quand]").textContent = `${e.demain ? "Demain" : "Aujourd’hui"},`;
    $("[data-montant]").innerHTML = grandPrix(p);
    $$("[data-cellule]").forEach((td) => {
      const [t, s] = td.dataset.cellule.split("-"), ici = t === typeJour(jour) && s === service;
      const quand = `${t === "semaine" ? "en semaine" : "le week-end"}, ${s === "midi" ? "le midi" : "le soir"}`;
      td.innerHTML = `<button type="button" data-reserver data-preset='{"service":"${s}","type":"${t}"}' aria-label="${euros(KV.tarifs[t][s])} ${quand} : réserver">${grandPrix(KV.tarifs[t][s])}`
        + (ici ? `<span class="ici">${e.demain ? "Demain" : "Aujourd’hui"}</span>` : "") + `<span class="aller">Réserver ${quand}</span></button>`;
      td.classList.toggle("est-ici", ici);
    });
  }
  $$("[data-service-btn]").forEach((b) => b.addEventListener("click", () => {
    if (service === b.dataset.serviceBtn) return;
    service = b.dataset.serviceBtn; peindre();
    // le prix change en glissant, pas d'un coup
    $$("[data-montant], [data-prix-adulte]").forEach((el) => { el.classList.remove("roule"); void el.offsetWidth; el.classList.add("roule"); });
  }));
  peindre();
  setInterval(peindre, 60_000);

  /* ───────── Les verbes : chacun occupe toute la largeur, et se pose en arrivant ───────── */
  const verbes = $$("[data-verbe]");
  function ajuster() {
    for (const v of verbes) {
      v.style.setProperty("--corps", "100px");
      const cs = getComputedStyle(v), dispo = v.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const large = Math.max(...$$("span", v).map((s) => s.getBoundingClientRect().width));
      const enLigne = getComputedStyle($("span", v)).display !== "block";
      const total = enLigne ? $$("span", v).reduce((a, s) => a + s.getBoundingClientRect().width, 0) : large;
      v.style.setProperty("--corps", `${Math.floor((dispo / total) * 100 * 0.985)}px`);
    }
  }
  ajuster();
  document.fonts?.ready.then(() => { ajuster(); document.body.classList.add("est-entre"); });
  setTimeout(() => document.body.classList.add("est-entre"), 1200);
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { ajuster(); placer(); }, 120); });

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-pose", "est-vu"); io.unobserve(e.target); } }), { threshold: 0.25 });
    [...verbes, ...$$(".lieu")].forEach((el) => io.observe(el));
  } else [...verbes, ...$$(".lieu")].forEach((el) => el.classList.add("est-pose", "est-vu"));

  /* ───────── Les chapitres glissent les uns sur les autres, comme des feuilles ─────────
     Chacun défile normalement, se cale quand son bas touche le bas de l'écran,
     et le suivant vient le recouvrir. */
  let chapitre = "entrez";
  const barre = $("[data-barre]"), chapitres = $$(".chapitre"), liens = $$(".verbes-nav a, .ile__verbes a");
  let hauts = [];
  function empiler() {
    let y = $("main").offsetTop; hauts = [];
    chapitres.forEach((c) => { hauts.push(y); y += c.offsetHeight; c.style.top = `${Math.min(0, innerHeight - c.offsetHeight)}px`; });
    surDefilement();
  }
  const hautNaturel = (el) => hauts[chapitres.indexOf(el)] ?? 0;
  function surDefilement() {
    barre.classList.toggle("est-la", scrollY > innerHeight * 0.6);
    let courant = chapitres[0];
    chapitres.forEach((c, i) => {
      if (hauts[i] <= scrollY + innerHeight * 0.5) courant = c;
      const suivant = chapitres[i + 1] || $(".pied");
      const couvert = 1 - suivant.getBoundingClientRect().top / innerHeight; // part de l'écran déjà recouverte
      c.style.setProperty("--couvert", Math.max(0, Math.min(1, couvert)).toFixed(3));
    });
    if (courant.id !== chapitre) {
      chapitre = courant.id;
      liens.forEach((a) => a.setAttribute("aria-current", String(a.hash === `#${chapitre}`)));
      rafraichirIle?.();
    }
  }
  addEventListener("scroll", surDefilement, { passive: true });
  addEventListener("resize", empiler);
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(empiler); chapitres.forEach((c) => ro.observe(c)); }
  empiler();
  liens.forEach((a) => a.setAttribute("aria-current", String(a.hash === "#entrez")));
  // Un chapitre calé sous un autre n'est plus à sa place d'origine : on y retourne par sa position réelle
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest('a[href^="#"]'); if (!a) return;
    const but = document.getElementById(a.hash.slice(1)); if (!but || !chapitres.includes(but)) return;
    ev.preventDefault(); scrollTo({ top: hautNaturel(but), behavior: calme ? "auto" : "smooth" });
  });

  /* ───────── La table tournante ───────── */
  const plateau = $("[data-plateau]"), zone = $("[data-assiettes]"), onglets = $("[data-comptoirs]"), panneau = $("[data-comptoir]");
  const N = KV.stands.length, PAS = 360 / N;
  let angle = 0, vitesse = 0, cible = 0, tire = false, enMarche = false, devant = 0;
  let choisis = [], finies = 0;

  const assiettes = KV.stands.map((s, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "assiette"; b.tabIndex = -1; b.setAttribute("aria-hidden", "true");
    const img = document.createElement("img");
    img.src = s.photo; img.alt = ""; img.draggable = false;
    b.append(img); zone.append(b);
    b.addEventListener("click", () => { if (!aBouge) aller(i); });

    const t = document.createElement("button");
    t.type = "button"; t.id = `onglet-${s.id}`; t.textContent = s.enseigne;
    t.setAttribute("role", "tab"); t.setAttribute("aria-controls", "comptoir");
    t.addEventListener("click", () => aller(i));
    t.addEventListener("keydown", (ev) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return;
      ev.preventDefault(); const k = (i + d + N) % N; aller(k); onglets.children[k].focus();
    });
    onglets.append(t);
    return b;
  });

  const norme = (a) => ((a + 180) % 360 + 360) % 360 - 180;
  function placer() {
    const R = parseFloat(getComputedStyle(plateau).getPropertyValue("--R")) || plateau.querySelector(".plateau__cercle").offsetWidth / 2;
    const rayon = plateau.querySelector(".plateau__cercle").offsetWidth / 2 || R;
    assiettes.forEach((b, i) => {
      const phi = norme(i * PAS + angle), rad = (phi * Math.PI) / 180, pres = Math.max(0, Math.cos(rad));
      const x = rayon * Math.sin(rad), y = rayon * (1 - Math.cos(rad)), s = 0.46 + 0.54 * Math.pow(pres, 2.4);
      b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(3)}) rotate(${(phi * 0.9).toFixed(2)}deg)`;
      b.style.zIndex = String(Math.round(pres * 10));
      b.style.filter = `brightness(${(0.42 + 0.58 * Math.pow(pres, 5)).toFixed(3)})`;
      b.style.visibility = Math.abs(phi) > 118 ? "hidden" : "visible";
    });
  }
  function plusProche(i) { // l'angle cible le plus court pour amener le comptoir i devant
    const voulu = -i * PAS;
    return angle + norme(voulu - angle);
  }
  function tic() {
    if (!tire) {
      const ecart = cible - angle;
      vitesse += ecart * 0.085; vitesse *= 0.72;
      angle += vitesse;
      if (Math.abs(ecart) < 0.02 && Math.abs(vitesse) < 0.02) { angle = cible; vitesse = 0; enMarche = false; }
    }
    placer();
    const i = ((Math.round(-angle / PAS) % N) + N) % N;
    if (i !== devant) montrer(i);
    if (enMarche || tire) requestAnimationFrame(tic); else enMarche = false;
  }
  function lancer() { if (!enMarche) { enMarche = true; requestAnimationFrame(tic); } }
  function aller(i) {
    cible = plusProche(((i % N) + N) % N);
    if (calme) { angle = cible; placer(); montrer(((i % N) + N) % N); return; }
    lancer();
  }
  $$("[data-tourner]").forEach((b) => b.addEventListener("click", () => aller(devant + +b.dataset.tourner)));

  // On fait tourner la table en la tirant
  let x0 = 0, a0 = 0, xDernier = 0, tDernier = 0, aBouge = false;
  plateau.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest(".comptoir, .plateau__fleche")) return;
    tire = true; aBouge = false; x0 = xDernier = ev.clientX; a0 = angle; tDernier = ev.timeStamp; vitesse = 0;
    plateau.classList.add("se-tire"); lancer();
  });
  addEventListener("pointermove", (ev) => {
    if (!tire) return;
    const dx = ev.clientX - x0, rayon = plateau.querySelector(".plateau__cercle").offsetWidth / 2;
    if (Math.abs(dx) > 6) aBouge = true;
    const taille = assiettes[0].offsetWidth || rayon;
    angle = a0 + (dx / (taille * 0.8)) * PAS; // tirer d'une largeur d'assiette fait avancer d'un comptoir
    const dt = Math.max(1, ev.timeStamp - tDernier);
    vitesse = ((ev.clientX - xDernier) / rayon) * 57.3 * (16 / dt);
    xDernier = ev.clientX; tDernier = ev.timeStamp;
  });
  const lacher = () => {
    if (!tire) return;
    tire = false; plateau.classList.remove("se-tire");
    let pas = Math.round((angle + vitesse * 6) / PAS);
    const depart = Math.round(a0 / PAS), dx = xDernier - x0;
    if (pas === depart && Math.abs(dx) > 50) pas += Math.sign(dx); // un geste net fait toujours tourner d'un cran
    cible = pas * PAS;
    lancer();
    setTimeout(() => (aBouge = false), 60);
  };
  addEventListener("pointerup", lacher); addEventListener("pointercancel", lacher);

  function rejouer(el, classe) { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); }
  function montrer(i) {
    devant = i; const s = KV.stands[i];
    [...onglets.children].forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    assiettes.forEach((b, k) => b.classList.toggle("est-devant", k === i));
    panneau.setAttribute("aria-labelledby", `onglet-${s.id}`);
    $("[data-c-titre]").textContent = s.titre;
    $("[data-c-phrase]").textContent = s.phrase;
    $("[data-c-note]").textContent = s.note;
    peindrePlats(); rejouer(panneau, "change");
    const t = onglets.children[i];
    if (onglets.scrollWidth > onglets.clientWidth) onglets.scrollTo({ left: t.offsetLeft - onglets.offsetLeft - 20, behavior: calme ? "auto" : "smooth" });
  }

  /* ───────── L'assiette : ce qu'on y met s'inscrit sur le bord ───────── */
  const bord = $("[data-bord]");
  function peindrePlats() {
    const s = KV.stands[devant], plein = choisis.length >= KV.assiettePleine;
    $("[data-plats]").replaceChildren(...s.plats.map((nom) => {
      const pris = choisis.includes(nom), li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "plat"; b.setAttribute("aria-pressed", String(pris)); b.disabled = plein && !pris;
      b.innerHTML = `<span class="plat__case" aria-hidden="true">${pris ? "–" : "+"}</span><span class="plat__nom"></span><span class="plat__etat">dans l’assiette</span>`;
      b.children[1].textContent = nom;
      b.addEventListener("click", () => {
        pris ? choisis.splice(choisis.indexOf(nom), 1) : choisis.push(nom);
        peindreAssiette(); peindrePlats(); navigator.vibrate?.(8);
        rejouer(assiettes[devant], "touche");
        annoncer(choisis.length >= KV.assiettePleine ? "Assiette pleine" : `Votre assiette · ${choisis.length}`);
        $("[data-plats]").querySelectorAll(".plat")[s.plats.indexOf(nom)]?.focus({ preventScroll: true });
      });
      li.append(b); return li;
    }));
  }
  const ordinal = (n) => ["Première", "Deuxième", "Troisième", "Quatrième", "Cinquième", "Sixième", "Septième", "Huitième", "Neuvième", "Dixième"][n - 1] || `${n}ᵉ`;
  function peindreAssiette() {
    const n = choisis.length, plein = n >= KV.assiettePleine;
    const base = n ? choisis.join("  ·  ") + "  ·  " : "Servez-vous  ·  ";
    let texte = base; while (texte.length < 96) texte += base;
    bord.textContent = texte; bord.setAttribute("textLength", "1760"); bord.setAttribute("lengthAdjust", "spacing");
    $("[data-compte]").textContent = plein ? "Assiette pleine. Posez-la, prenez-en une autre."
      : n ? `${ordinal(finies + 1)} assiette : ${n} ${n > 1 ? "choses" : "chose"} dedans.`
      : finies ? `${ordinal(finies + 1)} assiette. Elle est propre.` : "Votre assiette est vide.";
    $("[data-suivante]").hidden = !plein;
  }
  $("[data-suivante]").addEventListener("click", () => {
    finies++; choisis = []; passages = Math.max(passages, finies + 1);
    peindreAssiette(); peindrePlats(); peindrePile(true);
    annoncer(`${finies} ${finies > 1 ? "assiettes finies" : "assiette finie"} · même prix`);
  });

  /* ───────── La pile : les assiettes montent, le prix ne bouge pas ───────── */
  let passages = 1;
  const pile = $("[data-pile]");
  const MOTS = ["Le prix de la première.", "Toujours le même prix.", "Toujours le même.", "Vous voyez l’idée.", "On ne compte pas. Vous non plus.", "Gardez une place pour le chocolat."];
  function peindrePile(nouvelle) {
    const vues = Math.min(passages, 14);
    if (pile.children.length !== vues) {
      pile.replaceChildren(...Array.from({ length: vues }, () => document.createElement("i")));
      if (nouvelle && !calme) pile.lastElementChild.classList.add("arrive");
    }
    $("[data-rang]").textContent = `${ordinal(passages)} assiette`;
    $("[data-preuve-mot]").textContent = MOTS[Math.min(passages, MOTS.length) - 1];
  }
  function encore() {
    passages++; peindrePile(true); navigator.vibrate?.(10);
    rejouer($("[data-montant]"), "refuse"); // le prix fait non de la tête
    annoncer(`${passages} assiettes · même prix`);
  }
  $("[data-encore]").addEventListener("click", encore);
  pile.addEventListener("click", encore);

  placer(); montrer(0); peindreAssiette(); peindrePile(false);
  // La première fois qu'elle arrive à l'écran, la table fait un quart de tour et s'arrête
  if ("IntersectionObserver" in window && !calme) {
    new IntersectionObserver(([e], o) => { if (e.isIntersecting) { angle = cible + PAS * 1.6; lancer(); o.disconnect(); } }, { threshold: 0.35 }).observe(plateau);
  }

  /* ───────── L'île : elle dit où on en est, et ce qu'on vient de faire ───────── */
  const ile = $("[data-ile]"), ileBouton = $("[data-ile-bouton]"), ileTexte = $("[data-ile-texte]"), volet = $("[data-ile-volet]");
  const fond = Object.assign(document.createElement("div"), { className: "fond-ile" }); document.body.append(fond);
  const VERBES = { "entrez": "Entrez", "servez-vous": "Servez-vous", "resservez-vous": "Resservez-vous", "restez": "Restez", "revenez": "Revenez" };
  let annonce = null, table = null, minuterie;
  function ecrireIle(texte) {
    if (ileTexte.textContent === texte) return;
    ileTexte.textContent = texte; rejouer(ileTexte, "change");
  }
  rafraichirIle = () => {
    if (annonce) return ecrireIle(annonce);
    if (table) return ecrireIle(`Table notée · ${table}`);
    ecrireIle(chapitre === "entrez" || innerWidth > 1100 ? dernierEtat : `${VERBES[chapitre]} · ${dernierEtat.replace("Ouvert jusqu’à", "jusqu’à")}`);
  };
  function annoncer(texte, duree = 2800) {
    annonce = texte; rafraichirIle();
    clearTimeout(minuterie); minuterie = setTimeout(() => { annonce = null; rafraichirIle(); }, duree);
  }
  function ouvrirIle(oui) {
    ile.classList.toggle("est-ouverte", oui); fond.classList.toggle("est-la", oui);
    ileBouton.setAttribute("aria-expanded", String(oui)); volet.inert = !oui;
  }
  ileBouton.addEventListener("click", () => ouvrirIle(!ile.classList.contains("est-ouverte")));
  fond.addEventListener("click", () => ouvrirIle(false));
  volet.addEventListener("click", (ev) => { if (ev.target.closest("a, [data-reserver]")) ouvrirIle(false); });
  addEventListener("keydown", (ev) => { if (ev.key === "Escape") ouvrirIle(false); });
  document.addEventListener("kv:table", (ev) => { table = ev.detail; rafraichirIle(); });
  rafraichirIle();

  /* ───────── Les verbes obéissent ───────── */
  const versLe = (sel, marge = 96) => { const el = $(sel); scrollTo({ top: el.getBoundingClientRect().top + scrollY - marge, behavior: calme ? "auto" : "smooth" }); };
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight; };
  const ORDRES = {
    entrez: () => scrollTo({ top: hautNaturel($("#servez-vous")), behavior: calme ? "auto" : "smooth" }),
    servez: () => { aller(devant + 1); if (!visible(assiettes[devant])) versLe(".plateau", 80); },
    resservez: () => { encore(); if (!visible($("[data-montant]"))) versLe(".preuve", 110); },
    restez: () => versLe(".lieu", 80),
  };
  $$("[data-ordre]").forEach((b) => b.addEventListener("click", () => ORDRES[b.dataset.ordre]()));

  /* ───────── Deux doigts sur le pavé tactile font tourner la table ───────── */
  let cumul = 0, repos;
  plateau.addEventListener("wheel", (ev) => {
    if (Math.abs(ev.deltaX) <= Math.abs(ev.deltaY)) return; // le défilement vertical reste celui de la page
    ev.preventDefault();
    cumul += ev.deltaX;
    const taille = assiettes[0].offsetWidth || 300;
    tire = true; angle -= (ev.deltaX / (taille * 0.9)) * PAS; lancer();
    clearTimeout(repos); repos = setTimeout(() => { tire = false; cible = Math.round(angle / PAS) * PAS; cumul = 0; lancer(); }, 110);
  }, { passive: false });
  panneau.addEventListener("keydown", (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (d) { ev.preventDefault(); aller(devant + d); } });

  /* ───────── L'adresse se copie d'un geste ───────── */
  $$("[data-copier]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copier); annoncer("Adresse copiée"); } catch { annoncer("252 route des Trois Lucs"); }
  }));

  /* ───────── Ce que la réservation a besoin de savoir ───────── */
  window.KVapp = { maintenant, enMinutes, heure, euros, prix, typeJour, service: () => service, calme };
})();
