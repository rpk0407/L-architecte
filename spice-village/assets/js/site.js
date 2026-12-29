/* Spice Village — site behaviour. No dependencies. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Zenchef speaks the visitor's language when it has it
  const LANGUES = ['fr', 'en', 'es', 'it', 'de', 'pt', 'nl', 'ru', 'cs', 'ja', 'zh', 'el'];
  const LANG = (navigator.languages || [navigator.language || 'fr']).map((l) => String(l).slice(0, 2).toLowerCase()).find((l) => LANGUES.includes(l)) || 'fr';
  const BOOK_URL = `https://bookings.zenchef.com/results?rid=381308&lang=${LANG}`;
  const BOOK_ORIGINE = 'https://bookings.zenchef.com';
  const PHONE = '+33744229136';
  const MAX_ONLINE = 10; // Zenchef: groups above 10 book by phone

  try { sessionStorage.setItem('sv-intro', '1'); } catch (e) { /* private mode */ }

  /* ------------------------------------------------------------------
     Time in Cabriès (Europe/Paris), opening hours, prices
     ------------------------------------------------------------------ */
  // Minutes since midnight, per weekday (0 = Sunday). Lunch first, then dinner.
  const HOURS = {
    0: [[720, 900], [1110, 1350]],
    1: [],
    2: [[720, 870], [1140, 1350]],
    3: [[720, 870], [1140, 1350]],
    4: [[720, 870], [1140, 1350]],
    5: [[720, 870], [1140, 1350]],
    6: [[720, 900], [1110, 1380]],
  };
  const DOW = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const DOW_FULL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MONTHS_FULL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const hm = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
  const hh = (m) => (m % 60 ? hm(m) : `${m / 60}h`);
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`);
  const eur = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);

  const parisFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  let decalage = 0;
  function parisNow() {
    const p = {};
    parisFmt.formatToParts(new Date(Date.now() + decalage)).forEach((x) => { p[x.type] = x.value; });
    const base = day({ y: +p.year, m: +p.month, d: +p.day }, 0);
    base.min = (+p.hour % 24) * 60 + (+p.minute);
    base.sec = base.min * 60 + (+p.second);
    return base;
  }
  // To preview another time of day: ?heure=19:58 shows the site as it is at that time in Cabriès, and the clock runs on from there
  {
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(new URLSearchParams(location.search).get('heure') || '');
    if (m) decalage = ((+m[1]) * 3600 + (+m[2]) * 60 + (+(m[3] || 0)) - parisNow().sec) * 1000;
  }
  function day(b, k) {
    const t = new Date(Date.UTC(b.y, b.m - 1, b.d + k));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay(), iso: t.toISOString().slice(0, 10) };
  }

  // French public holidays (weekend prices apply on holidays and, for dinner, on their eves).
  const holidayCache = {};
  function holidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
    const easter = Date.UTC(y, month - 1, dd);
    const set = new Set(['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map((md) => `${y}-${md}`));
    [1, 39, 50].forEach((o) => set.add(new Date(easter + o * 864e5).toISOString().slice(0, 10)));
    holidayCache[y] = set;
    return set;
  }
  const isHoliday = (dd) => holidays(dd.y).has(dd.iso);

  // Prices from the printed menu.
  function adultPrice(dd, dinner) {
    const hol = isHoliday(dd);
    if (!dinner) return (dd.dow === 0 || dd.dow === 6 || hol) ? 23.90 : 18.90;
    const eve = isHoliday(day(dd, 1));
    return (dd.dow === 5 || dd.dow === 6 || dd.dow === 0 || hol || eve) ? 26.90 : 25.90;
  }

  // Dates with their own offer (none for now): { date: 'AAAA-MM-JJ', soir: true or false, texte: '…' }.
  // For such a service, the booking sheet and the table on the menu card show this text and the phone, never a price.
  const DATES_SPECIALES = [];
  const speciale = (dd, dinner) => DATES_SPECIALES.find((x) => x.date === dd.iso && x.soir === dinner);
  const texteSpecial = (sp) => `${sp.texte} <a href="tel:${PHONE}">07 44 22 91 36</a>`;
  // the number as a link wherever a sentence gives it (format-detection is off: plain text cannot be tapped)
  const lienTel = `<a href="tel:${PHONE}">07\u00a044\u00a022\u00a091\u00a036</a>`;

  // The next services that can still be booked (a service stays bookable until an hour before it closes).
  function upcoming(n) {
    const now = parisNow();
    const out = [];
    for (let k = 0; k < 14 && out.length < n; k++) {
      const dd = day(now, k);
      (HOURS[dd.dow] || []).forEach(([open, close], i) => {
        if (out.length >= n) return;
        if (k === 0 && now.min > close - 60) return;
        out.push({ dd, k, dinner: i === 1, open, close });
      });
    }
    return out;
  }
  function svcName(s, lower) {
    const part = s.dinner ? 'soir' : 'midi';
    let t;
    if (s.k === 0) t = s.dinner ? 'ce soir' : 'ce midi';
    else if (s.k === 1) t = `demain ${part}`;
    else t = `${DOW[s.dd.dow]} ${part}`;
    return lower ? t : cap(t);
  }
  const svcDate = (s) => `${s.dd.d} ${MONTHS[s.dd.m - 1]} · ${hm(s.open)}`;

  // Your table, set on the menu card (how many, which day, which service)
  const MAX_JOURS = 365; // « Autre date » goes one year ahead
  const ecart = (iso) => Math.round((Date.parse(iso) - Date.parse(parisNow().iso)) / 864e5);
  const table = {
    adult: 2, teen: 0, kid: 0, baby: 0, iso: '', dinner: false, touchee: false,
    // how many days from today (negative once the chosen day is over)
    get k() { return this.iso ? ecart(this.iso) : 0; },
    set k(v) { this.iso = day(parisNow(), v).iso; },
  };
  const tablePax = () => table.adult + table.teen + table.kid + table.baby;
  // a service can be booked online until an hour before it closes
  function libre(k, dinner) {
    const now = parisNow();
    const h = HOURS[day(now, k).dow][dinner ? 1 : 0];
    return k >= 0 && !!h && (k > 0 || now.min <= h[1] - 60);
  }
  const svcPour = (k) => (libre(k, table.dinner) ? table.dinner : libre(k, !table.dinner) ? !table.dinner : null);
  // today's services are still running, or about to, but it is too late to book them online
  function tropTard() {
    const now = parisNow(), h = HOURS[now.dow];
    return !!h.length && !libre(0, false) && !libre(0, true) && now.min < h[h.length - 1][1];
  }
  // today was asked for, and nothing is left to book online for it
  const jourFini = () => !hors && table.k === 0 && HOURS[parisNow().dow].length > 0 && !libre(0, false) && !libre(0, true);
  // the chosen service can still be booked online
  const peutPartir = () => table.k <= MAX_JOURS && libre(table.k, table.dinner);
  // Until the visitor chooses, the table follows the next service. A day that is over, or whose services are,
  // gives way to the next one; a closed day stays, and says so.
  function normaliser() {
    const k = table.k, ouvre = HOURS[day(parisNow(), k).dow].length > 0;
    if (!table.touchee || !table.iso || k < 0 || k > MAX_JOURS || (ouvre && svcPour(k) === null)) {
      const s = upcoming(1)[0];
      if (s) { table.k = s.k; table.dinner = s.dinner; }
      return;
    }
    const sv = svcPour(k);
    if (sv !== null) table.dinner = sv;
  }
  function dateDite(dd) {
    const an = dd.y !== parisNow().y ? ` ${dd.y}` : '';
    return `${DOW_FULL[dd.dow]} ${dd.d === 1 ? '1er' : dd.d} ${MONTHS_FULL[dd.m - 1]}${an}`;
  }
  let hors = false; // a date typed outside the year that can be booked
  // why the chosen day cannot go further, or nothing
  function blocage(dd) {
    if (hors) return `Choisissez une date entre aujourd’hui et le ${dateDite(day(parisNow(), MAX_JOURS))}.`;
    return HOURS[dd.dow].length ? '' : `Le restaurant est fermé le ${DOW_FULL[dd.dow]} : choisissez un autre jour.`;
  }
  // « Autre date »: the same control in the booking sheet and on the menu card
  function peindreAutre(boite, dehors) {
    const champ = $('input', boite), now = parisNow();
    champ.min = now.iso;
    champ.max = day(now, MAX_JOURS).iso;
    boite.classList.toggle('est-choisie', dehors);
    $('[data-autre-choix]', boite).textContent = dehors ? dateDite(day(now, table.k)) : '';
    if (document.activeElement !== champ) champ.value = dehors ? table.iso : '';
  }
  function lireAutre(champ) {
    if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(champ.value)) return false; // still being typed
    const k = ecart(champ.value);
    hors = k < 0 || k > MAX_JOURS;
    if (!hors) table.iso = champ.value;
    table.touchee = true;
    return true;
  }
  // a plain left click is ours; with a key held, or another button, the browser does what it always does
  const simple = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  function tableSvc() {
    const dd = day(parisNow(), table.k);
    const h = HOURS[dd.dow][table.dinner ? 1 : 0] || [0, 0];
    return { dd, k: table.k, dinner: table.dinner, open: h[0], close: h[1] };
  }
  // which line of the menu a service uses: the week price or the week-end one
  const typeDe = (dd, dinner) => (adultPrice(dd, dinner) > (dinner ? 25.90 : 18.90) ? 'weekend' : 'semaine');

  /* ------------------------------------------------------------------
     Live status (hero pill + hours card) and today's row
     ------------------------------------------------------------------ */
  // Short: “Ouvert jusqu’à 22h30”, “Ouvre à 19h”, “Rouvre mercredi à 12h”
  function etatCourt() {
    const now = parisNow();
    const today = HOURS[now.dow];
    for (const [o, c] of today) if (now.min >= o && now.min < c) return { state: 'open', text: `Ouvert jusqu’à ${hh(c)}` };
    const later = today.find(([o]) => now.min < o);
    if (later) return { state: 'soon', text: `Ouvre à ${hh(later[0])}`, dans: later[0] - now.min };
    for (let k = 1; k < 8; k++) {
      const dd = day(now, k), h = HOURS[dd.dow];
      if (h.length) return { state: 'closed', text: `Rouvre ${DOW_FULL[dd.dow]} à ${hh(h[0][0])}` };
    }
    return { state: 'closed', text: 'Fermé' };
  }
  function status() {
    const s = etatCourt();
    return s.dans ? { ...s, text: `${s.text} · dans ${dur(s.dans)}` } : s;
  }
  function renderStatus() {
    const s = status();
    $$('[data-status]').forEach((el) => {
      el.classList.toggle('pill--closed', s.state === 'closed');
      el.classList.toggle('pill--soon', s.state === 'soon');
      const t = $('[data-status-text]', el);
      if (t) t.textContent = s.text;
    });
    const now = parisNow();
    $$('tr[data-day]').forEach((tr) => {
      const today = +tr.dataset.day === now.dow;
      tr.classList.toggle('is-today', today);
      $$('td', tr).forEach((td, k) => {
        const h = HOURS[now.dow][k];
        td.classList.toggle('en-cours', today && !!h && now.min >= h[0] && now.min < h[1]);
      });
    });
  }
  renderStatus();
  setInterval(renderStatus, 30000);

  /* ------------------------------------------------------------------
     Dialog helper (animated open/close, Escape, backdrop click)
     ------------------------------------------------------------------ */
  const canDialog = typeof HTMLDialogElement === 'function';
  function openDialog(d) {
    if (!canDialog || d.open) return;
    d.showModal();
    root.classList.add('has-dialog');
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('is-open')));
    fab && fab.classList.remove('is-on');
  }
  function closeDialog(d) {
    if (!d.open) return;
    d.classList.remove('is-open');
    const done = () => {
      d.close();
      if (!$$('dialog[open]').length) root.classList.remove('has-dialog');
      updateFab();
    };
    if (reduce) done(); else setTimeout(done, 420);
  }
  $$('dialog').forEach((d) => {
    d.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(d); });
    // a click beside the sheet closes it, except on the Zenchef step: the visitor may be typing there
    d.addEventListener('click', (e) => { if (e.target === d && !(d === sheet && d.dataset.step === '2')) closeDialog(d); });
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => closeDialog(d)));
  });

  /* ------------------------------------------------------------------
     Booking sheet (Zenchef booking page, prefilled with pax + day)
     ------------------------------------------------------------------ */
  const sheet = $('[data-book-sheet]');
  let frame = sheet && $('[data-book-frame]', sheet);
  const loading = sheet && $('[data-book-loading]', sheet);
  const summary = sheet && $('[data-book-summary]', sheet);
  const newtab = sheet && $('[data-book-newtab]', sheet);
  const attenteTexte = sheet && $('[data-book-attente]', sheet);
  const LENT_APRES = 8000;
  let attente = 0, enRetard = false;
  // a fresh iframe rather than a new address in the old one: nothing is added to the back button's history
  function viderCadre() {
    clearTimeout(attente);
    const neuf = frame.cloneNode(false);
    neuf.removeAttribute('src');
    frame.replaceWith(neuf);
    frame = neuf;
    loading.classList.remove('is-done');
  }
  function lent() {
    clearTimeout(attente);
    enRetard = true;
    attenteTexte.innerHTML = `Le module met du temps à répondre. <a href="${newtab.href.replace(/&/g, '&amp;')}" target="_blank" rel="noopener">Ouvrez-le dans un nouvel onglet</a> ou appelez le <a class="book__tel" href="tel:${PHONE}">07 44 22 91 36</a>.`;
  }
  function charger(url) {
    viderCadre();
    enRetard = false;
    attenteTexte.textContent = 'Chargement du module de réservation…';
    if (!navigator.onLine) { lent(); return; }
    attente = setTimeout(lent, LENT_APRES);
    frame.src = url;
  }
  if (frame) {
    // The module says it is ready. “load” is not enough: a blocked or refused frame fires it too.
    addEventListener('message', (e) => {
      if (e.origin !== BOOK_ORIGINE || e.source !== frame.contentWindow) return;
      let m = e.data;
      if (typeof m === 'string') { try { m = JSON.parse(m); } catch (err) { return; } }
      if (!m || m.type !== 'zcf-bookings-navigated') return;
      clearTimeout(attente);
      enRetard = false;
      loading.classList.add('is-done');
    });
    sheet.addEventListener('close', () => {
      if (sheet.open) return;
      viderCadre();
      root.classList.remove('has-dialog');
      updateFab();
      if (history.state && history.state.sv === 'resa') history.back(); // our own entry, and only ours
    });
    // Back closes the sheet and stays on the page
    if (history.state && history.state.sv === 'resa') history.replaceState(null, '');
    addEventListener('popstate', () => { if (sheet.open) closeDialog(sheet); });
    const enAttente = () => sheet.open && sheet.dataset.step === '2' && !loading.classList.contains('is-done');
    addEventListener('offline', () => { if (enAttente()) lent(); });
    addEventListener('online', () => { if (enAttente()) charger(newtab.href); });
  }
  // a double tap must not land on whatever has just appeared under the finger
  let bougeA = -1e9;
  if (sheet) sheet.addEventListener('click', (e) => {
    if (performance.now() - bougeA < 400) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  function bookUrl(pax, iso) {
    let u = BOOK_URL;
    if (pax) u += `&pax=${pax}`;
    if (iso) u += `&day=${iso}`;
    return u;
  }
  // Step 1, on this site: who comes, which day, which service, and what it will cost.
  // Step 2, on the restaurant's Zenchef page, already set for that table: the hour and the contact details.
  const prep = sheet && $('[data-book-prep]', sheet);
  const PRIX_TABLE = { teen: 18.90, kid: 12.90, baby: 0 };
  const LIGNES = [['adult', 'Adultes', '13 ans et plus'], ['teen', 'Ados', '10 à 12 ans'], ['kid', 'Enfants', '3 à 9 ans'], ['baby', 'Petits', 'moins de 3 ans']];
  const MAX_PREP = 30;
  const tableDit = () => { table.touchee = true; hors = false; document.dispatchEvent(new CustomEvent('sv:table')); };
  // where a “Réserver” link goes by itself: Zenchef set for the table, or the phone for a group
  function majLiens() {
    let iso = table.iso;
    if (!table.touchee || !peutPartir()) { const s = upcoming(1)[0]; iso = s ? s.dd.iso : ''; }
    const url = tablePax() > MAX_ONLINE ? `tel:${PHONE}` : bookUrl(tablePax(), iso);
    $$('[data-book]').forEach((a) => a.setAttribute('href', url));
  }
  let avis = ''; // said once, when time has passed over the chosen service

  function squelette() {
    prep.innerHTML = `
      <div class="bp__corps">
        <div data-bp-haut></div>
        <label class="autre" data-bp-autre><span class="autre__nom">Autre date</span><input type="date" required><span class="autre__choix" data-autre-choix aria-live="polite"></span></label>
        <div data-bp-bas></div>
      </div>
      <div class="bp__pied"></div>`;
  }
  function peindrePrep(garde) {
    if (!$('.bp__corps', prep)) squelette();
    normaliser();
    const now = parisNow();
    const debut = libre(0, false) || libre(0, true) ? 0 : 1;
    const dd = day(now, table.k), pa = adultPrice(dd, table.dinner), pax = tablePax(), groupe = pax > MAX_ONLINE;
    const prix = { adult: pa, ...PRIX_TABLE };
    const bloc = blocage(dd), sp = bloc ? null : speciale(dd, table.dinner);
    const somme = LIGNES.reduce((t, [k]) => t + table[k] * prix[k], 0);
    const defile = $('.bp__jours', prep) ? $('.bp__jours', prep).scrollLeft : 0;
    const compte = ([k, nom, age]) => `
      <div class="bp__compte"><span><b>${nom}</b><small>${age}${sp ? '' : ` · ${prix[k] ? eur(prix[k]) : 'gratuit'}`}</small></span>
        <span class="bp__pas"><button type="button" data-bp-pas="${k}" data-d="-1" aria-label="Un de moins : ${nom}" ${table[k] <= (k === 'adult' ? 1 : 0) ? 'disabled' : ''}>−</button>
        <output aria-label="${nom}">${table[k]}</output>
        <button type="button" data-bp-pas="${k}" data-d="1" aria-label="Un de plus : ${nom}" ${pax >= MAX_PREP ? 'disabled' : ''}>+</button></span></div>`;
    const jours = Array.from({ length: 14 }, (_, j) => {
      const k = debut + j, d = day(now, k), sv = svcPour(k), ferme = sv === null;
      return `<button type="button" class="bp__jour" data-bp-jour="${k}" aria-pressed="${k === table.k}" ${ferme ? 'disabled' : ''} aria-label="${DOW_FULL[d.dow]} ${d.d} ${MONTHS_FULL[d.m - 1]}${ferme ? ', fermé' : ''}">
        <span>${k === 0 ? 'auj.' : DOW[d.dow]}</span><b>${d.d}</b><em>${ferme ? 'fermé' : speciale(d, sv) ? '—' : eur(adultPrice(d, sv))}</em></button>`;
    }).join('');
    const service = (soir) => {
      const h = HOURS[dd.dow][soir ? 1 : 0];
      return `<button type="button" class="bp__svc" data-bp-svc="${soir ? 'soir' : 'midi'}" aria-pressed="${!!h && soir === table.dinner}" ${libre(table.k, soir) ? '' : 'disabled'}>
        <b>${soir ? 'Soir' : 'Midi'}</b><span>${h ? `${hh(h[0])} – ${hh(h[1])}` : 'fermé'}</span><em>${h && !speciale(dd, soir) ? `${eur(adultPrice(dd, soir))} par adulte` : ''}</em></button>`;
    };
    const quand = `${dateDite(dd)}, ${table.dinner ? 'le soir' : 'le midi'}`;
    const personnes = `${pax} ${pax > 1 ? 'personnes' : 'personne'}`;
    $('[data-bp-haut]', prep).innerHTML = `
        <h3>Combien serez-vous&nbsp;?</h3>
        <div class="bp__comptes">${LIGNES.map(compte).join('')}</div>
        <h3>Quel jour&nbsp;?</h3>
        <div class="bp__jours">${jours}</div>
        ${tropTard() ? `<p class="bp__groupe">Pour aujourd’hui, il est trop tard pour réserver en ligne&nbsp;: appelez le ${lienTel}.</p>` : ''}`;
    peindreAutre($('[data-bp-autre]', prep), table.k < debut || table.k >= debut + 14);
    $('[data-bp-bas]', prep).innerHTML = `
        <h3>Midi ou soir&nbsp;?</h3>
        <div class="bp__svcs">${service(false)}${service(true)}</div>
        ${groupe && !bloc ? `<p class="bp__groupe"><b>Plus de ${MAX_ONLINE} personnes : réservation par téléphone.</b> Indiquez au restaurant&nbsp;: ${personnes}, ${quand}.</p>` : ''}`;
    const aller = 'Choisir l’heure<svg aria-hidden="true"><use href="#i-arrow"/></svg>';
    const bouton = bloc ? `<a class="btn btn--gold bp__go" role="link" aria-disabled="true" data-bp-go>${aller}</a>`
      : groupe ? `<a class="btn btn--gold bp__go" href="tel:${PHONE}">Appeler le 07 44 22 91 36</a>`
        : `<a class="btn btn--gold bp__go" href="${bookUrl(pax, dd.iso).replace(/&/g, '&amp;')}" target="_blank" rel="noopener" data-bp-go>${aller}</a>`;
    $('.bp__pied', prep).innerHTML = `
        ${avis ? `<p class="bp__groupe" role="status">${avis}</p>` : ''}
        ${bloc ? `<p class="bp__groupe" role="status">${bloc}</p>`
    : `<p class="bp__total"><span>${personnes} · ${quand}${sp ? '' : '<small>À régler sur place, hors boissons</small>'}</span>${sp ? '' : `<b>${eur(somme)}</b>`}</p>
        ${sp ? `<p class="bp__groupe">${texteSpecial(sp)}</p>` : ''}`}
        ${bouton}`;
    $('.bp__jours', prep).scrollLeft = defile;
    majLiens();
    if (garde) { const el = $(garde, prep); if (el) el.focus({ preventScroll: true }); }
  }
  function etape(n) {
    sheet.dataset.step = n;
    bougeA = performance.now();
    $('.book__in', sheet).scrollTop = 0;
    $$('[data-book-step]', sheet).forEach((li) => { li.classList.toggle('is-on', +li.dataset.bookStep === n); });
  }
  function versZenchef() {
    const pax = tablePax(), svc = tableSvc(), url = bookUrl(pax, svc.dd.iso);
    newtab.href = url;
    if (frame.getAttribute('src') !== url || enRetard) charger(url);
    const sp = speciale(svc.dd, svc.dinner);
    summary.textContent = `${pax} ${pax > 1 ? 'personnes' : 'personne'}, ${dateDite(svc.dd)}. Choisissez une heure ${svc.dinner ? 'du soir' : 'du midi'} (${hh(svc.open)}\u00a0–\u2060\u00a0${hh(svc.close)}), puis laissez vos coordonnées.`;
    if (sp) summary.insertAdjacentHTML('beforeend', `<span>${texteSpecial(sp)}</span>`);
    etape(2);
  }
  if (prep) {
    squelette();
    $('[data-bp-autre] input', prep).addEventListener('input', (e) => {
      if (!lireAutre(e.target)) return;
      avis = jourFini() ? 'Il est trop tard pour réserver en ligne aujourd’hui. Voici le prochain service.' : '';
      document.dispatchEvent(new CustomEvent('sv:table'));
      peindrePrep();
    });
    prep.addEventListener('click', (e) => {
      const pas = e.target.closest('[data-bp-pas]'), jour = e.target.closest('[data-bp-jour]'), svc = e.target.closest('[data-bp-svc]'), go = e.target.closest('[data-bp-go]');
      if (pas || jour || svc) avis = '';
      if (pas) {
        const k = pas.dataset.bpPas;
        table[k] = clamp(table[k] + +pas.dataset.d, k === 'adult' ? 1 : 0, MAX_PREP);
        if (tablePax() > MAX_PREP) table[k]--;
        tableDit(); peindrePrep(`[data-bp-pas="${k}"][data-d="${pas.dataset.d}"]:not(:disabled), [data-bp-pas="${k}"]:not(:disabled)`);
      } else if (jour && !jour.disabled) { table.k = +jour.dataset.bpJour; tableDit(); peindrePrep(`[data-bp-jour="${table.k}"]`); }
      else if (svc && !svc.disabled) { table.dinner = svc.dataset.bpSvc === 'soir'; tableDit(); peindrePrep(`[data-bp-svc="${svc.dataset.bpSvc}"]`); }
      else if (go && go.hasAttribute('href') && simple(e)) {
        e.preventDefault();
        if (!peutPartir()) { perime(); return; }
        versZenchef();
        $('[data-book-edit]', sheet).focus();
      }
    });
    $('[data-book-edit]', sheet).addEventListener('click', () => { etape(1); peindrePrep('.bp__go'); });
    newtab.addEventListener('click', (e) => { if (table.k < 0) { e.preventDefault(); perime(); } });
  }
  // the chosen service is over: back to the table, set on the next one
  function perime() {
    avis = 'Ce service n’est plus réservable en ligne. Voici le prochain.';
    table.touchee = false;
    viderCadre();
    newtab.href = BOOK_URL;
    etape(1);
    peindrePrep('.bp__go');
  }
  // direct: the table was already set on the menu card, so the sheet opens on step 2
  let preconnecte = false;
  function openBooking({ direct } = {}) {
    if (!preconnecte) { // the connection to Zenchef starts while the table is being chosen
      preconnecte = true;
      const lien = document.createElement('link');
      lien.rel = 'preconnect';
      lien.href = BOOK_ORIGINE;
      document.head.appendChild(lien);
    }
    avis = '';
    hors = false;
    normaliser();
    if (direct && tablePax() <= MAX_ONLINE && peutPartir()) versZenchef(); else { etape(1); peindrePrep(); }
    openDialog(sheet);
    $('.bp__corps', prep).scrollTop = 0;
    if (!history.state || history.state.sv !== 'resa') history.pushState({ sv: 'resa' }, '');
  }

  /* ------------------------------------------------------------------
     Hero: six photos that take turns, like a story. They play on their
     own; as soon as someone touches them, the visitor decides.
     ------------------------------------------------------------------ */
  const hero = $('[data-hero]');
  const next = () => upcoming(1)[0];

  // Price pill: the adult price of the next service, and when it is
  function renderAccroche() {
    const s = next();
    if (!s) return;
    const quand = $('[data-quand]');
    const txt = eur(adultPrice(s.dd, s.dinner));
    $$('[data-prix-now]').forEach((prix) => { // the hero's price pill and the phone bar
      if (prix.textContent === txt) return;
      prix.textContent = txt;
      prix.classList.remove('roule'); void prix.offsetWidth; prix.classList.add('roule');
    });
    if (quand) quand.textContent = svcName(s, true);
  }
  renderAccroche();
  setInterval(renderAccroche, 60000);

  if (hero) {
    const volets = $$('[data-volet]', hero);
    const fils = $$('[data-fil] i', hero);
    const rail = $('[data-rail]', hero);
    const mot = $('[data-mot]', hero);
    const narrow = matchMedia('(max-width: 699px)');
    const DUREE = 6000;
    let cur = 0, timer = null, sortie = null, auto = !reduce, inView = true;
    const thumbs = volets.map((v, i) => {
      const img = $('img', v);
      const b = document.createElement('button');
      b.type = 'button';
      const plaque = $('.plaque', v);
      b.setAttribute('aria-label', plaque ? `${plaque.textContent} : ${img.alt}` : img.alt);
      b.innerHTML = `<img src="${(img.getAttribute('src') || img.dataset.src).replace('.webp', '-sm.webp')}" alt="" loading="lazy" decoding="async">`;
      b.addEventListener('click', () => show(i, true));
      rail.appendChild(b);
      return b;
    });
    const ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
    const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg>';
    const pause = document.createElement('button');
    pause.type = 'button';
    pause.className = 'hero__pause';
    rail.appendChild(pause);
    const paintPause = () => {
      pause.innerHTML = auto ? ICON_PAUSE : ICON_PLAY;
      pause.setAttribute('aria-label', auto ? 'Mettre les images en pause' : 'Faire défiler les images');
    };
    paintPause();
    pause.addEventListener('click', () => {
      auto = !auto;
      paintPause();
      show(cur);
    });

    function show(i, byHand) {
      if (byHand) { auto = false; paintPause(); }
      const before = cur;
      cur = (i + volets.length) % volets.length;
      poser(volets[cur]); // reached before the page finished loading: its photo comes now
      if (before !== cur) { // the photo we leave stays underneath while the new one wipes over it
        volets.forEach((v) => v.classList.remove('sort'));
        volets[before].classList.add('sort');
        clearTimeout(sortie);
        sortie = setTimeout(() => volets[before].classList.remove('sort'), 1300);
      }
      volets.forEach((v, k) => v.classList.toggle('est-vu', k === cur));
      thumbs.forEach((b, k) => b.setAttribute('aria-current', String(k === cur)));
      fils.forEach((f, k) => { f.classList.toggle('fait', k < cur); f.classList.remove('en-cours'); });
      hero.classList.remove('joue');
      void hero.offsetWidth; // restart the progress line
      if (fils[cur]) fils[cur].classList.add('en-cours');
      const duree = +(narrow.matches ? volets[cur].dataset.duree : volets[cur].dataset.dureeLarge) || DUREE;
      hero.style.setProperty('--duree', `${duree}ms`);
      clearTimeout(timer);
      const play = auto && inView && !document.hidden;
      hero.classList.toggle('joue', play);
      if (play) timer = setTimeout(() => show(cur + 1), duree);
    }

    // Tap or click: left third goes back, the rest goes forward
    volets.forEach((v) => v.addEventListener('click', (e) => {
      if (swiped) { swiped = false; return; }
      const r = v.getBoundingClientRect();
      show(cur + (e.clientX - r.left < r.width * 0.3 ? -1 : 1), true);
    }));
    let sx = null, swiped = false;
    hero.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') sx = e.clientX; });
    hero.addEventListener('pointerup', (e) => {
      if (sx === null) return;
      const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 50) { swiped = true; show(cur + (dx < 0 ? 1 : -1), true); }
    });
    rail.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      show(cur + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1), true);
      thumbs[cur].focus();
    });

    // Pause when nobody is looking
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => {
        const was = inView;
        inView = en.intersectionRatio > 0.35;
        if (was !== inView && hero.classList.contains('is-in')) show(cur);
      }, { threshold: [0, 0.35, 0.6] }).observe(hero);
    }
    document.addEventListener('visibilitychange', () => { if (hero.classList.contains('is-in')) show(cur); });

    // Photos 2 to 6 wait for the rest of the page (data-src): the first one, the styles and the script come first
    function poser(v) {
      const i = $('img[data-src]', v);
      if (!i) return;
      i.srcset = i.dataset.srcset;
      i.src = i.dataset.src;
      delete i.dataset.src;
    }
    const charger = () => volets.forEach(poser);
    if (document.readyState === 'complete') charger(); else addEventListener('load', charger);

    // Entrance: after the neon intro on a first visit, straight away otherwise
    const enter = () => {
      hero.classList.add('is-in');
      if (mot) mot.classList.add('est-pose');
      show(0);
    };
    if (root.classList.contains('intro-on') && !reduce) setTimeout(enter, 1750); else requestAnimationFrame(enter);
  }

  // Every “Réserver” button opens the booking sheet, set for the next service.
  $$('[data-book]').forEach((a) => a.addEventListener('click', (e) => {
    // without <dialog>, the link itself goes to Zenchef, already set for the table
    if (!canDialog || !prep || !simple(e)) return;
    e.preventDefault();
    // once the visitor has set a table on the menu card, every button books that table
    fermerIle();
    openBooking();
  }));

  /* ------------------------------------------------------------------
     L’île, as on the Kashmir Village site. The header says what the
     Village is doing right now, and what you just did. It opens on the
     day's card: where to go, the price of the service you pick, and the
     three things people come for. A 2px line along its foot is the day.
     ------------------------------------------------------------------ */
  const hdr = $('[data-hdr]');
  const ileBouton = $('[data-ile-bouton]');
  const ileTexte = $('[data-ile-texte]');
  const voletIle = $('[data-ile-volet]');
  const cadran = $('[data-cadran]');
  const onglets = $('[data-onglets]');
  const choix = $('[data-choix]');
  const rejouer = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  const fond = document.createElement('div');
  fond.className = 'fond-ile';
  document.body.appendChild(fond);
  const voix = document.createElement('p'); // what the island announces, for screen readers too
  voix.className = 'sr-only';
  voix.setAttribute('aria-live', 'polite');
  document.body.appendChild(voix);
  let etatIle = '', annonce = null, minuterieIle = 0, soirChoisi = null;

  function ecrireIle() {
    const t = annonce || etatIle;
    if (ileTexte && t && ileTexte.textContent !== t) { ileTexte.textContent = t; rejouer(ileTexte, 'change'); }
  }
  // A few words in the island (“Adresse copiée”), then back to the time of day
  function annoncer(t, ms = 2800) {
    annonce = t;
    voix.textContent = t;
    ecrireIle();
    clearTimeout(minuterieIle);
    minuterieIle = setTimeout(() => { annonce = null; ecrireIle(); }, ms);
  }

  // Digits that roll to their new value, one after the other, like a counter
  const BANDE = '<i>0</i><i>1</i><i>2</i><i>3</i><i>4</i><i>5</i><i>6</i><i>7</i><i>8</i><i>9</i>';
  function rouler(cible, apres) {
    const avant = cible.dataset.v || cible.textContent;
    cible.dataset.v = apres;
    if (reduce || !avant || avant === apres) { cible.textContent = apres; return; }
    const n = Math.max(avant.length, apres.length);
    const a = avant.padStart(n, '\0'), b = apres.padStart(n, '\0');
    const vu = document.createElement('span');
    vu.setAttribute('aria-hidden', 'true');
    const bandes = [];
    [...b].forEach((c, i) => {
      if (c === '\0') return;
      if (!/\d/.test(c)) { vu.append(c); return; }
      const cas = document.createElement('span');
      cas.className = 'rouleau__case';
      const bande = document.createElement('span');
      bande.className = 'rouleau__bande';
      bande.innerHTML = BANDE;
      bande.style.setProperty('--v', /\d/.test(a[i]) ? a[i] : 0);
      bande.style.transitionDelay = `${(n - i) * 40}ms`;
      cas.appendChild(bande);
      vu.appendChild(cas);
      bandes.push([bande, c]);
    });
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = apres;
    cible.replaceChildren(vu, sr);
    // Abril Fatface has no tabular figures: each window takes the width of the digit leaving it,
    // then eases to the width of the digit arriving, so the settled price keeps its natural spacing
    const larg = chasses(cible);
    bandes.forEach(([bande, c]) => { bande.parentNode.style.width = `${larg[bande.style.getPropertyValue('--v')]}em`; });
    void cible.offsetWidth;
    bandes.forEach(([bande, c]) => {
      bande.style.setProperty('--v', c);
      bande.parentNode.style.transitionDelay = bande.style.transitionDelay;
      bande.parentNode.style.width = `${larg[c]}em`;
    });
  }
  // the width of each digit, in em, in the font of the element the digits roll in
  function chasses(el) {
    const m = document.createElement('span');
    m.setAttribute('aria-hidden', 'true');
    m.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
    el.appendChild(m);
    const fs = parseFloat(getComputedStyle(m).fontSize) || 16;
    const larg = {};
    for (let d = 0; d < 10; d++) { m.textContent = String(d); larg[d] = +(m.getBoundingClientRect().width / fs).toFixed(4); }
    m.remove();
    return larg;
  }

  // Le cadran: from 11h to midnight, today's services in gold, a dot for the time it is in Cabriès
  function peindreCadran(now) {
    if (!cadran) return;
    const d0 = 660, d1 = 1440, h = HOURS[now.dow];
    const pc = (m) => `${(clamp((m - d0) / (d1 - d0), 0, 1) * 100).toFixed(2)}%`;
    if (cadran.dataset.jour !== String(now.dow)) {
      cadran.dataset.jour = now.dow;
      cadran.replaceChildren();
      h.forEach(([o, c]) => {
        const i = document.createElement('i');
        i.style.left = pc(o);
        i.style.width = `calc(${pc(c)} - ${pc(o)})`;
        cadran.appendChild(i);
      });
      cadran.appendChild(document.createElement('b'));
    }
    $$('i', cadran).forEach((i, k) => i.classList.toggle('en-cours', now.min >= h[k][0] && now.min < h[k][1]));
    const point = $('b', cadran);
    point.style.left = pc(now.min);
    point.hidden = now.min < d0;
  }

  // The day's card: today while a service is still to come, otherwise the next day the Village opens
  function jourFiche() {
    const now = parisNow();
    for (let k = 0; k < 8; k++) {
      const dd = day(now, k), h = HOURS[dd.dow];
      if (h.length && !(k === 0 && now.min >= h[h.length - 1][1])) return { dd, k, h, now };
    }
    return null;
  }
  function peindreFiche() {
    const f = choix && jourFiche();
    if (!f) return;
    const { dd, k, h, now } = f;
    const soir = soirChoisi !== null ? soirChoisi : k === 0 && now.min >= h[0][1];
    const [o, c] = h[soir ? 1 : 0];
    const date = `${DOW_FULL[dd.dow]} ${dd.d} ${MONTHS_FULL[dd.m - 1]}`;
    const jour = $('[data-fiche-jour]');
    jour.textContent = k === 0 ? 'Aujourd’hui' : k === 1 ? 'Demain' : cap(DOW_FULL[dd.dow]);
    const sm = document.createElement('small');
    sm.textContent = k > 1 ? `${dd.d} ${MONTHS_FULL[dd.m - 1]}` : date;
    jour.appendChild(sm);
    $('[data-fiche-etat]').textContent = status().text;
    choix.classList.toggle('est-soir', soir);
    $$('button', choix).forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.ficheSvc === '1') === soir)));
    rouler($('[data-fiche-prix]'), eur(adultPrice(dd, soir)));
    $('[data-fiche-heures]').textContent = `${hh(o)}\u00a0–\u00a0${hh(c)}`;
  }
  if (choix) choix.addEventListener('click', (e) => {
    const x = e.target.closest('button');
    if (!x) return;
    const soir = x.dataset.ficheSvc === '1';
    if (soir === choix.classList.contains('est-soir')) return;
    soirChoisi = soir;
    peindreFiche();
    annoncer(soir ? 'Tarif du soir' : 'Tarif du midi');
  });

  function majIle() {
    const s = etatCourt();
    if (ileBouton) {
      ileBouton.classList.toggle('pill--closed', s.state === 'closed');
      ileBouton.classList.toggle('pill--soon', s.state === 'soon');
    }
    etatIle = s.text;
    ecrireIle();
    peindreCadran(parisNow());
    peindreFiche();
  }

  function ouvrirIle(oui) {
    if (!hdr || !ileBouton || !voletIle) return;
    hdr.classList.toggle('est-ouverte', oui);
    fond.classList.toggle('est-la', oui);
    ileBouton.setAttribute('aria-expanded', String(oui));
    voletIle.inert = !oui;
    if (oui) { peindreFiche(); setLang(false); }
    updateFab(); // the booking bar steps aside while the card is open
  }
  function fermerIle() { if (hdr && hdr.classList.contains('est-ouverte')) ouvrirIle(false); }
  if (ileBouton && voletIle) {
    ileBouton.addEventListener('click', () => ouvrirIle(!hdr.classList.contains('est-ouverte')));
    fond.addEventListener('click', () => ouvrirIle(false));
    voletIle.addEventListener('click', (e) => { if (e.target.closest('a')) ouvrirIle(false); });
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !hdr.classList.contains('est-ouverte')) return;
      const dedans = voletIle.contains(document.activeElement);
      ouvrirIle(false);
      if (dedans) ileBouton.focus();
    });
  }

  const lang = $('[data-lang]');
  function setLang(open) {
    if (!lang) return;
    $('button', lang).setAttribute('aria-expanded', String(open));
    $('ul', lang).hidden = !open;
  }
  if (lang) {
    const btn = $('button', lang), list = $('ul', lang);
    btn.addEventListener('click', () => { if (list.hidden) fermerIle(); setLang(list.hidden); });
    document.addEventListener('click', (e) => { if (!lang.contains(e.target)) setLang(false); });
    lang.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setLang(false); btn.focus(); } });
  }

  // Where you are in the page: the lowest section whose top has passed under the island lights up
  const navLiens = $$('[data-nav]');
  // the footer link lands on the note, already open
  $$('a[href="#annuler"]').forEach((a) => a.addEventListener('click', () => { const d = $('#annuler'); if (d) d.open = true; }));
  const rubriques = [...new Set(navLiens.map((x) => x.hash))].map((h) => $(h)).filter(Boolean);
  const finOuverture = $('[data-enseigne]') || hero;
  let actives = null, enAttente = false;
  function surDefilement() {
    enAttente = false;
    if (!hdr) return;
    hdr.classList.toggle('is-scrolled', scrollY > 40);
    // on phones the sections come as chips under the name, once the opening scene is behind you
    if (finOuverture) hdr.classList.toggle('a-passe', finOuverture.getBoundingClientRect().bottom < 140);
    const seuil = innerWidth < 900 ? 170 : 140;
    const hauts = rubriques.map((r) => r.getBoundingClientRect().top);
    let haut = -Infinity;
    hauts.forEach((t) => { if (t <= seuil && t > haut) haut = t; });
    const ici = rubriques.filter((_, i) => hauts[i] === haut).map((r) => `#${r.id}`);
    const cle = ici.join();
    if (cle === actives) return;
    actives = cle;
    navLiens.forEach((x) => x.setAttribute('aria-current', String(ici.includes(x.hash))));
    const o = onglets && $('a[aria-current="true"]', onglets);
    if (o && onglets.scrollWidth > onglets.clientWidth) onglets.scrollTo({ left: o.offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' });
  }
  addEventListener('scroll', () => { if (!enAttente) { enAttente = true; requestAnimationFrame(surDefilement); } }, { passive: true });
  addEventListener('resize', surDefilement);
  surDefilement();
  majIle();
  setInterval(majIle, 30000);

  /* ------------------------------------------------------------------
     The hour of the service. The hero says until when the Village is open, or when
     it opens again, and its button books the next service that can still be booked.
     When a service opens or ends under the visitor's eyes, the status, the price
     and the island follow at once.
     ------------------------------------------------------------------ */
  const hTitre = $('[data-h-titre]'), accroche = $('.accroche');
  function phase() {
    const now = parisNow(), today = HOURS[now.dow];
    for (const [o, c] of today) {
      if (now.min >= o && now.min < c) return { nom: c - now.min <= 60 ? 'dernier' : 'ouvert', o, c };
    }
    const later = today.find(([o]) => now.min < o);
    if (later) return { nom: later[0] - now.min <= 30 ? 'bientot' : 'avant', o: later[0], c: later[1] };
    for (let k = 1; k < 8; k++) {
      const dd = day(now, k), h = HOURS[dd.dow];
      if (h.length) return { nom: 'ferme', o: h[0][0], jour: k === 1 ? 'demain' : DOW_FULL[dd.dow], nomJour: DOW_FULL[dd.dow] };
    }
    return { nom: 'ferme', o: 720, jour: 'demain', nomJour: 'mardi' };
  }
  // mot and phrase: the line above « À volonté »
  const MOTS = {
    avant: (p) => ({ mot: 'On dresse le buffet.', phrase: `Ouverture à ${hh(p.o)}.` }),
    bientot: (p) => ({ mot: 'C’est presque l’heure.', phrase: `On ouvre à ${hh(p.o)}.` }),
    ouvert: (p) => ({ mot: 'C’est servi.', phrase: `Jusqu’à ${hh(p.c)}.` }),
    dernier: (p) => ({ mot: 'Le service se termine bientôt.', phrase: `On ferme à ${hh(p.c)}.` }),
    ferme: (p) => ({ mot: `À ${p.jour} midi.`, phrase: `On rouvre ${p.nomJour} à ${hh(p.o)}.` }),
  };
  // “ce midi”, “demain soir”, “mardi midi”: the service the button books
  function pourQuand(s) {
    const part = s.dinner ? 'soir' : 'midi';
    if (s.k === 0) return `ce ${part}`;
    return `${s.k === 1 ? 'demain' : DOW_FULL[s.dd.dow]} ${part}`;
  }
  let cle = '';
  function battre() {
    const p = phase(), s = next(), quand = s ? pourQuand(s) : '';
    const c = `${p.nom}|${p.o}|${p.jour || ''}|${quand}`;
    if (c === cle) return;
    const premiere = !cle, nouvellePhase = cle.split('|')[0] !== p.nom;
    cle = c;
    const t = MOTS[p.nom](p);
    root.dataset.phase = p.nom;
    if (hTitre) hTitre.textContent = etatCourt().text;
    $$('[data-h-mot]').forEach((x) => { x.textContent = t.mot; });
    $$('[data-h-phrase]').forEach((x) => { x.textContent = t.phrase; });
    $$('[data-cta]').forEach((x) => { x.innerHTML = quand ? `Réserver <span class="pour">pour </span>${quand}` : 'Réserver une table'; });
    if (premiere) return;
    renderStatus(); renderAccroche(); majIle();
    if (nouvellePhase) {
      if (!reduce && accroche) rejouer(accroche, 'bascule');
      annoncer(t.mot);
    }
  }
  battre();
  setInterval(battre, 30000);

  // A tab or a sheet left open across a cut-off or midnight, or a phone that slept: nothing past stays on offer
  const moment = () => `${parisNow().iso}:${libre(0, false)}:${libre(0, true)}`;
  let dernierMoment = moment();
  function rafraichir() {
    renderStatus(); renderAccroche(); majIle(); battre();
    const m = moment();
    if (m === dernierMoment) return;
    dernierMoment = m;
    const ouverte = sheet && sheet.open;
    // on the Zenchef step the visitor may be typing: for today, Zenchef decides; only a day that is over sends them back
    const perdu = ouverte && (sheet.dataset.step === '2' ? table.k < 0 : table.touchee && !peutPartir());
    document.dispatchEvent(new CustomEvent('sv:temps'));
    if (perdu && HOURS[day(parisNow(), table.k).dow].length) perime();
    else if (ouverte && sheet.dataset.step === '1') peindrePrep();
    majLiens();
  }
  setInterval(rafraichir, 15000);
  addEventListener('pageshow', rafraichir);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) rafraichir(); });

  /* ------------------------------------------------------------------
     Floating “Réserver une table”
     ------------------------------------------------------------------ */
  const fab = $('[data-fab]');
  const barre = $('[data-barre]'); // the same button, as a bar, on phones
  let heroVisible = true, footerVisible = false, sceneCovers = false, tableVisible = false;
  function updateFab() {
    // never two booking buttons on screen: the bar steps aside while "Votre table" and its own button are in view
    const on = !heroVisible && !footerVisible && !sceneCovers && !tableVisible && !$$('dialog[open]').length && !(hdr && hdr.classList.contains('est-ouverte'));
    if (fab) fab.classList.toggle('is-on', on);
    if (barre) barre.classList.toggle('is-on', on);
  }
  if ((fab || barre) && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; updateFab(); }, { rootMargin: '0px 0px -35% 0px' }).observe(hero);
    const ftr = $('.ftr');
    if (ftr) new IntersectionObserver(([en]) => { footerVisible = en.isIntersecting; updateFab(); }).observe(ftr);
    const tbl = $('[data-table]');
    if (tbl) new IntersectionObserver(([en]) => { tableVisible = en.isIntersecting; updateFab(); }, { rootMargin: '0px 0px -12% 0px' }).observe(tbl);
  }

  /* ------------------------------------------------------------------
     L'enseigne: one scroll, one camera move. The whole photo starts as a
     card, grows to fill the screen, the camera goes into the neon, the
     neon lights up, and the four essentials rise on that movement.
     ------------------------------------------------------------------ */
  const ens = $('[data-enseigne]');
  if (ens && !reduce) {
    const scene = $('[data-ens-scene]', ens);
    const photo = $('[data-ens-photo]', ens);
    const img = $('img', photo);
    const nuit = $('[data-ens-nuit]', ens);
    const halo = $('[data-ens-halo]', ens);
    const intro = $('[data-ens-intro]', ens);
    const cartes = $$('[data-ens-cartes] li', ens);
    const lerp = (a, b, t) => a + (b - a) * t;
    const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
    const inOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const out = (t) => 1 - Math.pow(1 - t, 3);
    const AR = 1220 / 1587; // the photo, portrait
    const FX = .51, FY = .56; // the neon sign, in the photo
    let W = 0, H = 0, wide = true, card = null, iw = 0, ih = 0, s0 = 1, t1 = null, zoom = 1.5, near = false, raf = 0, lit = false;

    ens.classList.add('is-anime');
    img.loading = 'eager';

    function measure() {
      W = scene.clientWidth;
      H = scene.clientHeight;
      wide = W >= 900;
      // At full screen the photo covers the stage, centred on the sign
      iw = Math.max(W, H * AR);
      ih = iw / AR;
      img.style.width = `${iw}px`;
      img.style.height = `${ih}px`;
      t1 = { x: clamp(W / 2 - FX * iw, W - iw, 0), y: clamp(H / 2 - FY * ih, H - ih, 0) };
      // At the start the whole photo sits in a card
      if (wide) {
        const hx = clamp(W * .042, 20, 64);
        const ch = Math.min(H * .76, (W * .42) / AR);
        const cw = ch * AR;
        card = { l: W - hx - cw - W * .04, t: (H - ch) / 2 + 14, w: cw, h: ch };
        zoom = 1.5;
      } else {
        intro.style.transform = '';
        const top = intro.offsetTop + intro.offsetHeight + 22;
        const room = H - top - Math.max(18, H * .04);
        const ch = Math.max(200, Math.min(room, (W * .8) / AR));
        const cw = ch * AR;
        card = { l: (W - cw) / 2, t: top + Math.max(0, (room - ch) / 2), w: cw, h: ch };
        zoom = 2;
      }
      s0 = card.w / iw;
      draw();
    }

    function draw() {
      raf = 0;
      const r = ens.getBoundingClientRect();
      const run = ens.offsetHeight - H;
      const p = run > 0 ? clamp(-r.top / run, 0, 1) : 0;

      // 1. The card grows to the whole screen
      const a = inOut(seg(p, 0, .36));
      const l = lerp(card.l, 0, a), t = lerp(card.t, 0, a);
      const rr = lerp(card.l + card.w, W, a), bb = lerp(card.t + card.h, H, a);
      photo.style.clipPath = `inset(${t.toFixed(1)}px ${(W - rr).toFixed(1)}px ${(H - bb).toFixed(1)}px ${l.toFixed(1)}px round ${lerp(28, 0, a).toFixed(1)}px)`;

      // 2. Then the camera goes into the neon
      let s, x, y;
      if (a < 1) {
        s = lerp(s0, 1, a); x = lerp(card.l, t1.x, a); y = lerp(card.t, t1.y, a);
      } else {
        const z = inOut(seg(p, .36, .72));
        const fx = t1.x + FX * iw, fy = t1.y + FY * ih;
        s = lerp(1, zoom, z); x = fx - s * FX * iw; y = fy - s * FY * ih;
      }
      img.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(4)})`;

      // The neon is dim at first, lights up as the photo fills the screen, then the room darkens for the cards
      nuit.style.opacity = (lerp(.5, .1, a) + .52 * out(seg(p, .6, .86))).toFixed(3);
      halo.style.opacity = (lerp(.15, 1, out(seg(p, .26, .42))) * lerp(1, .7, seg(p, .72, 1))).toFixed(3);
      if (p > .28 && !lit) { lit = true; halo.classList.remove('allume'); void halo.offsetWidth; halo.classList.add('allume'); }
      if (p < .2) lit = false;

      // The text steps aside as the photo grows
      const k = out(seg(p, .02, .2));
      intro.style.opacity = (1 - k).toFixed(3);
      intro.style.transform = wide ? `translate(${(-k * 60).toFixed(1)}px, -50%)` : `translateY(${(-k * 48).toFixed(1)}px)`;
      intro.style.visibility = k >= 1 ? 'hidden' : '';

      // 3. The essentials rise on the zoom, one after the other
      cartes.forEach((c, i) => {
        const e = out(seg(p, .54 + i * .06, .78 + i * .06));
        c.style.opacity = clamp(e * 1.6, 0, 1).toFixed(3);
        c.style.transform = `translateY(${((1 - e) * H * .42).toFixed(1)}px) rotate(${((1 - e) * (i % 2 ? 5 : -5)).toFixed(2)}deg)`;
      });

      // The floating booking button steps back while the cards are on screen
      const covers = near && p > .5 && r.bottom > H * .5;
      if (covers !== sceneCovers) { sceneCovers = covers; updateFab(); }
    }
    const ask = () => { if (near && !raf) raf = requestAnimationFrame(draw); };
    new IntersectionObserver(([en]) => {
      near = en.isIntersecting;
      if (!near && sceneCovers) { sceneCovers = false; updateFab(); }
      ask();
    }, { rootMargin: '100% 0px' }).observe(ens);
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', measure);
    measure();
  }

  /* ------------------------------------------------------------------
     Reveals, curtains, words lighting up
     ------------------------------------------------------------------ */
  const revealables = $$('[data-reveal], [data-curtain]');
  if ('IntersectionObserver' in window && !reduce) {
    revealables.forEach((el) => {
      const sibs = Array.from(el.parentElement.children).filter((c) => c.matches('[data-reveal], [data-curtain]'));
      const i = sibs.indexOf(el);
      if (i > 0) el.style.setProperty('--d', `${Math.min(i, 5) * 0.09}s`);
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .12 });
    revealables.forEach((el) => io.observe(el));
  } else {
    revealables.forEach((el) => el.classList.add('is-in'));
  }

  /* ------------------------------------------------------------------
     Les feuilles: as a sheet comes up, the section it covers steps back a
     little and dims, like a card going under the next one. Tied to the
     scroll, never on the pinned enseigne nor the ribbon; with reduced
     motion nothing moves.
     ------------------------------------------------------------------ */
  const paires = $$('.feuille').map((f) => {
    let sous = f.previousElementSibling;
    if (sous && sous.tagName === 'MAIN') sous = sous.lastElementChild; // the footer covers "Revenez."
    // a light section only dims a little: a dark veil would turn its cream grey
    return sous && !sous.matches('.enseigne, .marquee') ? { f, sous, p: -1, voile: null, ombre: sous.matches('.surface-cream') ? .2 : .42 } : null;
  }).filter(Boolean);
  if (paires.length && !reduce) {
    paires.forEach((x) => {
      x.sous.classList.add('recule');
      x.voile = document.createElement('i');
      x.voile.className = 'voile';
      x.voile.setAttribute('aria-hidden', 'true');
      x.sous.appendChild(x.voile);
    });
    let fraf = 0;
    const reculer = () => {
      fraf = 0;
      const vh = innerHeight, y = scrollY;
      // read everything, then write: where the sheet is, and where the top of the section under it is
      const mes = paires.map((x) => [x.f.getBoundingClientRect().top, x.sous.offsetTop - y]);
      paires.forEach((x, i) => {
        const [haut, sousHaut] = mes[i];
        // it only steps back once its own top has left the screen, so no gap ever opens above it
        const libre = clamp(-sousHaut / (vh * .25), 0, 1);
        const p = Math.round(clamp((vh - haut) / vh, 0, 1) * libre * 400) / 400;
        if (p === x.p) return;
        x.p = p;
        x.sous.style.transform = p > 0 ? `scale(${(1 - p * .035).toFixed(4)})` : '';
        x.sous.style.willChange = p > 0 && p < 1 ? 'transform' : '';
        x.voile.style.opacity = (p * x.ombre).toFixed(3);
      });
    };
    addEventListener('scroll', () => { if (!fraf) fraf = requestAnimationFrame(reculer); }, { passive: true });
    addEventListener('resize', () => { if (!fraf) fraf = requestAnimationFrame(reculer); });
    reculer();
  }

  /* Photos drift a little inside their frames as you go past: depth, not movement. */
  const profonds = $$('[data-profondeur]');
  if (profonds.length && !reduce && 'IntersectionObserver' in window) {
    const vus = new Set();
    let praf = 0;
    const deriver = () => {
      praf = 0;
      const vh = innerHeight;
      const mesures = [...vus].map((f) => [f, f.getBoundingClientRect()]);
      mesures.forEach(([f, r]) => {
        const p = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
        const img = f.querySelector('img');
        if (img) img.style.translate = `0 ${(-p * f.dataset.profondeur).toFixed(2)}%`;
      });
    };
    const io2 = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? vus.add(e.target) : vus.delete(e.target)));
      if (!praf) praf = requestAnimationFrame(deriver);
    }, { rootMargin: '15% 0px' });
    profonds.forEach((f) => io2.observe(f));
    addEventListener('scroll', () => { if (vus.size && !praf) praf = requestAnimationFrame(deriver); }, { passive: true });
  }

  const words = $('[data-words]');
  if (words && !reduce) {
    const parts = words.textContent.trim().split(/\s+/);
    words.setAttribute('aria-label', words.textContent.trim());
    words.innerHTML = parts.map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
    const spans = $$('.w', words);
    let wraf = 0;
    const light = () => {
      wraf = 0;
      const r = words.getBoundingClientRect();
      const p = clamp((innerHeight * .88 - r.top) / (r.height + innerHeight * .4), 0, 1);
      const n = Math.round(p * spans.length);
      spans.forEach((s, i) => s.classList.toggle('on', i < n));
    };
    addEventListener('scroll', () => { if (!wraf) wraf = requestAnimationFrame(light); }, { passive: true });
    light();
  }

  /* ------------------------------------------------------------------
     Le buffet: la table tournante, as on the Kashmir Village site. One
     plate per stop. Drag it, click a plate, use the arrows, the tabs or
     the keyboard; the plate in front is the stop you read about below.
     ------------------------------------------------------------------ */
  const plateau = $('[data-plateau]');
  const escales = $$('[data-escales] .escale');
  if (plateau && escales.length) {
    const zone = $('[data-assiettes]', plateau);
    const tablist = $('[data-escales-onglets]');
    const etiquette = $('[data-plateau-tag]', plateau);
    const cercle = $('.plateau__cercle', plateau);
    const N = escales.length, PAS = 360 / N, DEPART = 1; // the table opens on the grill
    let angle = -DEPART * PAS, vitesse = 0, cible = angle, tire = false, enMarche = false, devant = -1, aBouge = false;
    const ongletsTable = [];
    const assiettes = escales.map((esc, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'assiette';
      b.tabIndex = -1;
      b.setAttribute('aria-hidden', 'true');
      if (esc.dataset.photo) {
        b.style.setProperty('--pos', esc.dataset.pos || '50% 50%');
        b.style.setProperty('--zoom', esc.dataset.zoom || '1');
        b.innerHTML = `<img src="${esc.dataset.photo}" alt="" draggable="false" decoding="async">`;
      } else {
        b.classList.add('assiette--mot');
        b.innerHTML = '<img class="assiette__sceau" src="assets/img/logo-monogram-ink.webp" alt="" draggable="false"><b></b><small></small>';
        $('b', b).textContent = esc.dataset.mot || '';
        $('small', b).textContent = esc.dataset.sous || '';
      }
      b.addEventListener('click', () => { if (!aBouge) aller(i); });
      zone.appendChild(b);
      const t = document.createElement('button');
      t.type = 'button';
      t.id = `onglet-${esc.id}`;
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-controls', esc.id);
      t.textContent = esc.dataset.onglet;
      t.addEventListener('click', () => aller(i));
      t.addEventListener('keydown', (e) => {
        const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: N - 1 }[e.key];
        if (k === undefined) return;
        e.preventDefault();
        aller(k);
        ongletsTable[(k + N) % N].focus();
      });
      tablist.appendChild(t);
      ongletsTable.push(t);
      esc.setAttribute('role', 'tabpanel');
      esc.setAttribute('aria-labelledby', t.id);
      esc.tabIndex = 0;
      esc.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (d && e.target === esc) { e.preventDefault(); aller(devant + d); escales[(devant + N) % N].focus(); }
      });
      return b;
    });
    const norme = (x) => ((x + 180) % 360 + 360) % 360 - 180;
    function placer() {
      const rayon = cercle.offsetWidth / 2;
      assiettes.forEach((b, i) => {
        const phi = norme(i * PAS + angle), rad = (phi * Math.PI) / 180, pres = Math.max(0, Math.cos(rad));
        const x = rayon * Math.sin(rad), y = rayon * (1 - Math.cos(rad)), sc = 0.46 + 0.54 * Math.pow(pres, 2.4);
        b.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${sc.toFixed(3)}) rotate(${(phi * 0.9).toFixed(2)}deg)`;
        b.style.zIndex = String(Math.round(pres * 10));
        b.style.filter = `brightness(${(0.5 + 0.5 * Math.pow(pres, 5)).toFixed(3)})`;
        b.style.visibility = Math.abs(phi) > 118 ? 'hidden' : 'visible';
      });
    }
    function tic() {
      if (!tire) { // a spring: it overshoots a little and settles, like a lazy Susan let go
        const ecart = cible - angle;
        vitesse += ecart * 0.085;
        vitesse *= 0.72;
        angle += vitesse;
        if (Math.abs(ecart) < 0.02 && Math.abs(vitesse) < 0.02) { angle = cible; vitesse = 0; enMarche = false; }
      }
      placer();
      const i = ((Math.round(-angle / PAS) % N) + N) % N;
      if (i !== devant) montrer(i);
      if (enMarche || tire) requestAnimationFrame(tic);
    }
    const lancer = () => { if (!enMarche) { enMarche = true; requestAnimationFrame(tic); } };
    function aller(i) {
      i = ((i % N) + N) % N;
      cible = angle + norme(-i * PAS - angle);
      if (reduce) { angle = cible; placer(); montrer(i); return; }
      lancer();
    }
    function montrer(i) {
      devant = i;
      const esc = escales[i];
      escales.forEach((x, k) => { x.hidden = k !== i; });
      ongletsTable.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
      assiettes.forEach((b, k) => b.classList.toggle('est-devant', k === i));
      etiquette.textContent = esc.dataset.tag || '';
      etiquette.hidden = !esc.dataset.tag;
      rejouer(esc, 'change');
      rejouer(etiquette, 'change');
      const t = ongletsTable[i];
      if (tablist.scrollWidth > tablist.clientWidth) tablist.scrollTo({ left: t.offsetLeft - tablist.offsetLeft - 20, behavior: reduce ? 'auto' : 'smooth' });
    }
    $$('[data-tourner]', plateau).forEach((b) => b.addEventListener('click', () => aller(devant + +b.dataset.tourner)));
    // Pull it: one plate's width moves it one stop; a quick flick keeps it turning
    let x0 = 0, a0 = 0, xDernier = 0, tDernier = 0;
    plateau.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('.plateau__fleche')) return;
      tire = true; aBouge = false; x0 = xDernier = e.clientX; a0 = angle; tDernier = e.timeStamp; vitesse = 0;
      plateau.classList.add('se-tire');
      lancer();
    });
    addEventListener('pointermove', (e) => {
      if (!tire) return;
      const dx = e.clientX - x0, taille = assiettes[0].offsetWidth || 300, rayon = cercle.offsetWidth / 2;
      if (Math.abs(dx) > 6) aBouge = true;
      angle = a0 + (dx / (taille * 0.8)) * PAS;
      vitesse = ((e.clientX - xDernier) / rayon) * 57.3 * (16 / Math.max(1, e.timeStamp - tDernier));
      xDernier = e.clientX; tDernier = e.timeStamp;
    });
    const lacher = () => {
      if (!tire) return;
      tire = false;
      plateau.classList.remove('se-tire');
      let pas = Math.round((angle + vitesse * 6) / PAS);
      const depart = Math.round(a0 / PAS), dx = xDernier - x0;
      if (pas === depart && Math.abs(dx) > 50) pas += Math.sign(dx); // a clear gesture always turns at least one stop
      cible = pas * PAS;
      lancer();
      setTimeout(() => { aBouge = false; }, 60);
    };
    addEventListener('pointerup', lacher);
    addEventListener('pointercancel', lacher);
    // Two fingers sideways on a trackpad turn the table; up and down still scrolls the page
    let repos = 0;
    plateau.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      tire = true;
      angle -= (e.deltaX / ((assiettes[0].offsetWidth || 300) * 0.9)) * PAS;
      lancer();
      clearTimeout(repos);
      repos = setTimeout(() => { tire = false; cible = Math.round(angle / PAS) * PAS; lancer(); }, 110);
    }, { passive: false });
    addEventListener('resize', placer);
    placer();
    montrer(DEPART);
    // The first time it comes into view, the table makes a third of a turn and stops
    if (!reduce && 'IntersectionObserver' in window) {
      new IntersectionObserver(([en], o) => {
        if (!en.isIntersecting) return;
        angle = cible + PAS * 1.6;
        lancer();
        o.disconnect();
      }, { threshold: 0.35 }).observe(plateau);
    }
  }

  /* ------------------------------------------------------------------
     Les bannières (Kashmir Village): the photo opens like a curtain,
     settles in a slow zoom and drifts a little as you scroll
     ------------------------------------------------------------------ */
  const bannieres = $$('[data-banniere]');
  if (bannieres.length) {
    if (reduce) {
      bannieres.forEach((x) => x.classList.add('est-vu'));
    } else {
      let braf = 0;
      const deriver = () => {
        braf = 0;
        const H = innerHeight;
        bannieres.forEach((x) => {
          const r = x.getBoundingClientRect();
          if (r.bottom < -80 || r.top > H + 80) return;
          // a closed curtain hides the banner from IntersectionObserver, so it opens from here,
          // once a good part of it is on screen
          if (!x.classList.contains('est-vu') && Math.min(r.bottom, H) - Math.max(r.top, 0) > Math.min(r.height, H) * 0.28) x.classList.add('est-vu');
          x.style.setProperty('--d', clamp((r.top + r.height / 2 - H / 2) / H, -1, 1).toFixed(3));
        });
      };
      addEventListener('scroll', () => { if (!braf) braf = requestAnimationFrame(deriver); }, { passive: true });
      deriver();
    }
  }

  /* ------------------------------------------------------------------
     Les repères count up, la devise lights up word by word, Revenez.
     fills the width and lands with its plate (Kashmir Village)
     ------------------------------------------------------------------ */
  const compteurs = $$('[data-compter]');
  compteurs.forEach((x) => { x.dataset.cible = (x.textContent.match(/\d/g) || []).join(''); });
  const compter = (x) => {
    const cible = +x.dataset.cible;
    if (!cible) return;
    const t0 = performance.now(), d = 1400;
    const pas = (t) => {
      const k = clamp((t - t0) / d, 0, 1);
      x.textContent = Math.round(cible * (1 - Math.pow(1 - k, 3))).toLocaleString('fr-FR');
      if (k < 1) requestAnimationFrame(pas);
    };
    requestAnimationFrame(pas);
  };
  if (compteurs.length && !reduce && 'IntersectionObserver' in window) {
    compteurs.forEach((x) => { x.textContent = '0'; });
    const ioC = new IntersectionObserver((es) => es.forEach((en) => {
      if (!en.isIntersecting) return;
      compter(en.target);
      ioC.unobserve(en.target);
    }), { threshold: 0.6 });
    compteurs.forEach((x) => ioC.observe(x));
  }

  const devise = $('[data-devise]');
  if (devise && !reduce) {
    const mots = $$('a', devise);
    let draf = 0;
    const allumer = () => {
      draf = 0;
      const H = innerHeight, r = devise.getBoundingClientRect();
      if (r.bottom < -40 || r.top > H + 40) return;
      const avance = clamp((H * 0.88 - r.top) / (H * 0.5), 0, 1);
      mots.forEach((m, i) => m.classList.toggle('allume', avance >= (i + 1) / (mots.length + 0.5)));
    };
    addEventListener('scroll', () => { if (!draf) draf = requestAnimationFrame(allumer); }, { passive: true });
    allumer();
  } else if (devise) $$('a', devise).forEach((m) => m.classList.add('allume'));

  // The word takes all the room it is given: measured at a known size, then scaled to the width
  const verbes = $$('[data-verbe]');
  function ajuster() {
    verbes.forEach((v) => {
      const mot = $('.verbe__mot', v);
      const dispo = v.clientWidth;
      v.style.fontSize = '100px';
      const large = mot.getBoundingClientRect().width;
      v.style.fontSize = '';
      if (large > 0) v.style.setProperty('--corps', `${Math.floor((dispo / large) * 100 * 0.985)}px`);
    });
  }
  if (verbes.length) {
    ajuster();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajuster);
    let rz = 0;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(ajuster, 120); });
    if (reduce || !('IntersectionObserver' in window)) verbes.forEach((v) => v.classList.add('est-pose'));
    else {
      const ioV = new IntersectionObserver((es) => es.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('est-pose');
        ioV.unobserve(en.target);
      }), { threshold: 0.2 });
      verbes.forEach((v) => ioV.observe(v));
    }
  }

  // The address copies in one gesture; the island says it is done
  $$('[data-copier]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copier);
      annoncer('Adresse copiée');
    } catch (e) {
      annoncer('Rue Albert Manoukian, Cabriès');
    }
  }));

  /* ------------------------------------------------------------------
     Le soir: a spotlight you move over the neon elephant
     ------------------------------------------------------------------ */
  const spot = $('[data-spot]');
  if (spot && !reduce) {
    const setSpot = (x, y) => { spot.style.setProperty('--sx', `${x}%`); spot.style.setProperty('--sy', `${y}%`); };
    if (finePointer) {
      spot.addEventListener('pointermove', (e) => {
        const r = spot.getBoundingClientRect();
        setSpot(((e.clientX - r.left) / r.width * 100).toFixed(1), ((e.clientY - r.top) / r.height * 100).toFixed(1));
      });
    } else {
      // On touch screens the light drifts by itself while the section is on screen.
      let on = false;
      const drift = (t) => { if (!on) return; setSpot((60 + Math.sin(t / 2600) * 22).toFixed(1), (42 + Math.cos(t / 3100) * 12).toFixed(1)); requestAnimationFrame(drift); };
      new IntersectionObserver(([en]) => { const was = on; on = en.isIntersecting; if (on && !was) requestAnimationFrame(drift); }).observe(spot);
    }
  }

  /* ------------------------------------------------------------------
     La carte, as on the Kashmir Village site. On the right, how many you
     are and which day; the bill adds up as you go. On the left, the line
     of the menu your table uses is framed, and the one for the next
     service says when it is. A line of the menu sets the table too.
     ------------------------------------------------------------------ */
  const carte = $('[data-carte]');
  if (carte) {
    const zone = $('[data-table]', carte);
    const rail = $('[data-table-jours]', carte);
    const svcs = $$('[data-table-service]', carte);
    const quand = $('[data-table-quand]', carte);
    const lignes = $('[data-table-lignes]', carte);
    const total = $('[data-table-total]', carte);
    const bouton = $('[data-table-book]', carte);
    const note = $('[data-table-note]', carte);
    const lignesCarte = $$('[data-ligne]', carte);
    const PRIX = { teen: 18.90, kid: 12.90, baby: 0 };
    const autre = $('[data-table-autre]', carte);
    const noteSimple = note.innerHTML;
    const NOMS = { adult: ['adulte', 'adultes'], teen: ['ado', 'ados'], kid: ['enfant', 'enfants'], baby: ['petit', 'petits'] };
    const MIN = { adult: 1, teen: 0, kid: 0, baby: 0 };
    const MAX_TABLE = 30, JOURS = 14;
    let k0 = 0, depart = '';
    zone.hidden = false;

    const code = (dd, dinner) => `${typeDe(dd, dinner)}-${dinner ? 'soir' : 'midi'}`;

    // two weeks of days, from today (or tomorrow, once today's last service is over)
    function batirRail() {
      const now = parisNow();
      const debut = libre(0, false) || libre(0, true) ? 0 : 1;
      const cle = `${now.iso}:${debut}`;
      if (cle === depart) return;
      depart = cle;
      k0 = debut;
      rail.replaceChildren(...Array.from({ length: JOURS }, (_, j) => {
        const k = k0 + j, dd = day(now, k);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tj';
        b.dataset.k = k;
        b.innerHTML = `<span>${k === 0 ? 'auj.' : DOW[dd.dow]}</span><b>${dd.d}</b><em></em>`;
        return b;
      }));
    }

    function peindre() {
      batirRail();
      normaliser();
      const now = parisNow();
      const dd = day(now, table.k);
      const bloc = blocage(dd);

      $$('.tj', rail).forEach((b) => {
        const k = +b.dataset.k, d = day(now, k), s = svcPour(k), ferme = s === null;
        b.disabled = ferme;
        b.setAttribute('aria-pressed', String(k === table.k));
        const aPart = !ferme && !!speciale(d, s);
        b.classList.toggle('fort', !ferme && !aPart && typeDe(d, s) === 'weekend');
        $('em', b).textContent = ferme ? 'fermé' : aPart ? '—' : eur(adultPrice(d, s));
        b.setAttribute('aria-label', `${DOW_FULL[d.dow]} ${d.d} ${MONTHS_FULL[d.m - 1]}${ferme ? ', fermé' : aPart ? '' : `, ${eur(adultPrice(d, s))} par adulte`}`);
      });
      peindreAutre(autre, table.k < k0 || table.k >= k0 + JOURS);
      svcs.forEach((b) => {
        const soir = b.dataset.tableService === 'soir';
        const h = HOURS[dd.dow][soir ? 1 : 0];
        b.disabled = !libre(table.k, soir);
        b.setAttribute('aria-pressed', String(!!h && soir === table.dinner));
        $('span', b).textContent = h ? `${hh(h[0])} – ${hh(h[1])}` : '';
      });

      const pa = adultPrice(dd, table.dinner);
      const prix = { adult: pa, ...PRIX };
      const special = bloc ? null : speciale(dd, table.dinner);
      $$('[data-compte]', carte).forEach((c) => {
        const k = c.dataset.compte;
        $('output', c).textContent = table[k];
        const [moins, plus] = $$('button', c);
        moins.disabled = table[k] <= MIN[k];
        plus.disabled = tablePax() >= MAX_TABLE;
      });
      LIGNES.forEach(([k, , age]) => {
        $(`[data-compte="${k}"] [data-compte-sous]`, carte).textContent = special ? age : `${age} · ${prix[k] ? eur(prix[k]) : 'gratuit'}`;
      });

      quand.textContent = `${dateDite(dd)}, ${table.dinner ? 'le soir' : 'le midi'}`;
      let somme = 0;
      lignes.replaceChildren(...Object.keys(NOMS).filter((k) => table[k]).map((k) => {
        const n = table[k], p = document.createElement('p');
        somme += n * prix[k];
        p.className = 'add';
        p.innerHTML = `<span>${n} ${NOMS[k][n > 1 ? 1 : 0]}${prix[k] ? ` × ${eur(prix[k])}` : ''}</span><b>${prix[k] ? eur(n * prix[k]) : 'gratuit'}</b>`;
        return p;
      }));
      const txt = eur(somme);
      total.closest('.add').hidden = !!(special || bloc);
      if (special || bloc) {
        const p = document.createElement('p');
        p.className = 'table__special';
        p.innerHTML = bloc || texteSpecial(special);
        lignes.replaceChildren(p);
        delete total.dataset.v;
        total.textContent = '';
      } else if (!total.dataset.v) { total.dataset.v = txt; total.textContent = txt; } else rouler(total, txt); // the digits roll

      const groupe = tablePax() > MAX_ONLINE;
      bouton.innerHTML = groupe
        ? `Appeler pour ${tablePax()} personnes<svg aria-hidden="true"><use href="#i-phone"/></svg>`
        : 'Réserver cette table<svg aria-hidden="true"><use href="#i-arrow"/></svg>';
      // a closed day has nowhere to go; a group goes to the phone; everyone else to Zenchef, already set
      if (bloc) bouton.removeAttribute('href');
      else bouton.setAttribute('href', groupe ? `tel:${PHONE}` : bookUrl(tablePax(), dd.iso));
      if (bloc) bouton.setAttribute('aria-disabled', 'true'); else bouton.removeAttribute('aria-disabled');
      if (groupe) bouton.removeAttribute('target'); else bouton.target = '_blank';
      note.classList.toggle('est-groupe', groupe);
      note.innerHTML = groupe && !bloc
        ? `Plus de ${MAX_ONLINE} personnes&nbsp;: appelez le <a href="tel:${PHONE}">07 44 22 91 36</a> et indiquez ${tablePax()} personnes, ${quand.textContent}.`
        : noteSimple + (tropTard() ? ' Pour aujourd’hui, il est trop tard pour réserver en ligne&nbsp;: appelez-nous.' : '');
      majLiens();
      const choix = code(dd, table.dinner);
      lignesCarte.forEach((l) => l.classList.toggle('est-choisie', !special && !bloc && l.dataset.ligne === choix));
    }

    // the line of the next service says when it is: « Ce soir », « Demain midi »…
    function ici() {
      const s = upcoming(1)[0];
      lignesCarte.forEach((l) => {
        const oui = !!s && !speciale(s.dd, s.dinner) && l.dataset.ligne === code(s.dd, s.dinner);
        l.classList.toggle('est-ici', oui);
        let badge = $('.ligne__ici', l);
        if (oui) {
          if (!badge) { badge = document.createElement('em'); badge.className = 'ligne__ici'; $('.ligne__quoi b', l).append(badge); }
          badge.textContent = svcName(s);
        } else if (badge) badge.remove();
      });
    }

    const montrerJour = () => {
      const b = $(`.tj[data-k="${table.k}"]`, rail);
      if (!b) return;
      const x = rail.scrollLeft + b.getBoundingClientRect().left - rail.getBoundingClientRect().left - 40;
      rail.scrollTo({ left: Math.max(0, x), behavior: reduce ? 'auto' : 'smooth' });
    };

    carte.addEventListener('click', (e) => {
      const pas = e.target.closest('[data-pas]');
      const jour = e.target.closest('.tj');
      const svc = e.target.closest('[data-table-service]');
      const ligne = e.target.closest('button[data-ligne]');
      if (pas || jour || svc || ligne) hors = false;
      if (pas) {
        const c = pas.closest('[data-compte]'), k = c.dataset.compte;
        const avant = table[k];
        table[k] = clamp(table[k] + +pas.dataset.pas, MIN[k], MAX_TABLE);
        if (tablePax() > MAX_TABLE) table[k] = avant;
        table.touchee = true;
        peindre();
        rejouer($('output', c), 'pop');
      } else if (jour && !jour.disabled) {
        table.k = +jour.dataset.k;
        table.touchee = true;
        peindre();
        rejouer(jour, 'pop');
      } else if (svc && !svc.disabled) {
        table.dinner = svc.dataset.tableService === 'soir';
        table.touchee = true;
        peindre();
      } else if (ligne) {
        const [type, quand2] = ligne.dataset.ligne.split('-');
        const soir = quand2 === 'soir', now = parisNow();
        for (let k = k0; k < k0 + JOURS; k++) {
          if (libre(k, soir) && !speciale(day(now, k), soir) && typeDe(day(now, k), soir) === type) { table.k = k; table.dinner = soir; break; }
        }
        table.touchee = true;
        peindre();
        montrerJour();
        annoncer(`Votre table : ${quand.textContent}`);
        // on one column, the table is under the menu: bring it into view
        if (matchMedia('(max-width: 999px)').matches) $('#votre-table').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
    });

    bouton.addEventListener('click', (e) => {
      // the link does the rest by itself: the phone for a group, Zenchef without <dialog> or with a key held
      if (!bouton.hasAttribute('href') || tablePax() > MAX_ONLINE || !canDialog || !simple(e)) return;
      e.preventDefault();
      fermerIle();
      openBooking({ direct: true });
    });
    $('input', autre).addEventListener('input', (e) => {
      if (!lireAutre(e.target)) return;
      if (jourFini()) annoncer('Trop tard pour aujourd’hui'); // the table moves on to the next service
      peindre();
    });
    document.addEventListener('sv:table', peindre); // the booking sheet changed the table
    document.addEventListener('sv:temps', () => { peindre(); ici(); });

    peindre();
    ici();
  }

  /* ------------------------------------------------------------------
     Gallery lightbox
     ------------------------------------------------------------------ */
  const lb = $('[data-lightbox]');
  const shots = $$('[data-full]');
  if (lb && shots.length) {
    const img = $('[data-lb-img]', lb), cap = $('[data-lb-cap]', lb);
    let i = 0;
    const show = (k) => {
      i = (k + shots.length) % shots.length;
      const thumb = $('img', shots[i]);
      img.src = shots[i].dataset.full;
      img.alt = thumb.alt;
      cap.textContent = thumb.alt;
    };
    shots.forEach((b, k) => b.addEventListener('click', () => { show(k); openDialog(lb); }));
    $('[data-lb-prev]', lb).addEventListener('click', () => show(i - 1));
    $('[data-lb-next]', lb).addEventListener('click', () => show(i + 1));
    lb.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(i - 1);
      if (e.key === 'ArrowRight') show(i + 1);
    });
    let sx = null;
    lb.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    lb.addEventListener('pointerup', (e) => {
      if (sx === null) return;
      const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    });
  }

  /* ------------------------------------------------------------------
     Contact form (needs an endpoint; without one, says how to reach us)
     ------------------------------------------------------------------ */
  const contact = $('[data-contact]');
  if (contact) {
    const form = $('[data-contact-form]', contact);
    const done = $('[data-contact-done]', form), offline = $('[data-contact-offline]', form);
    const endpoint = (form.dataset.endpoint || '').trim();
    // the button is a mail link: the window opens when <dialog> is there, the mail app otherwise
    $$('[data-open-contact]').forEach((b) => b.addEventListener('click', (e) => {
      if (!canDialog || !simple(e)) return;
      e.preventDefault();
      form.classList.remove('is-sent');
      done.hidden = true;
      form.classList.toggle('is-offline', !endpoint);
      offline.hidden = !!endpoint;
      openDialog(contact);
    }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!endpoint) return;
      if (!form.reportValidity()) return;
      const btn = $('[type="submit"]', form);
      btn.disabled = true;
      try {
        const res = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(Object.fromEntries(new FormData(form))),
        });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        form.classList.add('is-sent');
        done.hidden = false;
      } catch (err) {
        form.classList.add('is-offline');
        offline.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }
  /* ------------------------------------------------------------------
     Fait maison: a day in the kitchen, told by scroll. The scene holds
     while three dishes come out: the photo changes and leans in, the
     steam rises, the seal turns, the step lights up. A step can be
     clicked. Reduced motion: one photo, three steps, nothing moves.
     ------------------------------------------------------------------ */
  const maison = $('[data-maison]');
  if (maison) {
    const piste = $('[data-maison-piste]', maison);
    const photos = $$('[data-maison-photo]', maison);
    const etapes = $$('[data-maison-etapes] li', maison);
    const no = $('[data-maison-no]', maison), jauge = $('[data-maison-jauge]', maison), sceau = $('[data-maison-sceau]', maison);
    let actif = 0;
    const montrer = (i) => {
      if (i === actif) return;
      actif = i;
      photos.forEach((f, k) => f.classList.toggle('est-active', k === i));
      etapes.forEach((li, k) => {
        li.classList.toggle('est-active', k === i);
        const b = $('button', li);
        if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      if (no) no.textContent = `0${i + 1}`;
    };
    if (!reduce && 'IntersectionObserver' in window) {
      maison.classList.add('maison--scene');
      let raf = 0, dedans = false;
      const peindre = () => {
        raf = 0;
        const r = piste.getBoundingClientRect();
        const course = Math.max(1, r.height - innerHeight);
        const p = clamp(-r.top / course, 0, 1);
        const pos = Math.min(2.999, p * 3);
        const i = Math.floor(pos);
        montrer(i);
        photos[i].style.setProperty('--zoom', (1 - (pos - i)).toFixed(3));
        if (jauge) jauge.style.setProperty('--p', p.toFixed(3));
        if (sceau) sceau.style.setProperty('--tour', `${(p * 300).toFixed(1)}deg`);
      };
      const demander = () => { if (dedans && !raf) raf = requestAnimationFrame(peindre); };
      new IntersectionObserver(([e]) => { dedans = e.isIntersecting; demander(); }).observe(piste);
      addEventListener('scroll', demander, { passive: true });
      addEventListener('resize', demander);
      // a click on a step scrolls to its moment in the scene
      etapes.forEach((li, k) => $('button', li).addEventListener('click', () => {
        const top = piste.getBoundingClientRect().top + scrollY;
        const course = piste.offsetHeight - innerHeight;
        scrollTo({ top: top + course * ((k + 0.5) / 3), behavior: 'smooth' });
      }));
      peindre();
    } else {
      etapes.forEach((li, k) => $('button', li).addEventListener('click', () => montrer(k)));
    }
  }

  /* ------------------------------------------------------------------
     Anniversaires: compose the party. The occasion relights the neon;
     the number of guests moves the three promises (beyond 20 the cake is
     offered and the petals fall); the earliest date is 48 h away; the
     request is ready to call, text, or book online up to 10 people.
     ------------------------------------------------------------------ */
  const fete = $('[data-fete]');
  const planif = fete && $('[data-planif]', fete);
  if (planif) {
    planif.hidden = false;
    const SEUIL = 20;
    const OCC = {
      anniv: { neon: 'Joyeux anniversaire', dit: 'Un anniversaire' },
      famille: { neon: 'En famille', dit: 'Un repas de famille' },
      collegues: { neon: 'Entre collègues', dit: 'Un repas entre collègues' },
      autre: { neon: 'Faites la fête', dit: 'Une fête' },
    };
    const scene = $('[data-fete-scene]', fete);
    const neon = $('[data-fete-neon]', fete), nbOut = $('[data-planif-nb]', planif), curseur = $('[data-planif-curseur]', planif);
    const gateau = $('[data-offre-gateau]', fete), gEtat = $('[data-offre-gateau-etat]', fete), gJauge = $('[data-offre-gateau-jauge]', fete);
    const dateEl = $('[data-offre-date]', fete), decor = $('[data-offre-decor]', fete), petalesBoite = $('[data-offre-petales]', fete);
    const resume = $('[data-fete-resume]', fete), sms = $('[data-fete-sms]', fete), resa = $('[data-fete-resa]', fete), note = $('[data-fete-note]', fete);
    [gEtat, gJauge.parentElement, dateEl, decor].forEach((el) => { el.hidden = false; });
    const coarse = matchMedia('(pointer: coarse)').matches;
    let nb = +curseur.value, offert = nb > SEUIL;

    // the first service that starts at least 48 hours from now (Paris time)
    function auPlusTot() {
      const now = parisNow(), min = now.min + 48 * 60;
      for (let k = 2; k < 20; k++) {
        const dd = day(now, k);
        const h = HOURS[dd.dow] || [];
        for (let i = 0; i < h.length; i++) if (k * 1440 + h[i][0] >= min) return { dd, k, dinner: i === 1, open: h[i][0], close: h[i][1] };
      }
      return null;
    }
    let plusTot = null, leJour = '';
    function dater() {
      plusTot = auPlusTot();
      leJour = plusTot ? dateDite(plusTot.dd) : '';
      if (plusTot) dateEl.textContent = `Au plus tôt : ${leJour}, ${plusTot.dinner ? 'le soir' : 'le midi'}`; else dateEl.hidden = true;
    }

    function pluie() {
      if (reduce) return;
      petalesBoite.textContent = '';
      for (let n = 0; n < 22; n++) {
        const i = document.createElement('i');
        i.style.cssText = `--x:${(Math.random() * 96).toFixed(1)}%;--s:${(10 + Math.random() * 12).toFixed(0)}px;--d:${(1.8 + Math.random() * 1.6).toFixed(2)}s;--t:${(Math.random() * 0.5).toFixed(2)}s;--dx:${(Math.random() * 80 - 40).toFixed(0)}px;--r:${(Math.random() * 540 - 270).toFixed(0)}deg`;
        petalesBoite.append(i);
      }
    }
    function rallumer(txt) {
      if (neon.textContent === txt) return;
      neon.textContent = txt;
      neon.classList.remove('allume'); void neon.offsetWidth; if (!reduce) neon.classList.add('allume');
    }
    const occasion = () => OCC[planif.elements.occasion.value] || OCC.anniv;
    const extras = () => $$('input[name="extra"]:checked', planif).map((x) => x.value);

    function rendre(sauter) {
      dater();
      const o = occasion(), x = extras();
      const anniv = o === OCC.anniv; // the decor is a birthday one: only promised for a birthday
      nbOut.textContent = nb;
      if (sauter && !reduce) { nbOut.classList.remove('saute'); void nbOut.offsetWidth; nbOut.classList.add('saute'); }
      curseur.value = nb;
      rallumer(o.neon);
      // the photo follows the party: friends up to 8, the long table beyond, the camera pulling back as it grows
      if (scene) {
        scene.dataset.photo = nb > 8 ? 'tablee' : 'amies';
        scene.style.setProperty('--zoom', (1.28 - 0.28 * clamp((nb - 9) / 31, 0, 1)).toFixed(3));
      }
      // the cake
      const etait = offert;
      offert = nb > SEUIL;
      gateau.classList.toggle('est-offert', offert);
      const manque = SEUIL + 1 - nb;
      gEtat.textContent = offert ? 'Offert pour votre tablée' : `Encore ${manque} ${manque > 1 ? 'personnes' : 'personne'} et il est offert`;
      gJauge.style.setProperty('--p', Math.min(1, nb / (SEUIL + 1)).toFixed(3));
      if (offert && !etait) pluie();
      // the request, in one sentence
      const parts = [`<b>${o.dit}</b> pour <b>${nb} personnes</b>`, offert ? 'gâteau au choix offert' : null, anniv ? 'décor anniversaire inclus' : null];
      if (x.length) parts.push(x.map((v) => v.toLowerCase()).join(' et '));
      resume.innerHTML = `<span class="t-eyebrow">Votre demande</span>${parts.filter(Boolean).join(', ')}${plusTot ? `, dès le ${leJour.replace(/^\S+ /, '')}` : ''}.`;
      // the actions: online up to 10 people, by phone beyond
      const enLigne = nb <= MAX_ONLINE;
      resa.hidden = !enLigne;
      resa.textContent = `Réserver pour ${nb} en ligne`;
      resa.href = bookUrl(nb, plusTot ? plusTot.dd.iso : '');
      note.innerHTML = enLigne ? `Pour le gâteau, le décor ou une animation, appelez-nous : ${lienTel}.`
        : `Au-delà de 10 personnes, la réservation se fait par téléphone : ${lienTel}. Indiquez ${nb} personnes, le jour et le service souhaités${plusTot ? ` (au plus tôt ${leJour}, ${plusTot.dinner ? 'le soir' : 'le midi'})` : ''}.`;
      if (coarse) {
        sms.hidden = false;
        const corps = `Bonjour Spice Village, je souhaite organiser ${o.dit.toLowerCase()} pour ${nb} personnes${offert ? ' (gâteau au choix offert)' : ''}${anniv ? ', avec le décor anniversaire' : ''}${x.length ? `. Sur demande : ${x.join(', ').toLowerCase()}` : ''}. Date souhaitée : `;
        sms.href = `sms:${PHONE}?&body=${encodeURIComponent(corps)}`;
      }
    }
    const regler = (v) => { const n = clamp(v, 2, 60); if (n !== nb) { nb = n; rendre(true); } };
    $('[data-planif-moins]', planif).addEventListener('click', () => regler(nb - 1));
    $('[data-planif-plus]', planif).addEventListener('click', () => regler(nb + 1));
    curseur.addEventListener('input', () => regler(+curseur.value));
    planif.addEventListener('change', (e) => { if (e.target !== curseur) rendre(false); });
    planif.addEventListener('submit', (e) => e.preventDefault());
    // the request goes to the booking sheet with the party already set: guests, and the earliest day possible
    resa.addEventListener('click', (e) => {
      dater();
      if (plusTot) resa.href = bookUrl(nb, plusTot.dd.iso);
      if (!canDialog || !simple(e)) return;
      e.preventDefault();
      Object.assign(table, { adult: nb, teen: 0, kid: 0, baby: 0 });
      if (plusTot) { table.k = plusTot.k; table.dinner = plusTot.dinner; }
      tableDit();
      openBooking({ direct: true });
    });
    rendre(false);
    document.addEventListener('sv:temps', () => rendre(false));
  }
  if (sheet) majLiens();
})();
