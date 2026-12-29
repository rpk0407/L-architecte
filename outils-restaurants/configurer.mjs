#!/usr/bin/env node
/* Prépare un site de restaurant pour la mise en ligne, depuis sa config (outils-restaurants/config/<site>.json).
   Une seule commande, à relancer après chaque changement de config :

     node outils-restaurants/configurer.mjs spice-village            applique la config
     node outils-restaurants/configurer.mjs spice-village --zip      applique, puis crée dist/spice-village.zip
     node outils-restaurants/configurer.mjs --tous                    les deux sites

   Ce que la commande écrit (et réécrit à l'identique : elle peut tourner autant de fois que l'on veut) :
   - index.html : le bloc SEO de <head> (titre, description, canonique, Open Graph, Twitter, icônes, données
     structurées schema.org), la config lue par les scripts, l'identifiant Zenchef partout, les liens légaux,
     « Gérer mes cookies », le plan chargé seulement sur demande, le module officiel Zenchef (mode « sdk ») ;
   - assets/commun/ (ou « dossierCommun ») : consentement et réservation (copiés depuis outils-restaurants/commun) ;
   - les pages légales, la page 404, robots.txt, sitemap.xml, site.webmanifest ;
   - vercel.json : en-têtes de sécurité (dont une CSP calculée sur les scripts réels), cache, redirections,
     et « noindex » partout sauf sur le domaine de production ; .vercelignore. */
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..');
const args = process.argv.slice(2);
const sites = args.includes('--tous') ? ['spice-village', 'kashmir-village'] : args.filter((a) => !a.startsWith('--'));
if (!sites.length) { console.error('Usage : node outils-restaurants/configurer.mjs <site> [--zip] | --tous [--zip]'); process.exit(1); }

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sha256 = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
const aujourdhui = new Date().toISOString().slice(0, 10);

for (const nom of sites) configurer(nom);

function configurer(nomSite) {
  const conf = JSON.parse(readFileSync(join(ICI, 'config', `${nomSite}.json`), 'utf8'));
  const D = join(RACINE, conf.dossier);
  const alertes = [];
  const url = conf.url ? conf.url.replace(/\/?$/, '/') : '';
  const hote = url ? new URL(url).host : '';
  const abs = (p) => (url ? new URL(p.replace(/^\//, ''), url).href : p);
  const z = conf.zenchef || {};
  const C = conf.dossierCommun || 'assets/commun';
  const zenchefUrl = (lang = 'fr') => `https://bookings.zenchef.com/results?rid=${encodeURIComponent(z.rid)}&lang=${lang}`;

  if (!url) alertes.push('Domaine inconnu (« url ») : pas de canonique, pas de sitemap, et le site reste en noindex partout.');
  if (!z.rid) alertes.push('Identifiant Zenchef (« zenchef.rid ») manquant : les boutons « Réserver » appellent le restaurant en attendant.');
  for (const [k, v] of Object.entries(conf.legal || {})) if (!v && k !== 'email') alertes.push(`Mentions légales : « legal.${k} » à compléter.`);

  /* ---------- Le module officiel Zenchef (mode « sdk ») ---------- */
  let mode = z.mode === 'sdk' ? 'sdk' : 'page';
  const fichierSdk = join(ICI, 'zenchef', `${conf.dossier}.html`);
  const codeSdk = mode === 'sdk' && existsSync(fichierSdk) ? readFileSync(fichierSdk, 'utf8').trim() : '';
  if (mode === 'sdk' && !codeSdk) { alertes.push(`Mode « sdk » demandé mais ${fichierSdk} est vide ou absent : mode « page » conservé.`); mode = 'page'; }

  /* ---------- assets/commun ---------- */
  mkdirSync(join(D, C), { recursive: true });
  const t = conf.theme;
  const vars = `:root { --cs-fond: ${t.fond}; --cs-texte: ${t.texte}; --cs-titre: ${t.titre}; --cs-accent: ${t.accent}; --cs-sur-accent: ${t.surAccent}; --cs-trait: ${t.trait}; --cs-police-texte: ${t.policeTexte}; --cs-police-titre: ${t.policeTitre}; }\n`;
  writeFileSync(join(D, C, 'consentement.css'), `/* Généré par outils-restaurants/configurer.mjs */\n${vars}${readFileSync(join(ICI, 'commun/consentement.css'), 'utf8')}`);
  for (const f of ['consentement.js', 'reservation.js']) copyFileSync(join(ICI, 'commun', f), join(D, C, f));
  writeFileSync(join(D, C, 'pages.css'), cssPages(conf));

  /* ---------- index.html ---------- */
  const pIndex = join(D, 'index.html');
  let html = readFileSync(pIndex, 'utf8');

  // 1. le bloc SEO, entre deux repères (la première fois, on retire les anciennes balises)
  if (!html.includes('<!-- seo:debut -->')) {
    html = html
      .replace(/\s*<title>[\s\S]*?<\/title>/, '')
      .replace(/\s*<meta name="(description|theme-color|robots|twitter:[^"]+)"[^>]*>/g, '')
      .replace(/\s*<meta property="og:[^"]+"[^>]*>/g, '')
      .replace(/\s*<link rel="(canonical|icon|apple-touch-icon|manifest)"[^>]*>/g, '')
      .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
      .replace(/(<meta name="viewport"[^>]*>)/, '$1\n<!-- seo:debut -->\n<!-- seo:fin -->');
  }
  html = html.replace(/<!-- seo:debut -->[\s\S]*?<!-- seo:fin -->/, `<!-- seo:debut -->\n${blocSeo(conf, { url, abs, mode, zenchefUrl, C })}\n<!-- seo:fin -->`);

  // 2. l'identifiant Zenchef partout (liens, page de réservation)
  if (z.rid) html = html.replace(/([?;&])rid=[A-Za-z0-9_]+/g, `$1rid=${z.rid}`);

  // 3. les liens légaux et « Gérer mes cookies »
  html = html
    .replace(/<a href="[^"]*"([^>]*)>Mentions légales<\/a>/g, '<a href="/mentions-legales/"$1>Mentions légales</a>')
    .replace(/<a href="[^"]*"([^>]*)>(Protection des données|Données personnelles)<\/a>/g, '<a href="/politique-de-confidentialite/"$1>$2</a>')
    .replace(/<a href="[^"]*"([^>]*)>Cookies<\/a>/g, '<a href="/politique-cookies/"$1>Cookies</a>')
    .replace(/<a href="[^"]*"([^>]*)>Accessibilité<\/a>/g, '<a href="/accessibilite/"$1>Accessibilité</a>');
  if (!html.includes('/politique-de-confidentialite/')) html = html.replace(/(<li><a href="\/mentions-legales\/"[^>]*>Mentions légales<\/a><\/li>)/, '$1\n      <li><a href="/politique-de-confidentialite/">Données personnelles</a></li>');
  if (!html.includes('/accessibilite/')) html = html.replace(/(<li><a href="\/politique-de-confidentialite\/"[^>]*>[^<]+<\/a><\/li>)/, '$1\n      <li><a href="/accessibilite/">Accessibilité</a></li>');
  if (!html.includes('>Cookies</a>')) html = html.replace(/(<li><a href="\/politique-de-confidentialite\/"[^>]*>[^<]+<\/a><\/li>)/, '$1\n    <li><a href="/politique-cookies/">Cookies</a></li>');
  if (!html.includes('data-consentement-ouvrir')) html = html.replace(/(<li><a href="\/politique-cookies\/"[^>]*>Cookies<\/a><\/li>)/, '$1\n    <li><a href="/politique-cookies/" data-consentement-ouvrir hidden>Gérer mes cookies</a></li>');
  // les anciennes versions traduites du site : redirigées (vercel.json) vers le module Zenchef dans la langue
  if (url) html = html.replace(new RegExp(`https://${hote.replace(/\./g, '\\.')}/([a-z]{2})/`, 'g'), '/$1/');

  if (conf.prixConfirmes) html = html.replace(/\s*<p class="pied__maquette">[\s\S]*?<\/p>/, '');
  else if (html.includes('pied__maquette')) alertes.push('Prix et informations pratiques à confirmer : la mention « Maquette de travail » reste en pied de page (« prixConfirmes »: true pour la retirer).');

  // 4. le plan : chargé sur un clic, ou avec l'accord « contenus de tiers »
  if (!html.includes('data-contenu-tiers')) {
    html = html.replace(/(<div class="access__map frame"[^>]*)>/, `$1 data-contenu-tiers>\n      <div class="tiers"><b>Le plan d’accès</b><small>Il est fourni par OpenStreetMap, qui reçoit votre adresse IP lorsqu’il s’affiche.</small><button type="button" data-contenu-ouvrir>Afficher le plan</button></div>`)
      .replace(/(<iframe[^>]*?) src="(https:\/\/www\.openstreetmap\.org[^"]*)"/, '$1 data-src="$2"');
  }

  // 5. le formulaire de contact
  if (conf.contact && conf.contact.endpoint) html = html.replace(/data-endpoint="[^"]*"/, `data-endpoint="${esc(conf.contact.endpoint)}"`);

  // 6. le module officiel Zenchef, juste avant </body>
  html = html.replace(/\n?<!-- zenchef:debut -->[\s\S]*?<!-- zenchef:fin -->\n?/, '\n');
  if (mode === 'sdk') html = html.replace(/<\/body>/, `<!-- zenchef:debut -->\n${codeSdk}\n<!-- zenchef:fin -->\n</body>`);
  writeFileSync(pIndex, html);

  // 7. l'identifiant Zenchef dans les scripts du site
  for (const js of ['assets/site.js', 'assets/js/site.js']) {
    const p = join(D, js);
    if (!existsSync(p) || !z.rid) continue;
    let s = readFileSync(p, 'utf8');
    s = s.replace(/([?&])rid=[0-9]+/g, `$1rid=${z.rid}`).replace(/const ZENCHEF_RID = '[^']*';/, `const ZENCHEF_RID = '${z.rid}';`);
    writeFileSync(p, s);
  }

  const pData = join(D, 'js/data.js');
  if (existsSync(pData)) {
    let d = readFileSync(pData, 'utf8');
    d = d.replace(/reservation: \{ mode: "[a-z]+", zenchefRid: [^,]+,/, `reservation: { mode: "${z.rid ? 'zenchef' : 'demo'}", zenchefRid: ${z.rid ? JSON.stringify(z.rid) : 'null'},`);
    if (z.maxEnLigne) d = d.replace(/maxEnLigne: \d+/, `maxEnLigne: ${z.maxEnLigne}`);
    writeFileSync(pData, d);
  }

  // 8. les scripts et les styles gardent une semaine en cache : leur adresse change avec leur contenu (?v=…), sinon
  //    un visiteur déjà venu recevrait la nouvelle page avec l'ancien code de réservation
  html = html.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^":?]+\.(?:js|css))(?:\?v=[0-9a-f]+)?"/g, (tout, avant, chemin) => {
    const f = join(D, chemin);
    return existsSync(f) ? `${avant}${chemin}?v=${createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8)}"` : tout;
  });
  writeFileSync(pIndex, html);

  /* ---------- pages légales, 404 ---------- */
  for (const [chemin, titre, corps] of pagesLegales(conf, { url, zenchefUrl })) {
    mkdirSync(join(D, chemin), { recursive: true });
    writeFileSync(join(D, chemin, 'index.html'), page(conf, titre, corps, { noindex: true, canon: abs(`${chemin}/`) }));
  }
  writeFileSync(join(D, '404.html'), page(conf, 'Page introuvable', `
    <p class="grand">Cette page n’existe pas, ou plus.</p>
    <p>Le buffet, lui, est toujours là.</p>
    <p class="actions"><a class="bouton" href="/">Retour à l’accueil</a> <a class="bouton bouton--ligne" href="${conf.zenchef.rid ? '/reserver' : `tel:${conf.telephone}`}">Réserver une table</a></p>`, { noindex: true }));

  /* ---------- robots, sitemap, manifeste ---------- */
  writeFileSync(join(D, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /404.html\n${url ? `\nSitemap: ${abs('sitemap.xml')}\n` : ''}`);
  if (url) writeFileSync(join(D, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${url}</loc><lastmod>${aujourdhui}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`);
  const ic = conf.icones;
  writeFileSync(join(D, 'site.webmanifest'), JSON.stringify({
    name: conf.nom, short_name: conf.nom, lang: 'fr', start_url: '/', display: 'browser',
    background_color: conf.couleurFond, theme_color: conf.couleurTheme,
    icons: [{ src: `/${ic['192']}`, sizes: '192x192', type: 'image/png' }, { src: `/${ic['512']}`, sizes: '512x512', type: 'image/png' }],
  }, null, 2) + '\n');

  /* ---------- vercel.json, .vercelignore ---------- */
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attrs]) => !/type="application\/(ld\+)?json"/.test(attrs))
    .map(([, , code]) => sha256(code));
  const connect = new Set(["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com', 'https://*.zenchef.com']);
  if (conf.contact && conf.contact.endpoint) connect.add(new URL(conf.contact.endpoint).origin);
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${inline.join(' ')} https://sdk.zenchef.com https://*.zenchef.com https://www.googletagmanager.com`.replace(/\s+/g, ' '),
    "style-src 'self' 'unsafe-inline' https://*.zenchef.com",
    "img-src 'self' data: https:",
    "font-src 'self' https://*.zenchef.com",
    `connect-src ${[...connect].join(' ')}`,
    'frame-src https://bookings.zenchef.com https://*.zenchef.com https://www.openstreetmap.org https://www.googletagmanager.com',
    "object-src 'none'", "base-uri 'self'", "form-action 'self' https://*.zenchef.com", "frame-ancestors 'self'", 'upgrade-insecure-requests',
  ].join('; ');
  const redirections = [];
  for (const [source, cible] of Object.entries(conf.redirections || {})) {
    let dest = cible;
    if (cible === 'zenchef') dest = z.rid ? zenchefUrl('fr') : `tel:${conf.telephone}`;
    else if (cible.startsWith('zenchef:')) dest = z.rid ? zenchefUrl(cible.slice(8)) : '/';
    else if (cible === 'menuPdf') dest = conf.menuPdf;
    if (!dest || dest.startsWith('tel:')) continue;
    const definitif = !/^https?:/.test(dest); // vers une section du site : définitif (Google suit) ; vers Zenchef : temporaire
    redirections.push({ source, destination: dest, permanent: definitif });
    if (!source.includes('(')) redirections.push({ source: `${source}/`, destination: dest, permanent: definitif });
  }
  const vercel = {
    $schema: 'https://openapi.vercel.sh/vercel.json',
    framework: null, buildCommand: '', installCommand: '', outputDirectory: '.',
    cleanUrls: true,
    redirects: redirections,
    headers: [
      { source: '/(.*)', headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        // payment : le module Zenchef en a besoin si le restaurant demande une empreinte bancaire (Apple Pay, Google Pay)
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://bookings.zenchef.com"), usb=(), interest-cohort=()' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      ] },
      ...(conf.jamaisIndexer || []).map((source) => ({ source, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] })),
      ...(conf.cache || ['/assets/(.*)']).map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] })),
      // code appelé avec son empreinte ?v= : il change d'adresse quand il change, on peut le garder un an
      ...(conf.cacheVersionne || []).map((source) => ({ source, has: [{ type: 'query', key: 'v' }], headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] })),
      // jamais indexé ailleurs que sur le domaine de production (aperçus Vercel, ancien domaine…)
      url
        ? { source: '/(.*)', missing: [{ type: 'host', value: hote }], headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }
        : { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ],
  };
  writeFileSync(join(D, 'vercel.json'), JSON.stringify(vercel, null, 2) + '\n');
  writeFileSync(join(D, '.vercelignore'), ['# Généré par outils-restaurants/configurer.mjs : ce qui ne part pas en ligne', ...(conf.exclusDuDeploiement || [])].join('\n') + '\n');

  /* ---------- l'archive ---------- */
  if (args.includes('--zip')) {
    const dist = join(ICI, 'dist');
    mkdirSync(dist, { recursive: true });
    const zip = join(dist, `${nomSite}.zip`);
    rmSync(zip, { force: true });
    const exclus = (conf.exclusDuDeploiement || []).flatMap((x) => ['-x', `${x}`, '-x', `${x}/*`]);
    execFileSync('zip', ['-qr', zip, '.', '-x', '.vercelignore', ...exclus], { cwd: D });
    console.log(`  archive : ${zip}`);
  }

  console.log(`\n✔ ${conf.nom} configuré (${conf.dossier}/) · réservation : ${z.rid ? `Zenchef ${z.rid}, mode « ${mode} »` : 'par téléphone (rid manquant)'} · mesure : ${conf.mesure.gtm || conf.mesure.ga4 || 'aucune (pas de bandeau)'}`);
  if (alertes.length) console.log(`  À faire :\n${alertes.map((a) => `   · ${a}`).join('\n')}`);
}

/* ---------- Le bloc SEO ---------- */
function blocSeo(conf, { url, abs, mode, zenchefUrl, C }) {
  const z = conf.zenchef || {};
  const ic = conf.icones;
  const img = abs(conf.image);
  const id = url ? `${url}#restaurant` : undefined;
  const resto = {
    '@type': 'Restaurant',
    ...(id && { '@id': id }),
    name: conf.nom,
    ...(url && { url }),
    description: conf.description,
    image: [img],
    logo: abs(conf.logo),
    telephone: conf.telephone,
    servesCuisine: conf.cuisines,
    priceRange: conf.fourchettePrix,
    address: { '@type': 'PostalAddress', streetAddress: conf.adresse.rue, postalCode: conf.adresse.codePostal, addressLocality: conf.adresse.ville, addressRegion: conf.adresse.region, addressCountry: conf.adresse.pays },
    ...(conf.geo && { geo: { '@type': 'GeoCoordinates', latitude: conf.geo.latitude, longitude: conf.geo.longitude } }),
    hasMap: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${conf.nom} ${conf.adresse.rue} ${conf.adresse.codePostal} ${conf.adresse.ville}`)}`,
    openingHoursSpecification: conf.horaires.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.jours, opens: h.ouvre, closes: h.ferme })),
    acceptsReservations: true,
    ...(conf.menuPdf && { hasMenu: conf.menuPdf }),
    ...(conf.reseaux && conf.reseaux.length && { sameAs: conf.reseaux }),
    ...(z.rid && { potentialAction: { '@type': 'ReserveAction', target: { '@type': 'EntryPoint', urlTemplate: zenchefUrl('fr'), inLanguage: 'fr', actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'] }, result: { '@type': 'FoodEstablishmentReservation', name: `Réserver une table chez ${conf.nom}` } } }),
  };
  const graphe = { '@context': 'https://schema.org', '@graph': [resto, ...(url ? [{ '@type': 'WebSite', '@id': `${url}#site`, url, name: conf.nom, inLanguage: 'fr-FR', publisher: { '@id': id } }] : [])] };
  const configSite = { nom: conf.nom, telephone: conf.telephone, zenchef: { rid: z.rid || '', rpid: z.rpid || '', mode, maxEnLigne: z.maxEnLigne || 10 }, mesure: conf.mesure || {} };
  const L = [
    `<title>${esc(conf.titre)}</title>`,
    `<meta name="description" content="${esc(conf.description)}">`,
    `<meta name="theme-color" content="${esc(conf.couleurTheme)}">`,
    url && `<link rel="canonical" href="${url}">`,
    url && `<link rel="alternate" hreflang="fr" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(conf.nom)}">`,
    `<meta property="og:locale" content="fr_FR">`,
    `<meta property="og:title" content="${esc(conf.titre)}">`,
    `<meta property="og:description" content="${esc(conf.accroche)}">`,
    url && `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(conf.imageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(conf.titre)}">`,
    `<meta name="twitter:description" content="${esc(conf.accroche)}">`,
    `<meta name="twitter:image" content="${esc(img)}">`,
    `<meta name="format-detection" content="telephone=no">`,
    `<link rel="icon" href="${ic.favicon}"${ic.favicon.endsWith('.svg') ? ' type="image/svg+xml"' : ' type="image/png"'}>`,
    `<link rel="apple-touch-icon" href="${ic.appleTouch}">`,
    `<link rel="manifest" href="site.webmanifest">`,
    `<link rel="stylesheet" href="${C}/consentement.css">`,
    `<script type="application/ld+json">\n${JSON.stringify(graphe, null, 2)}\n</script>`,
    `<script type="application/json" id="config-site">${JSON.stringify(configSite)}</script>`,
    `<script src="${C}/consentement.js" defer></script>`,
    `<script src="${C}/reservation.js" defer></script>`,
  ];
  return L.filter(Boolean).join('\n');
}

/* ---------- Les pages légales ---------- */
function pagesLegales(conf, { url, zenchefUrl }) {
  const l = conf.legal || {};
  const v = (k, lib) => (l[k] ? esc(l[k]) : `<mark>[À compléter : ${lib}]</mark>`);
  const site = url || 'ce site';
  const mesure = conf.mesure.gtm || conf.mesure.ga4;
  const adresse = `${esc(conf.adresse.rue)}, ${esc(conf.adresse.codePostal)} ${esc(conf.adresse.ville)}`;
  return [
    ['mentions-legales', 'Mentions légales', `
      <h2>Éditeur du site</h2>
      <p>${v('raisonSociale', 'raison sociale')}, ${v('formeJuridique', 'forme juridique')} au capital de ${v('capital', 'capital social')}<br>
      Établissement « ${esc(conf.nom)} », ${adresse}<br>
      Siège social : ${v('siege', 'adresse du siège')}<br>
      RCS : ${v('rcs', 'ville et numéro RCS')} · SIRET : ${v('siret', 'SIRET')} · TVA intracommunautaire : ${v('tva', 'numéro de TVA')}<br>
      Téléphone : <a href="tel:${conf.telephone}">${esc(conf.telephoneAffiche)}</a> · ${l.email ? `Courriel : <a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : `Contact : par téléphone ou à l’adresse de l’établissement`}</p>
      <p>Directeur ou directrice de la publication : ${v('directeurPublication', 'nom du responsable de la publication')}</p>
      <h2>Hébergement</h2>
      <p>${esc(l.hebergeur)}</p>
      <h2>Réservation en ligne</h2>
      <p>Les réservations sont gérées par Zenchef, qui agit pour le compte du restaurant. Ses conditions s’appliquent à chaque réservation${conf.zenchef.rid ? ` (<a href="https://bookings.zenchef.com/gtc?rid=${esc(conf.zenchef.rid)}" target="_blank" rel="noopener">conditions générales d’utilisation</a>)` : ''}.</p>
      <h2>Propriété intellectuelle</h2>
      <p>Les textes, photographies, logos et éléments graphiques de ${esc(site)} appartiennent à l’éditeur ou sont utilisés avec autorisation. Toute reproduction sans accord écrit est interdite.</p>
      <h2>Prix</h2>
      <p>Les prix affichés sont indiqués par personne, service compris. Seuls font foi les prix affichés au restaurant le jour de votre venue.</p>`],
    ['politique-de-confidentialite', 'Protection des données personnelles', `
      <p>Cette page explique quelles données personnelles ${esc(conf.nom)} traite, pourquoi, et comment exercer vos droits (règlement général sur la protection des données, RGPD, et loi Informatique et Libertés).</p>
      <h2>Responsable du traitement</h2>
      <p>${v('raisonSociale', 'raison sociale')}, exploitant ${esc(conf.nom)}, ${adresse}. Contact : ${l.email ? `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : `<a href="tel:${conf.telephone}">${esc(conf.telephoneAffiche)}</a>, ou par courrier à l’adresse de l’établissement`}.</p>
      <h2>Ce que nous traitons</h2>
      <ul>
        <li><b>Réservations</b> : nom, téléphone, e-mail, nombre de personnes, date, demandes particulières. Collectées par Zenchef pour le compte du restaurant, afin de gérer votre réservation (exécution d’une mesure précontractuelle). Conservées le temps nécessaire à la relation, puis supprimées ou anonymisées selon les règles de Zenchef.</li>
        <li><b>Demandes de groupe et d’anniversaire</b> : par téléphone${conf.services?.sms ? ' ou SMS' : ''}, uniquement pour organiser votre venue. Elles ne sont pas conservées au-delà.</li>
${conf.contact?.endpoint ? '        <li><b>Formulaire de contact</b> : nom, e-mail, téléphone, message, pour vous répondre (intérêt légitime). Conservés 12 mois au plus.</li>\n' : l.email ? '        <li><b>Messages par e-mail</b> : si vous nous écrivez, votre adresse et votre message, pour vous répondre (intérêt légitime).</li>\n' : ''}${conf.services?.lettre ? '        <li><b>Lettre d’information</b> : votre e-mail, uniquement avec votre accord, jusqu’à votre désinscription (un lien figure dans chaque envoi).</li>\n' : ''}        <li><b>Mesure d’audience</b> : ${mesure ? 'statistiques de visite (Google Analytics), uniquement avec votre accord, adresses IP anonymisées, conservées 14 mois au plus.' : 'aucune à ce jour.'}</li>
      </ul>
      <h2>Destinataires</h2>
      <p>Le restaurant et ses prestataires techniques, chacun pour sa mission : Zenchef (réservation), ${esc((l.hebergeur || '').split(',')[0] || 'l’hébergeur')} (hébergement)${mesure ? ', Google (mesure d’audience, avec votre accord)' : ''}. Aucune donnée n’est vendue.</p>
      <h2>Vos droits</h2>
      <p>Vous pouvez demander l’accès à vos données, leur rectification, leur effacement, leur portabilité, la limitation du traitement, ou vous y opposer, en écrivant à l’adresse ci-dessus. Vous pouvez aussi saisir la CNIL (<a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener">cnil.fr/fr/plaintes</a>).</p>`],
    ['politique-cookies', 'Cookies', `
      <p>Un cookie (ou traceur) est un petit fichier déposé sur votre appareil. Voici ceux que ${esc(conf.nom)} utilise.</p>
      <h2>Toujours actifs (nécessaires)</h2>
      <ul>
        <li><b>Vos choix sur les cookies</b>, gardés 6 mois sur votre appareil (stockage local).</li>
        <li><b>La réservation</b> : lorsque vous ouvrez la réservation, la page Zenchef peut déposer les traceurs nécessaires à son fonctionnement. Ils sont exemptés de consentement, car ils servent le service que vous demandez.</li>
        <li><b>Le confort de visite</b> : l’intro déjà vue (stockage de session, effacé à la fermeture de l’onglet).</li>
      </ul>
      <h2>Avec votre accord</h2>
      <ul>
        ${mesure ? '<li><b>Mesure d’audience</b> (Google Analytics) : statistiques de visite anonymisées, 13 mois au plus. Rien n’est chargé avant votre accord.</li>' : '<li><b>Mesure d’audience</b> : aucune à ce jour. Si elle est mise en place, elle ne fonctionnera qu’avec votre accord.</li>'}
${conf.services?.plan ? '        <li><b>Le plan d’accès</b> (OpenStreetMap) : il ne s’affiche que si vous le demandez ; OpenStreetMap reçoit alors votre adresse IP.</li>\n' : ''}      </ul>
      <p>${mesure ? 'Pour changer d’avis à tout moment : <a href="#" data-consentement-ouvrir>Gérer mes cookies</a>.' : 'Aucun bandeau ne vous est présenté : le site ne dépose aucun traceur soumis à votre accord.'}</p>`],
    ['accessibilite', 'Accessibilité', `
      <p>${esc(conf.nom)} veut que son site soit utilisable par tout le monde : navigation au clavier, contrastes vérifiés (WCAG 2, niveau AA), textes alternatifs sur les photos, animations coupées si votre appareil le demande.</p>
      <p>Le site n’a pas fait l’objet d’un audit de conformité au RGAA. Si un contenu vous est inaccessible, appelez-nous au <a href="tel:${conf.telephone}">${esc(conf.telephoneAffiche)}</a> : nous vous répondrons et réserverons pour vous${conf.zenchef.rid ? `, ou passez par <a href="${zenchefUrl('fr')}">la page de réservation</a>` : ''}.</p>`],
  ];
}

function page(conf, titre, corps, { noindex, canon } = {}) {
  const avecCookies = conf.mesure.gtm || conf.mesure.ga4;
  const resa = conf.zenchef.rid ? '/reserver' : `tel:${conf.telephone}`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)} · ${esc(conf.nom)}</title>
${noindex ? '<meta name="robots" content="noindex, follow">\n' : ''}${canon && /^https?:/.test(canon) ? `<link rel="canonical" href="${canon}">\n` : ''}<meta name="theme-color" content="${esc(conf.couleurTheme)}">
<link rel="icon" href="/${conf.icones.favicon}">
<link rel="stylesheet" href="/${conf.dossierCommun || 'assets/commun'}/pages.css">
${avecCookies ? `<link rel="stylesheet" href="/${conf.dossierCommun || 'assets/commun'}/consentement.css">\n<script type="application/json" id="config-site">${JSON.stringify({ nom: conf.nom, telephone: conf.telephone, mesure: conf.mesure })}</script>\n<script src="/${conf.dossierCommun || 'assets/commun'}/consentement.js" defer></script>\n` : ''}</head>
<body>
<header class="tete"><a href="/" class="tete__nom">${esc(conf.nom)}</a><a class="bouton bouton--petit" href="${resa}">Réserver</a></header>
<main class="corps">
  <h1>${esc(titre)}</h1>
  ${corps.trim()}
</main>
<footer class="pied"><a href="/">← Retour au site</a><span>${esc(conf.adresse.rue)}, ${esc(conf.adresse.codePostal)} ${esc(conf.adresse.ville)} · <a href="tel:${conf.telephone}">${esc(conf.telephoneAffiche)}</a></span></footer>
</body>
</html>
`;
}

function cssPages(conf) {
  const t = conf.theme;
  const polices = t.polices.map((f) => {
    const fam = /abril/.test(f) ? 'Abril Fatface' : /playfair/.test(f) ? 'Playfair Display' : /bodoni/.test(f) ? 'Bodoni Moda' : /anek/.test(f) ? 'Anek Latin' : 'Lato';
    const style = /italic/.test(f) ? 'italic' : 'normal';
    const poids = /bodoni|anek/.test(f) ? '100 900' : /-700-/.test(f) ? 700 : 400; // polices variables : toute la plage
    return `@font-face { font-family: "${fam}"; src: url("/${f}") format("woff2"); font-style: ${style}; font-weight: ${poids}; font-display: swap; }`;
  }).join('\n');
  return `/* Généré par outils-restaurants/configurer.mjs : pages légales et 404 */
${polices}
* { box-sizing: border-box; }
body { margin: 0; background: ${t.page}; color: ${t.encre}; font: 400 1.0625rem/1.7 ${t.policeTexte}; -webkit-font-smoothing: antialiased; }
a { color: ${t.lien}; text-underline-offset: .2em; }
.tete { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px clamp(16px, 4vw, 48px); background: ${t.fond}; }
.tete__nom { font: 400 1.375rem/1 ${t.policeTitre}; color: ${t.titre}; text-decoration: none; }
.corps { width: min(760px, 100% - 32px); margin: clamp(40px, 8vw, 88px) auto; }
h1 { margin: 0 0 32px; font: 400 clamp(2.25rem, 1.6rem + 3vw, 3.5rem)/1.05 ${t.policeTitre}; }
h2 { margin: 40px 0 8px; font: 400 1.5rem/1.2 ${t.policeTitre}; }
ul { padding-left: 1.2em; } li { margin: 8px 0; }
mark { background: #ffe58a; color: #3a2a00; padding: 0 4px; border-radius: 4px; }
.grand { font: 400 clamp(1.5rem, 1.2rem + 1.4vw, 2.25rem)/1.3 ${t.policeTitre}; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
.bouton { display: inline-flex; align-items: center; min-height: 48px; padding: 0 24px; border-radius: 999px; background: ${t.accent}; color: ${t.surAccent}; font-weight: 700; text-decoration: none; }
.bouton--petit { min-height: 40px; padding: 0 18px; font-size: .875rem; }
.bouton--ligne { background: transparent; color: ${t.encre}; box-shadow: inset 0 0 0 1px currentColor; }
.pied { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding: 24px clamp(16px, 4vw, 48px); background: ${t.fond}; color: ${t.texte}; font-size: .9375rem; }
.pied a { color: ${t.accent}; }
:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 3px; }
`;
}
