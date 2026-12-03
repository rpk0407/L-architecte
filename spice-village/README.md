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

- **Ouverture** : la photo de la tablée (l’affiche « On se retrouve au Village ? » de la planche) en plein écran. Une lumière chaude suit la souris, des pétales de cerisier tombent sur la photo, et le néon s’allume.
- **Composer sa table** : le visiteur choisit le nombre de personnes et un service parmi les six prochains ouverts (« Ce soir », « Demain midi », « Sam. soir »…). Le bouton affiche le choix (« Réserver pour 4 · ce soir ») et le prix adulte du service, calculé d’après la carte et les jours fériés.
- **Réservation** : tous les boutons « Réserver » ouvrent un panneau aux couleurs du restaurant avec la page de réservation Zenchef déjà remplie (`pax` = personnes, `day` = date). Au-delà de 10 personnes, le bouton propose d’appeler, comme le demande Zenchef.
- **Statut en direct** : ouvert ou fermé, et dans combien de temps ouvre le prochain service. Le calcul se fait à l’heure de Paris, quel que soit le fuseau du visiteur.
- **Le reste** : buffet en défilement horizontal, affiches des photos avec du monde, carte et formules, calculateur de table, galerie, famille Kashmir Village, horaires, accès et contact.
- Les animations sont coupées si le visiteur a choisi de réduire les animations sur son appareil.

## À brancher avant la mise en ligne

1. **Formulaire de contact** : il lui faut une adresse d’envoi, à renseigner dans l’attribut `data-endpoint` du formulaire (`index.html`). Le service doit accepter un `POST` en JSON avec les champs `firstname`, `lastname`, `email`, `phone` et `message` (Formspree, une fonction serverless, etc.). Tant que l’attribut est vide, la fenêtre affiche le téléphone et le compte Instagram, sans faire semblant d’envoyer.
2. **Domaine** : les adresses dans `<head>` (canonique, Open Graph) visent `https://www.spicevillage.fr/`.
3. **Langues** : le sélecteur renvoie vers les versions traduites du site actuel.
4. **Horaires et prix** : ils sont saisis à deux endroits, à mettre à jour ensemble. Dans le HTML pour l’affichage, et dans `site.js` (`HOURS`, `adultPrice`) pour le statut, le composeur et le calculateur.

## Visuels Instagram

Les fichiers `social/spice-village-*-4x5.jpg` (publication, 1080×1350) et `*-9x16.jpg` (story, 1080×1920) reprennent les affiches du site. Pour les modifier, éditez `social/template.html`, ouvrez-le via le serveur local avec `?ad=groupe&fmt=post` ou `&fmt=story`, puis refaites une capture.
