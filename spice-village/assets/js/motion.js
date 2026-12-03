/* Spice Village — the motion layer. No dependencies. Loaded after site.js. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ------------------------------------------------------------------
     Day / night. Night is the house light; the switch opens the other
     one like an iris, from where you clicked.
     ------------------------------------------------------------------ */
  const switches = $$('[data-neon-switch]');
  const paintSwitch = () => {
    const on = root.classList.contains('nuit');
    switches.forEach((b) => {
      b.setAttribute('aria-pressed', String(on));
      const t = $('[data-neon-label]', b);
      if (t) t.textContent = on ? 'Éteindre le néon' : 'Allumer le néon';
    });
  };
  const flip = () => {
    const on = root.classList.toggle('nuit');
    try { localStorage.setItem('sv-theme', on ? 'nuit' : 'jour'); } catch (e) { /* private mode */ }
    paintSwitch();
  };
  switches.forEach((b) => b.addEventListener('click', (e) => {
    const r = b.getBoundingClientRect();
    root.style.setProperty('--vx', `${(e.clientX || r.left + r.width / 2).toFixed(0)}px`);
    root.style.setProperty('--vy', `${(e.clientY || r.top + r.height / 2).toFixed(0)}px`);
    if (document.startViewTransition && !reduce) document.startViewTransition(flip); else flip();
  }));
  paintSwitch();

  /* ------------------------------------------------------------------
     The neon thread: a rail of the sections (desktop), a line (phones)
     ------------------------------------------------------------------ */
  const STOPS = [['top', 'Bienvenue'], ['enseigne', 'L’enseigne'], ['reserver', 'Réserver'], ['village', 'Le Village'], ['buffet', 'Le buffet'], ['moments', 'C’est vous'], ['menu', 'Les formules'], ['galerie', 'Le soir'], ['infos', 'Les horaires'], ['questions', 'Vos questions'], ['acces', 'Venir'], ['a-table', 'À table !']]
    .map(([id, label]) => ({ el: document.getElementById(id), id, label })).filter((s) => s.el);
  const rail = document.createElement('nav');
  rail.className = 'rail';
  rail.setAttribute('aria-label', 'Sections de la page');
  rail.innerHTML = `<ol>${STOPS.map((s) => `<li><a href="#${s.id}"><span>${s.label}</span><b class="sr-only">${s.label}</b></a></li>`).join('')}<i class="rail__fil" aria-hidden="true"></i></ol>`;
  $$('a span', rail).forEach((s) => s.setAttribute('aria-hidden', 'true'));
  document.body.appendChild(rail);
  const railLinks = $$('a', rail);
  const fil = document.createElement('div');
  fil.className = 'fil-neon';
  fil.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fil);

  let lastY = scrollY, vel = 0;
  function thread() {
    const max = root.scrollHeight - innerHeight;
    const p = max > 0 ? clamp(scrollY / max, 0, 1) : 0;
    fil.style.setProperty('--p', p.toFixed(4));
    const mid = innerHeight * .5;
    let cur = 0;
    STOPS.forEach((s, i) => { if (s.el.getBoundingClientRect().top <= mid) cur = i; });
    railLinks.forEach((a, i) => a.setAttribute('aria-current', String(i === cur)));
    // the tube fills up to the current dot, plus how far we are through that section
    const r = STOPS[cur].el.getBoundingClientRect();
    const inside = clamp((mid - r.top) / Math.max(1, r.height), 0, 1);
    rail.firstElementChild.lastElementChild.style.setProperty('--p', ((cur + inside) / STOPS.length).toFixed(4));
    rail.classList.toggle('is-on', scrollY > innerHeight * .5);
  }

  /* ------------------------------------------------------------------
     Section signs and titles
     ------------------------------------------------------------------ */
  const SIGNS = { village: 'Bienvenue', buffet: 'Servez-vous', moments: 'Santé !', menu: 'La carte', famille: 'En famille', acces: 'Par ici' };
  Object.keys(SIGNS).forEach((id) => {
    const head = $(`#${id} .shead`);
    if (!head) return;
    const s = document.createElement('span');
    s.className = 'signe t-neon';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = SIGNS[id];
    head.insertBefore(s, head.firstChild);
  });

  if (!reduce && 'IntersectionObserver' in window) {
    const titles = $$('main h2.t-h2, main h2.t-h1, .enseigne__titre');
    titles.forEach((h) => {
      let i = 0;
      const walk = (node) => {
        Array.from(node.childNodes).forEach((n) => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach((w) => {
              if (!w) return;
              if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(' ')); return; }
              const o = document.createElement('span');
              o.className = 'mw';
              o.innerHTML = '<span></span>';
              o.firstChild.textContent = w;
              o.firstChild.style.setProperty('--i', i++);
              frag.appendChild(o);
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
        });
      };
      walk(h);
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-lit'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -12% 0px', threshold: .2 });
    titles.forEach((h) => io.observe(h));
  }

  /* ------------------------------------------------------------------
     Parallax: photos drift inside their frames (sideways in the buffet)
     ------------------------------------------------------------------ */
  const px = [];
  if (!reduce && 'IntersectionObserver' in window) {
    $$('main .frame > img, main .ad > img').forEach((img) => {
      if (img.closest('.hero, .enseigne, .spot')) return;
      img.classList.add('px');
      px.push({ img, box: img.parentElement, side: !!img.closest('.station'), on: false });
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { const it = px.find((x) => x.box === en.target); if (it) it.on = en.isIntersecting; });
    }, { rootMargin: '20% 20%' });
    px.forEach((it) => io.observe(it.box));
  }
  function parallax() {
    px.forEach((it) => {
      if (!it.on) return;
      const r = it.box.getBoundingClientRect();
      if (it.side) {
        const t = clamp((r.left + r.width / 2 - innerWidth / 2) / innerWidth, -1, 1);
        it.img.style.translate = `${(-t * r.width * .09).toFixed(1)}px 0`;
      } else {
        const t = clamp((r.top + r.height / 2 - innerHeight / 2) / innerHeight, -1, 1);
        it.img.style.translate = `0 ${(-t * r.height * .06).toFixed(1)}px`;
      }
    });
  }

  /* ------------------------------------------------------------------
     The marquee runs with the scroll: faster, and backwards going up
     ------------------------------------------------------------------ */
  const track = $('.marquee__track');
  const marquee = !reduce && track && track.getAnimations ? track.getAnimations()[0] : null;
  let rate = 1;

  /* One scroll loop for everything above */
  let raf = 0;
  function frame() {
    raf = 0;
    const y = scrollY;
    vel = y - lastY; lastY = y;
    thread();
    parallax();
  }
  const ask = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  $$('[data-pin-viewport]').forEach((v) => v.addEventListener('scroll', ask, { passive: true }));
  frame();

  if (reduce) return;

  if (marquee) {
    const tick = () => {
      const want = vel === 0 ? (rate < 0 ? -1 : 1) : clamp(vel / 6, -9, 9) + (vel < 0 ? -1 : 1);
      rate += (want - rate) * .08;
      vel *= .9;
      if (Math.abs(vel) < .05) vel = 0;
      marquee.playbackRate = Math.abs(rate) < .05 ? .05 : rate;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------
     Lights: bokeh that drifts up like the lanterns of the room, pushed
     by the scroll and by the pointer. Night only.
     ------------------------------------------------------------------ */
  const cv = document.createElement('canvas');
  cv.className = 'lueurs';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const COLORS = ['126,238,201', '126,238,201', '220,192,138', '230,180,196'];
  let cw = 0, chh = 0, dots = [], mx = -999, my = -999, lightsOn = false;
  const sprites = COLORS.map((c) => {
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    const g = s.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${c},.55)`); gr.addColorStop(.35, `rgba(${c},.22)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return s;
  });
  function sizeLights() {
    cw = cv.width = Math.round(innerWidth / 2);
    chh = cv.height = Math.round(innerHeight / 2);
    const n = innerWidth < 700 ? 14 : 30;
    dots = Array.from({ length: n }, () => ({
      x: Math.random() * cw, y: Math.random() * chh, r: 6 + Math.random() * 26, vx: (Math.random() - .5) * .12, vy: -(.05 + Math.random() * .22),
      k: Math.floor(Math.random() * sprites.length), ph: Math.random() * 6.28, d: .3 + Math.random() * .7,
    }));
  }
  function lights(t) {
    if (lightsOn && root.classList.contains('nuit') && !document.hidden) {
      ctx.clearRect(0, 0, cw, chh);
      const push = clamp(vel, -40, 40) * .04;
      dots.forEach((p) => {
        const dx = p.x - mx / 2, dy = p.y - my / 2, dist = Math.hypot(dx, dy);
        if (dist < 90 && dist > 0) { p.x += (dx / dist) * (90 - dist) * .03; p.y += (dy / dist) * (90 - dist) * .03; }
        p.x += p.vx + Math.sin(t / 2400 + p.ph) * .08;
        p.y += p.vy - push * p.d;
        if (p.y < -p.r) p.y = chh + p.r; else if (p.y > chh + p.r) p.y = -p.r;
        if (p.x < -p.r) p.x = cw + p.r; else if (p.x > cw + p.r) p.x = -p.r;
        ctx.globalAlpha = (.35 + .35 * Math.sin(t / 1300 + p.ph)) * p.d;
        ctx.drawImage(sprites[p.k], p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      });
    }
    requestAnimationFrame(lights);
  }
  sizeLights();
  addEventListener('resize', sizeLights);
  requestAnimationFrame(lights);
  // the lights wait for the opening to pass: they belong to the rest of the visit
  const hero = $('[data-hero]');
  const setLights = () => { lightsOn = !hero || hero.getBoundingClientRect().bottom < innerHeight * .6; cv.classList.toggle('is-on', lightsOn); };
  addEventListener('scroll', setLights, { passive: true });
  setLights();

  if (!fine) return;

  /* ------------------------------------------------------------------
     Pointer: a soft neon glow, a ring that names the gesture, cards that
     lean, buttons that come to meet you.
     ------------------------------------------------------------------ */
  const aura = document.createElement('div');
  aura.className = 'aura';
  const cur = document.createElement('div');
  cur.className = 'curseur';
  cur.setAttribute('aria-hidden', 'true');
  cur.innerHTML = '<i></i>';
  document.body.append(aura, cur);
  let ax = innerWidth / 2, ay = innerHeight / 2, cx = ax, cy = ay, moving = false;
  const LABELS = [['.volet', (e, el) => (e.clientX - el.getBoundingClientRect().left < el.offsetWidth * .3 ? 'Retour' : 'Suivant')], ['[data-full]', () => 'Voir'], ['[data-pin-viewport]', () => null]];
  addEventListener('pointermove', (e) => {
    mx = e.clientX; my = e.clientY;
    aura.classList.add('is-on');
    let label = null;
    if (!e.target.closest('a, button:not([data-full]), input, label, .hero__bas')) {
      for (const [sel, fn] of LABELS) { const el = e.target.closest(sel); if (el) { label = fn(e, el); break; } }
    }
    cur.classList.toggle('is-on', !!label);
    if (label) cur.firstChild.textContent = label;
    if (!moving) { moving = true; requestAnimationFrame(follow); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { aura.classList.remove('is-on'); cur.classList.remove('is-on'); mx = my = -999; });
  function follow() {
    ax += (mx - ax) * .12; ay += (my - ay) * .12;
    cx += (mx - cx) * .28; cy += (my - cy) * .28;
    aura.style.transform = `translate(${ax.toFixed(1)}px, ${ay.toFixed(1)}px)`;
    cur.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`;
    if (Math.abs(mx - ax) > .3 || Math.abs(my - ay) > .3) requestAnimationFrame(follow); else moving = false;
  }

  $$('.ad, .card-price, .info, .station__media').forEach((el) => {
    el.classList.add('tilt');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const glare = document.createElement('i');
    glare.className = 'glare';
    glare.setAttribute('aria-hidden', 'true');
    el.appendChild(glare);
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.transition = 'transform .25s ease-out';
      el.style.transform = `perspective(1100px) rotateX(${((.5 - y) * 6).toFixed(2)}deg) rotateY(${((x - .5) * 7).toFixed(2)}deg) scale(1.012)`;
      glare.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
      glare.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.transition = 'transform .9s cubic-bezier(.16, 1, .3, 1)'; el.style.transform = ''; });
  });

  $$('.btn--gold, .neon-switch').forEach((el) => {
    el.classList.add('magnet');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.translate = `${((e.clientX - r.left - r.width / 2) * .22).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * .3).toFixed(1)}px`;
    });
    el.addEventListener('pointerleave', () => { el.style.translate = ''; });
  });
})();
