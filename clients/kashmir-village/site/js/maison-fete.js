/* Kashmir Village — « Fait maison » et « Fêtez ».
   Fait maison : la section tient l'écran pendant que trois plats sortent (le naan, le grill, les plats en sauce) ;
   la photo change et se rapproche, le compteur avance, un plat se clique. Mouvement réduit : tout est posé.
   Fêtez : l'occasion change le titre, le nombre de convives fait bouger les trois promesses (au-delà de 20, le gâteau
   est offert), la date au plus tôt est à 48 h, et « Organiser ma fête » ouvre la réservation déjà réglée
   (convives, anniversaire, jour). Au-delà de 20, la réservation se fait par téléphone. */
(() => {
  "use strict";
  const KV = window.KV, A = window.KVapp;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = A ? A.calme : matchMedia("(prefers-reduced-motion: reduce)").matches;
  const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ───────── Fait maison ───────── */
  const maison = $("[data-maison]");
  if (maison) {
    const piste = $("[data-maison-piste]", maison), photos = $$("[data-maison-photo]", maison), etapes = $$("[data-maison-etapes] li", maison);
    const no = $("[data-maison-no]", maison), jauge = $("[data-maison-jauge]", maison);
    let actif = 0;
    const montrer = (i) => {
      if (i === actif) return;
      actif = i;
      photos.forEach((f, k) => f.classList.toggle("est-active", k === i));
      etapes.forEach((li, k) => { li.classList.toggle("est-active", k === i); const b = $("button", li); if (k === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
      if (no) no.textContent = `0${i + 1}`;
    };
    if (!calme && "IntersectionObserver" in window) {
      maison.classList.add("cuisine--scene");
      let raf = 0, dedans = false;
      const peindre = () => {
        raf = 0;
        const r = piste.getBoundingClientRect(), p = borne(-r.top / Math.max(1, r.height - innerHeight));
        const pos = Math.min(2.999, p * 3), i = Math.floor(pos);
        montrer(i);
        photos[i].style.setProperty("--zoom", (1 - (pos - i)).toFixed(3));
        if (jauge) jauge.style.setProperty("--p", p.toFixed(3));
      };
      const demander = () => { if (dedans && !raf) raf = requestAnimationFrame(peindre); };
      new IntersectionObserver(([e]) => { dedans = e.isIntersecting; demander(); }).observe(piste);
      addEventListener("scroll", demander, { passive: true });
      addEventListener("resize", demander);
      etapes.forEach((li, k) => $("button", li).addEventListener("click", () => {
        const haut = piste.getBoundingClientRect().top + scrollY, course = piste.offsetHeight - innerHeight;
        scrollTo({ top: haut + course * ((k + 0.5) / 3), behavior: "smooth" });
      }));
      peindre();
    } else etapes.forEach((li, k) => $("button", li).addEventListener("click", () => montrer(k)));
  }

  /* ───────── Fêtez ───────── */
  const fete = $("[data-fete]"), planif = fete && $("[data-planif]", fete);
  if (!planif) return;
  planif.hidden = false;
  const SEUIL = 20, MAX = (KV && KV.reservation && KV.reservation.maxEnLigne) || 20;
  const OCC = {
    anniv: { titre: "Votre anniversaire", dit: "Un anniversaire", plaque: "Anniversaire" },
    famille: { titre: "Votre repas de famille", dit: "Un repas de famille", plaque: "En famille" },
    collegues: { titre: "Votre repas d’équipe", dit: "Un repas entre collègues", plaque: "Entre collègues" },
    autre: { titre: "Votre fête", dit: "Une fête", plaque: "Une fête" },
  };
  const quoi = $("[data-fete-quoi]", fete), nbOut = $("[data-planif-nb]", planif), curseur = $("[data-planif-curseur]", planif);
  const gateau = $("[data-offre-gateau]", fete), gEtat = $("[data-offre-gateau-etat]", fete), gJauge = $("[data-offre-gateau-jauge]", fete);
  const dateEl = $("[data-offre-date]", fete), decor = $("[data-offre-decor]", fete), confettis = $("[data-offre-confettis]", fete);
  const resume = $("[data-fete-resume]", fete), ouvrir = $("[data-fete-ouvrir]", fete), cta = $("[data-fete-cta]", fete), note = $("[data-fete-note]", fete);
  const scene = $("[data-fete-stage]", fete), plaque = $("[data-fete-plaque]", fete);
  const GRAND = 8; // au-delà de 8 convives, la grande tablée remplace les deux amies
  if (scene) {
    if (!calme && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { scene.classList.add("est-ouvert"); io.disconnect(); } }, { threshold: 0.2 });
      io.observe(scene);
    } else scene.classList.add("est-ouvert");
  }
  [gEtat, gJauge.parentElement, dateEl, decor].forEach((el) => (el.hidden = false));
  let nb = +curseur.value, offert = nb > SEUIL;

  // le premier service dont la première table est au moins 48 heures après maintenant, à l'heure de Marseille
  const calculer = () => {
    if (!A || !KV) return null;
    const n = A.maintenant(), depart = n.minutes + 48 * 60;
    for (let k = 2; k < 10; k++) for (const s of ["midi", "soir"]) {
      if (k * 1440 + A.enMinutes(KV.services[s].premiereTable) >= depart) {
        const d = new Date(Date.UTC(n.a, n.m - 1, n.j + k));
        return { cle: d.toISOString().slice(0, 10), service: s, date: d };
      }
    }
    return null;
  };
  let plusTot, jourLong;
  function dater() {
    plusTot = calculer();
    jourLong = plusTot ? new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(plusTot.date) : "";
    if (plusTot) dateEl.textContent = `Au plus tôt : ${jourLong}, ${plusTot.service === "midi" ? "le midi" : "le soir"}`; else dateEl.hidden = true;
  }
  dater();

  function pluie() {
    if (calme) return;
    confettis.textContent = "";
    const C = ["#0B0E0C", "#F4F0E8", "#97502F", "#16402F"];
    for (let i = 0; i < 26; i++) {
      const c = document.createElement("i");
      c.style.cssText = `--x:${(Math.random() * 96).toFixed(1)}%;--s:${(8 + Math.random() * 10).toFixed(0)}px;--d:${(1.6 + Math.random() * 1.4).toFixed(2)}s;--t:${(Math.random() * 0.4).toFixed(2)}s;--dx:${(Math.random() * 90 - 45).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;--c:${C[i % C.length]}`;
      confettis.append(c);
    }
  }
  const occasion = () => OCC[planif.elements.occasion.value] || OCC.anniv;
  const extras = () => $$('input[name="extra"]:checked', planif).map((x) => x.value);

  function rendre(sauter) {
    const o = occasion(), x = extras();
    nbOut.textContent = nb; curseur.value = nb;
    if (sauter && !calme) { nbOut.classList.remove("saute"); void nbOut.offsetWidth; nbOut.classList.add("saute"); }
    if (quoi.textContent !== `${o.titre},`) { quoi.textContent = `${o.titre},`; if (!calme) { quoi.classList.remove("change"); void quoi.offsetWidth; quoi.classList.add("change"); } }
    if (scene) {
      scene.dataset.vue = nb > GRAND ? "tablee" : "amies";
      // la caméra recule quand la tablée grandit : 1,28 à 9 convives, 1 à 40 et plus
      scene.style.setProperty("--zoom", (1.28 - 0.28 * Math.min(1, Math.max(0, (nb - 9) / 31))).toFixed(3));
    }
    if (plaque && plaque.textContent !== o.plaque) { plaque.textContent = o.plaque; if (!calme) { plaque.classList.remove("change"); void plaque.offsetWidth; plaque.classList.add("change"); } }
    const etait = offert; offert = nb > SEUIL;
    gateau.classList.toggle("est-offert", offert);
    const manque = SEUIL + 1 - nb;
    gEtat.textContent = offert ? "Offert pour votre tablée" : `Encore ${manque} ${manque > 1 ? "personnes" : "personne"} et il est offert`;
    gJauge.style.setProperty("--p", Math.min(1, nb / (SEUIL + 1)).toFixed(3));
    if (offert && !etait) pluie();
    const anniv = planif.elements.occasion.value === "anniv";
    const parts = [`<b>${o.dit}</b> pour <b>${nb}&nbsp;personnes</b>`, offert ? "gâteau au choix offert" : null, anniv ? "décor anniversaire inclus" : null];
    if (x.length) parts.push(x.map((v) => v.toLowerCase()).join(" et "));
    resume.innerHTML = `<span class="surtitre">Votre demande</span>${parts.filter(Boolean).join(", ")}${plusTot ? `, dès le ${jourLong.replace(/^\S+ /, "")}` : ""}.`;
    // la réservation s'ouvre réglée : convives, anniversaire, premier jour possible
    const preset = { adultes: nb, anniversaire: anniv };
    if (plusTot) { preset.date = plusTot.cle; preset.service = plusTot.service; }
    ouvrir.dataset.preset = JSON.stringify(preset);
    const groupe = nb > MAX;
    // le lien lui-même : Zenchef déjà réglé, ou le téléphone pour un groupe
    if (groupe) ouvrir.href = KV.telHref; else if (window.KVresa) ouvrir.href = window.KVresa.url(nb, plusTot?.cle);
    cta.textContent = groupe ? "Appeler pour mon groupe" : `Réserver pour ${nb}`;
    ouvrir.toggleAttribute("data-reserver", !groupe); // un groupe : le bouton appelle, il n’ouvre pas la réservation
    note.textContent = groupe
      ? `Au-delà de ${MAX} personnes, la réservation de groupe se fait par téléphone, au ${KV.tel.replace(/ /g, "\u00a0")}. Annoncez ${nb}\u00a0personnes${plusTot ? `, à partir du ${jourLong}, le ${plusTot.service}` : ""}${x.length ? ", et parlez de l’animation" : ""}.`
      : `Le gâteau, le décor ou une animation : dites-le à la réservation, ou appelez le ${KV ? KV.tel : "restaurant"}.`;
  }
  const regler = (v) => { const n = Math.min(60, Math.max(2, v)); if (n !== nb) { nb = n; rendre(true); } };
  $("[data-planif-moins]", planif).addEventListener("click", () => regler(nb - 1));
  $("[data-planif-plus]", planif).addEventListener("click", () => regler(nb + 1));
  curseur.addEventListener("input", () => regler(+curseur.value));
  planif.addEventListener("change", (e) => { if (e.target !== curseur) rendre(false); });
  planif.addEventListener("submit", (e) => e.preventDefault());
  // après une nuit, « au plus tôt » a changé
  const reveil = () => { if (!document.hidden) { dater(); rendre(false); } };
  addEventListener("visibilitychange", reveil); addEventListener("pageshow", reveil);
  // le grand verbe mène au carnet
  $("[data-fete-aller]", fete)?.addEventListener("click", () => scrollTo({ top: $("#fete-atelier").getBoundingClientRect().top + scrollY - 110, behavior: calme ? "auto" : "smooth" }));
  rendre(false);
})();
