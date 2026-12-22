/* Kashmir Village — les tarifs et le carnet de réservations, partagés par le site et par l'écran de l'équipe.
   Quel tarif s'applique un jour donné (semaine, week-end, jour férié, veille, vacances), et ce que la maquette
   garde en mémoire dans ce navigateur : réservations de démonstration, créneaux fermés, réglages du patron. */
(() => {
  "use strict";
  const KV = window.KV;
  // Le site public ne lit rien dans le navigateur : les visiteurs voient toujours les prix de data.js.
  // Seul l’écran de l’équipe (sans fenêtre de réservation) relit ses réglages.
  const publique = !!document.querySelector("[data-resa]");
  const lire = (k, def) => { if (publique) return def; try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée : la maquette reste utilisable */ } };

  /* ───────── Dates : une clé « AAAA-MM-JJ » par jour ───────── */
  const cle = (d) => d.toISOString().slice(0, 10);
  const dateDe = (k) => new Date(k + "T00:00:00Z");
  const plus = (k, n) => { const d = dateDe(k); d.setUTCDate(d.getUTCDate() + n); return cle(d); };

  /* ───────── Jours fériés français : les dates fixes, et celles qui suivent Pâques ───────── */
  const memo = {};
  function feries(Y) {
    if (memo[Y]) return memo[Y];
    const a = Y % 19, b = Math.floor(Y / 100), c = Y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    const paques = cle(new Date(Date.UTC(Y, mois - 1, jour)));
    return (memo[Y] = {
      [`${Y}-01-01`]: "jour de l’An", [plus(paques, 1)]: "lundi de Pâques", [`${Y}-05-01`]: "1er mai", [`${Y}-05-08`]: "8 mai",
      [plus(paques, 39)]: "Ascension", [plus(paques, 50)]: "lundi de Pentecôte", [`${Y}-07-14`]: "14 juillet", [`${Y}-08-15`]: "15 août",
      [`${Y}-11-01`]: "Toussaint", [`${Y}-11-11`]: "11 novembre", [`${Y}-12-25`]: "Noël",
    });
  }
  const ferie = (k) => feries(+k.slice(0, 4))[k] || null;

  /* ───────── Quel tarif, et pourquoi ───────── */
  const reglages = () => ({ ...KV.tarifs, ...lire("kv.tarifs", {}) });
  function type(k, service) {
    const t = reglages(), j = dateDe(k).getUTCDay();
    if (t.feries && ferie(k)) return { type: "weekend", raison: ferie(k) };
    if (service === "soir" && t.veilles && ferie(plus(k, 1))) return { type: "weekend", raison: "veille de jour férié" };
    if ((service === "midi" ? t.fortMidi : t.fortSoir).includes(j)) return { type: "weekend", raison: j === 5 ? "vendredi soir" : "week-end" };
    const vac = (t.vacances || []).find((v) => k >= v.du && k <= v.au);
    if (vac) return { type: "weekend", raison: vac.nom.toLowerCase() };
    return { type: "semaine", raison: "semaine" };
  }
  const prix = (k, service) => reglages()[type(k, service).type][service];

  /* ───────── Le carnet (dans ce navigateur seulement) ───────── */
  const resas = () => lire("kv.resas", []);
  const garder = (liste) => ecrire("kv.resas", liste);
  const compte = (r) => r.adultes + r.enfants + (r.petits || 0);
  const tient = (r) => r.statut !== "absente" && r.statut !== "annulee";
  function ajouter(r) {
    const liste = resas();
    liste.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), statut: "attendue", table: "", petits: 0, envies: [], ...r });
    garder(liste);
  }
  const couverts = (k, service, heure) => resas().filter((r) => r.date === k && r.service === service && (!heure || r.heure === heure) && tient(r)).reduce((s, r) => s + compte(r), 0);
  const blocages = () => lire("kv.blocages", {});

  window.KVtarifs = {
    cle, dateDe, plus, ferie, reglages, type, prix, resas, garder, ajouter, couverts, compte, tient, blocages,
    garderBlocages: (b) => ecrire("kv.blocages", b), garderReglages: (t) => ecrire("kv.tarifs", t),
    oublierReglages: () => { try { localStorage.removeItem("kv.tarifs"); } catch { /* rien à oublier */ } },
  };
})();
