/* Spice Village — site behaviour. No dependencies. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const BOOK_URL = 'https://bookings.zenchef.com/results?rid=381308&lang=fr';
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
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`);
  const eur = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);

  const parisFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  function parisNow() {
    const p = {};
    parisFmt.formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
    const base = day({ y: +p.year, m: +p.month, d: +p.day }, 0);
    base.min = (+p.hour % 24) * 60 + (+p.minute);
    return base;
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
  const svcLong = (s) => `${DOW_FULL[s.dd.dow]} ${s.dd.d} ${MONTHS_FULL[s.dd.m - 1]}, ${s.dinner ? 'le soir' : 'le midi'}`;

  /* ------------------------------------------------------------------
     Live status (hero pill + hours card) and today's row
     ------------------------------------------------------------------ */
  function status() {
    const now = parisNow();
    const today = HOURS[now.dow];
    for (const [o, c] of today) {
      if (now.min >= o && now.min < c) return { state: 'open', text: `Ouvert · jusqu’à ${hm(c)}` };
    }
    const next = today.find(([o]) => now.min < o);
    if (next) return { state: 'soon', text: `Ouvre à ${hm(next[0])} · dans ${dur(next[0] - now.min)}` };
    for (let k = 1; k < 8; k++) {
      const dd = day(now, k);
      const h = HOURS[dd.dow];
      if (h.length) return { state: 'closed', text: `Fermé · réouverture ${k === 1 ? 'demain' : DOW_FULL[dd.dow]} à ${hm(h[0][0])}` };
    }
    return { state: 'closed', text: 'Fermé' };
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
    d.addEventListener('click', (e) => { if (e.target === d) closeDialog(d); });
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => closeDialog(d)));
  });

  /* ------------------------------------------------------------------
     Booking sheet (Zenchef booking page, prefilled with pax + day)
     ------------------------------------------------------------------ */
  const sheet = $('[data-book-sheet]');
  const frame = sheet && $('[data-book-frame]', sheet);
  const loading = sheet && $('[data-book-loading]', sheet);
  const summary = sheet && $('[data-book-summary]', sheet);
  const newtab = sheet && $('[data-book-newtab]', sheet);
  if (frame) frame.addEventListener('load', () => { if (frame.src) loading.classList.add('is-done'); });

  function bookUrl(pax, iso) {
    let u = BOOK_URL;
    if (pax) u += `&pax=${pax}`;
    if (iso) u += `&day=${iso}`;
    return u;
  }
  function openBooking({ pax, svc }) {
    const url = bookUrl(pax, svc && svc.dd.iso);
    if (!sheet || !canDialog) { window.open(url, '_blank', 'noopener'); return; }
    if (frame.getAttribute('src') !== url) {
      loading.classList.remove('is-done');
      frame.src = url;
    }
    newtab.href = url;
    const who = pax ? `${pax} ${pax > 1 ? 'personnes' : 'personne'}` : 'Votre réservation';
    summary.textContent = svc ? `${who} · ${svcLong(svc)}` : who;
    openDialog(sheet);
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
      b.setAttribute('aria-label', `${$('.plaque', v).textContent} : ${img.alt}`);
      b.innerHTML = `<img src="${img.getAttribute('src').replace('.webp', '-sm.webp')}" alt="" loading="lazy" decoding="async">`;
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

    // Entrance: after the neon intro on a first visit, straight away otherwise
    const enter = () => {
      hero.classList.add('is-in');
      if (mot) mot.classList.add('est-pose');
      show(0);
    };
    if (root.classList.contains('intro-on') && !reduce) setTimeout(enter, 2300); else requestAnimationFrame(enter);
  }

  // Every “Réserver” button opens the booking sheet, set for the next service.
  $$('[data-book]').forEach((a) => a.addEventListener('click', (e) => {
    if (!canDialog || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const pax = a.dataset.book === 'calc' ? calcPeople() : 2;
    fermerIle();
    if (pax > MAX_ONLINE) { location.href = `tel:${PHONE}`; return; }
    openBooking({ pax, svc: next() });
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
  const hh = (m) => (m % 60 ? hm(m) : `${m / 60}h`);
  const fond = document.createElement('div');
  fond.className = 'fond-ile';
  document.body.appendChild(fond);
  const voix = document.createElement('p'); // what the island announces, for screen readers too
  voix.className = 'sr-only';
  voix.setAttribute('aria-live', 'polite');
  document.body.appendChild(voix);
  let etatIle = '', annonce = null, minuterieIle = 0, soirChoisi = null;

  // Short, for the island: “Ouvert jusqu’à 22h30”, “Ouvre à 19h”, “Ouvre demain à 12h”
  function etatCourt() {
    const now = parisNow();
    const today = HOURS[now.dow];
    for (const [o, c] of today) if (now.min >= o && now.min < c) return { state: 'open', text: `Ouvert jusqu’à ${hh(c)}` };
    const later = today.find(([o]) => now.min < o);
    if (later) return { state: 'soon', text: `Ouvre à ${hh(later[0])}` };
    for (let k = 1; k < 8; k++) {
      const h = HOURS[day(now, k).dow];
      if (h.length) return { state: 'closed', text: `Ouvre ${k === 1 ? 'demain' : DOW_FULL[day(now, k).dow]} à ${hh(h[0][0])}` };
    }
    return { state: 'closed', text: 'Fermé' };
  }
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
     Floating “Réserver une table”
     ------------------------------------------------------------------ */
  const fab = $('[data-fab]');
  const barre = $('[data-barre]'); // the same button, as a bar, on phones
  let heroVisible = true, footerVisible = false, sceneCovers = false;
  function updateFab() {
    const on = !heroVisible && !footerVisible && !sceneCovers && !$$('dialog[open]').length && !(hdr && hdr.classList.contains('est-ouverte'));
    if (fab) fab.classList.toggle('is-on', on);
    if (barre) barre.classList.toggle('is-on', on);
  }
  if ((fab || barre) && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; updateFab(); }, { rootMargin: '0px 0px -35% 0px' }).observe(hero);
    const ftr = $('.ftr');
    if (ftr) new IntersectionObserver(([en]) => { footerVisible = en.isIntersecting; updateFab(); }).observe(ftr);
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
     Table calculator
     ------------------------------------------------------------------ */
  const calc = $('[data-calc]');
  const counts = { adult: 2, teen: 0, kid: 0, baby: 0 };
  function calcPeople() { return counts.adult + counts.teen + counts.kid + counts.baby; }
  if (calc) {
    const radios = $$('input[name="svc"]', calc);
    const total = $('[data-total]', calc);
    const detail = $('[data-total-detail]', calc);
    const note = $('[data-group-note]', calc);
    const NAMES = { adult: ['adulte', 'adultes'], teen: ['ado', 'ados'], kid: ['enfant', 'enfants'], baby: ['petit', 'petits'] };
    const svcPrice = () => { const r = radios.find((x) => x.checked); return r ? parseFloat(r.value) : 18.90; };

    // Default: the next service, from the time in Cabriès
    const next = upcoming(1)[0];
    if (next) {
      const p = adultPrice(next.dd, next.dinner).toFixed(2);
      const r = radios.find((x) => x.value === p);
      if (r) r.checked = true;
    }
    if (!radios.some((x) => x.checked)) radios[0].checked = true;

    function update() {
      let sum = 0;
      $$('[data-step]', calc).forEach((st) => {
        const k = st.dataset.step;
        const price = st.dataset.price === 'svc' ? svcPrice() : parseFloat(st.dataset.price);
        sum += price * counts[k];
        $('output', st).textContent = counts[k];
        const [minus, plus] = $$('button', st);
        minus.disabled = counts[k] <= 0;
        plus.disabled = counts[k] >= 30;
      });
      rouler(total, eur(sum)); // the digits roll to the new total
      const parts = Object.keys(counts).filter((k) => counts[k]).map((k) => `${counts[k]} ${NAMES[k][counts[k] > 1 ? 1 : 0]}`);
      detail.textContent = parts.length ? parts.join(' · ') : 'Ajoutez des convives';
      note.hidden = calcPeople() <= MAX_ONLINE;
    }
    $$('[data-step]', calc).forEach((st) => {
      const [minus, plus] = $$('button', st);
      minus.addEventListener('click', () => { counts[st.dataset.step] = Math.max(0, counts[st.dataset.step] - 1); update(); });
      plus.addEventListener('click', () => { counts[st.dataset.step] = Math.min(30, counts[st.dataset.step] + 1); update(); });
    });
    radios.forEach((r) => r.addEventListener('change', update));
    update();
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
    $$('[data-open-contact]').forEach((b) => b.addEventListener('click', () => {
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
})();
