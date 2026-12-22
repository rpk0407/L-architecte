// The installable app (PWA): the public site, Mon espace and the client's links declare /app.webmanifest, its icons
// exist at the sizes it names, and the install message is a file (the CSP forbids inline scripts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const app = JSON.parse(read('public/app.webmanifest'));

test('the manifest is installable: names, a standalone window, 192 and 512 icons at their real size', () => {
  assert.equal(app.short_name, 'L’Architecte');
  assert.equal(app.display, 'standalone');
  assert.equal(app.start_url, '/');
  for (const size of [192, 512]) for (const purpose of ['any', 'maskable']) {
    const icon = app.icons.find((i) => i.sizes === size + 'x' + size && i.purpose === purpose);
    assert.ok(icon, purpose + ' ' + size);
    // a PNG's width and height sit at bytes 16 and 20
    const png = readFileSync(join(ROOT, 'public', icon.src));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], icon.src);
  }
});

test('the client pages declare it, with the iPhone title and icon; the Comptoir keeps its own', () => {
  for (const page of ['public/site.html', 'web/moi/index.html', 'web/client/index.html', 'public/mon-rendez-vous.html']) {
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
