# Spice Village v2: working notes

Method: `studio/base/DESIGN.md` (gate, 25 rules, §5 options, §6 checks, §7 honesty).
Gate: **task page** (home page of a local business). Facts and the action first; one short
narrative passage (the evening) allowed after the facts.

## 1. Stock

### Checkable facts (from `index.html` and `assets/js/site.js`)
1. Buffet à volonté, one price per person; Cabriès (13480), rue Albert Manoukian.
2. Midi, mardi à vendredi hors fériés: 18,90 €.
3. Midi, samedi, dimanche et jours fériés: 23,90 €.
4. Soir, mardi à jeudi hors fériés et veilles: 25,90 €.
5. Soir, vendredi à dimanche, fériés et veilles de fériés: 26,90 €.
6. Ados 10 à 12 ans: 18,90 €, midi et soir. Enfants 3 à 9 ans: 12,90 €. Moins de 3 ans: gratuit.
7. Boissons en plus; à régler sur place; gaspillage abusif facturé; sur place uniquement, tout emporté facturé.
8. Lundi fermé. Mardi à vendredi 12 h – 14 h 30 et 19 h – 22 h 30.
9. Samedi 12 h – 15 h et 18 h 30 – 23 h. Dimanche 12 h – 15 h et 18 h 30 – 22 h 30.
10. Téléphone 07 44 22 91 36. Réservation Zenchef (rid 381308), en ligne jusqu'à 10 personnes; au-delà, par téléphone.
11. A service can be booked online until one hour before it closes (site.js).
12. Six families on the buffet: entrées froides et chaudes; grillades; plats chauds; naan sorti du four; sushi et makis; desserts.
13. Cuisines named: indienne, pakistanaise, libanaise, orientale.
14. Services: terrasse, wifi, climatisation, privatisation.
15. Paiement: carte bancaire, American Express, Mastercard, sans contact, Apple Pay, espèces.
16. Family: Kashmir Village, buffet à volonté, 252 route des Trois Lucs, 13011 Marseille (La Valentine).
17. Instagram @spicevillage13480. Menu PDF on Zenchef userdocs.
18. Holidays: weekend price on public holidays; for dinner also on their eves (site.js).

### Concrete nouns (from the photographs)
the bronze-grey elephant at the entrance holding the neon sign; the green neon script "Spice Village";
the garland of white flowers beside the neon; pink cherry-blossom trees; a wall of white roses;
mustard-yellow banquettes; bottle-green velvet armchairs on brass legs; round marble tables with a
brass rim; the black-and-white zigzag tiled floor (in four photos: entrance, elephant, banquettes,
cherry room); the five-tier black fountain at the entrance; brass stanchions with red rope; bamboo
posts; rattan lamps; molten copper-glass pendants; wooden lattice with ivy; the jute sack; the plate
with the script logo; the naan held up on a hook from the tandoor; brochettes smoking on the grill;
sushi on a black slate; strawberry mojito; a group of five laughing over naan, curry and a sizzling
platter; two friends, one feeding the other.

### Customers' phrases
None available (no reviews supplied). Not invented. The owner's own phrases from the current site
("à volonté", "resservez-vous", "Régalez-vous") are the only voice material.

## 2. The page any model would make (set aside)
Full-screen food carousel with "Un voyage culinaire au cœur des épices", two buttons; three feature
cards (Fait maison / À volonté / Terrasse) with icons; menu card grid; testimonial slider; gallery
grid; dark CTA band "Réservez votre table"; footer. Dark night theme with neon glow throughout.

## 3. Twenty directions (one list, one context)
1. The price follows the hour: a ruler of the day, each service a band carrying its price.
2. The zigzag tiled floor as the path through the page and the joint between rooms.
3. The elephant as host: every section introduced by the statue.
4. One plate, as many trips as you like: the page counts your trips to the buffet.
5. Cherry blossoms all year: petals framing sections.
6. The sign lights at 19 h: the page's colour moves from day to evening; the neon lights at the peak.
7. The bill under your eyes: the calculator is the hero.
8. The table of five: one panorama photo, you choose your seat.
9. The naan leaving the tandoor: oven timing as the clock of the page.
10. Two houses, one family: Kashmir Village and Spice Village on one map.
11. The Zenchef slot list as the main interface.
12. The red rope: stanchions divide sections.
13. The five-tier fountain: five sections cascading.
14. Mustard and green velvet: the two grounds taken from the furniture.
15. Marble table seen from above: round containers.
16. The PDF menu reborn as typography.
17. Instagram wall of guests.
18. The brass sign-frame at the entrance as today's board.
19. Four cuisines on one counter: a map of origins.
20. Floor plan of the room: choose the cherry trees, the banquettes or the terrace.

### Second list, denying the three most used devices (full-bleed photo as hero, a decor object as divider, the night/neon look)
a. The price as the first screen, in large figures, no photo.
b. The six families set as the buffet's own labels, typographic only.
c. Booking first: "Vous êtes combien ?" sets every price on the page.
d. The phone conversation: the questions people ask (open now? how much? the kids?) answered in order.
e. Po: the site is one long table, read left to right.
f. Hands only: every crop is a hand coming back for more (naan, brochette, sushi, tart, glass).
g. The day in two lights: one paper ground at noon, one green ground at night, nothing else.
h. The opening-time line: "il est 15 h 12 à Cabriès, prochain service 19 h, 25,90 €" as the headline.

### Rejected by criteria
- Not true of this subject only / a competitor could sign: 5 (category cliché), 17 (no content), 19 (map of origins is any "world buffet"), 16 (menu content not supplied).
- Not buildable or needs invented facts: 3 (mascot drawing = invention), 18 (board content unknown), 20 (no plan), 10 (map needs external tiles).
- No legs (decides no empty state or error): 12, 13, 15, 11, a, e.
- Copies the current page's devices (the six-photo story hero, "l'addition se fait sous vos yeux"): 7, 8 as hero.

### Kept (differ in idea)
- **1 + 6 + g, "the hour sets the price and the light"** (legs: Monday empty state "la salle se repose, mardi midi 18,90 €"; error: service already past, next one offered; copy: "Ce soir, 25,90 €. L'enseigne s'allume à 19 h.").
- **2, the zigzag floor** (legs weaker: decides joints, not states).
- **f, hands coming back** (legs: image direction; weak on states).
- **c, vous êtes combien** (legs strong but it is a tool, not an idea; kept as the ending).

Chosen: **1 + 6 + g**. The floor survives as an asset (one joint), c as the ending, f as the image rule
for the buffet section. (Chosen by me, the generator: weak evidence, per §5.7.)

## 4. Governing sentence
**« Chez Spice Village, l'heure fixe le prix et la lumière : 18,90 € sous les cerisiers à midi,
26,90 € le vendredi quand l'éléphant allume son enseigne ; la page suit cette journée et dit
toujours le prix de l'heure où vous viendrez. »**

It rules out: a carousel hero; a global dark neon theme (night only arrives after the day);
a static price grid with no time in it; a card grid of dishes; a story told before the price.

### Signatures (three per site at most)
1. **La règle du jour**: today's services drawn on a ruler of hours, each band carrying its price,
   a mark for the time in Cabriès now; seven day buttons to read another day. Plain route beside it:
   the full price table.
2. **L'enseigne s'allume**: the neon photograph lights on its own steps when the evening section
   arrives (once per session; already lit if it is evening service now; static under reduced
   motion). The caption gives today's real lighting time.
3. **Le sol**: the zigzag floor redrawn in SVG on a grid, used at one joint only: where the day
   ground meets the evening ground, as you cross from the room to the evening.

### Assets (rule 23)
The SV monogram (existing logo); Vert Village green and papier from the logo's two versions; the
zigzag floor; the way prices are set (tabular figures, the hour beside the price); the neon elephant.

### Two grounds
Papier (the logo's cream version, the day) and Vert Village (the logo's green version, the evening).
Reason from the sentence: the two lights of the day. No third ground; photographs are windows.

## 5. Page score (heights in desktop viewports, 1440 x 900)

| # | Section | Height | Ground | Speed | Intensity | Feeling |
|---|---|---|---|---|---|---|
| 1 | Arrival: table of five, name, live status, next price, Réserver | 1.0 | image + papier panel | fast | 3 | "it's lively, it's open, it costs this" |
| 2 | La journée: the ruler and the price table | 0.85 | papier | slow, read | 2 | certainty |
| 3 | Le buffet: six families, hands coming back | 1.4 | papier | medium (collection) | 3 | plenty |
| 4 | La salle: cherry trees, banquettes, two friends | 0.9 | papier | medium | 2 | the room by day |
| 5 | Quiet passage: the floor, "à 19 h l'enseigne s'allume" | 0.35 | papier into vert | slow | 1 | compression |
| 6 | Le soir: the neon lights (peak) | 1.25 | vert | slow | 5 | release |
| 7 | Votre table: calculator, hours, address, family | 1.3 | vert | fast | 2 | ready |
| 8 | Ending line + footer | 0.4 | vert | — | 1 | a last line |

Run on ground: sections 2-4 share papier; they differ in speed and intensity, and 3 is named a
collection. One peak (6), a quiet short section before it (5).

## 6. Build notes and audit
- French spacing: Abril Fatface and Lato lack U+202F, so every thin space is a U+00A0.
- Subtraction pass: the cocktail photo was removed from Le soir (daylight terrace, broke the evening grade).
- Optical corrections: h1 first line kept on one line so the panel does not cover a face at 1440;
  price tables aligned to the top; seuil pulled up on desktop so the floor meets the evening.
- Pixel audit (07): CLS 0; focus visible 12/12; 320 px no horizontal scroll; reduced motion: nothing
  moves; label centring 0 fails; 3 radii. Remaining "soft images" are the largest source files
  available (no bigger originals); radios flagged under 24 px sit in 44 px labels.
- No-JS: ruler and calculator hidden, all prices, hours and booking link present.
- Strip check: CV 0.68 (1440) / 0.64 (360); squeeze before the release on both.

## 7. Rework after the owner's review ("a still website")
Bar: the previous version (story opening, neon scroll scene, turning buffet, ribbon, curtains, live island,
rolling digits). Same governing sentence; now felt, not read.

What moves, and what each motion answers:
- Opening: five photographs relay each other (crossfade + slow drift), brass progress threads, pause button;
  the price sheet slides over them and they step back (scroll).
- Le prix suit l'heure: drag the SV medallion along a ruler painted as the sky of the day (keyboard slider too).
  The price rolls, the window turns from the cherry trees to the lit sign, the matching row of the price table
  lights, the button becomes "Réserver ce soir / samedi midi", the calculator follows. Monday: closed state.
- Buffet: the page holds and the six stops pass sideways; photos slide in their frames; the plates on the
  brass rail turn and mark the stop (click to go). Phone and reduced motion: native swipe.
- Salle: photos open like a lifted curtain and float at their own depth; cherry petals fall with the scroll.
- Seuil: the ground turns papier, gold, olive, vert; the entrance floor slides under you.
- Le soir (peak): the elephant comes from a framed card to full screen, the camera goes into the sign,
  a neon clock runs to today's opening hour, and at that hour the sign flickers on (first time) then the
  evening facts rise. A soft neon halo follows the pointer once lit.
- Island: the price of the service you are reading about (midi in the buffet, soir at the sign, your choice
  on the ruler/table) rolls; Réserver books that service. A thread shows today's services and now.
- Votre table: total rolls; ruler and table share one choice.

Brand system: monogram (island, ruler hand, booking loader, footer logo), the striped floor (entrées card,
threshold, footer), the sign's script (Régalez-vous, Resservez-vous, the clock), cherry blossom (bullets,
petals), brass (buttons with a sheen, rail, rules), Playfair italic for the second half of titles.

Checks: 4x CPU throttle scroll, median 16.7 ms per frame, no frame > 50 ms (headless Chromium, 360 and 1440);
CLS 0 to 0.004 after reserving the ticket lines and fixing the pill width; focus 12/12; 320 px no sideways
scroll; reduced motion: no moving animation, page laid out flat; no-JS: all content, ruler/table hidden.
Contrast of new pairs: velours/papier 6.8, laiton-d on threshold gold 4.85, neon/vert 9.7.

## 8. Round 3 (owner's second review)

1. Opening: the table photograph now owns the screen, with no veil over it. Name, open/closed state, next price and Réserver sit in a compact band underneath. On a phone the camera pans along the whole table. The first photo holds for 13 s.
2. Relay: brochette-erable and elephant-neon removed. Three photos remain: the table, the naan and the cherry trees.
3. Price: the ruler and the neon window are gone. In their place: 7 day chips, a large Midi/Soir switch (aria-pressed), a rolling price, the date and service hours, and a Réserver button that follows the choice. The panel turns evening green for Soir. Monday shows "Fermé" and a "Voir mardi" button. The plain tables stay below, with the chosen row highlighted. The choice is synced both ways with the calculator.
4. Evening: no clock and no elephant approach. The sign grows to full screen, zooms slightly, lights with a single flicker, then a solid panel slides in (from the right on desktop, from below on phone) while the sign shifts so it stays whole. About 1.5 screens of scrolling. The threshold is shortened.

## 9. Round 4: the island, as on the previous version (Kashmir Village behaviour)

- The bar tightens past 40 px of scroll. Once the prices have covered the opening, the section chips come down under it (below 1100 px; .45 s, as before), and the current section is highlighted. The pinned buffet makes room for them.
- With JS, the price pill becomes a button. It unfolds the day's card inside the bar (.5 s, staggered rise): status, Midi/Soir switch with rolling price and hours, children's price, the week's hours, then Réserver, Appeler and Itinéraire. A link, the backdrop or Escape closes it, and focus returns to the pill.
- Reduced motion: no sliding (global switch). No-JS: the header stays as it was, a plain link.
