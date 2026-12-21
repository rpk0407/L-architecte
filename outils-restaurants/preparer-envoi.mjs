#!/usr/bin/env node
/* Le dossier à envoyer, en une commande :
     node outils-restaurants/preparer-envoi.mjs
   1. applique les deux configs (configurer.mjs --tous --zip) ;
   2. rassemble dans outils-restaurants/dist/envoi/ : les deux sites prêts à mettre en ligne (zip), le guide de
      migration, le message pour Zenchef (texte à copier-coller) et la liste de ce qui reste à faire, par personne ;
   3. en fait une seule archive : outils-restaurants/dist/envoi-spice-kashmir.zip. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const DIST = join(ICI, 'dist'), ENVOI = join(DIST, 'envoi');
execFileSync(process.execPath, [join(ICI, 'configurer.mjs'), '--tous', '--zip'], { stdio: 'inherit' });
rmSync(ENVOI, { recursive: true, force: true });
mkdirSync(ENVOI, { recursive: true });

for (const s of ['spice-village', 'kashmir-village']) copyFileSync(join(DIST, `${s}.zip`), join(ENVOI, `site-${s}.zip`));
const guide = readFileSync(join(ICI, 'MIGRATION.md'), 'utf8');
writeFileSync(join(ENVOI, '1-GUIDE-MIGRATION.md'), guide);

// le message pour Zenchef, sans la mise en forme Markdown
const msg = guide.split('## Message pour le support Zenchef')[1] || '';
const texte = msg.split('\n').filter((l) => l.startsWith('>')).map((l) => l.replace(/^> ?/, '')).join('\n').trim();
writeFileSync(join(ENVOI, '2-MESSAGE-ZENCHEF.txt'), `À : help@zenchef.com\nObjet : Spice Village (381308) et Kashmir Village (364187) : nouveau site, réservations Zenchef conservées\n\n${texte}\n`);

const conf = (s) => JSON.parse(readFileSync(join(ICI, 'config', `${s}.json`), 'utf8'));
const sv = conf('spice-village'), kv = conf('kashmir-village');
writeFileSync(join(ENVOI, '3-A-FAIRE.txt'), `CE QUI RESTE À FAIRE, ET QUI LE FAIT

Restaurant (ou son représentant)
[ ] Envoyer 2-MESSAGE-ZENCHEF.txt à help@zenchef.com
[ ] Donner l'accès au compte du domaine (registrar), ou faire faire le changement DNS par Zenchef s'il gère le domaine
[ ] Le jour de la bascule : une réservation test sur chaque site, puis l'annuler dans Zenchef
[ ] Google Business Profile, pour chaque restaurant : site web = le domaine ; « URL pour réserver » = https://<domaine>/reserver
[ ] Ne résilier le module « Site internet » de Zenchef qu'après 2 à 4 semaines sans souci

Zenchef (réponse au message)
[ ] Qui gère les domaines ${new URL(sv.url).host} et ${new URL(kv.url).host}, et leurs DNS actuels
[ ] Confirmer que réservation, « Réserver avec Google » et notifications restent actifs sans le module « Site internet »
[ ] Activer le widget (Paramètres › Widget) pour les deux établissements

Personne qui met en ligne (guide : 1-GUIDE-MIGRATION.md)
[ ] Vercel : un projet par site (dossier racine « spice-village » et « clients/kashmir-village/site ») ou envoyer site-*.zip à l'hébergeur choisi
[ ] Ajouter les domaines (www + domaine nu) dans Vercel, poser les DNS indiqués par Vercel, garder MX et TXT
[ ] Contrôler : node outils-restaurants/verifier.mjs ${sv.url.replace(/\/$/, '')}   puis   ${kv.url.replace(/\/$/, '')}
[ ] Google Search Console : ajouter les domaines, envoyer /sitemap.xml

Déjà fait (rien à faire)
✔ Les deux sites, design et textes, photos, sections Fait maison et Anniversaires
✔ Réservation branchée sur Zenchef : Spice rid ${sv.zenchef.rid} (${sv.zenchef.rpid}), Kashmir rid ${kv.zenchef.rid} (${kv.zenchef.rpid})
✔ SEO (titres, descriptions, données Google, images de partage, sitemap), cookies CNIL, sécurité, page 404
✔ Mentions légales : ${sv.legal.raisonSociale} ; ${kv.legal.raisonSociale}
✔ Anciennes adresses des sites Zenchef redirigées (aucune page perdue pour Google)
`);
const zip = join(DIST, 'envoi-spice-kashmir.zip');
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.'], { cwd: ENVOI });
console.log(`\n✔ Dossier à envoyer : ${zip}`);
