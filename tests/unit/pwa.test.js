// The installable app (PWA): the public site, Mon espace and the client's links declare /app.webmanifest, its icons
// exist at the sizes it names, and the install message is a file (the CSP forbids inline scripts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const app = JSON.parse(read('public/app.webmanifest'));
const team = JSON.parse(read('public/comptoir.webmanifest'));
// a PNG's width and height sit at bytes 16 and 20
const sizeOf = (f) => { const png = readFileSync(join(ROOT, 'public', f.split('?')[0])); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };

test('the manifest is installable: names, a standalone window, 192 and 512 icons at their real size', () => {
  assert.equal(app.short_name, 'L’Architecte');
  assert.equal(app.display, 'standalone');
  assert.equal(app.start_url, '/app');
  for (const m of [app, team]) {
    for (const [size, purpose] of [[192, 'any'], [512, 'any'], [512, 'maskable']]) {
      const icon = m.icons.find((i) => i.sizes === size + 'x' + size && i.purpose === purpose);
      assert.ok(icon, m.short_name + ' ' + purpose + ' ' + size);
      assert.deepEqual(sizeOf(icon.src), [size, size], icon.src);
    }
  }
  // the two apps live side by side on one phone: the team's never takes the clients' place
  assert.equal(team.start_url, '/comptoir');
  assert.equal(team.scope, '/comptoir');
  assert.notEqual(team.id, app.id);
});

test('the client pages declare it, with the iPhone title and icon; the Comptoir keeps its own', () => {
  for (const page of ['public/site.html', 'web/moi/index.html', 'web/client/index.html', 'public/mon-rendez-vous.html', 'web/app/index.html']) {
    const html = read(page);
    for (const tag of ['href="/app.webmanifest"', 'name="apple-mobile-web-app-title" content="L’Architecte"', 'rel="apple-touch-icon"']) assert.ok(html.includes(tag), page + ' lacks ' + tag);
  }
  assert.ok(!read('web/comptoir/index.html').includes('app.webmanifest'));
});

test('the install message: a cached file, on the site and Mon espace, opened by the footer link or /?installer', () => {
  for (const page of ['public/site.html', 'web/moi/index.html']) assert.ok(read(page).includes('<script src="/install.js" defer></script>'), page);
  assert.ok(read('public/site.html').includes('href="/?installer" data-install'));
  const vj = JSON.parse(read('vercel.json'));
  assert.ok(vj.headers.some((h) => h.source === '/install.js' && h.headers.some((x) => x.key === 'Cache-Control')));
});

test('notifications and offline: the worker is never cached, every page that uses them loads push.js, no inline script', () => {
  const vj = JSON.parse(read('vercel.json'));
  const cache = (src) => vj.headers.find((h) => h.source === src)?.headers.find((x) => x.key === 'Cache-Control')?.value;
  assert.equal(cache('/sw.js'), 'no-cache');
  assert.ok(cache('/push.js'));
  for (const page of ['public/site.html', 'public/confidentialite.html', 'web/app/index.html', 'web/moi/index.html', 'web/client/index.html', 'web/comptoir/index.html']) assert.ok(read(page).includes('<script src="/push.js" defer></script>'), page);
  // the app and its pages under the same content rules as the client space
  const csp = vj.headers.find((h) => h.headers.some((x) => x.key === 'Content-Security-Policy'));
  assert.match(csp.source, /\|app\)/);
  const sw = read('public/sw.js');
  // the API is never answered from a cache: no price, slot or booking served old
  assert.match(sw, /url\.pathname\.indexOf\('\/api\/'\) === 0\) return;/);
  assert.ok(sw.includes("'/offline.html'"));
  for (const f of ['/app-icon-192.png', '/app-badge-96.png']) { assert.ok(sw.includes(f), f); assert.ok(sizeOf(f.slice(1))[0] > 0); }
  assert.ok(!/<script(?![^>]*\ssrc=)/.test(read('web/app/index.html')));
});
