/* Kashmir Village — réserver une table en trois gestes, l'addition sous les yeux. */
(() => {
  "use strict";
  const KV = window.KV, A = window.KVapp;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const dlg = $("[data-resa]");
  if (!dlg || !dlg.showModal) { // navigateur sans <dialog> : le téléphone reste là
    $$("[data-reserver]").forEach((b) => b.addEventListener("click", () => (location.href = KV.telHref)));
    return;
  }
  const corps = $("[data-resa-corps]"), titre = $("[data-resa-titre]"), etapeEl = $("[data-resa-etape]");
  const suite = $("[data-resa-suite]"), retour = $("[data-resa-retour]"), ticket = $("[data-ticket]");
  const MAX = KV.reservation.maxEnLigne;
  const ENVIES = ["Anniversaire", "Chaise haute", "Poussette", "Accès fauteuil roulant"];
  let r;

  /* ───────── Dates ───────── */
  const cle = (d) => d.toISOString().slice(0, 10);
  const jourUTC = (n, plus = 0) => new Date(Date.UTC(n.a, n.m - 1, n.j + plus));
  const fmt = (d, o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(d);
  const dateDe = (k) => new Date(k + "T00:00:00Z");

  function creneaux(service, k) {
    const s = KV.services[service], n = A.maintenant(), auj = cle(jourUTC(n)) === k, liste = [];
    const S = window.KVtarifs, B = S.blocages(), ferme = !!B[`${k}|${service}`]; // ce que l'équipe a fermé
    for (let m = A.enMinutes(s.premiereTable); m <= A.enMinutes(s.derniereTable); m += 15) {
      const hh = String(Math.floor(m / 60)).padStart(2, "0"), mm = String(m % 60).padStart(2, "0");
      const h = `${hh}:${mm}`, plein = S.couverts(k, service, h) >= KV.reservation.parCreneau;
      liste.push({ h, libre: (!auj || m >= n.minutes + 20) && !ferme && !B[`${k}|${service}|${h}`] && !plein });
    }
    return liste;
  }
  const serviceLibre = (service, k) => creneaux(service, k).some((c) => c.libre);

  /* ───────── Ouvrir, fermer ───────── */
  function ouvrir(preset = {}) {
    const n = A.maintenant();
    let k = cle(jourUTC(n)), service = preset.service || A.service();
    if (!serviceLibre(service, k)) service = service === "midi" ? "soir" : "midi";
    if (!serviceLibre(service, k)) { k = cle(jourUTC(n, 1)); service = preset.service || "midi"; }
    if (preset.type) { // venu d'une case de la grille : le prochain jour de ce type où ce service est encore possible
      service = preset.service || service;
      for (let i = 0; i < 14; i++) {
        const d = jourUTC(n, i);
        if (A.typeJour(cle(d), service) === preset.type && serviceLibre(service, cle(d))) { k = cle(d); break; }
      }
    }
    if (preset.date) { k = preset.date; service = preset.service || service; if (!serviceLibre(service, k)) service = service === "midi" ? "soir" : "midi"; }
    r = { etape: 0, adultes: preset.adultes ?? 2, enfants: preset.enfants ?? 0, petits: 0, date: k, service, heure: null,
          nom: "", tel: "", email: "", mot: "", envies: new Set(preset.anniversaire ? ["Anniversaire"] : []) };
    dlg.showModal(); peindre();
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-reserver]"); if (!b) return;
    let preset = {}; try { preset = JSON.parse(b.dataset.preset || "{}"); } catch {}
    ouvrir(preset);
  });
  $("[data-resa-fermer]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  /* ───────── Le ticket : ce que ça coûtera, avant de s'asseoir ───────── */
  const total = () => r.adultes + r.enfants + r.petits;
  const prixAdulte = () => A.prix(r.date, r.service);
  function peindreTicket() {
    if (r.etape === 3) { ticket.innerHTML = ""; return; }
    const pa = prixAdulte(), lignes = [];
    const quand = `${fmt(dateDe(r.date), { weekday: "short", day: "numeric", month: "short" })} · ${KV.services[r.service].nom.toLowerCase()}${r.heure ? " · " + A.heure(r.heure) : ""}`;
    lignes.push(`<p class="ticket__resume">${r.etape === 0 ? "Sur la base de " : ""}${quand}</p>`);
    lignes.push(`<p class="ticket__ligne"><span>${r.adultes} ${r.adultes > 1 ? "adultes" : "adulte"} × ${A.euros(pa)}</span><i></i><b>${A.euros(r.adultes * pa)}</b></p>`);
    if (r.enfants) lignes.push(`<p class="ticket__ligne"><span>${r.enfants} ${r.enfants > 1 ? "enfants" : "enfant"} × ${A.euros(A.tarifs().enfant)}</span><i></i><b>${A.euros(r.enfants * A.tarifs().enfant)}</b></p>`);
    if (r.petits) lignes.push(`<p class="ticket__ligne"><span>${r.petits} ${r.petits > 1 ? "tout-petits" : "tout-petit"}</span><i></i><b>offert</b></p>`);
    lignes.push(`<p class="ticket__ligne ticket__total"><span>Sur place, 1 naan par personne compris, hors boissons</span><i></i><b>${A.euros(r.adultes * pa + r.enfants * A.tarifs().enfant)}</b></p>`);
    ticket.innerHTML = lignes.join("");
  }

  /* ───────── Étape 1 : combien serez-vous ? ───────── */
  function motDeTable(n) {
    if (n > MAX) return "Au-delà de vingt, on s’en occupe de vive voix.";
    if (n === 1) return "Une table pour vous. Le buffet aussi.";
    if (n === 2) return "En tête-à-tête.";
    if (n <= 4) return "Une table comme à la maison.";
    if (n <= 8) return "Ça commence à faire une belle tablée.";
    if (n <= 14) return "On rapproche les tables.";
    return "La grande table de marbre est pour vous.";
  }
  function etapeConvives() {
    const places = [...Array(r.adultes).fill(""), ...Array(r.enfants).fill("chaise--enfant"), ...Array(r.petits).fill("chaise--petit")].slice(0, 26);
    const haut = places.filter((_, i) => i % 2 === 0), bas = places.filter((_, i) => i % 2 === 1);
    const chaise = (c) => `<span class="chaise ${c}"></span>`;
    const ligne = (cle_, nom, sous, min) => `
      <div><p><b>${nom}</b><small>${sous}</small></p>
        <p class="pas"><button type="button" data-pas="${cle_}" data-d="-1" aria-label="Un de moins : ${nom}" ${r[cle_] <= min ? "disabled" : ""}>−</button>
        <output aria-label="${nom}">${r[cle_]}</output>
        <button type="button" data-pas="${cle_}" data-d="1" aria-label="Un de plus : ${nom}">+</button></p></div>`;
    corps.innerHTML = `
      <div class="tablee" aria-hidden="true">
        <div class="tablee__rang">${haut.map(chaise).join("")}</div>
        <div class="tablee__plateau" style="width:${Math.max(70, haut.length * 32 + 12)}px"></div>
        <div class="tablee__rang tablee__rang--bas">${bas.map(chaise).join("")}</div>
        <p class="tablee__mot">${motDeTable(total())}</p>
      </div>
      <div class="compteurs">
        ${ligne("adultes", "Adultes", "", 1)}
        ${ligne("enfants", "Enfants", `Tarif enfant, ${A.euros(A.tarifs().enfant)}`, 0)}
        ${ligne("petits", "Moins de 3 ans", "Offert", 0)}
      </div>
      ${total() > MAX ? `<p class="alerte" role="alert">En ligne, nous prenons les tables jusqu’à ${MAX} personnes. Pour une tablée plus grande, appelez-nous : <a href="${KV.telHref}">${KV.tel}</a>.</p>` : ""}`;
    $$("[data-pas]", corps).forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.pas, garde = `[data-pas="${k}"][data-d="${b.dataset.d}"]`;
      r[k] = Math.max(k === "adultes" ? 1 : 0, Math.min(40, r[k] + +b.dataset.d));
      peindre({ garderFocus: garde, sansAnim: true });
    }));
    suite.disabled = total() > MAX;
  }

  /* ───────── Étape 2 : quel jour, quel service, quelle heure ? ───────── */
  function etapeJour() {
    const n = A.maintenant(), jours = [];
    for (let i = 0; i < 21; i++) {
      const d = jourUTC(n, i), k = cle(d);
      if (i === 0 && !serviceLibre("midi", k) && !serviceLibre("soir", k)) continue;
      const we = A.typeJour(k, "midi") === "weekend";
      jours.push(`<button type="button" class="jour ${we ? "jour--we" : ""}" data-jour="${k}" aria-pressed="${k === r.date}" aria-label="${fmt(d, { weekday: "long", day: "numeric", month: "long" })}">
        <span>${i === 0 ? "auj." : fmt(d, { weekday: "short" })}</span><b>${d.getUTCDate()}</b><span>${fmt(d, { month: "short" })}</span></button>`);
    }
    const jour = r.date;
    const carte = (s) => {
      const sv = KV.services[s], libre = serviceLibre(s, r.date);
      return `<button type="button" class="service" data-service="${s}" aria-pressed="${s === r.service}" ${libre ? "" : "disabled"}>
        <b>${sv.nom}</b><span>${A.heure(sv.ouvre)} – ${A.heure(sv.ferme)}</span><em>${A.euros(A.prix(jour, s))} par adulte</em></button>`;
    };
    corps.innerHTML = `
      <h3>Le jour</h3><div class="jours">${jours.join("")}</div>
      <h3>Le service</h3><div class="choix-service">${carte("midi")}${carte("soir")}</div>
      <h3 id="h-heure">L’heure d’arrivée</h3>
      <div class="heures" role="group" aria-labelledby="h-heure">${creneaux(r.service, r.date).map((c) =>
        `<button type="button" class="heure" data-heure="${c.h}" aria-pressed="${c.h === r.heure}" ${c.libre ? "" : "disabled"}>${A.heure(c.h)}</button>`).join("")}</div>
      <p class="resa__note" data-manque hidden role="alert">Choisissez une heure d’arrivée pour continuer.</p>`;
    $$("[data-jour]", corps).forEach((b) => b.addEventListener("click", () => {
      r.date = b.dataset.jour;
      if (!serviceLibre(r.service, r.date)) r.service = r.service === "midi" ? "soir" : "midi";
      if (r.heure && !creneaux(r.service, r.date).some((c) => c.h === r.heure && c.libre)) r.heure = null;
      peindre({ garderFocus: `[data-jour="${r.date}"]`, sansAnim: true });
    }));
    $$("[data-service]", corps).forEach((b) => b.addEventListener("click", () => {
      r.service = b.dataset.service; r.heure = null;
      peindre({ garderFocus: `[data-service="${r.service}"]`, sansAnim: true });
    }));
    $$("[data-heure]", corps).forEach((b) => b.addEventListener("click", () => {
      r.heure = b.dataset.heure;
      peindre({ garderFocus: `[data-heure="${r.heure}"]`, sansAnim: true });
    }));
    $(`[data-jour="${r.date}"]`, corps)?.scrollIntoView({ inline: "center", block: "nearest" });
  }

  /* ───────── Étape 3 : à quel nom ? ───────── */
  function etapeNom() {
    corps.innerHTML = `
      <label class="champ" data-champ="nom"><span>Votre nom</span><input name="nom" autocomplete="name" required value=""></label>
      <label class="champ" data-champ="tel"><span>Votre mobile <small>pour vous confirmer la table par SMS</small></span><input name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="06 12 34 56 78" required value=""></label>
      <label class="champ" data-champ="email"><span>Votre e-mail <small>facultatif</small></span><input name="email" type="email" autocomplete="email" value=""></label>
      <h3>À prévoir à votre table</h3>
      <div class="envies">${ENVIES.map((e) => `<button type="button" class="envie" data-envie="${e}" aria-pressed="${r.envies.has(e)}">${e}</button>`).join("")}</div>
      <label class="champ" style="margin-top:18px"><span>Un mot pour l’équipe <small>facultatif</small></span><textarea name="mot" rows="2"></textarea></label>`;
    for (const k of ["nom", "tel", "email", "mot"]) {
      const el = corps.querySelector(`[name="${k}"]`); el.value = r[k];
      el.addEventListener("input", () => { r[k] = el.value; effacerErreur(el.closest(".champ")); });
    }
    $$("[data-envie]", corps).forEach((b) => b.addEventListener("click", () => {
      const e = b.dataset.envie; r.envies.has(e) ? r.envies.delete(e) : r.envies.add(e);
      b.setAttribute("aria-pressed", String(r.envies.has(e)));
    }));
  }
  function effacerErreur(champ) { champ?.removeAttribute("data-erreur"); champ?.querySelector(".champ__erreur")?.remove(); }
  function erreur(k, message) {
    const champ = corps.querySelector(`[data-champ="${k}"]`); effacerErreur(champ);
    champ.setAttribute("data-erreur", ""); const input = champ.querySelector("input");
    const s = document.createElement("span"); s.className = "champ__erreur"; s.id = `err-${k}`; s.textContent = message;
    champ.append(s); input.setAttribute("aria-describedby", s.id); return input;
  }
  function verifier() {
    const fautes = [];
    if (r.nom.trim().length < 2) fautes.push(erreur("nom", "Indiquez le nom pour la table."));
    if (!/^(?:\+33|0033|0)\s*[1-9](?:[\s.-]*\d{2}){4}$/.test(r.tel.trim())) fautes.push(erreur("tel", "Indiquez un numéro français à dix chiffres, par exemple 06 12 34 56 78."));
    if (r.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email.trim())) fautes.push(erreur("email", "Cette adresse e-mail semble incomplète."));
    fautes[0]?.focus();
    return !fautes.length;
  }

  /* ───────── Confirmation : le carton posé sur la table ───────── */
  function convives() {
    return [`${r.adultes} ${r.adultes > 1 ? "adultes" : "adulte"}`, r.enfants && `${r.enfants} ${r.enfants > 1 ? "enfants" : "enfant"}`,
            r.petits && `${r.petits} ${r.petits > 1 ? "tout-petits" : "tout-petit"}`].filter(Boolean).join(", ");
  }
  function etapeNote() {
    const prenom = r.nom.trim().split(/\s+/)[0];
    const quand = `${fmt(dateDe(r.date), { weekday: "long", day: "numeric", month: "long" })} à ${A.heure(r.heure)}`;
    const pa = prixAdulte(), montant = A.euros(r.adultes * pa + r.enfants * A.tarifs().enfant);
    corps.innerHTML = `
      <div class="carton">
        <p class="carton__maison">Kashmir Village</p>
        <p class="carton__nom"></p>
        <p class="carton__quand">${quand.charAt(0).toUpperCase() + quand.slice(1)}</p>
        <p class="carton__qui">${convives()}${r.envies.size ? " · " + [...r.envies].join(", ").toLowerCase() : ""}</p>
        <p class="carton__lieu">${KV.adresse.rue}, ${KV.adresse.cp} ${KV.adresse.ville}<br>Sur place&nbsp;: ${montant}, hors boissons.</p>
      </div>
      <div class="suite">
        <button class="btn btn--trait" type="button" data-ics>Ajouter à mon calendrier</button>
        <a class="btn btn--trait" href="${KV.maps}" target="_blank" rel="noopener">Ouvrir l’itinéraire <span aria-hidden="true">↗</span></a>
        ${KV.reservation.mode === "zenchef" ? `<a class="btn btn--plein" href="https://bookings.zenchef.com/results?rid=${KV.reservation.zenchefRid}" target="_blank" rel="noopener">Finaliser la réservation</a>` : ""}
      </div>
      <p class="resa__note">Un empêchement&nbsp;? Appelez le <a href="${KV.telHref}">${KV.tel}</a>&nbsp;: votre table fera le bonheur de quelqu’un d’autre.</p>`;
    $(".carton__nom", corps).textContent = `${prenom},`;
    $("[data-ics]", corps).addEventListener("click", calendrier);
  }
  function calendrier() {
    const [h, m] = r.heure.split(":").map(Number), d = r.date.replaceAll("-", ""), z = (x) => String(x).padStart(2, "0");
    const fin = h * 60 + m + 120;
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kashmir Village//Reservation//FR", "BEGIN:VEVENT",
      `UID:${d}${z(h)}${z(m)}-${Date.now()}@kashmirvillage`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
      `DTSTART;TZID=Europe/Paris:${d}T${z(h)}${z(m)}00`, `DTEND;TZID=Europe/Paris:${d}T${z(Math.floor(fin / 60) % 24)}${z(fin % 60)}00`,
      "SUMMARY:Kashmir Village — table réservée", `LOCATION:${KV.adresse.rue}\\, ${KV.adresse.cp} ${KV.adresse.ville}`,
      `DESCRIPTION:${convives()}. Tél. ${KV.tel}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "kashmir-village.ics";
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ───────── L'enchaînement ───────── */
  const ETAPES = [
    { titre: "Combien serez-vous ?", suite: "Choisir le jour", rendu: etapeConvives },
    { titre: "Quel jour, quel service ?", suite: "Vos coordonnées", rendu: etapeJour },
    { titre: "À quel nom ?", suite: "Confirmer la réservation", rendu: etapeNom },
    { titre: "C’est noté.", suite: "Fermer", rendu: etapeNote },
  ];
  function peindre({ garderFocus, sansAnim } = {}) {
    const e = ETAPES[r.etape], haut = corps.scrollTop;
    titre.textContent = e.titre;
    etapeEl.textContent = r.etape < 3 ? `Étape ${r.etape + 1} sur 3` : "Réservation";
    suite.disabled = false;
    suite.firstChild.textContent = e.suite + " ";
    suite.querySelector("span").hidden = r.etape === 3;
    retour.hidden = r.etape === 0 || r.etape === 3;
    e.rendu(); peindreTicket();
    if (sansAnim) { $$(":scope > *", corps).forEach((el) => (el.style.animation = "none")); corps.scrollTop = haut; }
    else corps.scrollTop = 0;
    if (garderFocus) corps.querySelector(garderFocus)?.focus({ preventScroll: true });
    else if (r.etape === 2) corps.querySelector('[name="nom"]')?.focus();
    else titre.focus?.();
  }
  titre.tabIndex = -1;
  suite.addEventListener("click", () => {
    if (r.etape === 1 && !r.heure) { const m = $("[data-manque]", corps); m.hidden = false; m.scrollIntoView({ block: "nearest" }); return; }
    if (r.etape === 2 && !verifier()) return;
    if (r.etape === 3) return dlg.close();
    r.etape++; peindre();
    if (r.etape === 3) window.KVtarifs.ajouter({ nom: r.nom.trim(), tel: r.tel.trim(), date: r.date, service: r.service, heure: r.heure, adultes: r.adultes, enfants: r.enfants, petits: r.petits, envies: [...r.envies], mot: r.mot || "", source: "site" });
    if (r.etape === 3) document.dispatchEvent(new CustomEvent("kv:table", { detail: `${fmt(dateDe(r.date), { weekday: "short", day: "numeric", month: "short" })}, ${A.heure(r.heure)}` }));
  });
  retour.addEventListener("click", () => { r.etape--; peindre(); });
  $("[data-resa-form]").addEventListener("submit", (e) => { e.preventDefault(); suite.click(); });
  if (KV.reservation.mode !== "demo") $("[data-resa-maquette]").hidden = true;
})();
