// The app opens like the site (public/site.html night()): only the name at the top has its hair grown, and the salon's
// clipper crosses it behind a short line of red light. Nothing else is covered. Every time the app is opened or come back
// to; only the way back from a booking (the site sets « lx-back ») goes without.
const GROW = 620, CUT = 1750;
/* public/site.html CLIPPER_SVG: its teeth (tips at x 354 of 360) lead */
const CLIPPER = '<svg class="op-clip" viewBox="0 0 360 132" aria-hidden="true" focusable="false">' +
  '<path d="M22 66a9 9 0 1 0-18 0 9 9 0 0 0 18 0z" fill="none" stroke="#0F0E0D" stroke-width="3"/>' +
  '<path d="M42 42C92 34 170 29 262 32v68c-92 3-170-2-220-10a24 24 0 0 1 0-48z" fill="#0F0E0D"/>' +
  '<path d="M52 47.5C100 40.5 170 36.5 228 37" fill="none" stroke="#ECE8E0" stroke-opacity=".2" stroke-width="2" stroke-linecap="round"/>' +
  '<g fill="none" stroke="#ECE8E0" stroke-opacity=".3" stroke-width="2.4" stroke-linecap="round"><path d="M54 53v26"/><path d="M62 51v30"/><path d="M70 50v32"/><path d="M78 49v34"/></g>' +
  '<text x="98" y="71" fill="#ECE8E0" fill-opacity=".86" font-family="Instrument Serif,Times New Roman,serif" font-style="italic" font-size="17" letter-spacing=".2">L’Architecte</text>' +
  '<rect x="186" y="57" width="34" height="18" rx="9" fill="none" stroke="#ECE8E0" stroke-opacity=".5" stroke-width="1.6"/><circle cx="211" cy="66" r="5.6" fill="#ECE8E0"/>' +
  '<path d="M236 31.2h9v69.6h-9z" fill="#ECE8E0"/><path d="M249 31.6h2.4v68.8H249z" fill="#ECE8E0" fill-opacity=".45"/>' +
  '<path d="M262 31l36-10.5q8-2 8 6v79q0 8-8 6L262 101z" fill="#0F0E0D"/>' +
  '<circle cx="283" cy="66" r="5.4" fill="none" stroke="#ECE8E0" stroke-opacity=".7" stroke-width="1.6"/><path d="M279.4 62.4l7.2 7.2" stroke="#ECE8E0" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>' +
  '<path d="M246 22l9-12.5a4.6 4.6 0 0 1 8 4.4L258 31h-12z" fill="#0F0E0D"/><circle cx="258.6" cy="13" r="1.9" fill="#ECE8E0"/>' +
  '<path d="M307 13.5h12.5a3 3 0 0 1 3 3v99a3 3 0 0 1-3 3H307z" fill="#ECE8E0" stroke="#0F0E0D" stroke-width="2"/>' +
  '<path d="M313.5 20v92" stroke="#0F0E0D" stroke-opacity=".28" stroke-width="1.4"/>' +
  '<g fill="#0F0E0D"><rect x="322" y="17.5" width="32" height="3" rx="1.5"/><rect x="322" y="22.9" width="32" height="3" rx="1.5"/><rect x="322" y="28.3" width="32" height="3" rx="1.5"/><rect x="322" y="33.7" width="32" height="3" rx="1.5"/><rect x="322" y="39.1" width="32" height="3" rx="1.5"/><rect x="322" y="44.5" width="32" height="3" rx="1.5"/><rect x="322" y="49.9" width="32" height="3" rx="1.5"/><rect x="322" y="55.3" width="32" height="3" rx="1.5"/><rect x="322" y="60.7" width="32" height="3" rx="1.5"/><rect x="322" y="66.1" width="32" height="3" rx="1.5"/><rect x="322" y="71.5" width="32" height="3" rx="1.5"/><rect x="322" y="76.9" width="32" height="3" rx="1.5"/><rect x="322" y="82.3" width="32" height="3" rx="1.5"/><rect x="322" y="87.7" width="32" height="3" rx="1.5"/><rect x="322" y="93.1" width="32" height="3" rx="1.5"/><rect x="322" y="98.5" width="32" height="3" rx="1.5"/><rect x="322" y="103.9" width="32" height="3" rx="1.5"/><rect x="322" y="109.3" width="32" height="3" rx="1.5"/><rect x="322" y="114.7" width="32" height="3" rx="1.5"/></g></svg>';

type Dot = { x: number; y: number; dx: number; dy: number; r: number };

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
let stop: (() => void) | null = null;

/** The points where the name's hair grows: along the edge of every letter, pointing outwards. */
function hair(g: CanvasRenderingContext2D, w: number, h: number): Dot[] {
  const a = g.getImageData(0, 0, w, h).data;
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && a[(j * w + i) * 4 + 3] > 127;
  const out: Dot[] = [];
  for (let j = 0; j < h; j += 2) {
    for (let i = 0; i < w; i += 2) {
      if (!on(i, j)) continue;
      const nx = (on(i - 2, j) ? 1 : 0) - (on(i + 2, j) ? 1 : 0), ny = (on(i, j - 2) ? 1 : 0) - (on(i, j + 2) ? 1 : 0);
      if (!nx && !ny) continue;
      const len = 0.5 + Math.random() * 3;
      out.push({ x: i, y: j, dx: nx * len + Math.random() - 0.5, dy: ny * len + Math.random() - 0.5, r: 0.3 + Math.random() * 0.45 });
    }
  }
  return out;
}

function play() {
  if (stop) return;
  let raf = 0, over = false;
  const made: Element[] = [];
  let brand: HTMLElement | null = null;
  const end = () => {
    over = true;
    cancelAnimationFrame(raf);
    made.forEach((el) => el.remove());
    if (brand) brand.style.clipPath = '';
    stop = null;
  };
  stop = end;

  const run = (el: HTMLElement) => {
    brand = el;
    window.scrollTo(0, 0);
    const style = getComputedStyle(el), r = el.getBoundingClientRect();
    const M = 8, W = Math.ceil(r.width) + 2 * M, H = Math.ceil(r.height) + 2 * M, dpr = Math.min(2, window.devicePixelRatio || 1);
    const left = r.left + window.scrollX - M, topY = r.top + window.scrollY - M;
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const word = el.textContent || '';
    const cv = document.createElement('canvas');
    cv.className = 'op-grown';
    cv.width = W * dpr; cv.height = H * dpr;
    Object.assign(cv.style, { left: left + 'px', top: topY + 'px', width: W + 'px', height: H + 'px' });
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    const write = () => {
      g.font = font; g.textBaseline = 'middle'; g.fillStyle = style.color;
      if ('letterSpacing' in g) (g as any).letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
      g.fillText(word, M, H / 2 + 1);
    };
    write();
    const dots = hair(g, W, H);
    g.scale(dpr, dpr);
    const line = document.createElement('i');
    line.className = 'op-cut';
    const holder = document.createElement('div');
    holder.innerHTML = CLIPPER;
    const clip = holder.firstElementChild as SVGElement;
    const size = parseFloat(style.fontSize) || 26, th = size * 1.5, tw = (th * 360) / 132;
    clip.style.width = tw + 'px'; clip.style.height = th + 'px';
    document.body.append(cv, line, clip);
    made.push(cv, line, clip);
    const mid = topY + H / 2;
    let t0 = 0;
    const step = (now: number) => {
      const T = now - (t0 || (t0 = now));
      const grow = 0.45 + 0.55 * Math.min(1, T / GROW), k = Math.max(0, Math.min(1, (T - GROW) / CUT));
      g.clearRect(0, 0, W, H);
      write();
      g.beginPath();
      for (const d of dots) { const px = d.x + d.dx * grow, py = d.y + d.dy * grow; g.moveTo(px + d.r, py); g.arc(px, py, d.r, 0, 7); }
      g.fill();
      const x = -4 + ease(k) * (left + W + tw * 0.55 + 4), on = k > 0 && k < 1;
      el.style.clipPath = `inset(-10px ${Math.max(0, left + M + r.width - x).toFixed(1)}px -10px -10px)`;
      cv.style.clipPath = `inset(0 0 0 ${Math.max(0, x - left).toFixed(1)}px)`;
      const lift = Math.max(0, Math.min(1, (x - (left + W)) / (tw * 0.45)));
      line.style.height = H * 1.2 + 'px';
      line.style.opacity = on ? String(1 - lift * lift) : '0';
      line.style.transform = `translate3d(${x.toFixed(1)}px,${(mid - H * 0.6).toFixed(1)}px,0)`;
      clip.style.opacity = on ? String(1 - lift * lift) : '0';
      clip.style.transform = `translate3d(${(x - (tw * 354) / 360).toFixed(1)}px,${(mid - th / 2 - lift * 8).toFixed(1)}px,0)`;
      if (k < 1) raf = requestAnimationFrame(step); else end();
    };
    step(performance.now());
  };

  // the header comes with the app's first render, its letters with the font
  const wait = () => {
    if (over) return;
    const el = document.querySelector<HTMLElement>('.ap-brand');
    if (!el) { raf = requestAnimationFrame(wait); return; }
    el.style.clipPath = 'inset(0 100% 0 0)';
    brand = el;
    const fonts = document.fonts?.load ? document.fonts.load('italic 400 26px "Instrument Serif"') : Promise.resolve();
    Promise.race([fonts, new Promise((res) => setTimeout(res, 700))]).then(() => { if (!over) run(el); }, () => end());
  };
  wait();
}

/** A booking is tapped: the clipper crosses what was touched, then the page goes. The site's gesture, in a third of a second. */
function cuts() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  let gone = false, raf = 0;
  const made: Element[] = [];
  const clear = () => { gone = false; cancelAnimationFrame(raf); made.splice(0).forEach((el) => el.remove()); };
  window.addEventListener('pageshow', clear);
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('.ap a[href*="reserver"]') as HTMLAnchorElement | null;
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (gone) return;
    gone = true;
    navigator.vibrate?.(12);
    const r = a.getBoundingClientRect(), th = Math.max(44, Math.min(70, r.height)), tw = (th * 360) / 132;
    const box = document.createElement('div');
    box.innerHTML = CLIPPER;
    const clip = box.firstElementChild as SVGElement;
    const line = document.createElement('i');
    line.className = 'op-cut';
    Object.assign(clip.style, { position: 'fixed', width: tw + 'px', height: th + 'px', opacity: '1' });
    Object.assign(line.style, { position: 'fixed', height: r.height + 'px', opacity: '1' });
    document.body.append(line, clip);
    made.push(line, clip);
    let t0 = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - (t0 || (t0 = now))) / 360), x = r.left + ease(k) * r.width;
      line.style.transform = `translate3d(${x}px,${r.top}px,0)`;
      clip.style.transform = `translate3d(${x - (tw * 354) / 360}px,${r.top + (r.height - th) / 2}px,0)`;
      if (k < 1) raf = requestAnimationFrame(step); else location.assign(a.href);
    };
    step(performance.now());
  });
}

/** Plays now, and again each time the app is come back to. */
export function opening() {
  cuts();
  // the name at the top is the salon's sign: touched, it is shaved again
  document.addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('.ap-brand')) play(); });
  let back = false;
  try { back = sessionStorage.getItem('lx-back') === '1'; sessionStorage.removeItem('lx-back'); } catch { /* storage off */ }
  if (!back) play();
  let away = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { away = true; return; }
    if (away) { away = false; stop?.(); play(); } // from its start, even if it was left half way
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) play(); });
}
