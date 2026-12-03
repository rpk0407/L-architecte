/* Spice Village — the booking path: express booking, phone dock, finale. */
(() => {
  'use strict';
  const SV = window.SV;
  if (!SV) return;
  const $ = (s, r = document) => r.querySelector(s);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* The dock follows the floating button's rules, but stays over the footer too */
  const dock = $('[data-dock]');
  const hero = $('[data-hero]');
  if (dock && hero && 'IntersectionObserver' in window) {
    let heroOn = true;
    const sync = () => dock.classList.toggle('is-on', !heroOn && !document.querySelector('dialog[open]'));
    new IntersectionObserver(([en]) => { heroOn = en.intersectionRatio > .35; sync(); }, { threshold: [0, .35, 1] }).observe(hero);
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
  }

  /* Where a booking button is already on screen, the floating one steps back */
  if ('IntersectionObserver' in window) {
    const seen = new Set();
    const io = new IntersectionObserver((ens) => {
      ens.forEach((en) => (en.isIntersecting ? seen.add(en.target) : seen.delete(en.target)));
      document.documentElement.classList.toggle('cta-en-vue', seen.size > 0);
    }, { threshold: .3 });
    document.querySelectorAll('[data-resa-form], .finale').forEach((el) => io.observe(el));
  }

  /* Next service, wherever it is named */
  function next() {
    const s = SV.upcoming(1)[0];
    if (!s) return;
    const prix = SV.eur(SV.adultPrice(s.dd, s.dinner));
    const info = $('[data-dock-info]');
    if (info) info.textContent = `${SV.svcName(s)} · ${prix}`;
    const q = $('[data-finale-quand]'), p = $('[data-finale-prix]');
    if (q) q.textContent = SV.svcName(s);
    if (p) p.textContent = prix;
  }
  next();
  setInterval(next, 60000);

  /* Express booking */
  const form = $('[data-resa-form]');
  if (!form) return;
  const quand = $('[data-resa-quand]', form);
  const total = $('[data-resa-total]', form), totalSr = $('[data-resa-total-sr]', form), detail = $('[data-resa-detail]', form);
  let services = [];

  function fill() {
    const keep = form.elements.svc ? form.elements.svc.value : null;
    services = SV.upcoming(6);
    quand.innerHTML = services.map((s, i) => {
      const id = `${s.dd.iso}-${s.dinner ? 's' : 'm'}`;
      return `<label style="--i:${i}"><input type="radio" name="svc" value="${id}"${(keep ? keep === id : i === 0) ? ' checked' : ''}>` +
        `<span><b>${SV.svcName(s)}</b><small>${SV.svcDate(s)}</small><em>${SV.eur(SV.adultPrice(s.dd, s.dinner))}</em></span></label>`;
    }).join('');
    if (!form.elements.svc.value && services.length) $('input[name="svc"]', quand).checked = true;
    update();
  }
  const chosen = () => services.find((s) => `${s.dd.iso}-${s.dinner ? 's' : 'm'}` === form.elements.svc.value) || services[0];

  function update() {
    const s = chosen();
    if (!s) return;
    const pax = +form.elements.pax.value || 2;
    const sum = Math.round(SV.adultPrice(s.dd, s.dinner) * pax * 100);
    total.style.setProperty('--e', Math.floor(sum / 100));
    total.style.setProperty('--c', sum % 100);
    total.classList.add('est-pret');
    const who = `${pax} ${pax > 1 ? 'adultes' : 'adulte'}`;
    detail.textContent = `${who} · ${SV.svcName(s, true)}`;
    totalSr.textContent = `${SV.eur(sum / 100)} pour ${who}, ${SV.svcLong(s)}`;
  }
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => {
    const s = chosen();
    if (!s) return;
    e.preventDefault();
    SV.openBooking({ pax: +form.elements.pax.value || 2, svc: s });
  });
  fill();
  // A service that has just closed leaves the list
  setInterval(() => { if (!document.hidden && !form.matches(':focus-within')) fill(); }, 5 * 60000);
})();
