# Spice Village · refonte du site

Site statique (HTML, CSS, JavaScript sans dépendance) pour le buffet à volonté Spice Village à Cabriès, de la famille de Kashmir Village. Il est indépendant de l’application du barbier qui occupe le reste du dépôt.

```
spice-village/
├── index.html            la page
├── assets/css/tokens.css le système graphique (couleurs, typo, motifs, boutons), partagé avec la planche
├── assets/css/site.css   la mise en page du site
├── assets/js/site.js     les interactions
├── assets/img/           photos (WebP, 2 tailles), logo détouré, icônes
├── assets/fonts/         polices auto-hébergées (licence SIL OFL)
├── design-board/         la planche de tendances et ses exports JPG
└── social/               visuels Instagram (4:5 et 9:16) et leur gabarit
```

## Voir le site en local

```sh
cd spice-village
python3 -m http.server 4321
# puis http://localhost:4321
```

## Ce que fait la page

- **Ouverture** : six photos se relaient en plein écran, comme une story : la tablée, entre amies, le four, le grill, le bar, le soir. La première commence au plus près des deux personnages principaux, puis recule sur toute la table. Chaque photo arrive en volet avec un lent zoom et porte sa phrase. On choisit une photo avec les vignettes rondes, on peut la mettre en pause, et sur téléphone on passe à la suivante d’un geste. En bas, « Régalez-vous » en très grand, avec l’assiette Spice Village en guise de point, et une pastille qui donne le prix adulte du prochain service avec le bouton « Réserver une table ». C’est la même construction que l’ouverture du site Kashmir Village.
- **L’enseigne, au scroll** : juste après l’ouverture, la photo de l’enseigne néon apparaît entière dans une carte à côté de « Entrez, le néon s’allume ». En descendant, la carte grandit jusqu’à remplir l’écran, la caméra entre dans le néon, le néon s’allume, puis les quatre essentiels (6 j/7, fait maison, à volonté, terrasse) montent sur ce mouvement. Si l’appareil demande moins d’animations, c’est une section simple : texte, photo et quatre cartes.
- **Fait maison, au scroll** : la section tient l’écran pendant que trois plats sortent de cuisine (le naan, les grillades, les currys) : la photo change et se rapproche, la vapeur monte, le sceau tourne, la jauge se remplit. Chaque étape se clique.
- **Anniversaires, à composer** : l’occasion rallume le néon ; le nombre de convives fait bouger les promesses (au-delà de 20, le gâteau passe à l’or et les pétales tombent) ; décor inclus ; date au plus tôt à 48 h ; animation figurine et autre prestation à cocher ; la demande tient en une phrase, prête à appeler, envoyer par SMS (téléphone) ou réserver en ligne jusqu’à 10 personnes.
- **Réservation** : tous les boutons « Réserver » ouvrent un panneau aux couleurs du restaurant avec la page de réservation Zenchef déjà remplie (`pax` = personnes, `day` = date). Au-delà de 10 personnes, le bouton propose d’appeler, comme le demande Zenchef.
- **Statut en direct** : ouvert ou fermé, et dans combien de temps ouvre le prochain service. Le calcul se fait à l’heure de Paris, quel que soit le fuseau du visiteur.
- **Le reste** : buffet en défilement horizontal, affiches des photos avec du monde, carte et formules, calculateur de table, galerie, famille Kashmir Village, horaires, accès et contact.
- Les animations sont coupées si le visiteur a choisi de réduire les animations sur son appareil.

## À brancher avant la mise en ligne

1. **Formulaire de contact** : il lui faut une adresse d’envoi, à renseigner dans l’attribut `data-endpoint` du formulaire (`index.html`). Le service doit accepter un `POST` en JSON avec les champs `firstname`, `lastname`, `email`, `phone` et `message` (Formspree, une fonction serverless, etc.). Tant que l’attribut est vide, la fenêtre affiche le téléphone et le compte Instagram, sans faire semblant d’envoyer.
2. **Domaine** : les adresses dans `<head>` (canonique, Open Graph) visent `https://www.spicevillage.fr/`.
3. **Langues** : le sélecteur renvoie vers les versions traduites du site actuel.
4. **Horaires et prix** : ils sont saisis à deux endroits, à mettre à jour ensemble. Dans le HTML pour l’affichage, et dans `site.js` (`HOURS`, `adultPrice`) pour le statut, le prix de l’ouverture et le calculateur.

## Visuels Instagram

Les fichiers `social/spice-village-*-4x5.jpg` (publication, 1080×1350) et `*-9x16.jpg` (story, 1080×1920) reprennent les affiches du site. Pour les modifier, éditez `social/template.html`, ouvrez-le via le serveur local avec `?ad=groupe&fmt=post` ou `&fmt=story`, puis refaites une capture.

## Mise en ligne

SEO, cookies, Zenchef, pages légales et déploiement : voir `outils-restaurants/README.md`. Après tout changement de prix, d’horaires ou de config : `node outils-restaurants/configurer.mjs spice-village`.
