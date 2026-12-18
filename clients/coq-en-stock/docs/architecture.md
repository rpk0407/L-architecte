# Architecture

## L'idée

La boutique est un **journal** : chaque chose qui arrive (une commande prise, une fournée sortie, un prix changé)
est une ligne ajoutée, jamais réécrite. L'état de la boutique à un instant donné se recalcule en relisant le
journal. Trois conséquences utiles :

- on sait toujours **qui a fait quoi et quand** (chaque ligne porte l'auteur et l'heure) ;
- deux téléphones qui agissent en même temps ne s'écrasent pas : la seconde écriture est rejouée sur l'état à jour ;
- on peut **vérifier** que rien n'a été modifié après coup (chaque ligne contient l'empreinte de la précédente).

Les données personnelles (nom, téléphone, adresse, mot du client) sont rangées **à côté** des lignes, pas dedans.
Effacer un client supprime ces données sans casser la chaîne : ses commandes restent dans les chiffres, sans nom.

## Les couches

```
site/ (pages)                 → parle à /api, ou au moteur dans la page si aucun serveur ne répond
server/http/app.js            → l'API : routes, validation, sessions, limites, droits
server/commands/*.js          → les règles : une commande = une fonction pure (état, demande) → événements
server/core/state.js          → la projection : événements → état en mémoire
server/core/engine.js         → la file d'écriture, la reprise en cas de conflit, l'idempotence
server/store/*.js             → où le journal est gardé : mémoire, fichier, Postgres, navigateur
server/domain/*.js            → le métier : horaires, créneaux, broche, messages, chiffres, tâches du jour
```

`server/` n'importe rien de Node en dehors de `http/node.js`, `store/file.js`, `store/postgres.js` et
`auth/password.js`. C'est ce qui permet de faire tourner exactement les mêmes règles dans la page pour la
démonstration (`site/js/moteur-demo.js`, généré par `npm run build:demo`).

## Unités

| Grandeur | Unité |
|---|---|
| Argent | centimes |
| Heure | minutes depuis minuit, heure de Paris (changements d'heure gérés) |
| Jour | `AAAA-MM-JJ` |
| Poulet | quarts (un entier = 4, un demi = 2, une découpe = 1) |

## Sécurité

- Gérants : e-mail et mot de passe (scrypt). Équipe : code à 4-6 chiffres, valable seulement sur un appareil que
  le gérant a enregistré pour la boutique.
- Session en cookie signé (`HttpOnly`, `SameSite=Lax`, `Secure`), revérifiée à chaque requête contre l'état : une
  personne désactivée ou un appareil retiré perd l'accès tout de suite.
- Chaque écriture vérifie le droit côté serveur, quel que soit l'écran affiché.
- Écritures refusées si elles ne viennent pas du même site (contrôle de l'origine).
- Limites par connexion : commandes, demandes de réception, consultations de lien, tentatives de connexion.
- Toute écriture porte un numéro de demande : un double appui ou un réseau qui coupe ne crée pas deux commandes.
- Le lien que reçoit le client contient une signature : on ne peut pas deviner la commande d'un autre.
- Les prix sont toujours recalculés par le serveur ; ce que la page envoie n'est jamais cru.
- L'export du journal masque les empreintes de mots de passe, de codes et d'appareils.

## L'API en bref

Toutes les routes sont sous `/api`.

- **Public** : `GET /public/vitrine` (prix, carte du jour, ouvert ou fermé), `POST /public/slots`,
  `POST /public/orders`, `GET /public/orders/:lien`, `…/move`, `…/cancel`, `GET /public/traiteur`,
  `POST /public/inquiries`.
- **Connexion** : `/auth/who`, `/auth/setup`, `/auth/login`, `/auth/pin`, `/auth/logout`.
- **Équipe** (`/v1/…`, session obligatoire) : tableau du jour, commandes, broche, carte, articles, pause,
  fermetures, réglages, clients, réceptions, chiffres et export CSV, messages, équipe et appareils, journal.
- **Automatique** : `GET /cron/tick`, appelé par l'hébergeur ; protégé par `CRON_SECRET` en production.

Les erreurs ont toujours la même forme : `{ "error": { "code": "…", "message": "phrase lisible en français" } }`.
