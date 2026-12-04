/* Spice Village v2. No dependencies. Content works without this file; it adds the hour. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NB = ' '; // the faces have no U+202F, so a consistent no-break space

  const BOOK_URL = 'https://bookings.zenchef.com/results?rid=381308&lang=fr';
  const MAX_ONLINE = 10;

  /* ---------- Time in Cabriès, hours and prices (from the printed menu) ---------- */
  // minutes since midnight per weekday (0 = Sunday); lunch first, then dinner
  const HOURS = {
    0: [[720, 900], [1110, 1350]],
    1: [],
    2: [[720, 870], [1140, 1350]],
    3: [[720, 870], [1140, 1350]],
    4: [[720, 870], [1140, 1350]],
    5: [[720, 870], [1140, 1350]],
    6: [[720, 900], [1110, 1380]],
  };
  const JOUR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const JOUR_C = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const hm = (m) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h}${NB}h${mm ? NB + String(mm).padStart(2, '0') : ''}`; };
  const hmExact = (m) => `${Math.floor(m / 60)}${NB}h${NB}${String(m % 60).padStart(2, '0')}`;
  const dur = (m) => (m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${m % 60 ? NB + String(m % 60).padStart(2, '0') : ''}`);
  const eur = (n) => (n === 0 ? 'gratuit' : `${n.toFixed(2).replace('.', ',')}${NB}€`);

  const parisFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function day(b, k) {
    const t = new Date(Date.UTC(b.y, b.m - 1, b.d + k));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay(), iso: t.toISOString().slice(0, 10) };
  }
  function parisNow() {
    const p = {};
    parisFmt.formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
    const base = day({ y: +p.year, m: +p.month, d: +p.day }, 0);
    base.min = (+p.hour % 24) * 60 + (+p.minute);
    return base;
  }
  const holCache = {};
  function holidays(y) {
    if (holCache[y]) return holCache[y];
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
    const easter = Date.UTC(y, month - 1, dd);
    const set = new Set(['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map((md) => `${y}-${md}`));
    [1, 39, 50].forEach((o) => set.add(new Date(easter + o * 864e5).toISOString().slice(0, 10)));
    return (holCache[y] = set);
  }
  const isHoliday = (dd) => holidays(dd.y).has(dd.iso);
  function adultPrice(dd, soir) {
    const hol = isHoliday(dd);
    if (!soir) return (dd.dow === 0 || dd.dow === 6 || hol) ? 23.90 : 18.90;
    const veille = isHoliday(day(dd, 1));
    return (dd.dow === 5 || dd.dow === 6 || dd.dow === 0 || hol || veille) ? 26.90 : 25.90;
  }
  const PRIX_JEUNES = { teen: 18.90, kid: 12.90, baby: 0 };
  // a service can be booked online until an hour before it closes
  const bookable = (k, h, now) => k > 0 || now.min <= h[1] - 60;
  function upcoming(n) {
    const now = parisNow(), out = [];
    for (let k = 0; k < 14 && out.length < n; k++) {
      const dd = day(now, k);
      (HOURS[dd.dow] || []).forEach((h, i) => { if (out.length < n && bookable(k, h, now)) out.push({ dd, k, soir: i === 1, h }); });
    }
    return out;
  }
  const quand = (s) => {
    const p = s.soir ? 'soir' : 'midi';
    if (s.k === 0) return s.soir ? 'ce soir' : 'ce midi';
    if (s.k === 1) return `demain ${p}`;
    return `${JOUR[s.dd.dow]} ${p}`;
  };
  const dateLongue = (dd) => `${JOUR[dd.dow]} ${dd.d === 1 ? '1er' : dd.d} ${MOIS[dd.m - 1]}`;

  /* ---------- Booking dialog (Zenchef page prefilled with pax and day) ---------- */
  const resa = $('[data-resa]');
  const frame = resa && $('[data-resa-frame]', resa);
  const attente = resa && $('[data-resa-attente]', resa);
  const canDialog = typeof HTMLDialogElement === 'function' && resa && typeof resa.showModal === 'function';
  let opener = null;
  if (frame) frame.addEventListener('load', () => { if (frame.getAttribute('src')) attente.hidden = true; });
  function bookUrl(pax, iso) { return BOOK_URL + (pax ? `&pax=${pax}` : '') + (iso ? `&day=${iso}` : ''); }
  function openBooking({ pax, iso, resume }) {
    const url = bookUrl(pax, iso);
    if (!canDialog) { window.open(url, '_blank', 'noopener'); return; }
    opener = document.activeElement;
    if (frame.getAttribute('src') !== url) { attente.hidden = false; frame.src = url; }
    $('[data-resa-onglet]', resa).href = url;
    $('[data-resa-resume]', resa).textContent = resume || 'Spice Village, Cabriès';
    resa.showModal();
  }
  if (canDialog) {
    resa.addEventListener('click', (e) => { if (e.target === resa) resa.close(); });
    $('[data-fermer]', resa).addEventListener('click', () => resa.close());
    resa.addEventListener('close', () => { if (opener && opener.focus) opener.focus(); });
  }
  $$('[data-book]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    if (a.hasAttribute('data-book-soir')) {
      const s = upcoming(6).find((x) => x.soir);
      if (s) return openBooking({ iso: s.dd.iso, resume: `${cap(quand(s))}, ${eur(adultPrice(s.dd, true))} par adulte` });
    }
    if (a.hasAttribute('data-book-next')) {
      const s = upcoming(1)[0];
      if (s) return openBooking({ iso: s.dd.iso, resume: `${cap(quand(s))}, ${eur(adultPrice(s.dd, s.soir))} par adulte` });
    }
    openBooking({});
  }));

  /* ---------- Live status and the next price ---------- */
  function status(now) {
    const today = HOURS[now.dow];
    for (const [o, c] of today) if (now.min >= o && now.min < c) return { etat: 'ouvert', txt: `Ouvert, jusqu’à ${hm(c)}` };
    const next = today.find(([o]) => now.min < o);
    if (next) return { etat: 'bientot', txt: `Fermé, ouvre à ${hm(next[0])}, dans ${dur(next[0] - now.min)}` };
    for (let k = 1; k < 8; k++) {
      const dd = day(now, k), h = HOURS[dd.dow];
      if (h.length) return { etat: 'ferme', txt: `Fermé, réouverture ${k === 1 ? 'demain' : JOUR[dd.dow]} à ${hm(h[0][0])}` };
    }
    return { etat: 'ferme', txt: 'Fermé' };
  }
  function renderStatus() {
    const now = parisNow(), s = status(now), next = upcoming(1)[0];
    const fait = $('[data-status]');
    if (fait) {
      fait.dataset.etat = s.etat;
      $('[data-status-text]', fait).textContent = s.txt + '.';
      if (next) {
        const p = $('[data-prochain]', fait);
        p.innerHTML = '';
        p.append(`${cap(quand(next))}${NB}: `);
        const b = document.createElement('span'); b.className = 'prix-chiffre'; b.textContent = eur(adultPrice(next.dd, next.soir));
        p.append(b, ' par adulte, tout le buffet.');
      }
    }
    if (next) {
      const q = $('[data-pouce-quand]'), pr = $('[data-pouce-prix]');
      if (q) q.textContent = cap(quand(next));
      if (pr) pr.textContent = eur(adultPrice(next.dd, next.soir));
    }
    $$('.horaires tr[data-jour]').forEach((tr) => tr.classList.toggle('aujourdhui', +tr.dataset.jour === now.dow));
    renderSeuil(now);
  }

  /* ---------- Signature 1: the ruler of the day ---------- */
  const regle = $('[data-regle]');
  const R0 = 11 * 60, R1 = 23.5 * 60;
  const pos = (m) => `${((m - R0) / (R1 - R0)) * 100}%`;
  let jourChoisi = 0;
  function renderJours() {
    const now = parisNow(), box = $('[data-regle-jours]', regle);
    box.innerHTML = '';
    for (let k = 0; k < 7; k++) {
      const dd = day(now, k), b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(k === jourChoisi));
      const nom = k === 0 ? 'Aujourd’hui' : k === 1 ? 'Demain' : `${JOUR_C[dd.dow]} ${dd.d}`;
      b.textContent = nom;
      b.setAttribute('aria-label', `${k === 0 ? 'Aujourd’hui, ' : k === 1 ? 'Demain, ' : ''}${dateLongue(dd)}${HOURS[dd.dow].length ? '' : ', fermé'}`);
      if (!HOURS[dd.dow].length) { const f = document.createElement('span'); f.className = 'ferme'; f.textContent = `${NB}(fermé)`; b.append(f); }
      b.addEventListener('click', () => { jourChoisi = k; renderJours(); renderRegle(); });
      box.append(b);
    }
  }
  function renderRegle() {
    const now = parisNow(), dd = day(now, jourChoisi), hrs = HOURS[dd.dow];
    const box = $('[data-regle-services]', regle), lecture = $('[data-regle-lecture]', regle), mark = $('[data-regle-maintenant]', regle);
    box.innerHTML = '';
    const nomJour = jourChoisi === 0 ? 'Aujourd’hui' : jourChoisi === 1 ? 'Demain' : cap(dateLongue(dd));
    if (!hrs.length) {
      const v = document.createElement('p'); v.className = 'regle__vide';
      const mardi = day(dd, 1);
      v.textContent = `Lundi, la salle se repose. Mardi midi${NB}: ${eur(adultPrice(mardi, false))}.`;
      box.append(v);
      lecture.textContent = `${nomJour}, fermé. Le buffet rouvre le mardi à midi.`;
    } else {
      const parts = [];
      hrs.forEach((h, i) => {
        const soir = i === 1, prix = adultPrice(dd, soir), passe = !bookable(jourChoisi, h, now);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'service' + (passe ? ' service--passe' : '');
        b.style.setProperty('--g', pos(h[0]));
        b.style.setProperty('--w', `calc(${pos(h[1])} - ${pos(h[0])})`);
        b.innerHTML = `<span class="service__h"><span class="service__nom">${soir ? 'Soir' : 'Midi'}, </span>${hm(h[0])}–${hm(h[1])}</span><strong>${eur(prix)}</strong>`;
        const qui = `${nomJour.toLowerCase().startsWith('aujourd') ? 'aujourd’hui' : nomJour.toLowerCase()} ${soir ? 'soir' : 'midi'}`;
        if (passe) {
          b.disabled = true;
          b.setAttribute('aria-label', `${cap(qui)}, ${hm(h[0])} à ${hm(h[1])}, ${eur(prix)} : plus réservable en ligne`);
        } else {
          b.setAttribute('aria-label', `Réserver ${qui}, ${hm(h[0])} à ${hm(h[1])}, ${eur(prix)} par adulte`);
          b.addEventListener('click', () => openBooking({ iso: dd.iso, resume: `${cap(dateLongue(dd))}, ${soir ? 'le soir' : 'le midi'}, ${eur(prix)} par adulte` }));
        }
        box.append(b);
        parts.push(`${soir ? 'le soir' : 'à midi'} <strong>${eur(prix)}</strong>`);
      });
      const rang = isHoliday(dd) ? ' (jour férié)' : isHoliday(day(dd, 1)) ? ' (veille de jour férié, le soir)' : '';
      lecture.innerHTML = `${nomJour}${rang}${NB}: ${parts.join(', ')} par adulte. Touchez un service pour le réserver.`;
      const libres = hrs.filter((h) => bookable(jourChoisi, h, now));
      if (jourChoisi === 0 && !libres.length) lecture.innerHTML = `Aujourd’hui, les services sont passés ou complets en ligne. ${parts.join(', ')}. Choisissez demain ou un autre jour.`;
    }
    if (jourChoisi === 0 && now.min >= R0 && now.min <= R1) {
      mark.hidden = false;
      mark.style.setProperty('--x', pos(now.min));
      mark.classList.toggle('a-droite', now.min > R1 - 150);
      mark.querySelector('span').textContent = `${hmExact(now.min)} à Cabriès`;
    } else mark.hidden = true;
  }
  if (regle) { regle.hidden = false; renderJours(); renderRegle(); }

  /* ---------- Threshold line and Signature 2: the sign lights ---------- */
  function soirDe(dd) { const h = HOURS[dd.dow]; return h.length ? h[1] : null; }
  function renderSeuil(now) {
    const el = $('[data-allumage]');
    if (!el) return;
    const s = soirDe(now);
    if (!s) el.textContent = `le mardi à 19${NB}h. Le lundi, elle reste éteinte`;
    else if (now.min >= s[0] && now.min < s[1]) el.textContent = `à ${hm(s[0])}. En ce moment, elle est allumée`;
    else if (now.min < s[0]) el.textContent = `ce soir à ${hm(s[0])}`;
    else {
      const dem = day(now, 1), s2 = soirDe(dem);
      el.textContent = s2 ? `demain à ${hm(s2[0])}` : `mardi à 19${NB}h`;
    }
  }
  const enseigne = $('[data-enseigne]');
  if (enseigne) {
    const now = parisNow(), s = soirDe(now);
    const dejaSoir = s && now.min >= s[0] - 30 && now.min < s[1];
    let vu = false;
    try { vu = sessionStorage.getItem('sv2-enseigne') === '1'; } catch (e) { /* private mode */ }
    if (reduce || dejaSoir || vu || !('IntersectionObserver' in window)) {
      enseigne.classList.add('est-allumee');
    } else {
      const io = new IntersectionObserver((ents) => {
        if (!ents.some((e) => e.isIntersecting)) return;
        io.disconnect();
        setTimeout(() => {
          enseigne.classList.add('s-allume');
          try { sessionStorage.setItem('sv2-enseigne', '1'); } catch (e) { /* ignore */ }
        }, 300);
      }, { threshold: 0.45 });
      io.observe(enseigne);
    }
  }

  /* ---------- The table calculator ---------- */
  const calc = $('[data-calcul]');
  if (calc) {
    calc.hidden = false;
    const table = { adult: 2, teen: 0, kid: 0, baby: 0 };
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('sv2-table') || 'null'); } catch (e) { /* ignore */ }
    if (saved && typeof saved === 'object') Object.keys(table).forEach((k) => { if (Number.isInteger(saved[k])) table[k] = Math.max(0, Math.min(20, saved[k])); });
    const sel = $('[data-calcul-jour]', calc), radios = $$('input[name="service"]', calc);
    const now0 = parisNow();
    for (let k = 0; k < 14; k++) {
      const dd = day(now0, k), o = document.createElement('option');
      o.value = String(k);
      const court = `${JOUR_C[dd.dow]} ${dd.d} ${MOIS[dd.m - 1]}`;
      o.textContent = `${k === 0 ? 'Aujourd’hui, ' : k === 1 ? 'Demain, ' : ''}${k < 2 ? court : cap(dateLongue(dd))}${HOURS[dd.dow].length ? '' : ' (fermé)'}`;
      if (!HOURS[dd.dow].length) o.disabled = true;
      sel.append(o);
    }
    const first = upcoming(1)[0];
    if (first) { sel.value = String(first.k); radios.forEach((r) => { r.checked = (r.value === 'soir') === first.soir; }); }
    if (saved && Number.isInteger(saved.k) && sel.options[saved.k] && !sel.options[saved.k].disabled) {
      sel.value = String(saved.k);
      radios.forEach((r) => { r.checked = (r.value === 'soir') === !!saved.soir; });
    }
    const pax = () => table.adult + table.teen + table.kid + table.baby;
    function render() {
      const now = parisNow(), k = +sel.value, dd = day(now, k), hrs = HOURS[dd.dow];
      radios.forEach((r) => {
        const h = hrs[r.value === 'soir' ? 1 : 0];
        r.disabled = !h || !bookable(k, h, now);
        let why = r.parentElement.querySelector('.raison');
        if (!why) { why = document.createElement('span'); why.className = 'raison'; r.parentElement.append(why); }
        why.textContent = r.disabled ? (h ? '(passé)' : '(fermé)') : '';
      });
      let r = radios.find((x) => x.checked);
      if (!r || r.disabled) { r = radios.find((x) => !x.disabled); if (r) r.checked = true; }
      const soir = r && r.value === 'soir';
      const pa = adultPrice(dd, soir);
      const total = table.adult * pa + table.teen * PRIX_JEUNES.teen + table.kid * PRIX_JEUNES.kid;
      $$('.pas', calc).forEach((row) => {
        const key = row.dataset.pas;
        $('output', row).textContent = table[key];
        $('[data-moins]', row).disabled = table[key] === 0 || (key === 'adult' && table.adult === 1);
        $('[data-plus]', row).disabled = pax() >= 20;
      });
      $('[data-calcul-somme]', calc).textContent = eur(total).replace('gratuit', `0,00${NB}€`);
      const lignes = [];
      if (table.adult) lignes.push(`${table.adult} adulte${table.adult > 1 ? 's' : ''} à ${eur(pa)}`);
      if (table.teen) lignes.push(`${table.teen} de 10 à 12${NB}ans à ${eur(PRIX_JEUNES.teen)}`);
      if (table.kid) lignes.push(`${table.kid} de 3 à 9${NB}ans à ${eur(PRIX_JEUNES.kid)}`);
      if (table.baby) lignes.push(`${table.baby} de moins de 3${NB}ans, gratuit`);
      $('[data-calcul-detail]', calc).textContent = `${lignes.join(', ')}. ${cap(dateLongue(dd))}, ${soir ? 'le soir' : 'le midi'}. À régler sur place, boissons en plus.`;
      const alerte = $('[data-calcul-alerte]', calc), go = $('[data-calcul-go]', calc);
      if (!r) {
        alerte.hidden = false; alerte.textContent = 'Ce jour-là, plus aucun service n’est réservable en ligne. Choisissez un autre jour.';
        go.disabled = true;
      } else if (pax() > MAX_ONLINE) {
        alerte.hidden = false;
        alerte.innerHTML = `À ${pax()}, la réservation se fait par téléphone&nbsp;: <a class="lien" href="tel:+33744229136">07&nbsp;44&nbsp;22&nbsp;91&nbsp;36</a>.`;
        go.disabled = false; go.textContent = 'Appeler le restaurant';
      } else { alerte.hidden = true; go.disabled = false; go.textContent = 'Réserver cette table'; }
      try { sessionStorage.setItem('sv2-table', JSON.stringify({ ...table, k, soir })); } catch (e) { /* ignore */ }
    }
    $$('.pas', calc).forEach((row) => {
      const key = row.dataset.pas;
      $('[data-plus]', row).addEventListener('click', () => { if (pax() < 20) { table[key]++; render(); } });
      $('[data-moins]', row).addEventListener('click', () => { if (table[key] > (key === 'adult' ? 1 : 0)) { table[key]--; render(); } });
    });
    sel.addEventListener('change', render);
    radios.forEach((r) => r.addEventListener('change', render));
    $('[data-calcul-form]', calc).addEventListener('submit', (e) => {
      e.preventDefault();
      if (pax() > MAX_ONLINE) { window.location.href = 'tel:+33744229136'; return; }
      const dd = day(parisNow(), +sel.value), soir = (radios.find((x) => x.checked) || {}).value === 'soir';
      openBooking({ pax: pax(), iso: dd.iso, resume: `${pax()} personne${pax() > 1 ? 's' : ''}, ${dateLongue(dd)}, ${soir ? 'le soir' : 'le midi'}` });
    });
    render();
  }

  renderStatus();
  setInterval(() => { renderStatus(); if (regle) renderRegle(); }, 30000);

  /* ---------- Phone bar: hidden while the arrival's own button is on screen ---------- */
  const pouce = $('[data-pouce]'), heroBtn = $('.arrivee__actions');
  if (pouce && heroBtn && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      const cache = e.isIntersecting || e.boundingClientRect.top > 0;
      pouce.classList.toggle('est-cache', cache);
      pouce.inert = cache;
    }).observe(heroBtn);
  }
})();
