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
     Hero composer: “Nous serons [2] · On vient [ce soir]”
     ------------------------------------------------------------------ */
  const comp = $('[data-composer]');
  const state = { pax: 2, svc: null, list: [] };
  if (comp) {
    const paxOut = $('[data-pax]', comp);
    const paxUnit = $('[data-pax-unit]', comp);
    const minus = $('[data-pax-step="-1"]', comp);
    const plus = $('[data-pax-step="1"]', comp);
    const when = $('[data-when]', comp);
    const cta = $('[data-composer-cta]', comp);
    const ctaText = $('[data-cta-text]', comp);
    const micro = $('[data-composer-micro]', comp);
    const group = $('[data-composer-group]', comp);

    function buildWhen() {
      const prev = state.svc && `${state.svc.dd.iso}-${state.svc.dinner}`;
      state.list = upcoming(6);
      when.textContent = '';
      state.list.forEach((s, i) => {
        const id = `${s.dd.iso}-${s.dinner}`;
        const label = document.createElement('label');
        label.className = 'when__opt';
        label.innerHTML = `<input type="radio" name="when" value="${i}"><span><b>${svcName(s)}</b><small>${svcDate(s)}</small></span>`;
        const input = label.firstChild;
        input.setAttribute('aria-label', `${svcName(s)}, ${svcLong(s)}`);
        if ((prev && id === prev) || (!prev && i === 0)) { input.checked = true; state.svc = s; }
        when.appendChild(label);
      });
      if (!when.querySelector('input:checked')) { when.querySelector('input').checked = true; state.svc = state.list[0]; }
    }

    let lastCta = '';
    function render(bump) {
      const big = state.pax > MAX_ONLINE;
      paxOut.textContent = state.pax;
      paxUnit.textContent = state.pax > 1 ? 'personnes' : 'personne';
      minus.disabled = state.pax <= 1;
      plus.disabled = state.pax >= 20;
      if (bump && !reduce) { paxOut.classList.remove('is-bump'); void paxOut.offsetWidth; paxOut.classList.add('is-bump'); }
      const text = big ? 'Appeler le 07 44 22 91 36' : `Réserver pour ${state.pax} · ${svcName(state.svc, true)}`;
      if (text !== lastCta) {
        ctaText.textContent = text;
        if (lastCta && !reduce) { ctaText.classList.remove('is-swap'); void ctaText.offsetWidth; ctaText.classList.add('is-swap'); }
        lastCta = text;
      }
      micro.hidden = big;
      group.hidden = !big;
      micro.innerHTML = `Réservation gratuite en ligne · à volonté, <b>${eur(adultPrice(state.svc.dd, state.svc.dinner))}</b> par adulte ${svcName(state.svc, true)}`;
    }

    $$('[data-pax-step]', comp).forEach((b) => b.addEventListener('click', () => {
      state.pax = clamp(state.pax + Number(b.dataset.paxStep), 1, 20);
      render(true);
    }));
    when.addEventListener('change', (e) => {
      state.svc = state.list[Number(e.target.value)];
      render();
    });
    comp.addEventListener('submit', (e) => {
      e.preventDefault();
      if (state.pax > MAX_ONLINE) { location.href = `tel:${PHONE}`; return; }
      openBooking({ pax: state.pax, svc: state.svc });
    });

    buildWhen();
    render();
    // Keep the choices honest if the page stays open across a service.
    setInterval(() => { buildWhen(); render(); }, 5 * 60 * 1000);

    // A slight magnetic pull on the main action
    if (finePointer && !reduce) {
      cta.addEventListener('pointermove', (e) => {
        const r = cta.getBoundingClientRect();
        cta.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .06}px, ${(e.clientY - r.top - r.height / 2) * .18 - 2}px)`;
      });
      cta.addEventListener('pointerleave', () => { cta.style.transform = ''; });
    }
  }

  // Every other “Réserver” button opens the same sheet.
  $$('[data-book]').forEach((a) => a.addEventListener('click', (e) => {
    if (!canDialog || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    let pax = state.pax;
    if (a.dataset.book === 'calc') pax = calcPeople();
    closeSheetNav();
    if (pax > MAX_ONLINE) { location.href = `tel:${PHONE}`; return; }
    openBooking({ pax, svc: state.svc });
  }));

  /* ------------------------------------------------------------------
     Hero: candle light, parallax, petals, scroll-out
     ------------------------------------------------------------------ */
  const hero = $('[data-hero]');
  const stage = $('[data-hero-stage]');
  if (stage && !reduce) {
    const target = { x: .64, y: .38 }, cur = { x: .64, y: .38 };
    let raf = 0;
    const tick = () => {
      cur.x += (target.x - cur.x) * .08;
      cur.y += (target.y - cur.y) * .08;
      stage.style.setProperty('--mx', `${(cur.x * 100).toFixed(2)}%`);
      stage.style.setProperty('--my', `${(cur.y * 100).toFixed(2)}%`);
      stage.style.setProperty('--px', `${((.5 - cur.x) * 22).toFixed(2)}px`);
      stage.style.setProperty('--py', `${((.5 - cur.y) * 14).toFixed(2)}px`);
      raf = Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) > .001 ? requestAnimationFrame(tick) : 0;
    };
    if (finePointer) {
      stage.addEventListener('pointermove', (e) => {
        const r = stage.getBoundingClientRect();
        target.x = (e.clientX - r.left) / r.width;
        target.y = (e.clientY - r.top) / r.height;
        if (!raf) raf = requestAnimationFrame(tick);
      });
      stage.addEventListener('pointerleave', () => { target.x = .64; target.y = .38; if (!raf) raf = requestAnimationFrame(tick); });
    }
    let sraf = 0;
    const onScroll = () => {
      sraf = 0;
      const p = clamp(window.scrollY / (hero.offsetHeight || 1), 0, 1);
      stage.style.setProperty('--hp', p.toFixed(3));
    };
    addEventListener('scroll', () => { if (!sraf) sraf = requestAnimationFrame(onScroll); }, { passive: true });
    onScroll();
  }

  // Cherry blossom petals drifting over the photo (the room's blossoms)
  const canvas = $('[data-petals]');
  if (canvas && !reduce && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    const shape = new Path2D('M12 3.2Q13.6.6 16.2 1.4C23 5.6 22.6 16.8 12 25 1.4 16.8 1 5.6 7.8 1.4 10.4.6 12 3.2 12 3.2Z');
    const grad = ctx.createLinearGradient(0, 0, 0, 26);
    grad.addColorStop(0, '#fde3ec');
    grad.addColorStop(1, '#f08db4');
    let w = 0, h = 0, dpr = 1, running = false, wind = 0, lastX = null;
    const count = innerWidth < 700 ? 9 : 16;
    const petals = Array.from({ length: count }, () => spawn(true));
    function spawn(initial) {
      return {
        x: Math.random(), y: initial ? Math.random() : -0.05,
        s: 9 + Math.random() * 10, rot: Math.random() * 6.28, vr: (Math.random() - .5) * .02,
        vy: .00045 + Math.random() * .0006, vx: .00008 + Math.random() * .0002,
        ph: Math.random() * 6.28, a: .55 + Math.random() * .4,
      };
    }
    function resize() {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    function frameDraw(t) {
      if (!running) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      wind *= .96;
      petals.forEach((p, i) => {
        p.y += p.vy;
        p.x += p.vx + Math.sin(t / 1400 + p.ph) * .0004 + wind * .00002;
        p.rot += p.vr;
        if (p.y > 1.05 || p.x > 1.08 || p.x < -.08) petals[i] = Object.assign(spawn(false), { x: Math.random() * .9 });
        const flip = Math.cos(t / 900 + p.ph); // petals turning in the air
        ctx.save();
        ctx.translate(p.x * w, p.y * h);
        ctx.rotate(p.rot);
        ctx.scale((p.s / 24) * (.35 + .65 * Math.abs(flip)), p.s / 24);
        ctx.translate(-12, -13);
        ctx.globalAlpha = p.a;
        ctx.fillStyle = grad;
        ctx.fill(shape);
        ctx.restore();
      });
      requestAnimationFrame(frameDraw);
    }
    resize();
    addEventListener('resize', resize);
    if (finePointer) stage.addEventListener('pointermove', (e) => { if (lastX !== null) wind = clamp(wind + (e.clientX - lastX) * .4, -40, 40); lastX = e.clientX; });
    new IntersectionObserver(([en]) => {
      const was = running;
      running = en.isIntersecting && !document.hidden;
      if (running && !was) requestAnimationFrame(frameDraw);
    }).observe(canvas);
  }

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
  let heroVisible = true, footerVisible = false;
  function updateFab() {
    if (!fab) return;
    fab.classList.toggle('is-on', !heroVisible && !footerVisible && !$$('dialog[open]').length);
  }
  if (fab && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; updateFab(); }, { rootMargin: '0px 0px -35% 0px' }).observe(hero);
    const ftr = $('.ftr');
    if (ftr) new IntersectionObserver(([en]) => { footerVisible = en.isIntersecting; updateFab(); }).observe(ftr);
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
})();
