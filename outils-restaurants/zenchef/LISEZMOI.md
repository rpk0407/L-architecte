# Le module officiel Zenchef (mode « sdk »)

Pour l’activer sur un site :

1. Dans l’interface Zenchef : Paramètres › Widget › « Intégration sur votre site web », cocher « Activer le widget », copier le code.
2. Le coller tel quel dans un fichier de ce dossier nommé comme le site : `spice-village.html` ou `kashmir-village.html`.
3. Dans `../config/<site>.json`, mettre `"mode": "sdk"` dans le bloc `zenchef`.
4. Relancer `node outils-restaurants/configurer.mjs <site>`.

Le code est inséré avant `</body>`, son empreinte est ajoutée à la politique de sécurité (CSP), et tous les boutons « Réserver » ouvrent le module officiel. Pour revenir en arrière : `"mode": "page"` et relancer.
