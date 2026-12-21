# Spice Village & Kashmir Village : mise en ligne et Zenchef

**Pour remplacer les sites Zenchef actuels par ceux-ci : [MIGRATION.md](MIGRATION.md)** (5 étapes, message pour Zenchef, retour arrière).

Deux sites statiques (`spice-village/` et `clients/kashmir-village/site/`, les versions en ligne), une config par restaurant, une commande qui prépare tout.

```bash
node outils-restaurants/configurer.mjs --tous          # applique les deux configs
node outils-restaurants/configurer.mjs --tous --zip    # + archives prêtes à envoyer : outils-restaurants/dist/*.zip
node outils-restaurants/servir.mjs spice-village 4321                 # le site en local, servi comme en production
node outils-restaurants/servir.mjs clients/kashmir-village/site 4322  # (en-têtes, CSP, redirections)
node outils-restaurants/generer-images.mjs             # images de partage et icônes (si la photo ou le nom changent)
node outils-restaurants/verifier.mjs https://www.spicevillage.fr   # contrôle du site en ligne (20 points)
```

La commande liste ce qui manque encore (domaine, identifiant Zenchef, mentions légales). Elle peut tourner autant de fois que l’on veut : le résultat est identique.

## Ce qui est en place

| | |
|---|---|
| **Réservation** | **Spice** : les boutons « Réserver » ouvrent la page Zenchef du restaurant (rid 381308), préremplie (personnes, jour), dans une fenêtre du site ; au-delà de 10 personnes, par téléphone. **Kashmir** : le parcours du site (convives, jour, heure) se termine sur le module Zenchef du restaurant (rid 364187), déjà réglé ; au-delà de 20 personnes, on appelle. Sans identifiant Zenchef, les boutons appellent le restaurant : aucun lien mort. |
| **Liens courts** (QR codes, Instagram, Google) | `/reserver`, `/reservation`, `/menu`, `/carte` (Spice), `/anniversaire`, `/groupes`. |
| **Anciennes pages traduites** de spicevillage.fr (`/en/`, `/es/`… 11 langues) | Redirigées vers le module Zenchef dans la langue : aucun visiteur étranger ne tombe sur une erreur. |
| **SEO** | Titre, description, canonique, Open Graph et Twitter (image 1200×630 dédiée), données structurées schema.org `Restaurant` (adresse, horaires, cuisines, menu, `ReserveAction` vers Zenchef) et `WebSite`, `robots.txt`, `sitemap.xml`, manifeste, icônes, page 404. Hors du domaine de production (aperçus Vercel), tout est en `noindex` automatiquement. |
| **Cookies (CNIL)** | Aucun traceur soumis au consentement par défaut, donc aucun bandeau. Dès qu’un identifiant GTM ou GA4 est renseigné, le bandeau apparaît : « Tout refuser » aussi visible que « Tout accepter », choix détaillé, gardé 6 mois, « Gérer mes cookies » en pied de page, Google Consent Mode v2, rien de chargé avant l’accord. Le plan OpenStreetMap ne se charge que sur un clic. |
| **Sécurité** | CSP calculée sur les scripts réels (empreintes SHA-256), HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, anti-clickjacking. |
| **Pages légales** | Mentions légales, protection des données, cookies, accessibilité. Les champs manquants sont surlignés en jaune : à remplir dans `config/<site>.json › legal`. |
| **Mesure** | Les actions qui comptent sont envoyées à Google Tag Manager (seulement si le visiteur l’a accepté) : `reservation_ouverture`, `reservation_confirmee`, `appel`, `demande_sms`, `itineraire`, `menu`, `reseau_social`. |

## Mise en ligne, pas à pas

1. **Remplir les configs** (`outils-restaurants/config/*.json`) : bloc `legal` (raison sociale, SIRET, etc.). Pour Kashmir : vérifier `url` (www.kashmirvillagemarseille.fr, avec ou sans « www » selon le domaine réel), ajouter `zenchef.rpid`, puis `"prixConfirmes": true` quand les prix sont validés (retire la mention « Maquette de travail »).
   - `rid` : le numéro dans le lien de réservation Zenchef (`…/results?rid=381308`).
   - `rpid` : l’identifiant public (`rpid_…`), dans Zenchef › Paramètres › Widget › Intégration sur votre site web.
2. **Kashmir** : confirmer prix, horaires et plats dans `clients/kashmir-village/site/js/data.js` (tout ce qui est marqué `[À CONFIRMER]`), et `config › horaires`.
3. `node outils-restaurants/configurer.mjs --tous --zip`, puis vérifier en local avec `servir.mjs`.
4. **Héberger** : un projet Vercel par site, dossier racine `spice-village` ou `clients/kashmir-village/site` (le `vercel.json` généré s’applique tel quel). Autre hébergeur : envoyer l’archive `dist/<site>.zip` ; les en-têtes de `vercel.json` sont alors à reporter dans sa configuration.
5. **Domaine** : ajouter `www.` et le domaine nu dans Vercel (le nu redirige vers `www`), puis pointer les DNS. ⚠️ spicevillage.fr est aujourd’hui servi par le site Zenchef (Zensite) : demander d’abord à Zenchef de détacher le domaine du Zensite (message prêt ci-dessous), puis basculer les DNS.
6. **Zenchef** (interface) : déclarer la nouvelle adresse du site ; coller l’identifiant GTM dans le suivi d’audience (pour que les réservations faites dans le module remontent dans le même GA4) ; vérifier que « Réserver avec Google » est actif.
7. **Google** : Search Console (ajouter le domaine, envoyer `sitemap.xml`) ; fiche Google Business Profile : site = le domaine, lien de réservation = `https://<domaine>/reserver`, menu = `/menu`. Contrôler avec le test des résultats enrichis et PageSpeed Insights.

## Intégrer Zenchef au mieux : les options

Classées de la plus utile à la plus ambitieuse. Ce qui n’a pas pu être vérifié dans la documentation Zenchef est signalé.

1. **Page de réservation préremplie, dans le site** *(en place, recommandé)*. Le visiteur garde le décor du restaurant ; le planificateur d’anniversaire, le calculateur et le menu transmettent déjà le nombre de personnes et le jour. Rien à installer chez Zenchef. Limite : le site ne voit pas la confirmation (elle se passe dans la page Zenchef) ; d’où l’option 3.
2. **Module officiel Zenchef (SDK)** *(prêt, à activer)*. Copier le code depuis Zenchef › Paramètres › Widget › « Intégration sur votre site web » (cocher « Activer le widget »), le coller dans `outils-restaurants/zenchef/<site>.html`, mettre `"mode": "sdk"` dans la config, relancer la commande. Tous les boutons du site ouvrent alors le module officiel, et l’événement `zc-widget-booking-completed` remonte en `reservation_confirmee`. Limite : le préremplissage (personnes, jour) depuis nos boutons n’est pas documenté publiquement ; à confirmer avec Zenchef.
3. **Un seul GTM pour le site et le module** *(le meilleur rapport effort/résultat)*. Le même identifiant GTM dans la config du site et dans Zenchef : on suit tout le parcours (visite → ouverture → réservation confirmée) dans un seul GA4. Zenchef ne recueille pas le consentement : notre bandeau s’en charge côté site.
4. **Réserver avec Google** via Zenchef, et la fiche Google Business Profile qui pointe vers `/reserver`. Pour un buffet de quartier, c’est la première source de réservations ; le site la renforce (données structurées, liens courts).
5. **Les groupes dans Zenchef**. Aujourd’hui : en ligne jusqu’à 10, téléphone au-delà. Si Zenchef permet des « demandes » à confirmer pour les grandes tablées, on peut relever la limite (`maxEnLigne`) et faire partir le planificateur d’anniversaire en demande en ligne, avec la note « anniversaire, gâteau offert, animation figurine ». À confirmer avec Zenchef.
6. **Versions traduites**. Les liens `/en/`, `/es/`… mènent au module Zenchef traduit. Étape suivante : traduire le site lui-même (l’anglais d’abord, pour la clientèle d’Aix et les touristes), avec `hreflang`.
7. **Disponibilités en direct dans le site** (API partenaire Zenchef). Les créneaux libres affichés dans le calculateur et le planificateur, réservables en un geste. Le plus fluide, mais il faut un accès partenaire Zenchef (contrat, clé) : à étudier quand le reste tourne.

## Message pour le support Zenchef

> Bonjour,
> Nous mettons en ligne un nouveau site pour Spice Village (rid 381308) et Kashmir Village (rid 364187), hébergés hors Zenchef. Pourriez-vous :
> 1. détacher les domaines www.spicevillage.fr et www.kashmirvillagemarseille.fr du site Zenchef (Zensite), s’ils y sont, à la date convenue, en gardant le module de réservation actif ;
> 2. nous confirmer le rpid de Kashmir Village, et activer le widget pour les deux établissements ;
> 3. nous dire si le module (SDK ou page `bookings.zenchef.com/results`) accepte d’autres paramètres de préremplissage que `pax` et `day` (heure, commentaire) ;
> 4. nous dire s’il est possible de recevoir en ligne des demandes de groupe (au-delà de 10 personnes) à confirmer par le restaurant ;
> 5. nous confirmer que « Réserver avec Google » est actif pour les deux établissements, et où renseigner l’identifiant Google Tag Manager.
> Merci !
