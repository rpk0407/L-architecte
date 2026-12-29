# Remplacer les sites Zenchef par les nouveaux sites

Aujourd’hui, **www.spicevillage.fr** et **www.kashmirvillagemarseille.fr** sont des sites fabriqués et hébergés par Zenchef (« Zensite », hébergement Amazon Web Services, webmaster Zenchef). Zenchef ne documente aucun moyen d’y déposer un site sur mesure : on héberge donc les nouveaux sites ailleurs (Vercel, offre payante Pro : la gratuite est réservée à un usage non commercial), on garde **Zenchef pour toutes les réservations**, et on fait pointer les deux domaines vers les nouveaux sites.

Les réservations restent branchées automatiquement : les deux sites envoient déjà vers les modules Zenchef des restaurants (Spice : rid 381308, `rpid_XV240Y3H` ; Kashmir : rid 364187, `rpid_XFCPMPV5`), déjà remplis (personnes, jour).

## Ce qui est prêt

- Les deux sites, configurés : SEO, données Google, cookies CNIL, sécurité, pages légales, page 404.
- Les **anciennes adresses** des sites Zenchef redirigent toutes vers le bon endroit : Google ne perd rien.

  | Ancienne adresse | Spice | Kashmir |
  |---|---|---|
  | `/evenements/` | section Anniversaires | section Fêtes |
  | `/photos/` | Galerie | Photos |
  | `/reserver-une-table/` | module Zenchef | réservation du site (finit sur Zenchef) |
  | `/informations-contact/` | Accès | Venir |
  | `/mentions-legales/`, `/politique-de-confidentialite/`, `/politique-cookies/`, `/accessibilite/` | mêmes adresses | mêmes adresses |
  | `/en/`, `/es/`, `/it/`… (11 langues) | module Zenchef dans la langue | module Zenchef dans la langue |

- Deux commandes : `configurer.mjs` (prépare) et `verifier.mjs` (contrôle le site en ligne, 20 points).

**Règle importante : garder les mêmes domaines.** La page de réservation Zenchef n’accepte d’être affichée dans la fenêtre du site que sur le domaine déclaré chez Zenchef (pour Kashmir, elle autorise déjà `kashmirvillagemarseille.fr` et ses sous-domaines). Sur un autre domaine, les boutons restent fonctionnels (« Ouvrir dans un nouvel onglet »), mais la fenêtre intégrée serait refusée. Si un jour le domaine change, le déclarer d’abord dans Zenchef.

## Les 5 étapes

**1. Écrire à Zenchef** (5 min, message prêt plus bas). On a besoin d’une seule réponse : **qui gère le domaine** (Zenchef, ou le registrar du restaurant), et les enregistrements DNS actuels. Ne rien résilier pour l’instant.

**2. Mettre les sites en ligne sur Vercel** (10 min par site, sans toucher aux domaines)
- vercel.com › Add New › Project › importer le dépôt GitHub `rpk0407/village-restaurants`.
- **Root Directory** : `spice-village` pour Spice, `kashmir-village` pour Kashmir. Framework : *Other*. Pas de commande de build.
- Vercel donne une adresse d’aperçu (`…vercel.app`). Elle est volontairement invisible pour Google.
- Contrôle : `node outils-restaurants/verifier.mjs https://<adresse-apercu>.vercel.app` (à ce stade, « indexable » et « canonique » sont normalement en ✖ : c’est l’aperçu).

**3. Ajouter les domaines dans Vercel** (projet › Settings › Domains) : `www.spicevillage.fr` et `spicevillage.fr` (le second redirige vers le premier) ; idem pour `www.kashmirvillagemarseille.fr` et `kashmirvillagemarseille.fr`. Vercel affiche alors les valeurs DNS à poser, en général :
- domaine nu : enregistrement **A** → `76.76.21.21`
- `www` : enregistrement **CNAME** → `cname.vercel-dns.com`

Recopier les valeurs que Vercel affiche (elles font foi). Noter les valeurs actuelles avant de les changer : c’est le retour arrière.

**4. Basculer** (le jour choisi, hors service : 15 h – 18 h)
- La veille, baisser le TTL des enregistrements à 300 s (ou demander à Zenchef de le faire s’il gère le domaine).
- Remplacer les enregistrements A / CNAME du site par ceux de Vercel. **Ne pas toucher** aux enregistrements MX et TXT (e-mails).
- Dès que le domaine répond : `node outils-restaurants/verifier.mjs https://www.spicevillage.fr` puis `… https://www.kashmirvillagemarseille.fr`. Tout doit être ✔.
- Faire une vraie réservation test sur chaque site, puis l’annuler dans Zenchef.

**5. Raccorder le reste** (le jour même)
- **Zenchef** › Paramètres : vérifier que le widget de réservation est activé ; si vous utilisez Google Tag Manager, coller le même identifiant dans Paramètres › Partenaires › Mesure d’audience et dans `config/<site>.json › mesure.gtm` (puis relancer `configurer.mjs`) : les réservations faites dans le module remontent dans les statistiques du site.
- **Google Business Profile** de chaque restaurant : site web = le domaine ; « URL pour réserver » = `https://<domaine>/reserver`. Vérifier que « Réserver avec Google » est connecté (Zenchef › Paramètres › Partenaires).
- **Google Search Console** : ajouter le domaine, envoyer `https://<domaine>/sitemap.xml`.
- Le module « Site internet » de Zenchef : **le résilier seulement après 2 à 4 semaines** sans souci, et sans toucher à l’abonnement de réservation.

**Retour arrière** (si besoin, à tout moment) : remettre les anciennes valeurs DNS notées à l’étape 3. Le site Zenchef n’a pas été supprimé, il revient en quelques minutes.

## Message pour le support Zenchef (help@zenchef.com)

> Bonjour,
> Nous remplaçons les sites internet de deux établissements par des sites hébergés hors Zenchef, en gardant Zenchef pour toutes les réservations :
> – Spice Village, Cabriès (rid 381308, rpid_XV240Y3H), www.spicevillage.fr
> – Kashmir Village, Marseille (rid 364187, rpid_XFCPMPV5), www.kashmirvillagemarseille.fr
> Pourriez-vous nous indiquer :
> 1. qui gère ces deux domaines et leurs DNS (Zenchef ou notre registrar), et les enregistrements actuels ; s’ils sont chez vous, comment les récupérer ou pointer `www` et le domaine nu vers notre hébergeur à une date que nous fixerons ;
> 2. que le module de réservation, « Réserver avec Google » et les notifications restent actifs sans le module « Site internet », et à quelle date nous pourrons résilier ce dernier sans frais ;
> 3. si la page de réservation accepte d’autres paramètres que `pax`, `day` et `lang` (heure, commentaire « anniversaire ») ;
> 4. s’il est possible de recevoir en ligne des demandes de groupe (au-delà de 10 personnes pour Spice, 20 pour Kashmir) ;
> 5. où renseigner notre identifiant Google Tag Manager pour suivre les réservations.
> Merci,
