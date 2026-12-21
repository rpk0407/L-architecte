#!/usr/bin/env node
/* Images de partage (1200×630, Open Graph) et icônes, rendues avec les vraies polices et photos des sites.
   node outils-restaurants/generer-images.mjs     (Playwright et Chromium doivent être installés)
   À relancer si la photo, le nom ou l'accroche changent. */
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const f = (p) => pathToFileURL(join(RACINE, p)).href;

const CARTES = [
  {
    sortie: 'spice-village/assets/img/og-spice-village.jpg',
    html: `
      <style>
        @font-face { font-family: A; src: url(${f('spice-village/assets/fonts/abril-fatface-latin-400-normal.woff2')}); }
        @font-face { font-family: L; src: url(${f('spice-village/assets/fonts/lato-latin-700-normal.woff2')}); font-weight: 700; }
        body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; background: #0b1812; }
        img.photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 35%; }
        .voile { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(11,24,18,0) 40%, rgba(11,24,18,.88) 100%); }
        .bas { position: absolute; left: 56px; right: 56px; bottom: 44px; display: flex; align-items: flex-end; justify-content: space-between; color: #fbf8ef; }
        .nom { font: 400 76px/1 A, serif; }
        .sous { margin-top: 10px; font: 700 20px/1.2 L, sans-serif; letter-spacing: .2em; text-transform: uppercase; color: #dcc08a; }
        .mono { width: 92px; }
      </style>
      <img class="photo" src="${f('spice-village/assets/img/groupe-table.webp')}"><div class="voile"></div>
      <div class="bas"><div><div class="nom">Spice Village</div><div class="sous">Buffet à volonté · Cabriès</div></div><img class="mono" src="${f('spice-village/assets/img/logo-monogram.webp')}"></div>`,
  },
  {
    sortie: 'clients/kashmir-village/site/img/og-kashmir-village.jpg',
    html: `
      <style>
        @font-face { font-family: B; src: url(${f('clients/kashmir-village/site/fonts/bodoni-moda-latin-opsz-normal.woff2')}); font-weight: 400 900; }
        @font-face { font-family: N; src: url(${f('clients/kashmir-village/site/fonts/anek-latin-latin-wdth-normal.woff2')}); font-weight: 100 800; }
        body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; background: #0B0E0C; }
        img.photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 36% 50%; }
        .voile { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(7,10,8,.35) 0, rgba(7,10,8,0) 30%, rgba(7,10,8,0) 45%, rgba(7,10,8,.9) 100%); }
        .logo { position: absolute; left: 56px; top: 44px; width: 190px; aspect-ratio: 1.6; background: #F4F0E8; -webkit-mask: url(${f('clients/kashmir-village/site/img/kv/logo.svg')}) center/contain no-repeat; }
        .bas { position: absolute; left: 56px; right: 56px; bottom: 46px; display: flex; align-items: flex-end; justify-content: space-between; color: #F4F0E8; }
        .mot { font: 900 118px/.85 B, serif; letter-spacing: -.04em; }
        .sous { margin-bottom: 10px; font: 700 21px/1.25 N, sans-serif; letter-spacing: .1em; text-transform: uppercase; text-align: right; color: #BF9A5B; }
      </style>
      <img class="photo" src="${f('clients/kashmir-village/site/img/tablee.webp')}"><div class="voile"></div><div class="logo"></div>
      <div class="bas"><div class="mot">Entrez.</div><div class="sous">Buffet à volonté<br>Marseille · la Valentine</div></div>`,
  },
];

const ICONES = [
  { svg: 'clients/kashmir-village/site/img/favicon.svg', tailles: { 'clients/kashmir-village/site/img/apple-touch-icon.png': 180, 'clients/kashmir-village/site/img/icon-192.png': 192, 'clients/kashmir-village/site/img/icon-512.png': 512 } },
];

const TMP = mkdtempSync(join(tmpdir(), 'og-'));
let n = 0;
// une page servie depuis un fichier peut charger les polices et photos locales (une page vide, non)
async function ouvrir(p, html) { const fic = join(TMP, `p${n++}.html`); writeFileSync(fic, `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${html}</body></html>`); await p.goto(pathToFileURL(fic).href, { waitUntil: 'load' }); }
const b = await chromium.launch();
for (const c of CARTES) {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await ouvrir(p, c.html);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: join(RACINE, c.sortie), type: 'jpeg', quality: 86 });
  await p.close();
  console.log('✔', c.sortie);
}
for (const i of ICONES) {
  for (const [sortie, t] of Object.entries(i.tailles)) {
    const p = await b.newPage({ viewport: { width: t, height: t } });
    await ouvrir(p, `<style>body{margin:0}</style><img src="${f(i.svg)}" style="width:${t}px;height:${t}px;display:block">`);
    await p.screenshot({ path: join(RACINE, sortie), omitBackground: true });
    await p.close();
    console.log('✔', sortie);
  }
}
await b.close();
