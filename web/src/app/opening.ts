// The app opens like the site (public/site.html night()): the name in bone on ink with its hair grown, then the salon's
// clipper crosses behind a line of red light and leaves the app in its wake. Every time the app is opened or come back
// to, on every phone; a tap ends it. Only the way back from a booking (the site sets « lx-back ») goes without.
const BONE = '#ECE8E0';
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
type Bit = { x: number; y: number; vx: number; vy: number; a: number; va: number; l: number };

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
let stop: (() => void) | null = null;

/** The points where the name's hair grows: along the edge of every letter, pointing outwards. */
function hair(text: string, font: string, w: number, h: number, x: number, y: number): Dot[] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = font; g.textBaseline = 'alphabetic'; g.fillText(text, x, y);
  const a = g.getImageData(0, 0, w, h).data;
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && a[(j * w + i) * 4 + 3] > 127;
  const out: Dot[] = [];
  for (let j = 0; j < h; j += 2) {
    for (let i = 0; i < w; i += 2) {
      if (!on(i, j)) continue;
      const nx = (on(i - 3, j) ? 1 : 0) - (on(i + 3, j) ? 1 : 0), ny = (on(i, j - 3) ? 1 : 0) - (on(i, j + 3) ? 1 : 0);
      if (!nx && !ny) continue;
      const len = 1 + Math.random() * 6;
      out.push({ x: i, y: j, dx: nx * len + Math.random() * 2 - 1, dy: ny * len + Math.random() * 2 - 1, r: 0.4 + Math.random() * 0.8 });
    }
  }
  return out;
}

function play() {
  const el = document.getElementById('op');
  if (!el || stop) return;
  const W = window.innerWidth, H = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  el.hidden = false;
  el.classList.add('on');
  el.innerHTML = '<div class="op-page"><canvas class="op-name"></canvas></div><canvas class="op-bits"></canvas><i class="op-cut"></i>' + CLIPPER;
  const page = el.firstElementChild as HTMLElement, name = page.firstElementChild as HTMLCanvasElement;
  const bitsCv = el.children[1] as HTMLCanvasElement, line = el.children[2] as HTMLElement, clip = el.children[3] as SVGElement;
  for (const c of [name, bitsCv]) { c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px'; c.getContext('2d')!.scale(dpr, dpr); }
  const g = name.getContext('2d')!, b = bitsCv.getContext('2d')!;

  // the name across the screen, as large as it goes (the site's own word, upright): measured once its letters are in,
  // or the hair would grow around another face
  const word = 'L’Architecte';
  let font = '', tw = 0, x0 = 0, th = 0, tdW = 0, dots: Dot[] = [];
  const base = H * 0.44;
  let capH = 0;
  const setUp = () => {
    g.font = '400 100px "Instrument Serif", "Times New Roman", serif';
    const size = Math.min(128, (100 * W * 0.86) / g.measureText(word).width);
    font = '400 ' + size.toFixed(1) + 'px "Instrument Serif", "Times New Roman", serif';
    g.font = font;
    tw = g.measureText(word).width; x0 = (W - tw) / 2; capH = size * 0.72;
    dots = hair(word, font, Math.ceil(W), Math.ceil(H), x0, base);
    th = Math.max(84, capH * 1.5); tdW = (th * 360) / 132;
    clip.style.width = tdW.toFixed(1) + 'px'; clip.style.height = th.toFixed(1) + 'px';
  };

  const fallen = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? BONE : '#0F0E0D';
  let bits: Bit[] = [], last = 0, raf = 0, t0 = 0;
  const end = () => {
    cancelAnimationFrame(raf);
    el.hidden = true; el.innerHTML = ''; el.classList.remove('on');
    el.removeEventListener('click', end);
    stop = null;
  };
  stop = end;
  el.addEventListener('click', end);

  const step = (now: number) => {
    const T = now - (t0 || (t0 = now));
    const grow = 0.45 + 0.55 * Math.min(1, T / GROW), k = Math.max(0, Math.min(1, (T - GROW) / CUT));
    g.clearRect(0, 0, W, H);
    g.globalAlpha = Math.min(1, T / 260);
    g.fillStyle = BONE; g.font = font; g.fillText(word, x0, base);
    g.beginPath();
    for (const d of dots) { const px = d.x + d.dx * grow, py = d.y + d.dy * grow; g.moveTo(px + d.r, py); g.arc(px, py, d.r, 0, 7); }
    g.fill();

    const x = k <= 0 ? -4 : -4 + ease(k) * (W + 8), on = k > 0 && k < 1;
    page.style.clipPath = 'inset(0 0 0 ' + Math.max(0, x).toFixed(1) + 'px)';
    line.style.opacity = on ? '1' : '0';
    line.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
    // its work is the name: once past it the clipper lifts off, and the line of light finishes the page alone
    const lift = Math.max(0, Math.min(1, (x - (x0 + tw + tdW * 0.1)) / (tdW * 0.42)));
    clip.style.opacity = on ? (1 - lift * lift).toFixed(3) : '0';
    clip.style.transform = 'translate3d(' + (x - (tdW * 354) / 360).toFixed(1) + 'px,' + (base - capH * 0.5 - th / 2 + (on ? Math.sin(T * 0.12) * 0.6 : 0) - lift * 16).toFixed(1) + 'px,0) rotate(' + (-lift * 3).toFixed(2) + 'deg)';

    if (on) {
      const inWord = x > x0 - 6 && x < x0 + tw + 10;
      for (let n = Math.floor((x - last) * (inWord ? 0.5 : 0.07) + Math.random()); n > 0; n--) {
        bits.push({ x, y: base - capH + Math.random() * capH * 1.1, vx: Math.random() * 90 - 20, vy: Math.random() * 40, a: Math.random() * 3, va: Math.random() * 8 - 4, l: 2 + Math.random() * 5 });
      }
    }
    last = x;
    // the clippings fall, in the ink of the page they fall on
    b.clearRect(0, 0, W, H);
    b.strokeStyle = fallen; b.lineWidth = 1.2; b.lineCap = 'round';
    b.beginPath();
    for (const p of bits) {
      p.vy += 900 / 60; p.x += p.vx / 60; p.y += p.vy / 60; p.a += p.va / 60;
      b.moveTo(p.x, p.y); b.lineTo(p.x + Math.cos(p.a) * p.l, p.y + Math.sin(p.a) * p.l);
    }
    b.stroke();
    bits = bits.filter((p) => p.y < H);
    if (k < 1 || bits.length) raf = requestAnimationFrame(step); else end();
  };
  // the name in its own letters when they come in time
  const fonts = document.fonts?.load ? document.fonts.load('400 100px "Instrument Serif"') : Promise.resolve();
  Promise.race([fonts, new Promise((r) => setTimeout(r, 900))]).then(() => { if (stop === end) { setUp(); raf = requestAnimationFrame(step); } }, () => end());
}

/** Plays now, and again each time the app is come back to. */
export function opening() {
  let back = false;
  try { back = sessionStorage.getItem('lx-back') === '1'; sessionStorage.removeItem('lx-back'); } catch { /* storage off */ }
  const el = document.getElementById('op');
  if (back) { if (el) el.hidden = true; } else play();
  let away = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { away = true; return; }
    if (away) { away = false; stop?.(); play(); } // from its start, even if it was left half way
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) play(); });
}
