#!/usr/bin/env node
/* Vérifie un site en ligne, juste après la bascule (ou sur l'adresse d'aperçu Vercel avant).
   node outils-restaurants/verifier.mjs https://www.spicevillage.fr
   node outils-restaurants/verifier.mjs https://www.kashmirvillagemarseille.fr
   Chaque ligne dit ce qui est contrôlé, et ✔ ou ✖. Code de sortie 1 si un contrôle échoue. */
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) { console.error('Usage : node outils-restaurants/verifier.mjs https://www.exemple.fr'); process.exit(1); }
let echecs = 0;
const ok = (cond, quoi, detail = '') => { console.log(`${cond ? '✔' : '✖'} ${quoi}${detail ? ` · ${detail}` : ''}`); if (!cond) echecs++; };
const get = (chemin, opts = {}) => fetch(base + chemin, { redirect: 'manual', ...opts });
process.on('unhandledRejection', (e) => { console.error(`✖ ${base} injoignable : ${e.cause?.code || e.message}`); process.exit(1); });

const accueil = await get('/');
const html = await accueil.text();
const h = (k) => accueil.headers.get(k) || '';
ok(accueil.status === 200, 'Accueil', `HTTP ${accueil.status}`);
ok(!/noindex/i.test(h('x-robots-tag')), 'Indexable par Google sur ce domaine', h('x-robots-tag') || 'pas de X-Robots-Tag');
ok(/Content-Security-Policy/i.test([...accueil.headers.keys()].join(' ')) || !!h('content-security-policy'), 'Politique de sécurité (CSP)');
ok(/max-age=\d+/.test(h('strict-transport-security')), 'HTTPS imposé (HSTS)');
const canon = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
ok(canon && canon.replace(/\/$/, '') === base, 'Adresse canonique = ce domaine', canon || 'absente');
let ld = null; try { ld = JSON.parse((html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1]); } catch (e) { /* invalide */ }
const resto = ld && (ld['@graph'] || [ld]).find((x) => x['@type'] === 'Restaurant');
ok(!!resto, 'Données structurées Restaurant', resto ? `${resto.name}, ${resto.telephone}` : 'absentes ou invalides');
ok(!!(resto && resto.potentialAction), 'Action « Réserver » pour Google (ReserveAction)');
const og = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
if (og) { try { const r = await fetch(og, { method: 'HEAD' }); ok(r.ok, 'Image de partage', `${og} → HTTP ${r.status}`); } catch (e) { ok(false, 'Image de partage', `${og} injoignable (${e.cause?.code || e.message})`); } } else ok(false, 'Image de partage', 'absente');
const resa = await get('/reserver');
const loc = resa.headers.get('location') || '';
ok([301, 302, 307, 308].includes(resa.status) && /bookings\.zenchef\.com\/results\?rid=\d+/.test(loc), 'Lien court /reserver → Zenchef', loc || `HTTP ${resa.status}`);
const rid = (loc.match(/rid=(\d+)/) || [])[1];
ok(!!rid && html.includes(rid) || /zenchef/.test(html), 'Le même identifiant Zenchef dans la page', rid || '');
for (const [chemin, quoi] of [['/robots.txt', 'robots.txt'], ['/sitemap.xml', 'sitemap.xml'], ['/site.webmanifest', 'Manifeste'], ['/mentions-legales/', 'Mentions légales'], ['/politique-de-confidentialite/', 'Protection des données'], ['/politique-cookies/', 'Cookies']]) {
  const r = await get(chemin); ok(r.status === 200, quoi, `HTTP ${r.status}`);
  if (chemin === '/mentions-legales/') { const t = await r.text(); ok(!t.includes('À compléter'), 'Mentions légales complètes', t.includes('À compléter') ? 'des champs restent à compléter' : ''); }
}
const p404 = await get('/une-page-qui-n-existe-pas');
ok(p404.status === 404, 'Page 404', `HTTP ${p404.status}`);
if (!base.includes('://www.')) {
  // le domaine nu doit renvoyer vers www (ou l'inverse), jamais deux copies du site
} else {
  const nu = base.replace('://www.', '://');
  try { const r = await fetch(nu + '/', { redirect: 'manual' }); ok([301, 308].includes(r.status) && (r.headers.get('location') || '').startsWith(base), 'Le domaine sans www redirige vers www', `${nu} → HTTP ${r.status} ${r.headers.get('location') || ''}`); }
  catch (e) { ok(false, 'Le domaine sans www répond', e.message); }
}
console.log(echecs ? `\n${echecs} contrôle(s) à reprendre.` : '\nTout est en ordre.');
process.exit(echecs ? 1 : 0);
