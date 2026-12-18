# Coq en Stock · site et Comptoir

Rôtisserie-traiteur, 95 rue de la République, 13002 Marseille.

Ce dossier contient tout le projet : le site public, l'outil de l'équipe (« Le Comptoir ») et le serveur qui tient
les commandes, la broche, la carte, les réceptions et les messages.

| Dossier | Ce qu'il contient |
|---|---|
| `site/` | Le site public (`index.html`), la page du client (`commande.html`), la carte traiteur (`traiteur.html`), le Comptoir (`comptoir/`) |
| `server/` | Le serveur : règles du métier, journal, API |
| `api/main.js` | Le point d'entrée sur Vercel (une seule fonction pour toute l'API) |
| `tests/` | Les tests automatiques (`npm test`) |
| `docs/` | L'architecture, l'exploitation, la liste des cas gérés |

## Lancer en local

```bash
npm start            # http://localhost:3000 : le site, le Comptoir (/comptoir/) et l'API (/api) sur un seul port
npm test             # les tests
npm run build:demo   # régénère site/js/moteur-demo.js après un changement dans server/ (demande esbuild)
```

Sans réglage, le serveur démarre en **démonstration** : une boutique d'exemple avec 28 jours d'historique, gardée
en mémoire, et aucun message réellement envoyé. Les accès de la démonstration s'affichent sur l'écran de connexion
du Comptoir.

Ouvert sans serveur (un simple hébergement de fichiers, ou la maquette partagée), le site fait tourner le même
moteur dans la page : la démonstration vit alors dans le navigateur du visiteur et rien ne part nulle part.
`?heure=11:40` déplace l'heure de cette démonstration.

## Passer en production

Voir `docs/exploitation.md`. En résumé : une base Postgres, `COQ_MODE=production`, trois secrets, et une clé Brevo
pour que les SMS et les e-mails partent vraiment. Tant que la clé Brevo n'est pas posée, les messages sont
enregistrés mais pas envoyés.

## Ce qui reste à valider avec Alex et Quentin

La liste est dans `docs/cas-geres.md`, dernière partie : temps de cuisson, fournées habituelles, seuils, horaires du
samedi, prix de la carte traiteur.
