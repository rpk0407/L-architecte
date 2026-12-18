# Les cas gérés

Chaque ligne ci-dessous est une règle écrite dans `server/`. Les tests de `tests/` en couvrent l'essentiel (67
tests), pas chaque ligne une à une. Les valeurs chiffrées sont des réglages : la boutique les change depuis le
Comptoir.

## 1. Le client commande

| Situation | Ce qui se passe |
|---|---|
| Deux clients prennent le dernier poulet au même instant | Le premier l'a. Le second reçoit « plus assez de poulets pour cette heure » et les heures où il y en a |
| Le client appuie deux fois, ou le réseau coupe pendant l'envoi | Une seule commande : la seconde demande retrouve la première |
| Le créneau est plein (6 commandes) | Il est grisé ; s'il se remplit entre-temps, le serveur refuse et propose les suivants |
| Heure déjà passée, ou trop proche (moins de 20 min) | Refusée, avec les créneaux encore possibles |
| Jour fermé, jour férié non décidé, fermeture exceptionnelle | Le jour n'est pas proposé |
| Trop loin (plus de 6 jours) | Le jour n'est pas proposé |
| Grosse commande (4 poulets ou plus, ou 150 € ou plus) | Enregistrée « en attente » : l'équipe dit oui ou non, le client est prévenu dans les deux cas. Sans réponse à l'heure du retrait + 60 min : annulée avec des excuses |
| Plus de 6 poulets, ou plus de 10 d'un même article | Le site invite à appeler |
| Article épuisé ou retiré pendant que le sac est ouvert | Refus qui nomme l'article ; la page met ses prix et ses stocks à jour |
| Le prix a changé pendant que le sac est ouvert | Le prix du serveur s'applique, la confirmation l'affiche |
| Les commandes en ligne sont en pause | Le site le dit et donne le téléphone ; la pause se lève seule à l'heure choisie |
| Numéro de téléphone invalide | Refusé avant envoi |
| Un numéro qui n'est pas venu 3 fois, ou bloqué par l'équipe | Doit appeler pour commander |
| Trop de commandes depuis la même connexion | Limitées (8 en 10 minutes) |

## 2. Le client change d'avis

| Situation | Ce qui se passe |
|---|---|
| Changer l'heure ou annuler | Depuis le lien reçu par SMS, jusqu'à 30 min avant. Les poulets retournent en vente tout de suite |
| Trop tard pour changer | La page l'explique et donne le téléphone |
| Lien faux, tronqué ou d'une autre commande | « Ce lien n'est plus valable », sans rien révéler |
| Commande déjà remise ou annulée | La page l'affiche, plus d'action possible |

## 3. L'équipe, au comptoir

| Situation | Ce qui se passe |
|---|---|
| Commande par téléphone ou au comptoir | Saisie par l'équipe avec les mêmes règles ; elle peut forcer un créneau plein ou un stock court, en connaissance de cause |
| Marquer prête, remise, pas venu ; revenir en arrière | Un appui ; chaque geste est signé. Une erreur se défait |
| Le client est en retard | Signalé après 20 min ; à 60 min les poulets sont remis en vente et la commande passe « pas venu » toute seule |
| Modifier une commande (articles, heure, note) | Le stock est recalculé ; le client est prévenu si l'heure change |
| Encaissement | Le moyen de paiement est noté à la remise (CB, espèces, ticket, autre). Le Comptoir n'est pas une caisse : il ne remplace pas la caisse enregistreuse |
| Deux téléphones agissent sur la même commande | Le second voit l'état à jour et un message clair (« déjà remise ») |
| Retard général (panne, coup de feu) | « Décaler » prévient par SMS toutes les commandes concernées |

## 4. La broche

| Situation | Ce qui se passe |
|---|---|
| Fournées habituelles | Posées seules chaque jour d'ouverture, d'après le plan de la semaine |
| Fournée lancée en retard, plus petite, annulée | Le stock promis est recalculé ; les commandes qui ne sont plus couvertes remontent en alerte, avec le nom et le téléphone |
| Vente au comptoir | Un appui retire un entier, un demi ou une découpe du stock |
| Perte (brûlé, tombé) | Retirée du stock, comptée dans les chiffres |
| Fin de journée | Les invendus sont comptés comme pertes dans le rapport |
| « Plus que 3 poulets libres » | Le Comptoir le signale ; quand il n'y en a plus pour une heure, le site ne propose plus cette heure |

## 5. La carte et les prix

| Situation | Ce qui se passe |
|---|---|
| Carte du jour non publiée à 10h | Rappel dans les tâches du Comptoir ; le site garde la carte permanente |
| Un plat est fini | « Épuisé » en un appui, jusqu'au lendemain |
| Quantité limitée (« il en reste 4 ») | Décomptée à chaque commande |
| Nouveau plat, nouveau prix, allergènes | Depuis le Comptoir ; le site suit dans la minute |
| Deux articles du même nom | Refusé |

## 6. Horaires

| Situation | Ce qui se passe |
|---|---|
| Fermeture exceptionnelle, ouverture exceptionnelle, horaires spéciaux | Par jour. S'il y a déjà des commandes ce jour-là, le Comptoir les liste aussitôt : à déplacer ou à annuler |
| Jour férié | Fermé tant qu'un gérant n'a pas décidé ; rappel dans les tâches quelques jours avant |
| Changement d'heure (mars, octobre) | Les créneaux restent justes |

## 7. Réceptions, buffets et plateaux repas

| Situation | Ce qui se passe |
|---|---|
| Demande depuis la carte traiteur | Le client compose (69 propositions, 8 rubriques) et choisit ses plateaux ; le serveur chiffre l'estimation. C'est une **demande de devis**, pas une commande ferme : l'équipe rappelle |
| Date trop proche (moins de 24 h) | Refus poli : « pour plus tôt, appelez-nous » |
| Article inconnu, choix de plateau qui n'existe plus | Refusé |
| Demande sans réponse depuis 24 h | Remonte en rouge dans le Comptoir |
| Suivi | Nouvelle → devis envoyé → acceptée → acompte reçu → faite (ou refusée, annulée) ; chaque étape peut prévenir le client |
| Les demandes en ligne sont coupées | Le site renvoie vers le téléphone |
| Trop de demandes depuis la même connexion | Limitées (4 par heure) |

## 8. Messages

| Situation | Ce qui se passe |
|---|---|
| Confirmation, rappel du matin, « c'est prêt », changement, annulation, refus | Envoyés seuls, chacun activable dans les réglages |
| La nuit (21h–8h) | Rien ne part ; le message attend le matin |
| Deux serveurs éveillés au même instant | Le message est réservé avant l'envoi : un seul SMS part |
| L'envoi échoue | Trois essais (2 puis 10 min), puis « échec » visible dans le Comptoir avec la raison |
| Résumé du matin | E-mail aux gérants à 8h30 les jours d'ouverture : commandes, fournées, réceptions de la semaine, la veille |
| Pas de clé d'envoi configurée | Les messages sont enregistrés et marqués « simulés » ; rien ne part |

## 9. Équipe et accès

| Situation | Ce qui se passe |
|---|---|
| Trois rôles | Gérant (tout), responsable (prix, fermetures, réceptions, chiffres), équipe (la journée) |
| Code à chiffres | Seulement sur un appareil enregistré par un gérant ; codes trop simples refusés (1234, 0000) |
| Trop d'essais | Bloqué dix minutes pour un mot de passe (8 essais), cinq pour un code (5 essais) |
| Le dernier gérant | Ne peut pas être retiré ni rétrogradé |
| Personne désactivée, appareil retiré | Accès coupé à la requête suivante |
| Mot de passe changé | Les autres sessions de cette personne sont fermées |

## 10. Données

| Situation | Ce qui se passe |
|---|---|
| Un client demande l'effacement | Un gérant l'efface : nom, téléphone, adresse et notes disparaissent, les chiffres restent |
| Client inactif depuis 24 mois | Effacé automatiquement |
| Export | Chiffres en CSV ; journal complet sans secrets |
| Contrôle d'intégrité | Le serveur vérifie la chaîne du journal à la demande |

## Ce que le système ne fait pas

- **Pas de paiement en ligne.** Le client règle au retrait.
- **Pas de caisse.** Le Comptoir note le moyen de paiement mais n'édite pas de ticket fiscal.
- **Pas de livraison pour les commandes du jour.** La livraison ne concerne que le traiteur, et elle se confirme
  par téléphone.
- **Pas de compte client.** Le lien reçu par SMS suffit.

## À confirmer avec Alex et Quentin

Ces valeurs ont été lues sur le site actuel, sur leurs cartes Instagram, ou supposées. Toutes se changent dans les
réglages.

| Sujet | Valeur posée | D'où elle vient |
|---|---|---|
| Horaires du samedi | 10h–19h | Le site actuel. Leur carte Instagram dit **9h–19h** |
| Temps de cuisson à la broche | 75 min | Supposé |
| Fournées habituelles | 4 par jour, 10 à 16 poulets | Supposé |
| Une découpe | 1 quart de poulet | Supposé |
| Créneaux | toutes les 15 min, 6 commandes par créneau | Supposé |
| Délai minimum | 20 min | Supposé |
| Grosse commande | dès 4 poulets ou 150 € | Supposé |
| « Pas venu » automatique | 60 min après l'heure | Supposé |
| Blocage après absences | 3 | Supposé |
| Jours fériés | fermés tant que non décidés | Supposé |
| Carte traiteur | 69 lignes et prix de leur carte | Carte datée d'avril 2025 : prix à revoir |
| Unités de la carte traiteur | « 12 » lu comme « par 12 », « 1 » comme « l'unité » | Lecture de la carte |
| Plateau repas | 19,90 €, choix de leur carte | Carte Instagram |
| Délai traiteur | 24 h | Leur carte dit « 24h/48h avant » |
| Conservation des clients | 24 mois | Supposé, à valider avec leurs mentions légales |
| Textes des SMS | rédigés pour la maquette | À relire par eux |
