# Spice Village · refonte du site

Site statique (HTML, CSS, JavaScript sans dépendance) pour le buffet à volonté Spice Village à Cabriès, de la famille de Kashmir Village. Il est indépendant de l’application du barbier qui occupe le reste du dépôt.

```
spice-village/
├── index.html            la page
├── assets/css/tokens.css le système graphique (couleurs, typo, motifs, boutons), partagé avec la planche
├── assets/css/site.css   la mise en page du site
├── assets/js/site.js     les interactions
├── assets/css/motion.css, assets/js/motion.js   l’ambiance néon et les mouvements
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
- **L’ambiance néon sur tout le site** (`assets/css/motion.css`, `assets/js/motion.js`) : le site est en lumière du soir par défaut, et l’ampoule dans l’en-tête repasse en version claire (le choix est mémorisé). S’y ajoutent un fil néon qui suit la visite, de petites lumières qui flottent, une lueur qui suit la souris, des photos qui bougent dans leur cadre, des cartes qui s’inclinent, des titres qui montent mot à mot et une enseigne néon manuscrite au-dessus de chaque section.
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

## Le parcours de réservation

- `assets/css/convert.css` et `assets/js/convert.js` : réservation express (`#reserver` : service, convives, total, puis la feuille Zenchef préremplie), barre d'actions sur téléphone (Appeler, Itinéraire, Réserver), questions fréquentes (`#questions`, avec données `FAQPage`) et invitation finale (`#a-table`).
- Le mouvement y est écrit d'abord en CSS : états pilotés par `:has()`, total qui défile avec `@property`, réponses qui s'ouvrent avec `::details-content`, animations liées au défilement avec `animation-timeline: view()` là où le navigateur les propose.
