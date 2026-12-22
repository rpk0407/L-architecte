/* Kashmir Village — réserver une table.
   Trois étapes : convives, date et heure, coordonnées. Puis la confirmation, avec un numéro,
   et la possibilité de modifier ou d'annuler depuis le site. Au-delà de 20 personnes : une demande de groupe. */
(() => {
  "use strict";
  const KV = window.KV, A = window.KVapp, S = window.KVtarifs;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const dlg = $("[data-resa]");
  if (!dlg || !dlg.showModal) { // navigateur sans <dialog> : le téléphone reste là
    $$("[data-reserver]").forEach((b) => b.addEventListener("click", () => (location.href = KV.telHref)));
    return;
  }
  const corps = $("[data-resa-corps]"), titre = $("[data-resa-titre]"), fil = $("[data-resa-etape]");
  const suite = $("[data-resa-suite]"), retour = $("[data-resa-retour]"), ticket = $("[data-ticket]");
  const MAX = KV.reservation.maxEnLigne, MAX_GROUPE = 60;
  const ENVIES = ["Anniversaire", "Chaise haute", "Poussette", "Accès fauteuil roulant"];
  const GROUPE = "Groupe à confirmer";
  let r;

  /* ───────── Dates ───────── */
  const cle = (d) => d.toISOString().slice(0, 10);
  const jourUTC = (n, plus = 0) => new Date(Date.UTC(n.a, n.m - 1, n.j + plus));
  const fmt = (d, o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(d);
  const dateDe = (k) => new Date(k + "T00:00:00Z");
  const aujourdhui = () => cle(jourUTC(A.maintenant()));

  function creneaux(service, k) {
    const s = KV.services[service], n = A.maintenant(), auj = cle(jourUTC(n)) === k, liste = [];
    const B = S.blocages(), ferme = !!B[`${k}|${service}`]; // ce que l'équipe a fermé
    for (let m = A.enMinutes(s.premiereTable); m <= A.enMinutes(s.derniereTable); m += 15) {
      const hh = String(Math.floor(m / 60)).padStart(2, "0"), mm = String(m % 60).padStart(2, "0");
      const h = `${hh}:${mm}`, reste = KV.reservation.parCreneau - S.couverts(k, service, h), plein = reste <= 0;
      const libre = (!auj || m >= n.minutes + 20) && !ferme && !B[`${k}|${service}|${h}`] && !plein;
      liste.push({ h, libre, plein, peu: libre && reste <= 20 });
    }
    return liste;
  }
  const serviceLibre = (service, k) => creneaux(service, k).some((c) => c.libre);

  /* ───────── La réservation déjà prise depuis ce navigateur ───────── */
  function mienne() {
    let id = null; try { id = localStorage.getItem("kv.maResa"); } catch {}
    const b = id && S.resas().find((x) => x.id === id);
    return b && S.tient(b) && b.date >= aujourdhui() ? b : null;
  }
  const retenir = (id) => { try { id ? localStorage.setItem("kv.maResa", id) : localStorage.removeItem("kv.maResa"); } catch {} };
  const libelleTable = (b) => `${fmt(dateDe(b.date), { weekday: "short", day: "numeric", month: "short" })}, ${A.heure(b.heure)}`;

  /* ───────── Ouvrir, fermer ───────── */
  function ouvrir(preset = {}) {
    const deja = mienne();
    if (deja && !preset.heure && !preset.type && !preset.date) { // on retrouve sa réservation
      r = { ...deja, envies: new Set(deja.envies || []), email: deja.email || "", mot: deja.mot || "", etape: 3, retrouvee: true };
      dlg.showModal(); return peindre();
    }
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
    // venu de la carte : le jour et l'heure sont déjà choisis, on passe directement aux coordonnées
    if (preset.heure && creneaux(service, k).some((c) => c.h === preset.heure && c.libre)) r.heure = preset.heure;
    if (preset.etape) r.etape = Math.min(preset.etape, r.heure ? 2 : 1);
    dlg.showModal(); peindre();
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-reserver]"); if (!b) return;
    let preset = {}; try { preset = JSON.parse(b.dataset.preset || "{}"); } catch {}
    ouvrir(preset);
  });
  $("[data-resa-fermer]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  /* ───────── Le ticket : ce que ça coûtera ───────── */
  const total = () => r.adultes + r.enfants + r.petits;
  const groupe = () => total() > MAX;
  const prixAdulte = () => A.prix(r.date, r.service);
  const montant = () => r.adultes * prixAdulte() + r.enfants * A.tarifs().enfant;
  function peindreTicket() {
    if (r.etape === 3) { ticket.innerHTML = ""; return; }
    const pa = prixAdulte(), lignes = [];
    const quand = `${fmt(dateDe(r.date), { weekday: "short", day: "numeric", month: "short" })} · ${KV.services[r.service].nom.toLowerCase()}${r.heure ? " · " + A.heure(r.heure) : ""}`;
    lignes.push(`<p class="ticket__resume">${total()} ${total() > 1 ? "personnes" : "personne"} · ${quand}</p>`);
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
        ${ligne("adultes", "Adultes", `${A.euros(prixAdulte())} par personne`, 1)}
        ${ligne("enfants", "Enfants", `${A.euros(A.tarifs().enfant)} par enfant`, 0)}
        ${ligne("petits", "Moins de 3 ans", "Offert", 0)}
      </div>
      ${groupe() ? `<p class="alerte" role="status"><b>Plus de ${MAX} personnes : demande de groupe.</b> Choisissez la date et laissez vos coordonnées. Le restaurant vous rappelle pour confirmer. Vous pouvez aussi appeler le <a href="${KV.telHref}">${KV.tel}</a>.</p>` : ""}`;
    $$("[data-pas]", corps).forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.pas, garde = `[data-pas="${k}"][data-d="${b.dataset.d}"]`;
      r[k] = Math.max(k === "adultes" ? 1 : 0, r[k] + +b.dataset.d);
      if (total() > MAX_GROUPE) r[k]--;
      peindre({ garderFocus: `${garde}:not([disabled]), [data-pas="${k}"]:not([disabled])`, sansAnim: true });
    }));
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
        <b>${sv.nom}</b><span>${A.heure(sv.ouvre)} – ${A.heure(sv.ferme)}</span><em>${libre ? `${A.euros(A.prix(jour, s))} par adulte` : "Complet"}</em></button>`;
    };
    const heure = (c) => `<button type="button" class="heure${c.peu ? " heure--peu" : ""}" data-heure="${c.h}" aria-pressed="${c.h === r.heure}" ${c.libre ? "" : "disabled"}>${A.heure(c.h)}${c.plein ? "<small>Complet</small>" : c.peu ? "<small>Dernières places</small>" : ""}</button>`;
    corps.innerHTML = `
      <h3>Le jour</h3><div class="jours">${jours.join("")}</div>
      <h3>Le service</h3><div class="choix-service">${carte("midi")}${carte("soir")}</div>
      <h3 id="h-heure">L’heure d’arrivée</h3>
      <div class="heures" role="group" aria-labelledby="h-heure">${creneaux(r.service, r.date).map(heure).join("")}</div>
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

  /* ───────── Étape 3 : les coordonnées ───────── */
  function etapeNom() {
    corps.innerHTML = `
      <label class="champ" data-champ="nom"><span>Nom</span><input name="nom" autocomplete="name" required value=""></label>
      <label class="champ" data-champ="tel"><span>Mobile <small>pour confirmer votre table</small></span><input name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="06 12 34 56 78" required value=""></label>
      <label class="champ" data-champ="email"><span>E-mail <small>facultatif</small></span><input name="email" type="email" autocomplete="email" value=""></label>
      <h3>Besoins particuliers <small>facultatif</small></h3>
      <div class="envies">${ENVIES.map((e) => `<button type="button" class="envie" data-envie="${e}" aria-pressed="${r.envies.has(e)}">${e}</button>`).join("")}</div>
      <label class="champ" style="margin-top:18px"><span>Message au restaurant <small>allergie, demande particulière</small></span><textarea name="mot" rows="2"></textarea></label>
      <ul class="resa__regles">
        <li>Vous réglez sur place, rien à payer en ligne.</li>
        <li>Modification et annulation gratuites, depuis ce site ou par téléphone.</li>
        <li>Vos coordonnées servent uniquement à cette réservation.</li>
      </ul>`;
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
    if (r.nom.trim().length < 2) fautes.push(erreur("nom", "Indiquez votre nom."));
    if (!/^(?:\+33|0033|0)\s*[1-9](?:[\s.-]*\d{2}){4}$/.test(r.tel.trim())) fautes.push(erreur("tel", "Indiquez un numéro français à dix chiffres, par exemple 06 12 34 56 78."));
    if (r.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email.trim())) fautes.push(erreur("email", "Cette adresse e-mail semble incomplète."));
    fautes[0]?.focus();
    return !fautes.length;
  }

  /* ───────── Enregistrer : nouvelle réservation, ou la même, modifiée ───────── */
  function enregistrer() {
    const envies = [...r.envies].filter((e) => e !== GROUPE); if (groupe()) envies.push(GROUPE);
    r.envies = new Set(envies);
    const fiche = { nom: r.nom.trim(), tel: r.tel.trim(), email: r.email.trim(), date: r.date, service: r.service, heure: r.heure,
                    adultes: r.adultes, enfants: r.enfants, petits: r.petits, envies, mot: r.mot || "", source: "site" };
    const liste = S.resas(), i = r.id ? liste.findIndex((x) => x.id === r.id) : -1;
    if (i >= 0) { liste[i] = { ...liste[i], ...fiche }; S.garder(liste); r.modifiee = true; }
    else {
      r.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      r.ref = "KV-" + Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
      S.ajouter({ ...fiche, id: r.id, ref: r.ref });
    }
    retenir(r.id);
    document.dispatchEvent(new CustomEvent("kv:table", { detail: libelleTable(r) }));
  }

  /* ───────── Confirmation : le récapitulatif, et ce qu'on peut en faire ───────── */
  function convives() {
    return [`${r.adultes} ${r.adultes > 1 ? "adultes" : "adulte"}`, r.enfants && `${r.enfants} ${r.enfants > 1 ? "enfants" : "enfant"}`,
            r.petits && `${r.petits} moins de 3 ans`].filter(Boolean).join(", ");
  }
  const quandLong = () => { const q = `${fmt(dateDe(r.date), { weekday: "long", day: "numeric", month: "long" })} à ${A.heure(r.heure)}`; return q.charAt(0).toUpperCase() + q.slice(1); };
  function etapeNote() {
    const besoins = [...r.envies].filter((e) => e !== GROUPE);
    const partage = `Kashmir Village, ${quandLong().toLowerCase()}, ${total()} personnes. ${KV.adresse.rue}, ${KV.adresse.cp} ${KV.adresse.ville}.`;
    corps.innerHTML = `
      <div class="carton">
        <p class="carton__maison">Kashmir Village</p>
        ${r.ref ? `<p class="carton__ref">Réservation n° <b>${r.ref}</b></p>` : ""}
        <p class="carton__nom"></p>
        <p class="carton__quand">${quandLong()}</p>
        <p class="carton__qui">${convives()}${besoins.length ? " · " + besoins.join(", ").toLowerCase() : ""}</p>
        <p class="carton__lieu">${KV.adresse.rue}, ${KV.adresse.cp} ${KV.adresse.ville}<br>À régler sur place&nbsp;: ${A.euros(montant())}, hors boissons.</p>
      </div>
      ${groupe() ? `<p class="alerte" role="status"><b>Demande de groupe.</b> Elle sera définitive quand le restaurant vous aura rappelé au ${r.tel}.</p>` : ""}
      <div class="suite">
        <button class="btn btn--trait" type="button" data-ics>Ajouter à mon calendrier</button>
        <a class="btn btn--trait" href="${KV.maps}" target="_blank" rel="noopener">Itinéraire <span aria-hidden="true">↗</span></a>
        <button class="btn btn--trait" type="button" data-partager>Envoyer aux invités</button>
        ${KV.reservation.mode === "zenchef" ? `<a class="btn btn--plein" href="https://bookings.zenchef.com/results?rid=${KV.reservation.zenchefRid}" target="_blank" rel="noopener">Finaliser la réservation</a>` : ""}
      </div>
      <div class="gerer">
        <button class="gerer__btn" type="button" data-modifier>Modifier</button>
        <button class="gerer__btn gerer__btn--rouge" type="button" data-annuler>Annuler la réservation</button>
      </div>
      <p class="resa__note">Une question&nbsp;? Appelez le <a href="${KV.telHref}">${KV.tel}</a>.</p>`;
    $(".carton__nom", corps).textContent = r.nom.trim();
    $("[data-ics]", corps).addEventListener("click", calendrier);
    $("[data-partager]", corps).addEventListener("click", async () => {
      if (navigator.share) { try { await navigator.share({ title: "Kashmir Village", text: partage, url: location.origin + location.pathname }); } catch {} return; }
      window.open(`https://wa.me/?text=${encodeURIComponent(partage)}`, "_blank", "noopener");
    });
    $("[data-modifier]", corps).addEventListener("click", () => { r.etape = 0; r.retrouvee = false; peindre(); });
    $("[data-annuler]", corps).addEventListener("click", (ev) => {
      const b = ev.currentTarget;
      if (!b.dataset.sur) { b.dataset.sur = "1"; b.textContent = "Confirmer l’annulation"; return; }
      S.garder(S.resas().filter((x) => x.id !== r.id)); retenir(null);
      document.dispatchEvent(new CustomEvent("kv:table", { detail: null }));
      r.annulee = true; peindre();
    });
  }
  function calendrier() {
    const [h, m] = r.heure.split(":").map(Number), d = r.date.replaceAll("-", ""), z = (x) => String(x).padStart(2, "0");
    const fin = h * 60 + m + 120;
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kashmir Village//Reservation//FR", "BEGIN:VEVENT",
      `UID:${d}${z(h)}${z(m)}-${Date.now()}@kashmirvillage`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
      `DTSTART;TZID=Europe/Paris:${d}T${z(h)}${z(m)}00`, `DTEND;TZID=Europe/Paris:${d}T${z(Math.floor(fin / 60) % 24)}${z(fin % 60)}00`,
      "SUMMARY:Kashmir Village — table réservée", `LOCATION:${KV.adresse.rue}\\, ${KV.adresse.cp} ${KV.adresse.ville}`,
      `DESCRIPTION:${convives()}.${r.ref ? " Réservation " + r.ref + "." : ""} Tél. ${KV.tel}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "kashmir-village.ics";
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ───────── L'enchaînement ───────── */
  const ETAPES = [
    { nom: "Convives", titre: "Combien serez-vous\u00a0?", suite: "Choisir la date", rendu: etapeConvives },
    { nom: "Date et heure", titre: "Quel jour, quelle heure\u00a0?", suite: "Continuer", rendu: etapeJour },
    { nom: "Coordonnées", titre: "Vos coordonnées", suite: "Confirmer la réservation", rendu: etapeNom },
    { nom: "Confirmation", titre: "Réservation confirmée", suite: "Fermer", rendu: etapeNote },
  ];
  function peindreFil() {
    fil.hidden = r.etape === 3;
    fil.innerHTML = ETAPES.slice(0, 3).map((e, i) => {
      const etat = i < r.etape ? "fait" : i === r.etape ? "ici" : "apres";
      return `<li class="fil__pas fil__pas--${etat}"${i === r.etape ? ' aria-current="step"' : ""}>${i < r.etape
        ? `<button type="button" data-aller="${i}"><i>${i + 1}</i>${e.nom}</button>` : `<span><i>${i + 1}</i>${e.nom}</span>`}</li>`;
    }).join("");
  }
  fil.addEventListener("click", (ev) => { const b = ev.target.closest("[data-aller]"); if (b) { r.etape = +b.dataset.aller; peindre(); } });
  function peindre({ garderFocus, sansAnim } = {}) {
    const e = ETAPES[r.etape], haut = corps.scrollTop;
    suite.disabled = false; suite.querySelector("span").hidden = r.etape === 3;
    retour.hidden = r.etape === 0 || r.etape === 3;
    peindreFil();
    if (r.annulee) {
      titre.textContent = "Réservation annulée";
      corps.innerHTML = `<p class="resa__vide">Votre réservation est annulée. Merci de nous avoir prévenus.</p><button class="btn btn--trait resa__encore" type="button" data-reserver>Réserver une autre table</button>`;
      suite.firstChild.textContent = "Fermer "; ticket.innerHTML = ""; r = { ...r, id: null, ref: null }; return titre.focus?.();
    }
    titre.textContent = r.etape === 3 ? (r.retrouvee ? "Votre réservation" : groupe() ? "Demande envoyée" : r.modifiee ? "Réservation modifiée" : e.titre) : e.titre;
    suite.firstChild.textContent = (r.etape === 2 ? (groupe() ? "Envoyer la demande" : r.id ? "Enregistrer la modification" : e.suite) : e.suite) + " ";
    e.rendu(); peindreTicket();
    if (sansAnim) { $$(":scope > *", corps).forEach((el) => (el.style.animation = "none")); corps.scrollTop = haut; }
    else corps.scrollTop = 0;
    if (garderFocus) corps.querySelector(garderFocus)?.focus({ preventScroll: true });
    else if (r.etape === 2) corps.querySelector('[name="nom"]')?.focus();
    else titre.focus?.();
  }
  titre.tabIndex = -1;
  suite.addEventListener("click", () => {
    if (r.annulee || r.etape === 3) return dlg.close();
    if (r.etape === 1 && !r.heure) { const m = $("[data-manque]", corps); m.hidden = false; m.scrollIntoView({ block: "nearest" }); return; }
    if (r.etape === 1 && KV.reservation.mode === "zenchef") return versZenchef();
    if (r.etape === 2 && !verifier()) return;
    if (r.etape === 2) enregistrer();
    r.etape++; peindre();
    if (r.etape === 3) peindreX();
  });
  /* En ligne (mode « zenchef ») : une fois la tablée, le jour et l'heure choisis, la réservation se termine sur le module
     du restaurant, déjà réglé (personnes, jour). Au-delà de la limite en ligne, on appelle : rien n'est perdu en chemin. */
  function versZenchef() {
    const url = `https://bookings.zenchef.com/results?rid=${encodeURIComponent(KV.reservation.zenchefRid)}&lang=fr&pax=${total()}&day=${r.date}`;
    const anniv = r.envies.has("Anniversaire");
    if (groupe()) {
      titre.textContent = "Votre groupe";
      corps.innerHTML = `<p class="alerte" role="status"><b>${total()} personnes, ${quandLong().toLowerCase()}.</b> Au-delà de ${MAX} convives, on organise la table ensemble${anniv ? ", avec le gâteau et le décor" : ""}.</p>
        <p class="suite"><a class="btn btn--plein btn--grand" href="${KV.telHref}">Appeler le ${KV.tel}</a></p>`;
    } else {
      titre.textContent = "Dernière étape";
      corps.innerHTML = `<p class="resa__note">${total()} personnes, ${quandLong().toLowerCase()}. Pour finir, choisissez l’heure et laissez vos coordonnées sur le module de réservation du restaurant${anniv ? ", et indiquez « anniversaire » dans la note" : ""}.</p>
        <iframe class="resa__zenchef" src="${url}" title="Réservation Kashmir Village, avec Zenchef"></iframe>
        <p class="suite"><a class="btn btn--trait" href="${url}" target="_blank" rel="noopener">Ouvrir dans un nouvel onglet <span aria-hidden="true">↗</span></a></p>`;
    }
    r.etape = 3; retour.hidden = true;
    suite.firstChild.textContent = "Fermer "; suite.querySelector("span").hidden = true;
    titre.focus?.();
  }
  retour.addEventListener("click", () => { r.etape--; peindre(); });
  $("[data-resa-form]").addEventListener("submit", (e) => { e.preventDefault(); suite.click(); });
  if (KV.reservation.mode !== "demo") $("[data-resa-maquette]").hidden = true;
  const deja = mienne(); if (deja) document.dispatchEvent(new CustomEvent("kv:table", { detail: libelleTable(deja) }));

  /* ───────── Sur la carte : la table se règle sans ouvrir de fenêtre ───────── */
  const zone = $("[data-express]");
  let x = null, dernierTotal = null;
  function premierJour() { // aujourd'hui s'il reste une table à prendre, sinon demain
    const n = A.maintenant();
    for (let i = 0; i < 21; i++) { const k = cle(jourUTC(n, i)); if (serviceLibre("midi", k) || serviceLibre("soir", k)) return { k, i }; }
    return { k: cle(jourUTC(n)), i: 0 };
  }
  function peindreX(garde) {
    if (!zone) return;
    const n = A.maintenant(), debut = premierJour();
    if (!x) x = { adultes: 2, enfants: 0, date: debut.k, service: A.service(), heure: null };
    if (x.date < debut.k) x.date = debut.k;
    if (!serviceLibre(x.service, x.date)) { x.service = x.service === "midi" ? "soir" : "midi"; x.heure = null; }
    const libres = creneaux(x.service, x.date);
    if (x.heure && !libres.some((c) => c.h === x.heure && c.libre)) x.heure = null;
    const pa = A.prix(x.date, x.service), pe = A.tarifs().enfant, plein = x.adultes + x.enfants >= MAX;
    const compte = (k, nom, sous, min) => `
      <div class="compte"><span>${nom}<small>${sous}</small></span>
        <span class="compte__pas"><button type="button" data-x-pas="${k}" data-d="-1" aria-label="Un de moins : ${nom}" ${x[k] <= min ? "disabled" : ""}>−</button>
        <output aria-label="${nom}">${x[k]}</output>
        <button type="button" data-x-pas="${k}" data-d="1" aria-label="Un de plus : ${nom}" ${plein ? "disabled" : ""}>+</button></span></div>`;
    const jours = Array.from({ length: 14 }, (_, j) => {
      const d = jourUTC(n, debut.i + j), k = cle(d), fort = A.typeJour(k, x.service) === "weekend";
      return `<button type="button" class="xj${fort ? " fort" : ""}" data-x-jour="${k}" aria-pressed="${k === x.date}" aria-label="${fmt(d, { weekday: "long", day: "numeric", month: "long" })}, ${A.euros(A.prix(k, x.service))} par adulte">
        <span>${debut.i + j === 0 ? "auj." : fmt(d, { weekday: "short" })}</span><b>${d.getUTCDate()}</b><em>${A.euros(A.prix(k, x.service))}</em></button>`;
    }).join("");
    const service = (s) => `<button type="button" class="xs" data-x-service="${s}" aria-pressed="${s === x.service}" ${serviceLibre(s, x.date) ? "" : "disabled"}><b>${KV.services[s].nom}</b><span>${A.heure(KV.services[s].ouvre)} – ${A.heure(KV.services[s].ferme)}</span></button>`;
    const quand = `${fmt(dateDe(x.date), { weekday: "long", day: "numeric", month: "long" })}, ${x.heure ? A.heure(x.heure) : x.service === "midi" ? "le midi" : "le soir"}`;
    const preset = JSON.stringify({ adultes: x.adultes, enfants: x.enfants, date: x.date, service: x.service, heure: x.heure, etape: x.heure ? 2 : 1 });
    const defile = $(".x__jours", zone)?.scrollLeft ?? 0;
    zone.innerHTML = `
      <div class="x__bloc"><h3>Vous serez</h3><div class="x__comptes">${compte("adultes", "Adultes", `${A.euros(pa)} par personne`, 1)}${compte("enfants", "Enfants", `${A.euros(pe)}, offert avant 3 ans`, 0)}</div></div>
      <div class="x__bloc"><h3>Le jour</h3><div class="x__jours">${jours}</div></div>
      <div class="x__bloc"><h3 id="x-heure">L’heure d’arrivée</h3>
        <div class="x__service" role="group" aria-label="Le service">${service("midi")}${service("soir")}</div>
        <div class="x__heures" role="group" aria-labelledby="x-heure">${libres.map((c) => `<button type="button" class="xh" data-x-heure="${c.h}" aria-pressed="${c.h === x.heure}" ${c.libre ? "" : "disabled"}>${A.heure(c.h)}</button>`).join("")}</div>
      </div>
      <div class="x__addition" aria-live="polite">
        <p class="add__quand">${quand}</p>
        <p class="add"><span>${x.adultes} ${x.adultes > 1 ? "adultes" : "adulte"} × ${A.euros(pa)}</span><b>${A.euros(x.adultes * pa)}</b></p>
        ${x.enfants ? `<p class="add"><span>${x.enfants} ${x.enfants > 1 ? "enfants" : "enfant"} × ${A.euros(pe)}</span><b>${A.euros(x.enfants * pe)}</b></p>` : ""}
        <p class="add add--total"><span>À régler sur place<small>1 naan par personne compris, hors boissons</small></span><b>${A.euros(x.adultes * pa + x.enfants * pe)}</b></p>
      </div>
      <button class="btn btn--clair btn--grand" type="button" data-reserver data-preset='${preset}'>${x.heure ? `Réserver pour ${A.heure(x.heure)}` : "Réserver cette table"} <span aria-hidden="true">→</span></button>
      <p class="x__note">${plein ? `En ligne jusqu’à ${MAX} convives. ` : ""}Au-delà de ${MAX} convives, appelez le <a class="tel" href="${KV.telHref}">${KV.tel}</a>.</p>`;
    const rail = $(".x__jours", zone); rail.scrollLeft = defile;
    const total = $(".add--total b", zone), montant = total.textContent; // l'addition roule jusqu'au nouveau montant
    A.rouler ? A.rouler(total, dernierTotal, montant) : null; dernierTotal = montant;
    if (garde) $(garde, zone)?.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent("kv:express", { detail: { date: x.date, service: x.service, type: A.typeJour(x.date, x.service) } }));
  }
  zone?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-x-pas], [data-x-jour], [data-x-service], [data-x-heure]"); if (!b) return;
    if (b.dataset.xPas) {
      const k = b.dataset.xPas;
      x[k] = Math.max(k === "adultes" ? 1 : 0, x[k] + +b.dataset.d);
      if (x.adultes + x.enfants > MAX) x[k]--;
      peindreX(`[data-x-pas="${k}"][data-d="${b.dataset.d}"]:not([disabled]), [data-x-pas="${k}"]:not([disabled])`);
      return $(`[data-x-pas="${k}"]`, zone)?.closest(".compte")?.querySelector("output")?.classList.add("pop");
    }
    if (b.dataset.xJour) { x.date = b.dataset.xJour; peindreX(`[data-x-jour="${x.date}"]`); return $(`[data-x-jour="${x.date}"]`, zone)?.classList.add("pop"); }
    if (b.dataset.xService) { x.service = b.dataset.xService; x.heure = null; return peindreX(`[data-x-service="${x.service}"]`); }
    x.heure = b.dataset.xHeure; peindreX(`[data-x-heure="${x.heure}"]`); $(`[data-x-heure="${x.heure}"]`, zone)?.classList.add("pop");
  });
  // Une ligne de la carte des tarifs règle la table sur le prochain jour à ce tarif
  function regler({ type, service }) {
    if (!x) return;
    const n = A.maintenant();
    for (let i = 0; i < 21; i++) {
      const k = cle(jourUTC(n, i));
      if (A.typeJour(k, service) === type && serviceLibre(service, k)) { x.date = k; x.service = service; x.heure = null; break; }
    }
    peindreX();
    const rail = $(".x__jours", zone), choisi = $(`[data-x-jour="${x.date}"]`, zone);
    if (choisi) rail.scrollTo({ left: Math.max(0, choisi.offsetLeft - rail.offsetLeft - 60), behavior: A.calme ? "auto" : "smooth" });
  }
  window.KVresa = { regler };
  peindreX();
  setInterval(() => peindreX(), 5 * 60_000); // les créneaux passés se ferment d'eux-mêmes
  addEventListener("storage", () => peindreX()); // l'équipe ferme un créneau : la carte suit
})();
