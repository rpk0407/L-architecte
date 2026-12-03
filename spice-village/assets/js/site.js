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
    const dow = parisNow().dow;
    $$('tr[data-day]').forEach((tr) => tr.classList.toggle('is-today', +tr.dataset.day === dow));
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
    const prix = $('[data-prix-now]'), quand = $('[data-quand]');
    const txt = eur(adultPrice(s.dd, s.dinner));
    if (prix && prix.textContent !== txt) { prix.textContent = txt; prix.classList.remove('roule'); void prix.offsetWidth; prix.classList.add('roule'); }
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
    closeSheetNav();
    if (pax > MAX_ONLINE) { location.href = `tel:${PHONE}`; return; }
    openBooking({ pax, svc: next() });
  }));

  /* ------------------------------------------------------------------
     Header, mobile sheet, language
     ------------------------------------------------------------------ */
  const hdr = $('[data-hdr]');
  const onHdr = () => hdr.classList.toggle('is-scrolled', scrollY > 40);
  addEventListener('scroll', onHdr, { passive: true });
  onHdr();

  const burger = $('[data-burger]');
  const navSheet = $('[data-sheet]');
  function closeSheetNav() {
    if (!navSheet || navSheet.hidden) return;
    navSheet.hidden = true;
    navSheet.classList.remove('is-open');
    burger.setAttribute('aria-expanded', 'false');
    $('.sr-only', burger).textContent = 'Ouvrir le menu';
    root.classList.remove('has-dialog');
  }
  if (burger && navSheet) {
    burger.addEventListener('click', () => {
      if (!navSheet.hidden) { closeSheetNav(); return; }
      navSheet.hidden = false;
      navSheet.classList.add('is-open');
      burger.setAttribute('aria-expanded', 'true');
      $('.sr-only', burger).textContent = 'Fermer le menu';
      root.classList.add('has-dialog');
    });
    $$('a', navSheet).forEach((a) => a.addEventListener('click', closeSheetNav));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheetNav(); });
    matchMedia('(min-width: 900px)').addEventListener('change', closeSheetNav);
  }

  const lang = $('[data-lang]');
  if (lang) {
    const btn = $('button', lang), list = $('ul', lang);
    const set = (open) => { btn.setAttribute('aria-expanded', String(open)); list.hidden = !open; };
    btn.addEventListener('click', () => set(list.hidden));
    document.addEventListener('click', (e) => { if (!lang.contains(e.target)) set(false); });
    lang.addEventListener('keydown', (e) => { if (e.key === 'Escape') { set(false); btn.focus(); } });
  }

  // Current section in the nav
  const navLinks = $$('[data-nav]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const link = navLinks.find((a) => a.getAttribute('href') === `#${en.target.id}`);
        if (link) link.setAttribute('aria-current', en.isIntersecting ? 'true' : 'false');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach((a) => { const s = $(a.getAttribute('href')); if (s) io.observe(s); });
  }

  /* ------------------------------------------------------------------
     Floating “Réserver une table”
     ------------------------------------------------------------------ */
  const fab = $('[data-fab]');
  let heroVisible = true, footerVisible = false, sceneCovers = false;
  function updateFab() {
    if (!fab) return;
    fab.classList.toggle('is-on', !heroVisible && !footerVisible && !sceneCovers && !$$('dialog[open]').length);
  }
  if (fab && 'IntersectionObserver' in window) {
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
     Le buffet: pinned horizontal travel on desktop, swipe on phones
     ------------------------------------------------------------------ */
  const pin = $('[data-pin]');
  if (pin) {
    const track = $('[data-pin-track]', pin);
    const viewport = $('[data-pin-viewport]', pin);
    const idx = $('[data-pin-index]', pin);
    const bar = $('[data-pin-bar]', pin);
    const n = track.children.length;
    const wide = matchMedia('(min-width: 1024px)');
    let maxX = 0, pinned = false;
    const meter = (p) => {
      idx.textContent = String(Math.min(n, Math.floor(p * (n - 1) + 1.5) || 1)).padStart(2, '0');
      bar.style.setProperty('--bp', ((p * (n - 1) + 1) / n).toFixed(3));
    };
    function layout() {
      pinned = wide.matches && !reduce;
      pin.classList.toggle('is-pinned', pinned);
      track.style.transform = '';
      if (pinned) {
        maxX = Math.max(0, track.scrollWidth - innerWidth);
        pin.style.height = `${innerHeight + maxX}px`;
      } else {
        pin.style.height = '';
      }
      onPin();
    }
    function onPin() {
      if (!pinned) return;
      const r = pin.getBoundingClientRect();
      const span = pin.offsetHeight - innerHeight;
      const p = span > 0 ? clamp(-r.top / span, 0, 1) : 0;
      track.style.transform = `translate3d(${(-p * maxX).toFixed(1)}px, 0, 0)`;
      meter(p);
    }
    let praf = 0;
    addEventListener('scroll', () => { if (!praf) praf = requestAnimationFrame(() => { praf = 0; onPin(); }); }, { passive: true });
    addEventListener('resize', layout);
    wide.addEventListener('change', layout);
    viewport.addEventListener('scroll', () => {
      if (pinned) return;
      const m = viewport.scrollWidth - viewport.clientWidth;
      meter(m > 0 ? viewport.scrollLeft / m : 0);
    }, { passive: true });
    layout();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  }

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
      total.textContent = eur(sum);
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

  // Shared with convert.js (booking module, dock, finale)
  window.SV = { upcoming, adultPrice, svcName, svcDate, svcLong, openBooking, eur, hm, canDialog, MAX_ONLINE, PHONE };
})();
