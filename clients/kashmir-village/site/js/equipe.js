/* Kashmir Village — Le Passe : l'écran de l'équipe (aperçu, sans serveur).
   Le service du jour (tables attendues, arrivées, créneaux à fermer), les tarifs que le patron règle,
   et les messages que le client recevrait. Tout reste dans ce navigateur. */
(() => {
  "use strict";
  const KV = window.KV, T = window.KVtarifs;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const euros = (n) => `${n.toFixed(2).replace(".", ",")} €`;
  const heure = (hhmm) => { const [h, m] = hhmm.split(":"); return `${+h}h${m === "00" ? "" : m}`; };
  const minutes = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  const fmt = (k, o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(T.dateDe(k));

  /* ───────── L'heure à Marseille ───────── */
  function maintenant() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { cle: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
  }
  const AUJ = maintenant();
  let jour = AUJ.cle, service = AUJ.minutes < minutes(KV.services.midi.ferme) ? "midi" : "soir";

  /* ───────── Des tables d'exemple pour aujourd'hui, la première fois ───────── */
  function semer() {
    try { if (localStorage.getItem("kv.exemples") === AUJ.cle) return; localStorage.setItem("kv.exemples", AUJ.cle); } catch { return; }
    if (T.resas().some((r) => r.date === AUJ.cle)) return;
    const ex = [
      ["midi", "12:00", "Sofia M.", 2, 0, [], "site"], ["midi", "12:15", "Karim B.", 6, 0, [], "téléphone"], ["midi", "12:30", "Famille Durand", 2, 2, ["Chaise haute"], "site"],
      ["midi", "12:30", "Inès et ses collègues", 8, 0, [], "site"], ["midi", "13:00", "Thomas R.", 4, 1, [], "site"], ["midi", "13:15", "Nadia", 3, 0, [], "sur place"],
      ["soir", "19:00", "Lucas et Léa", 2, 0, [], "site"], ["soir", "19:30", "Anniversaire de Yanis", 12, 3, ["Anniversaire"], "téléphone"], ["soir", "19:30", "Mme Rossi", 4, 0, ["Accès fauteuil roulant"], "site"],
      ["soir", "20:00", "Mehdi K.", 5, 2, ["Chaise haute"], "site"], ["soir", "20:15", "Camille", 2, 0, [], "site"], ["soir", "20:30", "Les voisins du 4e", 9, 0, [], "téléphone"], ["soir", "21:00", "Sarah B.", 3, 1, [], "site"],
    ];
    // Numéros fictifs : la tranche 06 39 98 est réservée aux numéros d'exemple
    ex.forEach(([sv, h, nom, adultes, enfants, envies, source], i) => T.ajouter({ nom, tel: `06 39 98 00 ${String(11 + i).padStart(2, "0")}`, date: AUJ.cle, service: sv, heure: h, adultes, enfants, envies, source, exemple: true }));
  }

  /* ───────── Le service ───────── */
  const duService = () => T.resas().filter((r) => r.date === jour && r.service === service).sort((a, b) => a.heure.localeCompare(b.heure) || a.nom.localeCompare(b.nom));
  const creneaux = () => { const s = KV.services[service], l = []; for (let m = minutes(s.premiereTable); m <= minutes(s.derniereTable); m += 15) l.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`); return l; };
  function modifier(id, f) { const l = T.resas(), r = l.find((x) => x.id === id); if (r) { f(r, l); T.garder(l); } peindreService(); }

  function peindreService() {
    document.documentElement.dataset.service = service;
    $$("[data-service-btn]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.serviceBtn === service)));
    const tj = T.type(jour, service), pa = T.prix(jour, service), reg = T.reglages();
    $("[data-date]").textContent = (jour === AUJ.cle ? "Aujourd’hui, " : "") + fmt(jour, { weekday: "long", day: "numeric", month: "long" });
    $("[data-tarif]").textContent = `Tarif ${tj.type === "weekend" ? "week-end" : "semaine"}${["semaine", "week-end"].includes(tj.raison) ? "" : ` (${tj.raison})`} · ${euros(pa)} par adulte`;

    const liste = duService(), actives = liste.filter(T.tient);
    const somme = (l) => l.reduce((s, r) => s + T.compte(r), 0);
    const recette = actives.reduce((s, r) => s + r.adultes * pa + r.enfants * reg.enfant, 0);
    $("[data-chiffres]").innerHTML = [
      [actives.length, actives.length > 1 ? "tables attendues" : "table attendue"],
      [somme(actives), "couverts attendus"],
      [somme(actives.filter((r) => r.statut === "arrivee" || r.statut === "partie")), "couverts déjà arrivés"],
      [euros(recette).replace(",00", ""), "de recette attendue, hors boissons"],
    ].map(([n, t]) => `<li><b>${n}</b><span>${t}</span></li>`).join("");

    // Les créneaux : la hauteur dit combien arrivent ; un créneau se ferme d'un geste
    const B = T.blocages(), toutFerme = !!B[`${jour}|${service}`], cap = KV.reservation.parCreneau;
    const parH = Object.fromEntries(creneaux().map((h) => [h, somme(actives.filter((r) => r.heure === h))]));
    const max = Math.max(12, ...Object.values(parH));
    $("[data-creneaux]").replaceChildren(...creneaux().map((h) => {
      const b = el("button", "eq-cr", `<i style="--h:${Math.round((parH[h] / max) * 110)}px"></i><b>${parH[h] || "·"}</b><span>${heure(h)}</span>`);
      const ferme = toutFerme || !!B[`${jour}|${service}|${h}`];
      b.type = "button"; b.setAttribute("aria-pressed", String(ferme)); b.disabled = toutFerme;
      b.setAttribute("aria-label", `${heure(h)} : ${parH[h]} couverts sur ${cap} possibles${ferme ? ", fermé aux réservations en ligne" : ""}`);
      b.addEventListener("click", () => { const x = T.blocages(), k = `${jour}|${service}|${h}`; if (x[k]) delete x[k]; else x[k] = true; T.garderBlocages(x); peindreService(); });
      return b;
    }));
    const fs = $("[data-fermer-service]"); fs.setAttribute("aria-pressed", String(toutFerme));
    fs.textContent = toutFerme ? "Service fermé en ligne · rouvrir" : "Fermer tout le service en ligne";

    // Les tables
    $("[data-compte-liste]").textContent = liste.length ? `${liste.length} ${liste.length > 1 ? "lignes" : "ligne"}, par heure d’arrivée` : "";
    const ol = $("[data-liste]");
    if (!liste.length) { ol.innerHTML = `<li class="eq-vide">Aucune table notée pour ce service. Les réservations du site arrivent dans Zenchef, pas dans cet aperçu.</li>`; return; }
    ol.replaceChildren(...liste.map((r) => {
      const li = el("li", `eq-table est-${r.statut}`);
      const detail = [`${r.adultes} ad.`, r.enfants && `${r.enfants} enf.`, r.petits && `${r.petits} bébé${r.petits > 1 ? "s" : ""}`].filter(Boolean).join(" · ");
      li.innerHTML = `<p class="eq-table__h">${heure(r.heure)}</p>
        <div class="eq-table__qui"><b></b><a></a><p class="eq-puces"></p></div>
        <p class="eq-table__n">${T.compte(r)} couverts<small>${detail}</small></p>
        <label><span class="sr">Numéro de table</span><input inputmode="numeric" placeholder="Table" value=""></label>
        <p class="eq-etats">
          <button type="button" data-etat="arrivee" aria-pressed="${r.statut === "arrivee"}">Arrivée</button>
          <button type="button" data-etat="partie" aria-pressed="${r.statut === "partie"}">Partie</button>
          <button type="button" data-etat="absente" aria-pressed="${r.statut === "absente"}">Absente</button>
          <button type="button" data-oter aria-label="Retirer cette table">Retirer</button></p>`;
      $("b", li).textContent = r.nom;
      const a = $("a", li); a.textContent = r.tel || ""; if (r.tel) a.href = `tel:${r.tel.replace(/\s/g, "")}`;
      const puces = $(".eq-puces", li);
      (r.envies || []).forEach((e) => { const i = el("i", e === "Anniversaire" ? "or" : ""); i.textContent = e; puces.append(i); });
      const src = el("i"); src.textContent = r.source === "site" ? "réservé sur le site" : r.source; puces.append(src);
      if (r.exemple) { const x = el("i"); x.textContent = "exemple"; puces.append(x); }
      const table = $("input", li); table.value = r.table || "";
      table.addEventListener("change", () => modifier(r.id, (x) => (x.table = table.value.trim())));
      $$("[data-etat]", li).forEach((b) => b.addEventListener("click", () => modifier(r.id, (x) => (x.statut = x.statut === b.dataset.etat ? "attendue" : b.dataset.etat))));
      $("[data-oter]", li).addEventListener("click", () => modifier(r.id, (x, l) => l.splice(l.indexOf(x), 1)));
      return li;
    }));
  }
  $$("[data-jour]").forEach((b) => b.addEventListener("click", () => { jour = T.plus(jour, +b.dataset.jour); peindreService(); }));
  $$("[data-service-btn]").forEach((b) => b.addEventListener("click", () => { service = b.dataset.serviceBtn; peindreService(); }));
  $("[data-fermer-service]").addEventListener("click", () => { const x = T.blocages(), k = `${jour}|${service}`; if (x[k]) delete x[k]; else x[k] = true; T.garderBlocages(x); peindreService(); });

  // Une table prise au téléphone, ou des clients qui passent la porte sans réserver
  const ajout = $("[data-ajout]");
  $("[data-ajouter]").addEventListener("click", () => {
    $("[data-heures]").innerHTML = creneaux().map((h) => `<option value="${h}">${heure(h)}</option>`).join("");
    ajout.hidden = !ajout.hidden; if (!ajout.hidden) ajout.elements.nom.focus();
  });
  $("[data-annuler]").addEventListener("click", () => (ajout.hidden = true));
  ajout.addEventListener("submit", (ev) => {
    ev.preventDefault(); const f = ajout.elements;
    T.ajouter({ nom: f.nom.value.trim(), tel: f.tel.value.trim(), date: jour, service, heure: f.heure.value, adultes: Math.max(1, +f.adultes.value || 1), enfants: Math.max(0, +f.enfants.value || 0), source: f.source.value,
      statut: f.source.value === "sur place" ? "arrivee" : "attendue" });
    ajout.reset(); ajout.hidden = true; peindreService();
  });

  /* ───────── Les tarifs ───────── */
  const ft = $("[data-tarifs]");
  let vacances = [];
  function chargerTarifs() {
    const t = T.reglages(); vacances = (t.vacances || []).map((v) => ({ ...v }));
    for (const k of ["semaine.midi", "semaine.soir", "weekend.midi", "weekend.soir"]) { const [a, b] = k.split("."); ft.elements[k].value = t[a][b]; }
    ft.elements.enfant.value = t.enfant; ft.elements.naanSup.value = t.naanSup ?? "";
    ft.elements.vendrediSoir.checked = t.fortSoir.includes(5); ft.elements.feries.checked = !!t.feries; ft.elements.veilles.checked = !!t.veilles;
    peindreVacances(); peindreQuinzaine();
  }
  function peindreVacances() {
    const ul = $("[data-vacances]");
    if (!vacances.length) { ul.innerHTML = `<li>Aucune période : les vacances restent au tarif normal.</li>`; return; }
    ul.replaceChildren(...vacances.map((v, i) => {
      const li = el("li", "", `<span></span><button type="button">Retirer</button>`);
      $("span", li).textContent = `${v.nom} : du ${fmt(v.du, { day: "numeric", month: "long", year: "numeric" })} au ${fmt(v.au, { day: "numeric", month: "long", year: "numeric" })}`;
      $("button", li).addEventListener("click", () => { vacances.splice(i, 1); peindreVacances(); });
      return li;
    }));
  }
  $("[data-vac-ajouter]").addEventListener("click", () => {
    const [nom, du, au] = ["nom", "du", "au"].map((k) => $(`[data-vac="${k}"]`));
    if (!du.value || !au.value || au.value < du.value) { $("[data-tarifs-etat]").textContent = "Il manque une date de début et une date de fin, dans cet ordre."; return; }
    vacances.push({ nom: nom.value.trim() || "Vacances", du: du.value, au: au.value }); vacances.sort((a, b) => a.du.localeCompare(b.du));
    nom.value = du.value = au.value = ""; $("[data-tarifs-etat]").textContent = ""; peindreVacances();
  });
  ft.addEventListener("submit", (ev) => {
    ev.preventDefault(); const e = ft.elements, n = (k) => Math.max(0, +e[k].value || 0);
    T.garderReglages({ semaine: { midi: n("semaine.midi"), soir: n("semaine.soir") }, weekend: { midi: n("weekend.midi"), soir: n("weekend.soir") }, enfant: n("enfant"),
      naanSup: e.naanSup.value === "" ? null : n("naanSup"), fortSoir: e.vendrediSoir.checked ? [5, 6, 0] : [6, 0], feries: e.feries.checked, veilles: e.veilles.checked, vacances });
    $("[data-tarifs-etat]").textContent = "Enregistré dans ce navigateur. Les prix du site public ne changent pas.";
    peindreQuinzaine(); peindreService();
  });
  $("[data-origine]").addEventListener("click", () => { T.oublierReglages(); chargerTarifs(); peindreService(); $("[data-tarifs-etat]").textContent = "Tarifs d’origine rétablis."; });
  function peindreQuinzaine() {
    $("[data-eq-quinzaine]").innerHTML = Array.from({ length: 14 }, (_, i) => {
      const k = T.plus(AUJ.cle, i), tm = T.type(k, "midi"), ts = T.type(k, "soir");
      const pourquoi = [tm.raison, ts.raison].find((r) => !["semaine", "week-end", "vendredi soir"].includes(r)) || "";
      return `<div><b>${fmt(k, { weekday: "short", day: "numeric", month: "short" })}</b><span class="${tm.type === "weekend" ? "fort" : ""}">Midi ${euros(T.prix(k, "midi"))}</span><span class="${ts.type === "weekend" ? "fort" : ""}">Soir ${euros(T.prix(k, "soir"))}</span><small>${pourquoi}</small></div>`;
    }).join("");
  }

  /* ───────── Les messages ───────── */
  function peindreMessages() {
    const suivante = T.resas().filter((r) => T.tient(r) && r.date >= AUJ.cle).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure))[0]
      || { nom: "Sofia M.", date: AUJ.cle, heure: "20:00", adultes: 4, enfants: 0, petits: 0 };
    const prenom = suivante.nom.trim().split(/\s+/)[0], quand = `${fmt(suivante.date, { weekday: "long", day: "numeric", month: "long" })} à ${heure(suivante.heure)}`, n = T.compte(suivante);
    const M = [
      ["Tout de suite", "La confirmation", `Kashmir Village : c’est noté, ${prenom}. ${quand}, ${n} ${n > 1 ? "personnes" : "personne"}. 252 route des Trois-Lucs, Marseille 11e. Un empêchement ? Répondez ANNULER.`, "Le client a une trace, l’équipe n’a rien à saisir."],
      ["La veille, à 18 h", "Le rappel", `Kashmir Village : on vous attend demain à ${heure(suivante.heure)}, table pour ${n}. Répondez OUI pour confirmer, NON pour libérer la table.`, "Moins de tables vides : une table libérée la veille se redonne."],
      ["Si la table est libérée", "La liste d’attente", `Kashmir Village : une table pour ${n} vient de se libérer ${quand}. Elle est à vous pendant 15 minutes : répondez OUI.`, "Les soirs complets, personne ne décroche pour rappeler les clients."],
      ["Le lendemain", "Le mot de remerciement", `Merci d’être venus, ${prenom}. Si le Village vous a plu, deux lignes sur Google nous aident beaucoup : [lien vers la fiche Google].`, "La note Google monte avec les clients contents, pas seulement avec les mécontents."],
    ];
    $("[data-messages]").replaceChildren(...M.map(([q, titre, texte, pourquoi]) => {
      const c = el("article", "eq-msg", `<p class="quand">${q}</p><h2>${titre}</h2><blockquote></blockquote><p class="pourquoi">${pourquoi}</p>`);
      $("blockquote", c).textContent = texte; return c;
    }));
  }

  /* ───────── Onglets, mise en route ───────── */
  $$("[data-onglet]").forEach((b) => b.addEventListener("click", () => {
    $$("[data-onglet]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $$("[data-vue]").forEach((v) => (v.hidden = v.dataset.vue !== b.dataset.onglet));
    if (b.dataset.onglet === "messages") peindreMessages();
    if (b.dataset.onglet === "tarifs") chargerTarifs();
  }));
  $("[data-vider]").addEventListener("click", () => {
    try { ["kv.resas", "kv.blocages", "kv.tarifs", "kv.exemples"].forEach((k) => localStorage.removeItem(k)); } catch { /* rien à effacer */ }
    semer(); chargerTarifs(); peindreService();
  });
  addEventListener("storage", peindreService); // une réservation faite sur le site, dans un autre onglet, apparaît ici
  semer(); chargerTarifs(); peindreService();
})();
