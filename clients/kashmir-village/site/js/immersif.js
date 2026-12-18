/* Kashmir Village — la visite.
   L'heure du service (lue à Marseille) règle l'horloge, les phrases et la lumière des photos.
   Le défilement fait passer les comptoirs dans l'arche ; la main promène la lumière.
   Pour voir une autre heure sans attendre : immersif.html?heure=18:29:50 */
(() => {
  "use strict";
  const KV = window.KV, TF = window.KVtarifs;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const borne = (v) => Math.max(0, Math.min(1, v));
  const racine = document.documentElement;

  /* ───────── L'heure à Marseille, à la seconde ───────── */
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const lire = (d) => Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, +x.value]));
  // ?heure=HH:MM[:SS] : on décale l'horloge, elle continue de tourner
  let decalage = 0;
  const voulue = new URLSearchParams(location.search).get("heure");
  if (voulue && /^\d{1,2}:\d{2}(:\d{2})?$/.test(voulue)) {
    const [h, m, s = 0] = voulue.split(":").map(Number), p = lire(new Date());
    decalage = ((h * 3600 + m * 60 + s) - (p.hour * 3600 + p.minute * 60 + p.second)) * 1000;
  }
  function maintenant() {
    const p = lire(new Date(Date.now() + decalage));
    return { sec: p.hour * 3600 + p.minute * 60 + p.second, cle: `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}` };
  }
  const enSec = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 3600 + m * 60; };
  const heure = (hhmm) => { const [h, m] = hhmm.split(":"); return `${+h}h${m === "00" ? "" : m}`; };
  const euros = (n) => `${n.toFixed(2).replace(".", ",")} €`;
  const deux = (n) => String(n).padStart(2, "0");
  const compte = (s) => `${deux(Math.floor(s / 3600))}:${deux(Math.floor((s % 3600) / 60))}:${deux(s % 60)}`;

  /* ───────── La phase du service : avant, bientôt, ouvert, dernier tour, fermé ───────── */
  const S = KV.services, HEURE = 3600;
  function phase() {
    const n = maintenant();
    const mo = enSec(S.midi.ouvre), mf = enSec(S.midi.ferme), so = enSec(S.soir.ouvre), sf = enSec(S.soir.ferme);
    const avant = (ouvre, service) => ({ nom: ouvre - n.sec <= HEURE ? "bientot" : "avant", service, reste: ouvre - n.sec, jour: n.cle });
    const pendant = (ferme, service) => ({ nom: ferme - n.sec <= HEURE ? "dernier" : "ouvert", service, reste: ferme - n.sec, jour: n.cle });
    if (n.sec < mo) return avant(mo, "midi");
    if (n.sec < mf) return pendant(mf, "midi");
    if (n.sec < so) return avant(so, "soir");
    if (n.sec < sf) return pendant(sf, "soir");
    return { nom: "ferme", service: "midi", reste: 24 * HEURE - n.sec + mo, jour: TF.plus(n.cle, 1), demain: true };
  }
  // dans la dernière heure d'un service, on ne réserve plus pour lui : le bouton et le prix passent au service suivant
  const suivant = (p) => (p.nom !== "dernier" ? p : p.service === "midi" ? { service: "soir", jour: p.jour } : { service: "midi", jour: TF.plus(p.jour, 1), demain: true });
  const quand = (p) => (p.demain ? "demain midi" : p.service === "midi" ? "ce midi" : "ce soir");
  const TEXTES = {
    avant:   (p) => ({ titre: "Le buffet ouvre dans", mot: "On dresse le buffet.", phrase: `Ouverture à ${heure(S[p.service].ouvre)}.`, etat: `Ouvre à ${heure(S[p.service].ouvre)}` }),
    bientot: (p) => ({ titre: "Le buffet ouvre dans", mot: "C’est presque l’heure.", phrase: `On ouvre à ${heure(S[p.service].ouvre)}.`, etat: `Ouvre à ${heure(S[p.service].ouvre)}` }),
    ouvert:  (p) => ({ titre: "Buffet ouvert, encore", mot: "C’est servi.", phrase: `C’est servi, jusqu’à ${heure(S[p.service].ferme)}.`, etat: `Ouvert jusqu’à ${heure(S[p.service].ferme)}` }),
    dernier: (p) => ({ titre: "Le service finit dans", mot: "Dernier tour de buffet.", phrase: `Dernier tour, on ferme à ${heure(S[p.service].ferme)}.`, etat: `Ouvert jusqu’à ${heure(S[p.service].ferme)}` }),
    ferme:   ()  => ({ titre: "Le buffet rouvre dans", mot: "À demain midi.", phrase: `On rouvre demain à ${heure(S.midi.ouvre)}.`, etat: `Ouvre demain à ${heure(S.midi.ouvre)}` }),
  };

  /* ───────── Le cadran : douze points, ceux du service en laiton ; deux aiguilles à l'heure de Marseille ───────── */
  const cadran = $("[data-cadran]");
  for (let i = 0; i < 12; i++) { const b = document.createElement("b"); b.style.setProperty("--i", i); cadran.append(b); }
  function peindreCadran(p) {
    const n = maintenant(), h = n.sec / 3600;
    $(".aig--h", cadran).style.setProperty("--a", `${(h % 12) * 30}deg`);
    $(".aig--m", cadran).style.setProperty("--a", `${((n.sec % 3600) / 3600) * 360}deg`);
    const s = S[p.service], de = Math.floor(enSec(s.ouvre) / 3600), a = Math.ceil(enSec(s.ferme) / 3600);
    $$("b", cadran).forEach((b, i) => { let oui = false; for (let x = de; x < a; x++) if (x % 12 === i) oui = true; b.classList.toggle("est-service", oui); });
  }

  let derniere = "";
  function battre() {
    const p = phase(), t = TEXTES[p.nom](p);
    $("[data-h-compte]").textContent = compte(Math.max(0, p.reste));
    if (p.nom === derniere) return;
    // la phase change : toute la page le sait, et l'horloge le marque
    const premiere = !derniere; derniere = p.nom;
    racine.dataset.phase = p.nom;
    $("[data-h-titre]").textContent = t.titre;
    $("[data-h-mot]").textContent = t.mot;
    $("[data-h-mot2]").textContent = t.mot;
    $("[data-etat]").textContent = t.etat;
    const ph = $("[data-phrase]"); ph.textContent = t.phrase;
    if (!premiere && !calme) { ph.classList.remove("roule"); void ph.offsetWidth; ph.classList.add("roule"); const h = $(".horloge"); h.classList.remove("bascule"); void h.offsetWidth; h.classList.add("bascule"); }
    const c = suivant(p);
    $$("[data-cta]").forEach((x) => (x.textContent = `Réserver pour ${quand(c)}`));
    $$("[data-quand]").forEach((x) => (x.textContent = quand(c)));
    $$("[data-prix]").forEach((x) => (x.textContent = euros(TF.prix(c.jour, c.service))));
    $$("[data-prix-enfant]").forEach((x) => (x.textContent = euros(TF.reglages().enfant)));
    peindreCadran(p);
  }
  battre(); setInterval(battre, 1000); setInterval(() => peindreCadran(phase()), 30000);
  $("[data-h-midi]").textContent = `${heure(S.midi.ouvre)} – ${heure(S.midi.ferme)}`;
  $("[data-h-soir]").textContent = `${heure(S.soir.ouvre)} – ${heure(S.soir.ferme)}`;
  $("[data-adresse]").textContent = `${KV.adresse.rue}, ${KV.adresse.cp} ${KV.adresse.ville}`;
  const tel = $("[data-tel]"); tel.href = KV.telHref; tel.textContent = KV.tel;

  /* ───────── Le seuil : trois tablées se relaient, la photo suit la main ───────── */
  const seuil = $(".seuil"), photos = $$(".seuil__photos img");
  let vue = 0;
  if (!calme) setInterval(() => {
    if (scrollY > innerHeight) return;
    photos[vue].classList.remove("est-la"); vue = (vue + 1) % photos.length; photos[vue].classList.add("est-la");
  }, 6500);
  const para = $("[data-parallaxe]"), lueur = $(".lueur");
  if (!calme && matchMedia("(hover:hover)").matches) addEventListener("pointermove", (e) => {
    para.style.setProperty("--px", (e.clientX / innerWidth - 0.5).toFixed(3));
    para.style.setProperty("--py", (e.clientY / innerHeight - 0.5).toFixed(3));
    lueur.style.setProperty("--x", `${e.clientX}px`); lueur.style.setProperty("--y", `${e.clientY}px`); lueur.classList.add("est-la");
  }, { passive: true });

  /* ───────── Le tour du buffet : une photo par comptoir dans l'arche, l'assiette du comptoir à côté ───────── */
  const GRANDES = { feu: "img/kv/05-grill-main.jpg", sauces: "img/kv/16-buffet-louche.jpg", four: "img/kv/19-naan-pile.jpg", froid: "img/kv/09-comptoir-sushi.jpg", wok: "img/kv/21-buffet-crevettes.jpg", douceurs: "img/kv/15-fontaine.jpg", bar: "img/kv/23-cocktails.jpg" };
  const stands = KV.stands.filter((s) => GRANDES[s.id]), N = stands.length;
  const tour = $(".tour"), arche = $("[data-arche]"), liste = $("[data-comptoirs]"), assiette = $("[data-assiette]");
  tour.style.setProperty("--n", N);
  $("[data-n]").textContent = N; $("[data-total]").textContent = deux(N);
  stands.forEach((s, i) => {
    const img = new Image(); img.src = GRANDES[s.id]; img.alt = ""; img.loading = i < 2 ? "eager" : "lazy"; img.decoding = "async"; arche.append(img);
    const li = document.createElement("li");
    li.innerHTML = `<button type="button"><i>${deux(i + 1)}</i><b>${s.enseigne}</b><p><span>${s.phrase}<em>${s.plats.join(" · ")}</em></span></p></button>`;
    li.firstChild.addEventListener("click", () => scrollTo({ top: tour.offsetTop + (i + 0.5) * pas(), behavior: calme ? "auto" : "smooth" }));
    liste.append(li);
  });
  const images = $$("img", arche), items = $$("li", liste);
  const pas = () => (tour.offsetHeight - innerHeight) / N;
  let actif = -1;
  function peindreTour() {
    const p = borne((scrollY - tour.offsetTop) / (tour.offsetHeight - innerHeight)) * N; // 0 → N
    images.forEach((im, i) => {
      im.style.setProperty("--r", i === 0 ? 1 : borne((p - i + 0.45) / 0.45).toFixed(3)); // la photo suivante se fond dans la deuxième moitié du pas
      im.style.setProperty("--s", borne(p - i).toFixed(3));
    });
    $("[data-fil]").style.setProperty("--p", (p / N).toFixed(4));
    assiette.style.setProperty("--tour", (p * 38).toFixed(1));
    const i = Math.min(N - 1, Math.floor(p + 0.28));
    if (i === actif) return;
    actif = i;
    items.forEach((li, k) => li.classList.toggle("est-la", k === i));
    $("[data-rang]").textContent = deux(i + 1);
    $("img", assiette).src = stands[i].photo;
    if (!calme) { assiette.classList.remove("change"); void assiette.offsetWidth; assiette.classList.add("change"); }
  }

  /* ───────── Les usages : chaque carte montre le morceau de photo qui est derrière elle ───────── */
  const usages = $(".usages"), fenetres = $$("[data-fenetres] li");
  function caler() {
    const R = usages.getBoundingClientRect(), ratio = 1219 / 1015; // la photo du grill
    let w = R.width, h = w / ratio; if (h < R.height) { h = R.height; w = h * ratio; } // comme « cover »
    const ox = (R.width - w) / 2, oy = (R.height - h) * 0.42;
    fenetres.forEach((li) => {
      const r = li.getBoundingClientRect();
      li.style.setProperty("--fw", `${w}px`); li.style.setProperty("--fh", `${h}px`);
      li.style.setProperty("--fx", `${ox - (r.left - R.left)}px`); li.style.setProperty("--fy", `${oy - (r.top - R.top)}px`);
    });
  }

  /* ───────── Le mur : la même grille en couleur, visible seulement sous la lumière ───────── */
  const mur = $("[data-mur]"), grille = $("[data-grille]");
  const couleur = grille.cloneNode(true); couleur.removeAttribute("data-grille"); couleur.classList.add("mur__couleur"); couleur.setAttribute("aria-hidden", "true");
  $$("img", couleur).forEach((im) => (im.alt = "")); mur.append(couleur);
  let tenue = false; // tant que personne n'a pris la lumière, elle traverse le mur avec le défilement
  const eclairer = (x, y) => { const r = mur.getBoundingClientRect(); mur.style.setProperty("--mx", `${x - r.left}px`); mur.style.setProperty("--my", `${y - r.top}px`); };
  mur.addEventListener("pointermove", (e) => { tenue = true; eclairer(e.clientX, e.clientY); }, { passive: true });
  mur.addEventListener("pointerdown", (e) => { tenue = true; eclairer(e.clientX, e.clientY); }, { passive: true });
  function peindreMur() {
    if (tenue) return;
    const r = mur.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    const k = borne((innerHeight - r.top) / (innerHeight + r.height));
    mur.style.setProperty("--mx", `${(10 + k * 80).toFixed(1)}%`); mur.style.setProperty("--my", `${(20 + Math.sin(k * Math.PI * 2) * 12 + k * 50).toFixed(1)}%`);
  }

  /* ───────── Le défilement : une seule boucle pour toutes les scènes ───────── */
  const mot = $(".mot");
  let prevu = false;
  function peindre() {
    prevu = false;
    seuil.style.setProperty("--defile", borne(scrollY / innerHeight).toFixed(3));
    const r = mot.getBoundingClientRect();
    mot.style.setProperty("--p", borne((innerHeight - r.top) / (innerHeight + r.height)).toFixed(3));
    peindreTour(); peindreMur();
  }
  const demander = () => { if (!prevu) { prevu = true; requestAnimationFrame(peindre); } };
  addEventListener("scroll", demander, { passive: true });
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { caler(); peindre(); }, 120); });
  addEventListener("load", () => { caler(); peindre(); });
  caler(); peindre();

  /* ───────── Les scènes s'éveillent en arrivant ───────── */
  const scenes = $$("[data-scene]");
  if ("IntersectionObserver" in window && !calme) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("est-vue"); io.unobserve(e.target); } }), { threshold: 0.18 });
    scenes.forEach((s) => io.observe(s));
    requestAnimationFrame(() => seuil.classList.add("est-vue"));
  } else scenes.forEach((s) => s.classList.add("est-vue"));
})();
