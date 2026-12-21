/* Kashmir Village. Aucune dépendance. Le contenu fonctionne sans ce fichier ; il ajoute l'heure et la vie.
   Chaque mouvement répond au défilement, à la main ou à l'horloge de Marseille. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const motion = root.classList.contains('motion');
  const NB = ' '; // espace insécable (les polices n'ont pas le U+202F)
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ========================================================================
     RÉGLAGES À CONFIRMER AVEC LE RESTAURANT — tout est regroupé ici.
     1) ZENCHEF_RID : identifiant Zenchef. Dès qu'il est connu, remplacer la
        seule ligne ci-dessous ; tous les boutons « Réserver » suivent.
     2) PRIX / HOURS : valeurs réalistes mais PROVISOIRES (voir NOTES.md).
     ======================================================================== */
  const ZENCHEF_RID = 'RID_A_CONFIRMER';
  const BOOK_URL = `https://bookings.zenchef.com/results?rid=${ZENCHEF_RID}&lang=fr`;
  const TEL = '+33491913417';
  const TEL_AFF = `04${NB}91${NB}91${NB}34${NB}17`;
  const MAX_ONLINE = 10;

  // Prix du buffet à volonté, par adulte — À CONFIRMER
  const PRIX = { midiSem: 16.90, midiWe: 19.90, soirSem: 24.90, soirWe: 27.90 };
  const PRIX_JEUNES = { teen: 13.90, kid: 9.90, baby: 0 }; // 10-12 ans / 3-9 ans / <3 ans — À CONFIRMER

  // Horaires en minutes depuis minuit [ouverture, fermeture] — À CONFIRMER
  const HOURS = {
    0: [[720, 900], [1140, 1350]], // dimanche  12 h – 15 h / 19 h – 22 h 30
    1: [],                          // lundi     fermé
    2: [[720, 870], [1140, 1350]], // mardi     12 h – 14 h 30 / 19 h – 22 h 30
    3: [[720, 870], [1140, 1350]], // mercredi
    4: [[720, 870], [1140, 1350]], // jeudi
    5: [[720, 870], [1140, 1350]], // vendredi
    6: [[720, 900], [1140, 1380]], // samedi    12 h – 15 h / 19 h – 23 h
  };

  /* ---------- L'heure à Marseille, prix et horaires ---------- */
  const JOUR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const JOUR_C = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const hm = (m) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h}${NB}h${mm ? NB + String(mm).padStart(2, '0') : ''}`; };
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
    if (!soir) return (dd.dow === 0 || dd.dow === 6 || hol) ? PRIX.midiWe : PRIX.midiSem;
    const veille = isHoliday(day(dd, 1));
    return (dd.dow === 5 || dd.dow === 6 || dd.dow === 0 || hol || veille) ? PRIX.soirWe : PRIX.soirSem;
  }
  const bookable = (k, h, now) => k > 0 || now.min <= h[1] - 60; // en ligne jusqu'à une heure avant la fermeture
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

  /* ---------- Chiffres qui roulent ---------- */
  function roule(el, txt) {
    if (!el || el.dataset.val === txt) return;
    const prev = el.dataset.val;
    el.dataset.val = txt;
    const forme = (s) => s.replace(/\d/g, '0');
    let r = el.querySelector('.roule__r'), sr = el.querySelector('.visually-hidden');
    if (!r || !prev || forme(prev) !== forme(txt)) {
      el.textContent = '';
      sr = document.createElement('span'); sr.className = 'visually-hidden';
      r = document.createElement('span'); r.className = 'roule__r'; r.setAttribute('aria-hidden', 'true');
      let i = 0;
      for (const ch of txt) {
        const c = document.createElement('span');
        c.className = 'c';
        if (/\d/.test(ch)) {
          const strip = document.createElement('span');
          strip.style.setProperty('--d', motion && prev ? '0' : ch);
          strip.style.setProperty('--i', String(i++));
          for (let n = 0; n < 10; n++) { const s = document.createElement('span'); s.textContent = String(n); strip.append(s); }
          c.append(strip);
        } else { c.textContent = ch; c.classList.add('c--t'); if (ch === NB || ch === ' ') c.classList.add('c--esp'); }
        r.append(c);
      }
      el.append(sr, r);
      if (motion && prev) requestAnimationFrame(() => requestAnimationFrame(() => setDigits(r, txt)));
    } else setDigits(r, txt);
    sr.textContent = txt;
  }
  function setDigits(r, txt) {
    const strips = r.querySelectorAll('.c > span');
    let j = 0;
    for (const ch of txt) if (/\d/.test(ch)) { if (strips[j]) strips[j].style.setProperty('--d', ch); j++; }
  }

  /* ---------- Dialogue de réservation (page Zenchef préremplie) ---------- */
  const resa = $('[data-resa]');
  const frame = resa && $('[data-resa-frame]', resa);
  const attente = resa && $('[data-resa-attente]', resa);
  const canDialog = typeof HTMLDialogElement === 'function' && resa && typeof resa.showModal === 'function';
  let opener = null;
  if (frame) frame.addEventListener('load', () => { if (frame.getAttribute('src')) attente.hidden = true; });
  const bookUrl = (pax, iso) => BOOK_URL + (pax ? `&pax=${pax}` : '') + (iso ? `&day=${iso}` : '');
  function openBooking({ pax, iso, resume }) {
    const url = bookUrl(pax, iso);
    if (!canDialog) { window.open(url, '_blank', 'noopener'); return; }
    opener = document.activeElement;
    if (frame.getAttribute('src') !== url) { attente.hidden = false; frame.src = url; }
    $('[data-resa-onglet]', resa).href = url;
    $('[data-resa-resume]', resa).textContent = resume || 'Kashmir Village, Marseille';
    resa.showModal();
  }
  const resumeDe = (s) => `${cap(quand(s))}, ${dateLongue(s.dd)}, ${eur(adultPrice(s.dd, s.soir))} par adulte`;
  if (canDialog) {
    resa.addEventListener('click', (e) => { if (e.target === resa) resa.close(); });
    $('[data-fermer]', resa).addEventListener('click', () => resa.close());
    resa.addEventListener('close', () => { if (opener && opener.focus) opener.focus({ preventScroll: true }); });
  }
  const nextOf = (soir) => upcoming(16).find((x) => x.soir === soir);
  $$('[data-book]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    let s = null;
    if (a.hasAttribute('data-book-soir')) s = nextOf(true);
    else if (a.hasAttribute('data-book-pastille')) s = pastilleService();
    else if (a.hasAttribute('data-book-fiche')) { s = ficheService(); ouvrirIle(false); }
    else if (a.hasAttribute('data-book-next')) s = upcoming(1)[0];
    if (s) return openBooking({ iso: s.dd.iso, resume: resumeDe(s) });
    openBooking({});
  }));

  /* ---------- Choix partagé : un jour et un service ---------- */
  const R0 = 11 * 60, R1 = 23.5 * 60;
  const choix = { k: 0, soir: false };
  (function initChoix() {
    const s = upcoming(1)[0];
    if (s) { choix.k = s.k; choix.soir = s.soir; }
  })();
  function lire(k, soir) {
    const now = parisNow(), dd = day(now, k), hrs = HOURS[dd.dow];
    if (!hrs.length) return { dd, k, ferme: true };
    const h = hrs[soir ? 1 : 0];
    return { dd, k, soir, h, prix: adultPrice(dd, soir), libre: bookable(k, h, now) };
  }
  const nomJour = (k, dd) => (k === 0 ? 'aujourd’hui' : k === 1 ? 'demain' : dateLongue(dd));
  const ligneDe = (dd, soir) => `${soir ? 'soir' : 'midi'}-${adultPrice(dd, soir) > (soir ? PRIX.soirSem : PRIX.midiSem) ? 'we' : 'sem'}`;

  /* ---------- L'île : le prix de l'heure dont on parle ---------- */
  let pastille = $('[data-pastille]');
  const volet = $('[data-ile-volet]');
  if (pastille && volet) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = pastille.className;
    b.setAttribute('data-pastille', '');
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'ile-volet');
    b.innerHTML = `${pastille.innerHTML}<i class="ile__signe" aria-hidden="true"></i>`;
    pastille.replaceWith(b);
    pastille = b;
  }
  let contexte = 'next';
  function pastilleService() {
    if (contexte === 'midi') return nextOf(false);
    if (contexte === 'soir') return nextOf(true);
    if (contexte === 'choix' || contexte === 'calcul') {
      const l = lire(choix.k, choix.soir);
      if (!l.ferme && l.libre) return { dd: l.dd, k: l.k, soir: l.soir, h: l.h };
    }
    return upcoming(1)[0];
  }
  function renderPastille() {
    if (!pastille) return;
    const s = pastilleService();
    if (!s) return;
    $('[data-pastille-quand]', pastille).textContent = cap(quand(s));
    roule($('[data-pastille-prix]', pastille), eur(adultPrice(s.dd, s.soir)));
    pastille.setAttribute('aria-label', `${cap(quand(s))} : ${eur(adultPrice(s.dd, s.soir))} par adulte. ${pastille.tagName === 'BUTTON' ? 'La journée au Village' : 'Voir les prix'}`);
  }
  const navLinks = $$('.ile__nav a, .ile__onglets a, .plan a');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ents) => {
      ents.forEach((e) => {
        if (!e.isIntersecting) return;
        const c = e.target.dataset.service || 'next';
        if (c !== contexte) { contexte = c; renderPastille(); }
        const id = e.target.id;
        if (id) {
          navLinks.forEach((a) => {
            const ici = a.getAttribute('href') === `#${id}`;
            a.classList.toggle('est-ici', ici);
            if (ici) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
          });
          const o = $(`.ile__onglets a[href="#${id}"]`);
          if (o && onglets && onglets.scrollWidth > onglets.clientWidth) onglets.scrollTo({ left: o.offsetLeft - 12, behavior: motion ? 'smooth' : 'auto' });
        }
      });
    }, { rootMargin: '-50% 0px -50% 0px' });
    [$('[data-ouverture]'), ...$$('[data-service]')].forEach((el) => el && io.observe(el));
  }

  /* ---------- L'île : la barre se resserre, les rubriques descendent, le prix ouvre la fiche ---------- */
  const ile = $('[data-ile]'), onglets = $('[data-onglets]');
  const fond = document.createElement('div');
  fond.className = 'fond-ile';
  fond.setAttribute('aria-hidden', 'true');
  document.body.append(fond);
  let soirFiche = null;
  function jourFiche() {
    const now = parisNow();
    for (let k = 0; k < 8; k++) {
      const dd = day(now, k), h = HOURS[dd.dow];
      if (h.length && !(k === 0 && now.min >= h[h.length - 1][1])) return { dd, k, h, now };
    }
    return null;
  }
  function ficheService() {
    const f = jourFiche();
    if (!f) return upcoming(1)[0];
    const soir = soirFiche !== null ? soirFiche : f.k === 0 && f.now.min >= f.h[0][1];
    const s = { dd: f.dd, k: f.k, soir, h: f.h[soir ? 1 : 0] };
    return bookable(s.k, s.h, f.now) ? s : nextOf(soir);
  }
  function peindreFiche() {
    const f = volet && jourFiche();
    if (!f) return;
    const { dd, k, h, now } = f;
    const soir = soirFiche !== null ? soirFiche : k === 0 && now.min >= h[0][1];
    const [o, c] = h[soir ? 1 : 0];
    $('[data-fiche-jour]', volet).textContent = k === 0 ? 'Aujourd’hui' : k === 1 ? 'Demain' : cap(JOUR[dd.dow]);
    $('[data-fiche-date]', volet).textContent = dateLongue(dd);
    const e = etatDuJour(now), et = $('[data-fiche-etat]', volet);
    et.dataset.etat = e.etat;
    $('span', et).textContent = e.txt;
    $$('[data-fiche-svc]', volet).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ficheSvc === 'soir') === soir)));
    $('[data-bascule]', volet).classList.toggle('est-soir', soir);
    roule($('[data-fiche-prix]', volet), eur(adultPrice(dd, soir)));
    $('[data-fiche-heures]', volet).textContent = `${hm(o)} – ${hm(c)}`;
    const s = ficheService();
    const autre = s && (s.dd.iso !== dd.iso || s.soir !== soir) && adultPrice(s.dd, s.soir) !== adultPrice(dd, soir);
    $('[data-fiche-btn]', volet).textContent = s ? `Réserver ${quand(s)}${autre ? `, ${eur(adultPrice(s.dd, s.soir))}` : ''}` : 'Réserver une table';
    $$('.semaine li', volet).forEach((li) => li.classList.toggle('aujourdhui', li.dataset.jours.split(' ').includes(String(now.dow))));
  }
  function ouvrirIle(oui) {
    if (!ile || !volet || pastille.tagName !== 'BUTTON') return;
    if (oui === ile.classList.contains('est-ouverte')) return;
    ile.classList.toggle('est-ouverte', oui);
    fond.classList.toggle('est-la', oui);
    pastille.setAttribute('aria-expanded', String(oui));
    volet.inert = !oui;
    if (oui) peindreFiche();
  }
  if (volet && pastille && pastille.tagName === 'BUTTON') {
    pastille.addEventListener('click', () => ouvrirIle(!ile.classList.contains('est-ouverte')));
    fond.addEventListener('click', () => ouvrirIle(false));
    volet.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fiche-svc]');
      if (b) { soirFiche = b.dataset.ficheSvc === 'soir'; peindreFiche(); return; }
      if (e.target.closest('a[href^="#"]')) ouvrirIle(false);
    });
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !ile.classList.contains('est-ouverte')) return;
      const dedans = ile.contains(document.activeElement);
      ouvrirIle(false);
      if (dedans) pastille.focus();
    });
  }
  const tarifs = $('#tarifs');
  let ileTick = false;
  function surDefilement() {
    ileTick = false;
    if (!ile) return;
    ile.classList.toggle('est-defile', scrollY > 40);
    const passe = !!tarifs && tarifs.getBoundingClientRect().top < 140;
    if (passe !== ile.classList.contains('a-passe')) {
      ile.classList.toggle('a-passe', passe);
      root.classList.toggle('ile-onglets', passe);
    }
  }
  addEventListener('scroll', () => { if (!ileTick) { ileTick = true; requestAnimationFrame(surDefilement); } }, { passive: true });
  surDefilement();

  /* ---------- État en direct : le ticket de l'ouverture, le fil du jour ---------- */
  function etatDuJour(now) {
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
  const posPct = (m) => `${((m - R0) / (R1 - R0)) * 100}%`;
  function renderEtat() {
    const now = parisNow(), s = etatDuJour(now), next = upcoming(1)[0];
    const t = $('[data-status]');
    if (t) {
      t.dataset.etat = s.etat;
      $('[data-status-text]', t).textContent = s.txt + '.';
      if (next) {
        const p = $('[data-prochain]', t);
        if (!p.querySelector('.roule')) {
          p.textContent = '';
          const q = document.createElement('span'); q.dataset.q = '';
          const r = document.createElement('span'); r.className = 'roule';
          p.append(q, r, ' par adulte.');
        }
        p.querySelector('[data-q]').textContent = `${cap(quand(next))}${NB}:`;
        roule(p.querySelector('.roule'), eur(adultPrice(next.dd, next.soir)));
      }
    }
    const fil = $('[data-fil]');
    if (fil) {
      const h = HOURS[now.dow];
      fil.hidden = !h.length;
      if (h.length) {
        [$('[data-fil-midi]', fil), $('[data-fil-soir]', fil)].forEach((el, i) => {
          el.style.setProperty('--g', posPct(h[i][0]));
          el.style.setProperty('--w', `calc(${posPct(h[i][1])} - ${posPct(h[i][0])})`);
        });
        const b = $('[data-fil-now]', fil);
        b.hidden = now.min < R0 || now.min > R1;
        b.style.setProperty('--x', posPct(clamp(now.min, R0, R1)));
      }
    }
    $$('.horaires tr[data-jour]').forEach((tr) => tr.classList.toggle('aujourdhui', +tr.dataset.jour === now.dow));
    const al = $('[data-safran]');
    if (al) {
      const sv = HOURS[now.dow][1];
      if (!sv) al.textContent = `mardi à 19${NB}h. Le lundi, la vallée se repose`;
      else if (now.min >= sv[0] && now.min < sv[1]) al.textContent = `à ${hm(sv[0])}. En ce moment, il est ouvert`;
      else if (now.min < sv[0]) al.textContent = `ce soir à ${hm(sv[0])}`;
      else { const d2 = HOURS[day(now, 1).dow][1]; al.textContent = d2 ? `demain à ${hm(d2[0])}` : `mardi à 19${NB}h`; }
    }
    const pm = $('[data-prix-midi]');
    if (pm) pm.textContent = eur(PRIX.midiSem);
    const sb = $('[data-soir-btn]'), sn = nextOf(true);
    if (sb && sn) sb.textContent = `Réserver ${quand(sn)}`;
    renderPastille();
    if (ile && ile.classList.contains('est-ouverte')) peindreFiche();
  }

  /* ---------- 1. Ouverture : la tablée tient, deux photos suivent ---------- */
  const ouverture = $('[data-ouverture]');
  const vues = $$('[data-vue]');
  const relais = $('[data-relais]');
  let vueCourante = 0;
  if (relais && vues.length > 1) {
    relais.hidden = false;
    const fils = $('[data-relais-fils]', relais), pause = $('[data-relais-pause]', relais);
    const boutons = vues.map((v, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Photo ${i + 1} sur ${vues.length} : ${v.querySelector('figcaption').textContent}`);
      b.setAttribute('aria-pressed', String(i === 0));
      b.innerHTML = '<i><b></b></i>';
      if (v.dataset.duree) b.style.setProperty('--duree', v.dataset.duree);
      b.addEventListener('click', () => montre(i));
      b.querySelector('b').addEventListener('animationend', () => montre((vueCourante + 1) % vues.length));
      fils.append(b);
      return b;
    });
    function charge(i) { const img = vues[i] && vues[i].querySelector('img'); if (img && img.loading === 'lazy') img.loading = 'eager'; }
    function montre(i) {
      charge(i); charge((i + 1) % vues.length);
      vues[vueCourante].classList.remove('est-active');
      vueCourante = i;
      vues[i].classList.add('est-active');
      boutons.forEach((b, j) => {
        b.setAttribute('aria-pressed', String(j === i));
        b.classList.toggle('est-passe', j < i);
        const fill = b.querySelector('b');
        fill.style.animation = 'none'; void fill.offsetWidth; fill.style.animation = '';
      });
    }
    window.addEventListener('load', () => charge(1));
    if (motion) {
      pause.addEventListener('click', () => {
        const p = pause.getAttribute('aria-pressed') !== 'true';
        pause.setAttribute('aria-pressed', String(p));
        pause.setAttribute('aria-label', p ? 'Reprendre le défilement des photos' : 'Mettre en pause le défilement des photos');
        relais.classList.toggle('est-arrete', p);
        ouverture.classList.toggle('est-arrete', p);
      });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => relais.classList.toggle('hors-vue', !e.isIntersecting), { threshold: 0.2 }).observe(ouverture);
      }
      document.addEventListener('visibilitychange', () => relais.classList.toggle('hors-vue', document.hidden));
    }
  }

  /* ---------- 2. Le prix : un jour, Midi ou Soir ; le prix tourne, Réserver suit ---------- */
  const panneau = $('[data-choix]');
  let calcSync = null, rendreChoix = null;
  if (panneau) {
    panneau.hidden = false;
    const boxJ = $('[data-c-jours]', panneau), svcs = $$('[data-svc]', panneau);
    const bouton = $('[data-c-book]', panneau), note = $('[data-c-note]', panneau);
    let versMardi = false;
    function renderJours() {
      const now = parisNow();
      boxJ.innerHTML = '';
      for (let k = 0; k < 7; k++) {
        const dd = day(now, k), ferme = !HOURS[dd.dow].length, b = document.createElement('button');
        b.type = 'button';
        b.className = `jour${ferme ? ' jour--ferme' : ''}`;
        b.setAttribute('aria-pressed', String(k === choix.k));
        const nom = k === 0 ? 'Auj.' : k === 1 ? 'Dem.' : cap(JOUR_C[dd.dow]);
        const d = ferme ? 'Fermé' : String(dd.d);
        b.innerHTML = `<span class="jour__nom">${nom}</span><span class="jour__d">${d}</span>`;
        b.setAttribute('aria-label', `${k === 0 ? 'Aujourd’hui, ' : k === 1 ? 'Demain, ' : ''}${dateLongue(dd)}${ferme ? ', fermé' : ''}`);
        b.addEventListener('click', () => {
          choix.k = k;
          const l0 = lire(k, choix.soir);
          if (!l0.ferme && !l0.libre && !choix.soir && lire(k, true).libre) choix.soir = true;
          render(true);
        });
        boxJ.append(b);
      }
    }
    function render(parLaMain) {
      const l = lire(choix.k, choix.soir), dd = l.dd, nj = nomJour(choix.k, dd);
      $$('button', boxJ).forEach((b, k) => b.setAttribute('aria-pressed', String(k === choix.k)));
      const hrs = HOURS[dd.dow];
      svcs.forEach((b) => {
        const soir = b.dataset.svc === 'soir', h = hrs[soir ? 1 : 0];
        b.setAttribute('aria-pressed', String(!l.ferme && soir === choix.soir));
        b.disabled = !!l.ferme;
        $('[data-svc-h]', b).textContent = h ? `${hm(h[0])} – ${hm(h[1])}` : 'Fermé';
      });
      panneau.classList.toggle('est-soir', !l.ferme && choix.soir);
      panneau.classList.toggle('est-ferme', !!l.ferme);
      $$('.prix tr[data-ligne]').forEach((tr) => tr.classList.remove('est-choisie'));
      const lecture = $('[data-c-quand]', panneau);
      versMardi = !!l.ferme;
      if (l.ferme) {
        roule($('[data-c-prix]', panneau), 'Fermé');
        lecture.textContent = `${cap(nj)}, la vallée se repose. Mardi midi${NB}: ${eur(adultPrice(day(dd, 1), false))}.`;
        bouton.disabled = false;
        bouton.firstChild.textContent = 'Voir mardi';
        note.textContent = '';
      } else {
        roule($('[data-c-prix]', panneau), eur(l.prix));
        lecture.textContent = `${cap(nj)}${choix.k > 1 ? '' : `, ${dateLongue(dd)}`}, ${l.soir ? 'le soir' : 'le midi'}${NB}: service de ${hm(l.h[0])} à ${hm(l.h[1])}.`;
        const tr = $(`.prix tr[data-ligne="${ligneDe(dd, l.soir)}"]`);
        if (tr) tr.classList.add('est-choisie');
        bouton.disabled = !l.libre;
        bouton.firstChild.textContent = l.libre ? `Réserver ${quand({ k: choix.k, dd, soir: l.soir })}` : 'Plus réservable en ligne';
        note.textContent = l.libre ? '' : 'Ce service est passé ou ferme dans moins d’une heure.';
      }
      if (parLaMain && calcSync) calcSync(choix.k, choix.soir);
      if (contexte === 'choix') renderPastille();
    }
    svcs.forEach((b) => b.addEventListener('click', () => { choix.soir = b.dataset.svc === 'soir'; render(true); }));
    bouton.addEventListener('click', () => {
      if (versMardi) {
        const now = parisNow();
        for (let k = choix.k + 1; k < 7; k++) if (HOURS[day(now, k).dow].length) { choix.k = k; choix.soir = false; break; }
        render(true);
        bouton.focus({ preventScroll: true });
        return;
      }
      const l = lire(choix.k, choix.soir);
      if (l.ferme || !l.libre) return;
      openBooking({ iso: l.dd.iso, resume: resumeDe({ dd: l.dd, k: l.k, soir: l.soir }) });
    });
    renderJours();
    render();
    rendreChoix = () => { renderJours(); render(); };
  }

  /* ---------- 7. Votre table ---------- */
  const calc = $('[data-calcul]');
  if (calc) {
    calc.hidden = false;
    const table = { adult: 2, teen: 0, kid: 0, baby: 0 };
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem('kv-table') || 'null'); } catch (e) { /* mode privé */ }
    if (saved && typeof saved === 'object') Object.keys(table).forEach((k) => { if (Number.isInteger(saved[k])) table[k] = Math.max(0, Math.min(20, saved[k])); });
    if (table.adult < 1) table.adult = 1;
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
    sel.value = String(choix.k);
    radios.forEach((r) => { r.checked = (r.value === 'soir') === choix.soir; });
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
      roule($('[data-calcul-somme]', calc), eur(total).replace('gratuit', `0,00${NB}€`));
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
        alerte.innerHTML = `À ${pax()}, la réservation se fait par téléphone&nbsp;: <a class="lien lien--clair" href="tel:${TEL}">${TEL_AFF}</a>.`;
        go.disabled = false; go.textContent = 'Appeler le restaurant';
      } else {
        alerte.hidden = true; go.disabled = false;
        go.textContent = `Réserver pour ${pax()}, ${quand({ k, dd, soir })}`;
      }
      try { sessionStorage.setItem('kv-table', JSON.stringify({ ...table })); } catch (e) { /* ignore */ }
      return { k, soir };
    }
    function versRegle() {
      const { k, soir } = render();
      if (k < 7) {
        choix.k = k;
        choix.soir = !!soir;
        if (rendreChoix) rendreChoix();
      }
      if (contexte === 'calcul') renderPastille();
    }
    calcSync = (k, soir) => {
      if (k >= 14 || !sel.options[k] || sel.options[k].disabled) return;
      sel.value = String(k);
      radios.forEach((r) => { r.checked = (r.value === 'soir') === !!soir; });
      render();
    };
    $$('.pas', calc).forEach((row) => {
      const key = row.dataset.pas;
      $('[data-plus]', row).addEventListener('click', () => { if (pax() < 20) { table[key]++; render(); } });
      $('[data-moins]', row).addEventListener('click', () => { if (table[key] > (key === 'adult' ? 1 : 0)) { table[key]--; render(); } });
    });
    sel.addEventListener('change', versRegle);
    radios.forEach((r) => r.addEventListener('change', versRegle));
    $('[data-calcul-form]', calc).addEventListener('submit', (e) => {
      e.preventDefault();
      if (pax() > MAX_ONLINE) { window.location.href = `tel:${TEL}`; return; }
      const dd = day(parisNow(), +sel.value), soir = (radios.find((x) => x.checked) || {}).value === 'soir';
      openBooking({ pax: pax(), iso: dd.iso, resume: `${pax()} personne${pax() > 1 ? 's' : ''}, ${dateLongue(dd)}, ${soir ? 'le soir' : 'le midi'}` });
    });
    render();
  }

  /* ---------- 3. Le buffet : une marche, les escales passent, les médaillons tournent ---------- */
  const buffet = $('[data-buffet]');
  const escales = buffet && $('[data-escales]', buffet);
  const rail = buffet && $('[data-rail]', buffet);
  const stations = escales ? $$(':scope > li', escales) : [];
  const assiettes = rail ? $$('[data-assiette]', rail) : [];
  let mesureBuffet = null;
  function mesurer() {
    if (!escales) return;
    mesureBuffet = {
      vw: innerWidth,
      max: Math.max(0, (stations[stations.length - 1].offsetLeft + stations[stations.length - 1].offsetWidth + parseFloat(getComputedStyle(escales).paddingRight)) - innerWidth),
      centres: stations.map((li) => li.offsetLeft + li.offsetWidth / 2),
      imgs: stations.map((li) => li.querySelector('.escale__image img')),
    };
    if (motion) buffet.style.height = `${mesureBuffet.max + innerHeight}px`;
  }
  function railActif(cx) {
    let best = 1, d = Infinity;
    for (let i = 1; i <= 6; i++) { const dd = Math.abs(mesureBuffet.centres[i] - cx); if (dd < d) { d = dd; best = i; } }
    assiettes.forEach((a) => a.classList.toggle('est-la', +a.dataset.assiette === best));
  }
  if (rail && escales) {
    rail.hidden = false;
    assiettes.forEach((a) => a.addEventListener('click', () => {
      const i = +a.dataset.assiette;
      if (!mesureBuffet) mesurer();
      if (motion) {
        const total = buffet.offsetHeight - innerHeight;
        const x = clamp((mesureBuffet.centres[i] - innerWidth / 2) / (mesureBuffet.max || 1));
        const top = buffet.getBoundingClientRect().top + scrollY;
        scrollTo({ top: top + x * total, behavior: 'smooth' });
      } else {
        escales.scrollTo({ left: stations[i].offsetLeft - parseFloat(getComputedStyle(escales).paddingLeft), behavior: 'auto' });
      }
    }));
    if (!motion) {
      escales.addEventListener('scroll', () => { if (!mesureBuffet) mesurer(); railActif(escales.scrollLeft + innerWidth / 2); }, { passive: true });
    }
  }

  /* ---------- Scènes au défilement : une seule boucle, seulement pour ce qui est à l'écran ---------- */
  const scenes = [];
  function scene(el, update) { if (el) scenes.push({ el, update, on: true }); }
  let vh = innerHeight;

  if (motion) {
    const carte = $('#tarifs'), ouvScene = $('[data-ouv-scene]'), ouvTexte = $('[data-ouv-texte]');
    scene(ouverture, () => {
      const t = carte.getBoundingClientRect().top;
      const c = clamp(1 - t / vh);
      ouvScene.style.transform = `scale(${1 - 0.06 * c}) translate3d(0,${-c * 3}%,0)`;
      ouvTexte.style.opacity = String(1 - clamp(c * 1.4));
    });

    scene(buffet, (r) => {
      if (!mesureBuffet) mesurer();
      const total = buffet.offsetHeight - vh;
      const p = clamp(-r.top / (total || 1));
      const tx = -p * mesureBuffet.max;
      escales.style.transform = `translate3d(${tx}px,0,0)`;
      const vw = mesureBuffet.vw;
      mesureBuffet.imgs.forEach((img, i) => {
        if (!img) return;
        const off = (mesureBuffet.centres[i] + tx - vw / 2) / vw;
        if (off > -1.2 && off < 1.2) img.style.transform = `scale(1.14) translate3d(${(-off * 6).toFixed(2)}%,0,0)`;
      });
      rail.style.setProperty('--tour', `${(p * 540).toFixed(1)}deg`);
      rail.style.setProperty('--avance', p.toFixed(3));
      railActif(vw / 2 - tx);
    });
    if (escales) escales.addEventListener('focusin', (e) => {
      const li = e.target.closest('.escales > li');
      $('[data-buffet-epingle]').scrollLeft = 0;
      if (!li || !mesureBuffet) return;
      const i = stations.indexOf(li);
      const x = clamp((mesureBuffet.centres[i] - innerWidth / 2) / (mesureBuffet.max || 1));
      const top = buffet.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + x * (buffet.offsetHeight - innerHeight), behavior: 'auto' });
    });

    const salle = $('#salle'), cliches = $$('[data-profondeur]');
    let cl = null;
    const mesurerCliches = () => { cl = cliches.map((el) => ({ el, d: parseFloat(el.dataset.profondeur), c: el.offsetTop + el.offsetHeight / 2 })); };
    scene(salle, (r) => {
      if (!cl) mesurerCliches();
      cl.forEach(({ el, d, c }) => {
        const off = r.top + c - vh / 2;
        el.style.transform = `translate3d(0,${(off * d).toFixed(1)}px,0)`;
      });
    });

    // les pétales de safran se détachent, et le motif de l'entrée glisse sous vos pas
    const am = $('[data-apres-midi]'), boite = $('[data-petales]');
    const P = [[6, 4, 16, .9, 40], [18, 10, 12, 1.25, -60], [31, 2, 20, .7, 80], [44, 14, 14, 1.1, -30], [58, 6, 18, .85, 50], [71, 12, 12, 1.3, -80],
      [84, 3, 22, .75, 30], [93, 16, 14, 1.15, -50], [12, 30, 13, 1.0, 70], [38, 26, 17, .8, -40], [64, 32, 15, 1.2, 60], [88, 28, 12, .95, -70]];
    const petales = P.map(([x, y, s, v, rot]) => {
      const sp = document.createElement('span');
      sp.className = 'petale';
      sp.style.width = `${s}px`; sp.style.height = `${s * 1.25}px`;
      sp.innerHTML = '<svg viewBox="0 0 120 150"><use href="#boteh"/></svg>';
      boite.append(sp);
      return { sp, x, y, v, rot };
    });
    const sol = $('[data-sol]'), seuil = $('[data-seuil]');
    scene(am, (r) => {
      const H = r.height, W = am.offsetWidth;
      const p = clamp((vh - r.top) / (H + vh));
      petales.forEach(({ sp, x, y, v, rot }, i) => {
        const yy = (y / 100) * H + p * H * 0.62 * v;
        const xx = (x / 100) * W + Math.sin(p * 9 + i) * 34;
        sp.style.transform = `translate3d(${xx.toFixed(1)}px,${yy.toFixed(1)}px,0) rotate(${(p * rot * 6 + i * 30).toFixed(1)}deg)`;
      });
      const rs = seuil.getBoundingClientRect();
      const q = clamp((vh - rs.top) / (rs.height + vh));
      sol.style.transform = `translate3d(${(-q * 192 * 2) % 192}px,0,0)`;
    });

    // le soir : le cadre grandit, le safran s'épanouit, le soir glisse à côté
    const soir = $('[data-soir]');
    const cadre = $('[data-soir-cadre]'), pres = $('[data-soir-pres]');
    const voile = $('.soir__voile', soir), texte = $('[data-soir-texte]');
    let epanoui = false, dejaVu = false;
    try { dejaVu = sessionStorage.getItem('kv-safran') === '1'; } catch (e) { /* ignore */ }
    const petit = () => innerWidth < 700;
    const bloomImg = $('.bloom', pres); if (bloomImg) bloomImg.loading = 'eager';
    scene(soir, (r) => {
      const total = soir.offsetHeight - vh;
      const p = clamp((vh * 0.6 - r.top) / (total + vh * 0.6 || 1));
      const a = ease(clamp(p / 0.42));
      cadre.style.transform = `scale(${lerp(petit() ? 0.86 : 0.72, 1, a).toFixed(4)})`;
      cadre.style.borderRadius = `${((1 - a) * 28).toFixed(1)}px`;
      const z = ease(clamp((p - 0.3) / 0.3));
      const t = ease(clamp((p - 0.6) / 0.22));
      let dx = 0, dy = 0;
      if (t > 0) {
        if (petit()) {
          const haut = ile ? ile.getBoundingClientRect().bottom : 0;
          dy = Math.min(0, (haut + vh - texte.offsetHeight) / 2 - 0.56 * vh) * t;
        }
        else dx = Math.min(0, (innerWidth - texte.offsetWidth) / 2 - 0.51 * innerWidth) * t;
      }
      pres.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0) scale(${(1 + z * (petit() ? 0.12 : 0.03)).toFixed(4)})`;
      const on = p >= 0.44;
      if (on !== epanoui) {
        epanoui = on;
        soir.classList.toggle('est-epanoui', on);
        if (on && !dejaVu) {
          dejaVu = true;
          soir.classList.add('s-epanoui');
          setTimeout(() => soir.classList.remove('s-epanoui'), 1500);
          try { sessionStorage.setItem('kv-safran', '1'); } catch (e) { /* ignore */ }
        }
      }
      voile.style.opacity = String(t);
      texte.style.setProperty('--t', t.toFixed(4));
      texte.style.visibility = t > 0.01 ? 'visible' : 'hidden';
    });
    texte.addEventListener('focusin', () => texte.classList.add('est-force'));
    texte.addEventListener('focusout', () => texte.classList.remove('est-force'));
    // la lumière du visiteur : un halo chaud suit la main une fois le safran ouvert
    const proj = $('[data-projecteur]');
    if (matchMedia('(pointer: fine)').matches) {
      let px = 0, py = 0, ptick = false;
      soir.addEventListener('pointermove', (e) => {
        px = e.clientX; py = e.clientY;
        proj.classList.add('est-actif');
        if (!ptick) { ptick = true; requestAnimationFrame(() => { ptick = false; proj.style.transform = `translate3d(${px}px,${py}px,0)`; }); }
      });
      soir.addEventListener('pointerleave', () => proj.classList.remove('est-actif'));
    }

    let tick = false;
    const frame = () => {
      tick = false;
      for (const s of scenes) if (s.on) s.update(s.el.getBoundingClientRect());
    };
    const demande = () => { if (!tick) { tick = true; requestAnimationFrame(frame); } };
    addEventListener('scroll', demande, { passive: true });
    addEventListener('resize', () => { vh = innerHeight; mesureBuffet = null; cl = null; mesurer(); demande(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((ents) => ents.forEach((e) => {
        const s = scenes.find((x) => x.el === e.target);
        if (s) s.on = e.isIntersecting;
        if (e.isIntersecting) demande();
      }), { rootMargin: '20% 0px 20% 0px' });
      scenes.forEach((s) => io.observe(s.el));
    }
    window.addEventListener('load', () => { mesureBuffet = null; cl = null; mesurer(); demande(); });
    mesurer();
    frame();

    if ('IntersectionObserver' in window) {
      const vu = new IntersectionObserver((ents) => ents.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('est-vue');
        vu.unobserve(e.target);
      }), { threshold: 0.04 });
      $$('[data-rideau], .monte').forEach((el) => vu.observe(el));
    } else $$('[data-rideau], .monte').forEach((el) => el.classList.add('est-vue'));
  } else if (rail && escales) {
    mesurer();
    railActif(innerWidth / 2);
  }

  /* ---------- 2 bis. Fait maison : la page tient, la phrase s'encre de safran, la route de cuivre se trace ----------
     Un médaillon s'allume à chaque plat ; le grand numéro roule ; le sceau tourne avec la main. Un plat se clique. */
  const maison = $('[data-maison]');
  if (maison) {
    const piste = $('[data-maison-piste]', maison);
    const mots = $$('.mot', maison);
    const etapes = $$('[data-maison-etapes] li', maison);
    const ligne = $('[data-maison-ligne]', maison), sceau = $('[data-maison-sceau]', maison), fondNo = $('[data-maison-no]', maison);
    let actif = -1;
    const montrer = (i) => {
      if (i === actif) return;
      actif = i;
      etapes.forEach((li, k) => {
        li.classList.toggle('est-active', k === i);
        li.classList.toggle('est-atteinte', k <= i);
        const b = $('button', li);
        if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      if (fondNo) roule(fondNo, `0${i + 1}`);
    };
    if (fondNo) fondNo.classList.add('roule');
    if (motion && 'IntersectionObserver' in window) {
      maison.classList.add('maison--scene');
      let raf = 0, dedans = false;
      const peindre = () => {
        raf = 0;
        const r = piste.getBoundingClientRect();
        const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
        // la phrase s'encre sur le premier quart, puis la route se trace d'un plat à l'autre
        const encre = clamp(p / 0.22) * mots.length;
        mots.forEach((m, k) => m.classList.toggle('est-encre', k < encre));
        const q = clamp((p - 0.12) / 0.8);
        montrer(Math.min(2, Math.floor(q * 3)));
        if (ligne) ligne.style.setProperty('--p', q.toFixed(3));
        if (sceau) sceau.style.setProperty('--tour', `${(p * 280).toFixed(1)}deg`);
      };
      const demander = () => { if (dedans && !raf) raf = requestAnimationFrame(peindre); };
      new IntersectionObserver(([e]) => { dedans = e.isIntersecting; demander(); }).observe(piste);
      addEventListener('scroll', demander, { passive: true });
      addEventListener('resize', demander);
      etapes.forEach((li, k) => $('button', li).addEventListener('click', () => {
        const top = piste.getBoundingClientRect().top + scrollY;
        const course = piste.offsetHeight - innerHeight;
        scrollTo({ top: top + course * (0.12 + 0.8 * ((k + 0.5) / 3)), behavior: 'smooth' });
      }));
      peindre();
    } else {
      montrer(0);
      etapes.forEach((li) => li.classList.add('est-atteinte'));
      etapes.forEach((li, k) => $('button', li).addEventListener('click', () => montrer(k)));
    }
  }

  /* ---------- 6 bis. Anniversaires : composez la fête ----------
     L'occasion change le titre ; le nombre roule ; au-delà de 20, le gâteau passe au safran, le safran s'épanouit
     et les pétales tombent ; la date au plus tôt est à 48 h ; réservation en ligne jusqu'à 10, au-delà par téléphone. */
  const fete = $('[data-fete]');
  const planif = fete && $('[data-planif]', fete);
  if (planif) {
    planif.hidden = false;
    const SEUIL = 20;
    const OCC = {
      anniv: { titre: 'Votre anniversaire', dit: 'Un anniversaire' },
      famille: { titre: 'Votre repas de famille', dit: 'Un repas de famille' },
      collegues: { titre: 'Votre repas d’équipe', dit: 'Un repas entre collègues' },
      autre: { titre: 'Votre fête', dit: 'Une fête' },
    };
    const quoi = $('[data-fete-quoi]', fete), nbOut = $('[data-planif-nb]', planif), curseur = $('[data-planif-curseur]', planif);
    const gateau = $('[data-offre-gateau]', fete), gEtat = $('[data-offre-gateau-etat]', fete), gJauge = $('[data-offre-gateau-jauge]', fete);
    const dateEl = $('[data-offre-date]', fete), decor = $('[data-offre-decor]', fete), boite = $('[data-offre-petales]', fete);
    const resume = $('[data-fete-resume]', fete), resa = $('[data-fete-resa]', fete), note = $('[data-fete-note]', fete);
    [gEtat, gJauge.parentElement, dateEl, decor].forEach((el) => { el.hidden = false; });
    let nb = +curseur.value, offert = nb > SEUIL;

    // le premier service qui commence au moins 48 heures après maintenant, à l'heure de Marseille
    function auPlusTot() {
      const now = parisNow(), min = now.min + 48 * 60;
      for (let k = 2; k < 20; k++) {
        const dd = day(now, k);
        const h = HOURS[dd.dow] || [];
        for (let i = 0; i < h.length; i++) if (k * 1440 + h[i][0] >= min) return { dd, k, soir: i === 1, h: h[i] };
      }
      return null;
    }
    const plusTot = auPlusTot();
    if (plusTot) dateEl.textContent = `Au plus tôt : ${dateLongue(plusTot.dd)}, ${plusTot.soir ? 'le soir' : 'le midi'}`; else dateEl.hidden = true;

    function pluie() {
      if (!motion) return;
      boite.textContent = '';
      const C = ['var(--encre)', 'var(--indigo)', '#FBF5E6', 'var(--cuivre)'];
      for (let n = 0; n < 20; n++) {
        const sp = document.createElement('span');
        sp.style.cssText = `--x:${(Math.random() * 94).toFixed(1)}%;--s:${(10 + Math.random() * 12).toFixed(0)}px;--d:${(1.8 + Math.random() * 1.6).toFixed(2)}s;--t:${(Math.random() * 0.5).toFixed(2)}s;--dx:${(Math.random() * 80 - 40).toFixed(0)}px;--r:${(Math.random() * 540 - 270).toFixed(0)}deg;--c:${C[n % C.length]}`;
        sp.innerHTML = '<svg viewBox="0 0 120 150"><use href="#boteh"/></svg>';
        boite.append(sp);
      }
    }
    const occasion = () => OCC[planif.elements.occasion.value] || OCC.anniv;
    const extras = () => $$('input[name="extra"]:checked', planif).map((x) => x.value);

    function rendre() {
      const o = occasion(), x = extras();
      roule(nbOut, String(nb));
      curseur.value = nb;
      if (quoi.textContent !== o.titre) {
        quoi.textContent = o.titre;
        if (motion) { quoi.classList.remove('change'); void quoi.offsetWidth; quoi.classList.add('change'); }
      }
      const etait = offert;
      offert = nb > SEUIL;
      gateau.classList.toggle('est-offert', offert);
      const manque = SEUIL + 1 - nb;
      gEtat.textContent = offert ? 'Offert pour votre tablée' : `Encore ${manque} ${manque > 1 ? 'personnes' : 'personne'} et il est offert`;
      gJauge.style.setProperty('--p', Math.min(1, nb / (SEUIL + 1)).toFixed(3));
      if (offert && !etait) pluie();
      const parts = [`<b>${o.dit}</b> pour <b>${nb}${NB}personnes</b>`, offert ? 'gâteau au choix offert' : null, 'décor anniversaire inclus'];
      if (x.length) parts.push(x.map((v) => v.toLowerCase()).join(' et '));
      const des = plusTot ? `, dès le ${dateLongue(plusTot.dd).replace(/^\S+ /, '')}` : '';
      resume.innerHTML = `<span class="surtitre surtitre--nuit">Votre demande</span>${parts.filter(Boolean).join(', ')}${des}.`;
      const enLigne = nb <= MAX_ONLINE;
      resa.hidden = !enLigne;
      resa.textContent = `Réserver pour ${nb} en ligne`;
      note.textContent = enLigne ? `Pour le gâteau, le décor ou une animation, appelez-nous : ${TEL_AFF}.` : `Au-delà de 10 personnes, la réservation se fait par téléphone : ${TEL_AFF}.`;
    }
    const regler = (v) => { const n = Math.min(60, Math.max(2, v)); if (n !== nb) { nb = n; rendre(); } };
    $('[data-planif-moins]', planif).addEventListener('click', () => regler(nb - 1));
    $('[data-planif-plus]', planif).addEventListener('click', () => regler(nb + 1));
    curseur.addEventListener('input', () => regler(+curseur.value));
    planif.addEventListener('change', (e) => { if (e.target !== curseur) rendre(); });
    planif.addEventListener('submit', (e) => e.preventDefault());
    resa.addEventListener('click', (e) => {
      if (!canDialog || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openBooking(plusTot ? { pax: nb, iso: plusTot.dd.iso, resume: `${nb} personnes, ${dateLongue(plusTot.dd)}, ${plusTot.soir ? 'le soir' : 'le midi'}` } : { pax: nb });
    });
    rendre();
  }

  renderEtat();
  setInterval(() => { renderEtat(); }, 30000);
})();
