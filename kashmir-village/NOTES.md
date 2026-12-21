# Kashmir Village — notes de conception & de reprise

Site vitrine neuf pour **Kashmir Village**, buffet à volonté indien & pakistanais, 252 Route des Trois Lucs, La Valentine, 13011 Marseille. Même niveau de finition et mêmes patterns techniques que Spice Village v2 (statut en direct, bascule Midi/Soir, prix qui roule, île flottante, réservation Zenchef à un geste, respect de `prefers-reduced-motion`, accessibilité), mais **identité originale** — pas un reskin de Spice.

## 1. Concept de marque

**Phrase directrice** — « Chez Kashmir Village, un seul prix ouvre tout le buffet — des mezze à la vallée des épices — et le soir le safran s'épanouit : la page va de la vallée du Cachemire à la table de La Valentine, et dit toujours le prix de l'heure. »

- **Motif signature : le boteh (paisley)**, le dessin qui *nomme* le Cachemire. Il est partout, discret : icône des surtitres et des listes, tuiles de fond (seuil, bande, pied, carton), médaillons du rail du buffet, pétales de safran qui tombent, et le grand « épanouissement » du soir.
- **Palette** (vérifiée WCAG AA, voir §5) : indigo / lapis nuit `#1B2A4A`, safran & curcuma `#D98A1F`/`#E7B65C`, cuivre chaud `#B0693C`, crème papier `#F6EFE1`. Aucun vert-brass (c'est Spice).
- **Deux terres** : crème (le jour, la vallée) et indigo (le soir). Jointes par **un seul seuil** où le dégradé passe crème → or → indigo.
- **Le moment** (l'équivalent de l'enseigne néon de Spice, mais original) : au seuil du soir, **le safran s'épanouit** — une fleur de safran dessinée en boteh grandit, tourne et prend la couleur une fois (par session), statique sous reduced-motion.
- **Typo** : titres en *Playfair Display italic* (voix éditoriale, distincte de l'Abril droit de Spice) ; chiffres, numéros et monogramme en *Abril Fatface* ; texte courant en *Lato*. Polices reprises des assets partagés (perf, hors-ligne) ; le propriétaire pourra licencier une display dédiée plus tard.
- **Monogramme** : pastille indigo + boteh safran (SVG `#mono`, inline) ; mot « Kashmir *Village* » en Playfair italic. `favicon.svg` identique.

Règles client reprises : **pas d'arches**, pas de thème sombre global (l'indigo n'est qu'une terre, le « lit » n'est qu'un moment), angles doux, prix tôt, réservation toujours à un geste, scroll immersif et pro, tout en **français**, excellent sur mobile et desktop, reduced-motion respecté.

## 2. Structure

`kashmir-village/` se déploie avec `rootDirectory = kashmir-village` (voir `vercel.json`, copié tel quel de Spice : `outputDirectory "."`, en-tête `X-Robots-Tag: noindex`).

```
kashmir-village/
  index.html
  vercel.json
  NOTES.md
  assets/
    site.css   site.js   favicon.svg
    fonts/     (woff2 repris de spice-village/assets/fonts/)
    img/       (placeholders SVG + motif + bloom)
```

Sections (une seule page) : 1. Ouverture (photo + statut + prix + Réserver) · 2. Les prix (jours + bascule Midi/Soir + prix qui roule + tableau) · 2 bis. Fait maison (scène au scroll : la phrase s’encre de safran, la route de cuivre relie trois plats, le grand numéro roule, le sceau tourne) · 3. Le buffet (6 escales qui défilent, rail à médaillons) · 4. La salle (le jour, photos en rideau, pétales) · 5. Le seuil (crème→or→indigo, « le safran s'épanouit ») · 6. Le soir (sommet, le boteh de safran s’épanouit) · 6 bis. Anniversaires (on compose la fête : occasion, nombre de convives qui roule, au-delà de 20 le gâteau passe au safran et le safran s’épanouit, décor inclus, date au plus tôt à 48 h, animation figurine sur demande, appel ou réservation en ligne jusqu’à 10) · 7. Votre table (calculateur + horaires + adresse + famille) · 8. Pied.

## 3. Réservation Zenchef — à faire (1 ligne)

Le `rid` Zenchef de Kashmir Village **n'est pas encore connu**. Tout passe par une constante unique en haut de `assets/site.js` :

```js
const ZENCHEF_RID = 'RID_A_CONFIRMER';
```

Dès que le vrai `rid` est fourni : remplacer cette seule valeur dans `site.js`. **Puis** remplacer la chaîne `RID_A_CONFIRMER` partout dans `index.html` (7 liens `href`, le JSON-LD et le `<noscript>`) par le même identifiant — un simple rechercher/remplacer. Les boutons « Réserver » s'affichent et fonctionnent déjà (ils ouvrent la page Zenchef avec le jour et le nombre de couverts préremplis).

## 4. Ce que le propriétaire doit encore fournir

### a. Identité
- **Logo / monogramme définitif** si souhaité (un monogramme SVG propre « KV » + boteh est déjà en place, `#mono` dans `index.html` et `favicon.svg`).
- **Compte Instagram** éventuel (non ajouté : aucune donnée réelle, pour ne rien inventer).
- **Pages légales** : « Mentions légales », « Données personnelles », « Accessibilité » dans le pied pointent vers `#` — fournir les vraies URL.

### b. Données à confirmer (toutes marquées « provisoire » à l'écran)
- **Prix** (dans l'objet `PRIX` / `PRIX_JEUNES` de `site.js`, et répétés dans le tableau de `index.html`) : Midi sem. 16,90 € · Midi w-e/fériés 19,90 € · Soir sem. 24,90 € · Soir w-e 27,90 € · 10-12 ans 13,90 € · 3-9 ans 9,90 € · −3 ans gratuit.
- **Horaires** (objet `HOURS` de `site.js`, et tableaux de `index.html` + JSON-LD) : Lundi fermé ; Mar-Ven 12 h-14 h 30 / 19 h-22 h 30 ; Sam 12 h-15 h / 19 h-23 h ; Dim 12 h-15 h / 19 h-22 h 30.
- **Moyens de paiement** (bloc « Paiement »).
- **Fériés** : la logique de prix/fériés suit le même modèle que Spice (prix w-e les fériés, et leurs veilles le soir) — à valider.

### c. Photos réelles (remplacer les placeholders SVG)
Chaque emplacement est un **placeholder SVG teinté au boteh**, au **bon ratio**, avec un `alt` descriptif déjà rédigé. Pour un remplacement **sans changement de mise en page** : fournir une image au même ratio et mettre à jour l'attribut `src` (idéalement `.webp`, + une variante `-sm` pour le `srcset` sur l'ouverture et le buffet si souhaité). Vérifier/ajuster l'`alt`.

| Fichier (`assets/img/`) | Sujet attendu | Ratio | Où |
|---|---|---|---|
| `hero-tablee.webp` | ✅ Photo réelle : la tablée entre amis (la photo principale de Spice Village) | 16:9 | Ouverture (photo 1, LCP) |
| `hero-grill.webp` | ✅ Photo réelle : les brochettes au grill (photo de Spice Village) | 3:4 | Ouverture (photo 2) |
| `hero-salle.svg` | La salle | 4:3 | Ouverture (photo 3) |
| `buffet-grill.svg` | Tandoor & grillades | 3:4 | Buffet 02 |
| `buffet-curry.svg` | Currys mijotés | 3:4 | Buffet 03 |
| `buffet-naan.webp` | ✅ Photo réelle : le naan déchiré (photo de Spice Village, recadrée sans le logo de l’assiette) | 3:4 | Buffet 04 |
| `buffet-veg.svg` | Plats végétariens | 3:4 | Buffet 05 |
| `buffet-dessert.svg` | Desserts & fruits | 3:4 | Buffet 06 |
| `salle-tablee.svg` | **Des amis** qui partagent | 4:3 | Salle (grande) |
| `salle-entree.svg` | L'entrée | 3:4 | Salle |
| `salle-detail.svg` | Banquettes / cuivre | 3:4 | Salle |

> Le buffet 01 « Les mezze » est une **carte typographique** (indigo, pas de photo) — volontaire.
> Le soir utilise une **illustration** (safran en boteh, `bloom.svg`), pas une photo : c'est le moment signature, assumé comme dessin (règle d'honnêteté : aucune image générée ne se fait passer pour une photo du lieu).

### Motif & fond (pas des photos — ne pas remplacer)
`boteh-cream.svg`, `boteh-gold.svg`, `boteh-indigo.svg` (tuiles de fond), `bloom.svg` (l'épanouissement), `favicon.svg`, `#mono`/`#boteh`/`#fleche` (symboles inline).

## 5. Contraste (WCAG 2, texte 4.5 / grand 3)

encre/crème 13.8 · encre-2/crème 6.1 · or-foncé/crème 4.7 (petites capitales, liens) · lapis/crème 5.7 (focus) · crème/indigo 11.9 · crème-2/indigo 8.2 · or/indigo 7.6 · encre/safran 5.7 (texte des boutons). Le cuivre (3.7 sur crème) ne sert qu'au **décor et aux grands traits**, jamais au texte courant.

## 6. Méthode & vérifs

Doctrine : `studio/base/DESIGN.md` (gate « page-outil » : faits et action d'abord, un passage narratif court — le soir — après les faits). Patterns techniques reprabilités de Spice v2 ; métaphores visuelles **nouvelles** (boteh/safran/indigo, pas éléphant/néon/cerisier/vert).

QA Playwright : desktop 1280 et mobile 390, pleine page + interaction réservation + statut ouvert/fermé + console sans erreur ; sous `prefers-reduced-motion` rien ne bouge et la page reste complète ; sans JS tous les prix, horaires et liens de réservation restent présents.

## 7. Mise en ligne

SEO, cookies, Zenchef, pages légales et déploiement : voir `outils-restaurants/README.md`. L’identifiant Zenchef et le domaine se renseignent dans `outils-restaurants/config/kashmir-village.json`, puis `node outils-restaurants/configurer.mjs kashmir-village` (plus besoin de rechercher/remplacer `RID_A_CONFIRMER` à la main).
