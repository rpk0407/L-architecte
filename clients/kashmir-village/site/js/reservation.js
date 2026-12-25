/* Kashmir Village — réserver une table.
   Deux étapes ici (les convives, puis le jour et le service), et la fin sur le module Zenchef du restaurant :
   c’est lui qui connaît les disponibilités, propose l’heure, prend les coordonnées et confirme.
   Au-delà de 20 personnes : par téléphone. */
(() => {
  "use strict";
  const KV = window.KV, A = window.KVapp;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // L’ancienne démo gardait noms et numéros dans le navigateur des visiteurs : on les efface.
  if (location.hostname !== "localhost") try { ["kv.resas", "kv.maResa"].forEach((k) => localStorage.removeItem(k)); } catch { /* rien à effacer */ }
  const dlg = $("[data-resa]");
  const fenetre = !!dlg?.showModal; // sans <dialog>, les liens mènent droit à Zenchef, déjà réglés
  const corps = $("[data-resa-corps]"), titre = $("[data-resa-titre]"), fil = $("[data-resa-etape]");
  const suite = $("[data-resa-suite]"), retour = $("[data-resa-retour]"), ticket = $("[data-ticket]");
  const onglet = $("[data-resa-onglet]"), appel = $("[data-resa-tel]"), pied = $(".resa__boutons", dlg);
  const zone = $("[data-express]");
  const MAX = KV.reservation.maxEnLigne, MAX_GROUPE = 60;
  const TEL = KV.tel.replace(/ /g, "\u00a0");
  const ATTENTE = "Chargement du module de réservation…";
  const ZENCHEF = "https://bookings.zenchef.com";
  let r, attente, cadre, pret = false, ouvreur, deLaCarte = false, marque = null, recul = false;

  /* ───────── L’adresse Zenchef, dans la langue du navigateur ───────── */
  const LANGUES = ["fr", "en", "es", "it", "de", "pt", "nl", "ru", "cs", "ja", "zh", "el"];
  const langue = () => (navigator.languages || []).map((l) => l.slice(0, 2).toLowerCase()).find((l) => LANGUES.includes(l)) || "fr";
  const url = (pax, jour) => `${ZENCHEF}/results?rid=${encodeURIComponent(KV.reservation.zenchefRid)}&lang=${langue()}${pax ? `&pax=${pax}` : ""}${jour ? `&day=${jour}` : ""}`;
  const compter = (p) => (p.adultes ?? 2) + (p.enfants ?? 0) + (p.petits ?? 0);
  const lienDe = (p) => (compter(p) > MAX ? KV.telHref : url(p.adultes ? compter(p) : 0, p.date));
  const lirePreset = (b) => { try { return JSON.parse(b.dataset.preset || "{}"); } catch { return {}; } };
  $$("a[data-reserver]").forEach((a) => (a.href = lienDe(lirePreset(a))));

  /* ───────── Dates et services ───────── */
  const cle = (d) => d.toISOString().slice(0, 10);
  const jourUTC = (n, plus = 0) => new Date(Date.UTC(n.a, n.m - 1, n.j + plus));
  const fmt = (d, o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(d);
  const dateDe = (k) => new Date(k + "T00:00:00Z");
  const jourLong = (k) => fmt(dateDe(k), { weekday: "long", day: "numeric", month: "long" });
  const autre = (s) => (s === "midi" ? "soir" : "midi");
  const aujourdhui = () => cle(jourUTC(A.maintenant()));
  const dansUnAn = () => { const n = A.maintenant(); return cle(new Date(Date.UTC(n.a + 1, n.m - 1, n.j))); };
  const plus = (k, j) => { const d = dateDe(k); d.setUTCDate(d.getUTCDate() + j); return cle(d); };
  const ferme = (k) => (KV.fermetures || []).includes(k);
  // le jour même, un service se choisit jusqu’à 20 minutes avant sa dernière table
  function libre(service, k) {
    const n = A.maintenant(), auj = cle(jourUTC(n));
    if (ferme(k)) return false;
    return k > auj || (k === auj && n.minutes <= A.enMinutes(KV.services[service].derniereTable) - 20);
  }
  const ouvert = (k) => libre("midi", k) || libre("soir", k);
  const prochain = (k) => { for (let i = 0; i < 366 && !ouvert(k); i++) k = plus(k, 1); return k; };
  const refus = (k) => (ouvert(k) ? "" : ferme(k) ? "Le restaurant est fermé ce jour-là. Choisissez une autre date." : "Plus de réservation en ligne pour aujourd’hui. Choisissez une autre date.");
  const horsBornes = () => `Choisissez une date entre aujourd’hui et le ${fmt(dateDe(dansUnAn()), { day: "numeric", month: "long", year: "numeric" })}.`;
  const longue = (k) => `${jourLong(k)}${k.slice(0, 4) === aujourdhui().slice(0, 4) ? "" : ` ${k.slice(0, 4)}`}`;
  const autreDate = (hors, k) => `<span>${hors ? `Autre date&nbsp;: <b>${longue(k)}</b>` : "Autre date"}</span>`;
  // les services à part (KV.datesSpeciales) : aucun prix affiché, on renvoie au téléphone
  const special = (k, service) => (KV.datesSpeciales || []).find((d) => d.date === k && d.service === service);
  const motSpecial = (sp) => `<b>${sp.titre}.</b> ${sp.texte} <a class="tel" href="${KV.telHref}">${KV.tel.replace(/ /g, "&nbsp;")}</a>`;

  /* ───────── Un double appui ne saute pas d’étape : le second, au même endroit, est ignoré ───────── */
  const marquer = (ev) => { if (ev.detail) marque = { t: ev.timeStamp, x: ev.clientX, y: ev.clientY }; };
  addEventListener("click", (ev) => {
    if (marque && ev.detail && ev.timeStamp - marque.t < 500 && Math.hypot(ev.clientX - marque.x, ev.clientY - marque.y) < 40) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);
  addEventListener("keydown", (ev) => { if (ev.repeat && ev.key === "Enter" && dlg?.open) ev.preventDefault(); }, true);

  /* ───────── Ouvrir, fermer ───────── */
  const aNous = () => !!history.state?.kvResa;
  if (aNous()) history.replaceState(null, ""); // page rechargée fenêtre ouverte
  let preparee = false; // la connexion vers Zenchef se prépare à la première ouverture, avant la dernière étape
  const preparer = () => {
    if (preparee) return; preparee = true;
    document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href: ZENCHEF }));
  };
  function ouvrir(preset) {
    const auj = aujourdhui();
    let k = preset.date && preset.date >= auj ? preset.date : auj, service = preset.service || A.service();
    if (!ouvert(k)) { k = prochain(k); service = preset.service || "midi"; }
    if (!libre(service, k)) service = autre(service);
    // venu de la carte : tout est réglé, on va droit au module. Si l’heure a tourné entre-temps, on repasse par le jour.
    const etape = preset.etape !== 2 ? 0 : k === preset.date && service === preset.service ? 2 : 1;
    r = { etape, adultes: preset.adultes ?? 2, enfants: preset.enfants ?? 0, petits: preset.petits ?? 0, date: k, service, anniversaire: !!preset.anniversaire, avis: "" };
    dlg.showModal(); preparer(); peindre();
    if (!aNous()) history.pushState({ kvResa: true }, "");
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-reserver]"); if (!b || !fenetre) return;
    // ctrl, cmd, majuscule, molette : le lien fait ce que le navigateur sait faire
    if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    try { ouvreur = b; deLaCarte = !!zone?.contains(b); ouvrir(lirePreset(b)); } catch (e) { console.warn(e); return; } // en cas de panne, le lien mène à Zenchef
    ev.preventDefault(); marquer(ev);
  });
  if (fenetre) {
    $("[data-resa-fermer]").addEventListener("click", () => dlg.close());
    // à la dernière étape, un clic à côté ne ferme pas : le visiteur est peut-être en train d’écrire
    dlg.addEventListener("click", (e) => { if (e.target === dlg && r.etape !== 2) dlg.close(); });
    dlg.addEventListener("close", () => {
      clearTimeout(attente); cadre?.remove(); cadre = null;
      if (aNous() && !recul) { recul = true; history.back(); }
      // le bouton d’origine a pu être repeint, ou se trouver dans l’île refermée
      let cible = ouvreur;
      if (deLaCarte && !cible?.isConnected) cible = $("[data-x-aller]", zone);
      else if (cible?.closest("[inert]")) cible = $("[data-ile-bouton]");
      cible?.focus({ preventScroll: true });
    });
    // le bouton « retour » du téléphone referme la fenêtre, sans quitter la page
    addEventListener("popstate", () => {
      if (recul) { recul = false; if (dlg.open && !aNous()) history.pushState({ kvResa: true }, ""); return; }
      if (dlg.open) dlg.close();
    });
  }

  /* ───────── Le ticket : ce que ça coûtera ───────── */
  const total = () => r.adultes + r.enfants + r.petits;
  const groupe = () => total() > MAX;
  const personnes = () => `${total()} ${total() > 1 ? "personnes" : "personne"}`;
  const prixAdulte = () => A.prix(r.date, r.service);
  const montant = () => r.adultes * prixAdulte() + r.enfants * A.tarifs().enfant;
  const serrer = () => { const c = $(".resa__cadre", dlg); if (c) dlg.classList.toggle("resa--serre", $(".resa__pied", dlg).offsetHeight > c.clientHeight * 0.42); };
  addEventListener("resize", () => { if (dlg?.open) serrer(); });

  function peindreTicket() {
    if (r.etape === 2 || (r.etape === 1 && (r.horsBornes || refus(r.date)))) { ticket.innerHTML = ""; return; }
    const sp = special(r.date, r.service), pa = prixAdulte(), lignes = [];
    const quand = `${fmt(dateDe(r.date), { weekday: "short", day: "numeric", month: "short" })} · ${KV.services[r.service].nom.toLowerCase()}`;
    lignes.push(`<p class="ticket__resume">${personnes()} · ${quand}</p>`);
    if (sp) { ticket.innerHTML = `${lignes[0]}<p class="ticket__special">${motSpecial(sp)}</p>`; return; }
    lignes.push(`<p class="ticket__ligne ticket__detail"><span>${r.adultes} ${r.adultes > 1 ? "adultes" : "adulte"} × ${A.euros(pa)}</span><i></i><b>${A.euros(r.adultes * pa)}</b></p>`);
    if (r.enfants) lignes.push(`<p class="ticket__ligne ticket__detail"><span>${r.enfants} ${r.enfants > 1 ? "enfants" : "enfant"} × ${A.euros(A.tarifs().enfant)}</span><i></i><b>${A.euros(r.enfants * A.tarifs().enfant)}</b></p>`);
    if (r.petits) lignes.push(`<p class="ticket__ligne ticket__detail"><span>${r.petits} moins de 3 ans</span><i></i><b>offert</b></p>`);
    lignes.push(`<p class="ticket__ligne ticket__total"><span>À régler sur place <small>hors boissons</small></span><i></i><b>${A.euros(montant())}</b></p>`);
    ticket.innerHTML = lignes.join("");
  }

  /* ───────── Étape 1 : combien serez-vous ? ───────── */
  function etapeConvives() {
    const n = total();
    const places = [...Array(r.adultes).fill(""), ...Array(r.enfants).fill("chaise--enfant"), ...Array(r.petits).fill("chaise--petit")].slice(0, 26);
    const haut = places.filter((_, i) => i % 2 === 0), bas = places.filter((_, i) => i % 2 === 1);
    const chaise = (c) => `<span class="chaise ${c}"></span>`;
    const sp = special(r.date, r.service), tarif = (texte) => (sp ? "Tarif spécial" : texte);
    const ligne = (cle_, nom, sous, min) => `
      <div><p><b>${nom}</b><small>${sous}</small></p>
        <p class="pas"><button type="button" data-pas="${cle_}" data-d="-1" aria-label="Un de moins : ${nom}" ${r[cle_] <= min ? "disabled" : ""}>−</button>
        <output aria-label="${nom}">${r[cle_]}</output>
        <button type="button" data-pas="${cle_}" data-d="1" aria-label="Un de plus : ${nom}" ${n >= MAX_GROUPE ? "disabled" : ""}>+</button></p></div>`;
    corps.innerHTML = `
      <div class="tablee" aria-hidden="true">
        <div class="tablee__rang">${haut.map(chaise).join("")}</div>
        <div class="tablee__plateau" style="width:${Math.max(70, haut.length * 32 + 12)}px"></div>
        <div class="tablee__rang tablee__rang--bas">${bas.map(chaise).join("")}</div>
        <p class="tablee__mot">${groupe() ? `Groupe de ${n} personnes` : `Table pour ${n} ${n > 1 ? "personnes" : "personne"}`}</p>
      </div>
      <div class="compteurs">
        ${ligne("adultes", "Adultes", tarif(`${A.euros(prixAdulte())} par personne`), 1)}
        ${ligne("enfants", "Enfants", tarif(`${A.euros(A.tarifs().enfant)} par enfant`), 0)}
        ${ligne("petits", "Moins de 3 ans", tarif("Offert"), 0)}
      </div>
      ${groupe() ? `<p class="alerte" role="status"><b>Plus de ${MAX} personnes&nbsp;: réservation de groupe.</b> Elle se fait par téléphone, au <a href="${KV.telHref}">${KV.tel.replace(/ /g, "&nbsp;")}</a>.</p>` : ""}`;
    $$("[data-pas]", corps).forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.pas, garde = `[data-pas="${k}"][data-d="${b.dataset.d}"]`;
      r[k] = Math.max(k === "adultes" ? 1 : 0, r[k] + +b.dataset.d);
      if (total() > MAX_GROUPE) r[k]--;
      peindre({ garderFocus: `${garde}:not([disabled]), [data-pas="${k}"]:not([disabled])`, sansAnim: true });
    }));
  }

  /* ───────── Étape 2 : quel jour, midi ou soir ? L’heure se choisit ensuite, sur le module. ───────── */
  function etapeJour() {
    if (!libre(r.service, r.date)) corriger(); // l’heure a pu tourner pendant l’étape suivante
    const n = A.maintenant(), jours = [];
    for (let i = 0; i < 21; i++) {
      const d = jourUTC(n, i), k = cle(d);
      if (!ouvert(k)) continue;
      const we = A.typeJour(k, "midi") === "weekend";
      jours.push(`<button type="button" class="jour ${we ? "jour--we" : ""}" data-le-jour="${k}" aria-label="${jourLong(k)}">
        <span>${i === 0 ? "auj." : fmt(d, { weekday: "short" })}</span><b>${d.getUTCDate()}</b><span>${fmt(d, { month: "short" })}</span></button>`);
    }
    corps.innerHTML = `
      ${r.avis ? `<p class="alerte resa__avis" role="alert">${r.avis}</p>` : ""}
      <h3>Le jour</h3><div class="jours">${jours.join("")}</div>
      <label class="autre-date"><span></span><input type="date" data-date min="${aujourdhui()}" max="${dansUnAn()}"></label>
      <h3>Le service</h3><div class="choix-service"></div>
      <p class="alerte" data-refus role="alert" hidden></p>`;
    const champ = $("[data-date]", corps);
    champ.value = r.date;
    champ.addEventListener("change", () => {
      const k = champ.value;
      r.horsBornes = !!k && (k < champ.min || k > champ.max);
      if (k && !r.horsBornes) { r.date = k; if (!libre(r.service, k)) r.service = autre(r.service); }
      majJour(); // le champ reste en place : on peut continuer à le remplir
    });
    r.horsBornes = false; majJour();
    $(`[data-le-jour="${r.date}"]`, corps)?.scrollIntoView({ inline: "center", block: "nearest" });
  }
  function majJour() {
    const chips = $$("[data-le-jour]", corps);
    chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.leJour === r.date && !r.horsBornes)));
    const hors = !chips.some((b) => b.dataset.leJour === r.date), boite = $(".autre-date", corps);
    boite.classList.toggle("est-choisie", hors);
    $("span", boite).outerHTML = autreDate(hors, r.date);
    $(".choix-service", corps).innerHTML = ["midi", "soir"].map((s) => {
      const sv = KV.services[s], ok = libre(s, r.date);
      const tarif = !ok ? (ferme(r.date) ? "Fermé" : "Plus en ligne aujourd’hui") : special(r.date, s) ? "Tarif spécial" : `${A.euros(A.prix(r.date, s))} par adulte`;
      return `<button type="button" class="service" data-service="${s}" aria-pressed="${ok && s === r.service}" ${ok ? "" : "disabled"}>
        <b>${sv.nom}</b><span>${A.heure(sv.ouvre)} – ${A.heure(sv.ferme)}</span><em>${tarif}</em></button>`;
    }).join("");
    const non = r.horsBornes ? horsBornes() : refus(r.date), mot = $("[data-refus]", corps);
    mot.textContent = non; mot.hidden = !non;
    suite.disabled = !!non;
    peindreTicket(); serrer();
  }
  corps.addEventListener("click", (ev) => {
    const j = ev.target.closest("[data-le-jour]"), s = ev.target.closest("[data-service]");
    if (j) {
      r.date = j.dataset.leJour; r.horsBornes = false;
      if (!libre(r.service, r.date)) r.service = autre(r.service);
      $("[data-date]", corps).value = r.date; majJour();
    } else if (s) {
      r.service = s.dataset.service; majJour();
      $(`[data-service="${r.service}"]`, corps)?.focus({ preventScroll: true });
    }
  });

  /* ───────── Étape 3 : le module Zenchef, déjà réglé (personnes, jour). Au-delà de la limite en ligne, on appelle. ───────── */
  function etapeModule() {
    const s = KV.services[r.service], sp = special(r.date, r.service);
    const notice = sp ? `<p class="resa__note resa__special">${motSpecial(sp)}</p>` : "";
    if (groupe()) {
      corps.innerHTML = `<p class="alerte" role="status"><b>${personnes()}, ${longue(r.date)}, le ${r.service}.</b> Au-delà de ${MAX} convives, on organise la table ensemble${r.anniversaire ? ", avec le gâteau et le décor" : ""}.</p>${notice}
        <p class="suite"><a class="btn btn--plein btn--grand" href="${KV.telHref}">Appeler le ${KV.tel}</a></p>`;
      return;
    }
    const href = url(total(), r.date).replaceAll("&", "&amp;");
    corps.innerHTML = `
      <p class="resa__note">${personnes()}, ${longue(r.date)}. Choisissez une heure du ${r.service} <span class="insecable">(${A.heure(s.premiereTable)} – ${A.heure(s.derniereTable)})</span>, puis laissez vos coordonnées.${r.anniversaire ? " Indiquez «&nbsp;anniversaire&nbsp;» dans la note." : ""}</p>${notice}
      <div class="resa__module">
        <iframe class="resa__zenchef"${navigator.onLine ? ` src="${href}"` : ""} title="Réservation Kashmir Village, avec Zenchef" allow="payment"></iframe>
        <p class="resa__attente" role="status">${ATTENTE}</p>
      </div>`;
    attendre($(".resa__zenchef", corps));
  }
  // Le module n’est prêt que lorsqu’il le dit lui-même : un cadre bloqué ou refusé se « charge » aussi.
  function attendre(c) {
    cadre = c; pret = false;
    if (!navigator.onLine) { cadre.style.visibility = "hidden"; return lent(); } // pas la page d’erreur du navigateur
    attente = setTimeout(lent, 8000);
  }
  function lent() {
    const mot = $(".resa__attente", corps); if (!mot) return;
    mot.innerHTML = `Le module met du temps à répondre. Ouvrez-le dans <a href="${onglet.href.replaceAll("&", "&amp;")}" target="_blank" rel="noopener">un nouvel onglet</a> ou appelez le <a href="${KV.telHref}">${TEL}</a>.`;
    mot.hidden = false;
  }
  addEventListener("message", (ev) => {
    if (ev.origin !== ZENCHEF || !cadre || ev.source !== cadre.contentWindow) return;
    pret = true; clearTimeout(attente); cadre.style.visibility = "";
    const mot = $(".resa__attente", corps); if (mot) mot.hidden = true;
  });
  addEventListener("online", () => { if (dlg?.open && r.etape === 2 && !pret && !groupe()) peindre(); });

  /* ───────── L'enchaînement ───────── */
  const ETAPES = [
    { nom: "Convives", titre: "Combien serez-vous\u00a0?", suite: "Choisir la date", rendu: etapeConvives },
    { nom: "Jour et service", titre: "Quel jour\u00a0?", suite: "Continuer", rendu: etapeJour },
    { nom: "Heure et coor\u00addonnées", titre: "Dernière étape", rendu: etapeModule },
  ];
  function peindreFil() {
    fil.innerHTML = ETAPES.map((e, i) => {
      const etat = i < r.etape ? "fait" : i === r.etape ? "ici" : "apres";
      return `<li class="fil__pas fil__pas--${etat}"${i === r.etape ? ' aria-current="step"' : ""}>${i < r.etape
        ? `<button type="button" data-aller="${i}"><i>${i + 1}</i>${e.nom}</button>` : `<span><i>${i + 1}</i>${e.nom}</span>`}</li>`;
    }).join("");
  }
  fil.addEventListener("click", (ev) => { const b = ev.target.closest("[data-aller]"); if (b) { r.etape = +b.dataset.aller; peindre(); } });
  function peindre({ garderFocus, sansAnim } = {}) {
    const e = ETAPES[r.etape], fin = r.etape === 2, haut = corps.scrollTop, enLigne = fin && !groupe();
    clearTimeout(attente); cadre = null;
    // sous le module, pas de grand bouton : on le prendrait pour celui qui valide (la croix ferme)
    suite.hidden = fin; suite.disabled = false;
    retour.hidden = r.etape === 0; retour.textContent = fin ? "Modifier" : "Retour";
    // les trois sorties, toujours sous les yeux : modifier, l’onglet, le téléphone
    pied.classList.toggle("resa__boutons--module", fin);
    onglet.hidden = appel.hidden = !enLigne;
    if (enLigne) onglet.href = url(total(), r.date);
    peindreFil();
    titre.textContent = fin && groupe() ? "Votre groupe" : e.titre;
    if (!fin) suite.firstChild.textContent = e.suite + " ";
    e.rendu(); peindreTicket(); serrer();
    if (r.etape === 1) r.avis = "";
    if (sansAnim) { $$(":scope > *", corps).forEach((el) => (el.style.animation = "none")); corps.scrollTop = haut; }
    else corps.scrollTop = 0;
    if (garderFocus) corps.querySelector(garderFocus)?.focus({ preventScroll: true });
    else titre.focus?.();
  }
  if (fenetre) {
    titre.tabIndex = -1;
    suite.addEventListener("click", (ev) => {
      if (r.etape === 2) return;
      marquer(ev);
      // l’heure a pu tourner pendant que la fenêtre était ouverte
      if (r.etape === 1 && !libre(r.service, r.date)) { corriger(); return peindre(); }
      r.etape++; peindre();
    });
    retour.addEventListener("click", (ev) => { marquer(ev); r.etape--; peindre(); });
    onglet.addEventListener("click", (ev) => { if (r.date < aujourdhui()) { ev.preventDefault(); verifier(true); } });
    $("[data-resa-form]").addEventListener("submit", (e) => { e.preventDefault(); suite.click(); });
  }

  /* ───────── Le temps passe : fenêtre ou onglet laissés ouverts, téléphone endormi ───────── */
  function corriger() {
    const auj = aujourdhui();
    if (r.date < auj || !ouvert(r.date)) r.date = prochain(r.date < auj ? auj : plus(r.date, 1));
    if (!libre(r.service, r.date)) r.service = autre(r.service);
  }
  const ouverts = () => { const k = aujourdhui(); return `${k} ${libre("midi", k)} ${libre("soir", k)}`; };
  let vus = ouverts();
  function verifier(force) {
    const v = ouverts(), change = v !== vus; vus = v;
    if (change) peindreX();
    if (!dlg?.open || !(change || force === true)) return;
    // le visiteur remplit peut-être déjà le module : pour aujourd’hui, c’est Zenchef qui dit si l’heure passe encore
    if (r.etape === 2 && r.date >= aujourdhui()) return;
    const bon = libre(r.service, r.date);
    if (!bon) {
      corriger();
      if (r.etape === 2) { r.etape = 1; r.avis = "Ce service ne se réserve plus en ligne. Voici le prochain\u00a0: vérifiez, puis continuez."; }
    }
    if (!bon || r.etape === 1) peindre();
  }
  setInterval(verifier, 30_000);
  addEventListener("visibilitychange", () => { if (!document.hidden) verifier(); });
  addEventListener("pageshow", verifier);

  /* ───────── Sur la carte : la table se règle sans ouvrir de fenêtre ───────── */
  let x = null, dernierTotal = null;
  function peindreX(garde) {
    if (!zone) return;
    const n = A.maintenant(), auj = aujourdhui(), debut = prochain(auj);
    if (!x) {
      // plus rien aujourd’hui : comme la fenêtre, la carte propose alors le midi
      x = { adultes: 2, enfants: 0, petits: 0, date: debut, service: debut > auj ? "midi" : A.service(), parDate: false, horsBornes: false };
      // les cases restent en place : le champ « Autre date » n’est jamais repeint sous les doigts
      zone.innerHTML = `
        <div class="x__bloc"><h3>Vous serez</h3><div class="x__comptes"></div></div>
        <div class="x__bloc"><h3>Le jour</h3><div class="x__jours"></div><label class="autre-date autre-date--carte"><span></span><input type="date" data-x-date></label></div>
        <div class="x__bloc"><h3>Le service</h3><div class="x__service" role="group" aria-label="Le service"></div></div>
        <div class="x__addition" aria-live="polite"></div>
        <a class="btn btn--clair btn--grand" data-x-aller></a>
        <p class="x__note">Au-delà de ${MAX} convives, appelez le <a class="tel" href="${KV.telHref}">${KV.tel}</a>.</p>`;
      $("[data-x-date]", zone).addEventListener("change", (ev) => {
        const champ = ev.target, k = champ.value;
        x.horsBornes = !!k && (k < champ.min || k > champ.max);
        if (k && !x.horsBornes) { x.date = k; x.parDate = true; }
        peindreX();
      });
    }
    // un jour passé, ou un jour proposé qui ne se réserve plus : on avance
    if (x.date < auj || (x.date < debut && !x.parDate)) { x.date = debut; x.parDate = false; }
    if (!libre(x.service, x.date) && libre(autre(x.service), x.date)) x.service = autre(x.service);
    const sp = special(x.date, x.service), pa = A.prix(x.date, x.service), pe = A.tarifs().enfant;
    const nb = x.adultes + x.enfants + x.petits, grand = nb > MAX, non = x.horsBornes ? horsBornes() : refus(x.date);
    const compte = (k, nom, sous, min) => `
      <div class="compte"><span>${nom}<small>${sp ? "Tarif spécial" : sous}</small></span>
        <span class="compte__pas"><button type="button" data-x-pas="${k}" data-d="-1" aria-label="Un de moins : ${nom}" ${x[k] <= min ? "disabled" : ""}>−</button>
        <output aria-label="${nom}">${x[k]}</output>
        <button type="button" data-x-pas="${k}" data-d="1" aria-label="Un de plus : ${nom}" ${nb >= MAX_GROUPE ? "disabled" : ""}>+</button></span></div>`;
    $(".x__comptes", zone).innerHTML = compte("adultes", "Adultes", `${A.euros(pa)} par personne`, 1) + compte("enfants", "Enfants", `${A.euros(pe)} par enfant`, 0) + compte("petits", "Moins de 3 ans", "offert", 0);
    const chips = [];
    for (let i = 0; chips.length < 14 && i < 40; i++) { const k = plus(debut, i); if (ouvert(k)) chips.push(k); }
    const rail = $(".x__jours", zone), defile = rail.scrollLeft;
    rail.innerHTML = chips.map((k) => {
      const d = dateDe(k), aPart = special(k, x.service), fort = !aPart && A.typeJour(k, x.service) === "weekend";
      const tarif = aPart ? "spécial" : A.euros(A.prix(k, x.service));
      return `<button type="button" class="xj${fort ? " fort" : ""}" data-x-jour="${k}" aria-pressed="${k === x.date && !x.horsBornes}" aria-label="${jourLong(k)}, ${aPart ? "tarif spécial" : `${tarif} par adulte`}">
        <span>${k === auj ? "auj." : fmt(d, { weekday: "short" })}</span><b>${d.getUTCDate()}</b><em>${tarif}</em></button>`;
    }).join("");
    rail.scrollLeft = defile;
    const hors = !chips.includes(x.date), champ = $("[data-x-date]", zone), boite = champ.parentElement;
    champ.min = auj; champ.max = dansUnAn();
    if (document.activeElement !== champ) champ.value = x.date;
    boite.classList.toggle("est-choisie", hors);
    $("span", boite).outerHTML = autreDate(hors, x.date);
    $(".x__service", zone).innerHTML = ["midi", "soir"].map((s) => `<button type="button" class="xs" data-x-service="${s}" aria-pressed="${libre(s, x.date) && s === x.service}" ${libre(s, x.date) ? "" : "disabled"}><b>${KV.services[s].nom}</b><span>${A.heure(KV.services[s].ouvre)} – ${A.heure(KV.services[s].ferme)}</span></button>`).join("");
    const ligne = (qui, combien) => `<p class="add"><span>${qui}</span><b>${combien}</b></p>`;
    const addition = non ? `<p class="x__special" role="alert">${non}</p>` : sp ? `<p class="x__special">${motSpecial(sp)}</p>` :
      ligne(`${x.adultes} ${x.adultes > 1 ? "adultes" : "adulte"} × ${A.euros(pa)}`, A.euros(x.adultes * pa)) +
      (x.enfants ? ligne(`${x.enfants} ${x.enfants > 1 ? "enfants" : "enfant"} × ${A.euros(pe)}`, A.euros(x.enfants * pe)) : "") +
      (x.petits ? ligne(`${x.petits} moins de 3 ans`, "offert") : "") +
      `<p class="add add--total"><span>À régler sur place<small>1 naan par personne compris, hors boissons</small></span><b>${A.euros(x.adultes * pa + x.enfants * pe)}</b></p>`;
    $(".x__addition", zone).innerHTML = `<p class="add__quand">${longue(x.date)}, le ${x.service}${grand ? ` · ${nb} personnes` : ""}</p>${addition}`;
    const lien = $("[data-x-aller]", zone);
    const preset = { adultes: x.adultes, enfants: x.enfants, petits: x.petits, date: x.date, service: x.service, etape: 2 };
    lien.dataset.preset = JSON.stringify(preset);
    lien.innerHTML = `${grand ? "Appeler pour mon groupe" : "Réserver cette table"} <span aria-hidden="true">→</span>`;
    lien.toggleAttribute("data-reserver", !non); lien.toggleAttribute("aria-disabled", !!non);
    if (non) lien.removeAttribute("href"); else lien.href = lienDe(preset);
    const cumul = $(".add--total b", zone), montant = cumul?.textContent; // l'addition roule jusqu'au nouveau montant
    if (cumul && A.rouler) A.rouler(cumul, dernierTotal, montant);
    dernierTotal = montant ?? null;
    if (garde) $(garde, zone)?.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent("kv:express", { detail: { date: x.date, service: x.service, type: sp || non ? null : A.typeJour(x.date, x.service) } }));
  }
  zone?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-x-pas], [data-x-jour], [data-x-service]"); if (!b) return;
    if (b.dataset.xPas) {
      const k = b.dataset.xPas;
      x[k] = Math.max(k === "adultes" ? 1 : 0, x[k] + +b.dataset.d);
      if (x.adultes + x.enfants + x.petits > MAX_GROUPE) x[k]--;
      peindreX(`[data-x-pas="${k}"][data-d="${b.dataset.d}"]:not([disabled]), [data-x-pas="${k}"]:not([disabled])`);
      return $(`[data-x-pas="${k}"]`, zone)?.closest(".compte")?.querySelector("output")?.classList.add("pop");
    }
    if (b.dataset.xJour) { x.date = b.dataset.xJour; x.parDate = x.horsBornes = false; peindreX(`[data-x-jour="${x.date}"]`); return $(`[data-x-jour="${x.date}"]`, zone)?.classList.add("pop"); }
    x.service = b.dataset.xService; peindreX(`[data-x-service="${x.service}"]`);
  });
  // Une ligne de la carte des tarifs règle la table sur le prochain jour à ce tarif
  function regler({ type, service }) {
    if (!x) return;
    const n = A.maintenant();
    for (let i = 0; i < 21; i++) {
      const k = cle(jourUTC(n, i));
      if (A.typeJour(k, service) === type && libre(service, k) && !special(k, service)) { x.date = k; x.service = service; x.parDate = x.horsBornes = false; break; }
    }
    peindreX();
    const rail = $(".x__jours", zone), choisi = $(`[data-x-jour="${x.date}"]`, zone);
    if (choisi) rail.scrollTo({ left: Math.max(0, choisi.offsetLeft - rail.offsetLeft - 60), behavior: A.calme ? "auto" : "smooth" });
  }
  window.KVresa = { regler, url };
  peindreX();
})();
