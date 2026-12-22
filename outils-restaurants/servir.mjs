#!/usr/bin/env node
/* Sert un site en local comme Vercel le servira : en-têtes (dont la CSP), redirections, URL propres, 404.
   node outils-restaurants/servir.mjs spice-village [port]      puis http://localhost:4321
   Pour vérifier le « noindex hors production », passez un en-tête Host différent (curl -H "Host: …"). */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [site = 'spice-village', port = '4321'] = process.argv.slice(2);
const D = join(RACINE, site);
const conf = JSON.parse(readFileSync(join(D, 'vercel.json'), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf' };
const motif = (source) => new RegExp(`^${source.replace(/\(\.\*\)/g, '(.*)').replace(/\/$/, '/')}$`);
const condition = (regle, req) => (regle.missing || []).every((m) => !(m.type === 'host' && req.headers.host === m.value)) && (regle.has || []).every((h) => !(h.type === 'host') || req.headers.host === h.value);

createServer((req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  for (const r of conf.redirects || []) if (motif(r.source).test(chemin)) { res.writeHead(r.permanent ? 308 : 307, { Location: r.destination }); return res.end(); }
  for (const regle of conf.headers || []) if (motif(regle.source).test(chemin) && condition(regle, req)) for (const h of regle.headers) res.setHeader(h.key, h.value);
  let fic = normalize(join(D, chemin));
  if (!fic.startsWith(D)) { res.writeHead(403); return res.end(); }
  if (existsSync(fic) && statSync(fic).isDirectory()) fic = join(fic, 'index.html');
  else if (!existsSync(fic) && conf.cleanUrls && existsSync(`${fic}.html`)) fic = `${fic}.html`;
  let statut = 200;
  if (!existsSync(fic)) { statut = 404; fic = join(D, '404.html'); }
  res.writeHead(statut, { 'Content-Type': TYPES[extname(fic)] || 'application/octet-stream' });
  res.end(readFileSync(fic));
}).listen(+port, () => console.log(`${site} → http://localhost:${port}`));
