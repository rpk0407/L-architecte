# La liste d'attente

Le cas réel : un client veut venir un jour où tous les barbiers sont pris (ou bien aucune heure libre ne lui va). Il laisse son prénom et son adresse e-mail. Si quelqu'un annule, le salon lui écrit tout seul, avec un lien qui prend la place en un geste. Personne au salon n'a rien à faire.

Le code se trouve dans `server/commands/waitlist.js`, qui porte les règles et les offres. Les liens des e-mails passent par `server/http/routes-public.js`, et le réveil immédiat par `server/http/app.js` et `server/http/scheduler.js`. Côté client, tout est dans `public/site.html` ; côté équipe, dans le Comptoir (Relances › Liste d'attente, et la carte de l'Agenda).

## Le parcours du client

1. **Réserver › prestation › barbier, ou « Voir les créneaux de tous les barbiers » › jour.**
   - Si la journée est complète, le site le dit (« Samedi 19 décembre, c'est complet. ») et propose « Me prévenir si une place se libère ».
   - Si la journée a des heures libres mais qu'aucune ne lui va, le lien « Aucune heure ne te va ? Préviens-moi si une place se libère » s'affiche sous les heures.
2. **Le formulaire.** Il demande le moment de la journée (toute la journée, le matin, l'après-midi, en fin de journée), le prénom et l'e-mail. Le salon réserve par e-mail (`booking.contact = 'email'`) ; un salon qui réserve par téléphone demande un numéro.
   - Un moment de la journée qui a encore une heure libre n'est pas proposé : le client la prend directement.
   - Si une place se libère entre-temps, le serveur refuse l'inscription et renvoie l'heure à prendre (code `free_now`).
3. **L'e-mail « c'est noté »** part tout de suite. Il contient la demande et le lien « Voir ma demande » (`/?attente=…`), qui permet aussi de se retirer de la liste.
4. **Une place se libère.** Une annulation, un rendez-vous déplacé, un blocage retiré, une absence supprimée ou une place rendue suffisent.
   - L'e-mail « Une place pour toi » part dans la seconde : la requête qui a libéré la place réveille la liste, sans attendre le passage automatique suivant.
   - L'e-mail contient une carte (jour, heure, barbier, prestation, durée, prix) et le bouton « Prendre la place » (`/?offre=…`).
5. **« Prendre la place ».** Le site s'ouvre directement sur ses coordonnées, déjà remplies, avec la place gardée et un compte à rebours. Un geste la réserve, et la demande se termine.
6. **« Je ne peux pas, la laisser au suivant ».** La place passe tout de suite à la personne suivante. Le client reste sur la liste, mais on ne lui repropose jamais cette même place.

## Les règles et leurs raisons

| Règle | Pourquoi |
| --- | --- |
| **Premier inscrit, premier servi**, parmi ceux à qui la place convient (jour, prestation, barbier ou « peu importe », moment de la journée). | C'est juste, et facile à expliquer au comptoir. |
| **Plus de 3 h avant** le rendez-vous : la place est **gardée 30 minutes** pour une seule personne, puis passe à la suivante. | Le client a le temps de lire son e-mail, et la place ne part pas sous ses yeux. |
| **Moins de 3 h avant** : la place est **ouverte**. Tous ceux à qui elle convient sont prévenus (10 au plus) et le premier qui confirme l'a. | Une place gardée 30 minutes pour quelqu'un qui ne lit pas son e-mail serait perdue pour tout le monde. |
| **Jamais une place qui commence dans moins de 30 minutes.** | Le client n'aurait pas le temps de venir. |
| **Rien la nuit, le dimanche ni les jours fériés** (heures calmes de Réglages › Messages, de 20 h à 8 h par défaut). | Une place gardée 30 minutes à 23 h serait perdue avant le réveil du client. Au matin, la liste repart. |
| **Jamais la même place deux fois à la même personne** (champ `tried`). | Sans cette règle, une place restait bloquée pour un client qui ne répondait pas, ce qui la cachait aux autres pendant 30 minutes sur 35. |
| **Une place n'est jamais gardée pour deux personnes** en même temps. | Avant, deux inscrits recevaient la même place au même passage. |
| **4 propositions au plus par demande.** Ensuite la demande se termine (« expirée »). | Évite qu'un client reçoive un e-mail toutes les heures s'il ne lit plus. |
| **3 journées au plus en attente par personne** (même e-mail ou même numéro) ; la même journée deux fois ne crée rien. | Évite les abus et les doublons. |
| **Une demande se termine seule** : quand le client réserve ce jour-là (par l'offre ou autrement), quand la journée est passée, ou quand il se retire. | La liste reste propre, sans « place proposée » à quelqu'un qui a déjà son rendez-vous. |
| **Pas pour un carnet, ni pour une réservation à plusieurs, ni pour un déplacement.** | Ces parcours gardent plusieurs créneaux ensemble. Une place libérée n'en couvre qu'un. |

## Les canaux

- **E-mail d'abord** : c'est la règle du salon, qui fonctionne sans fournisseur SMS. Ces e-mails sont des messages de service, liés à une demande du client : ils ne demandent pas d'accord marketing et partent tout de suite.
- **SMS** : seulement pour une demande qui n'a qu'un numéro (saisie au comptoir) dans un salon qui réserve par téléphone. En production, sans fournisseur SMS, ces SMS iraient dans la file « à envoyer à la main ».

## Vie privée

- Le prénom, l'e-mail et le numéro restent hors de la chaîne d'événements (champ `pii`). Ils s'effacent avec la fiche du client, même pour une demande faite avant que la fiche existe (rapprochement par e-mail ou par numéro), et avec la purge de rétention.
- Les liens « Voir ma demande » et « Prendre la place » sont signés et propres à chaque demande. Un lien modifié à la main ne mène nulle part.
- S'inscrire une seconde fois avec la même adresse ne renvoie jamais le lien de la demande existante : personne ne peut ouvrir la demande de quelqu'un d'autre en tapant son e-mail.
- Inscriptions limitées à 5 par minute et par adresse IP. Chaque e-mail contient le lien pour se retirer de la liste.

## Côté équipe (Comptoir)

- **Relances › Liste d'attente** montre, pour chaque jour : le prénom, l'e-mail ou le numéro (masqué sans le droit « contact client »), la prestation, le moment de la journée, le barbier, le nombre de places déjà proposées, et l'état (« en attente », « place gardée à 9 h · 22 min », « place libre à 11 h · premier arrivé »).
- Les compteurs donnent les inscrits sur 30 jours, les clients placés, et combien ont été placés grâce à la liste elle-même.
- Le salon peut inscrire quelqu'un au comptoir. Le ✕ retire une personne et rend la place qui lui était gardée.

## Pistes pour plus tard

- Notifications web push : plus rapides qu'un e-mail, sans numéro de téléphone.
- « Réserve-la pour moi » : le client autorise à l'avance la réservation automatique de la première place qui lui convient.
- Plusieurs jours en une seule demande (« jeudi ou vendredi »).
- Demander un acompte au moment de la prise de place, pour les clients qui ont déjà manqué un rendez-vous (la règle des acomptes s'applique déjà à la réservation).
- Statistiques par barbier et par jour de la semaine : où la demande dépasse les places, pour ajuster les horaires.
