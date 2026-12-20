# Conversion-focused UX for restaurant booking and online ordering — buffet / "à volonté", France, 2026

Research date: 28 November 2026. Scope: evidence for designing (a) table booking and (b) food ordering on the website of an independent Indian/Pakistani buffet restaurant in Marseille (13011).

Reading guide for the report writer:
- **[IND]** = independent or official source (regulator, law, standards body, research institute, press agency).
- **[VENDOR]** = figure published by a company that sells the thing the figure supports (booking software, POS, ordering tool, platform). Treat as directional.
- **[2ND]** = secondary/aggregator source; the primary could not be opened in this session.
- Several French government pages (economie.gouv.fr / DGCCRF) returned HTTP 403 to automated fetches. Where that happened the content comes from a search-result extract or from a sister page on service-public.gouv.fr, and this is stated on the line.
- Recommended flow patterns are in the *Inferences* blocks: they are design conclusions drawn from the cited evidence, not sourced facts.
- **Source depth.** The following pages were opened and read in full: Owner.com survey; Zenchef plans page; CNIL (audience measurement; "que dit la loi"); Service Public F22387, F34201; Service Public Entreprendre F23455, F33338, A18108, A18669; Justice.fr allergens; DGCCRF accessibility fiche (PDF); Légifrance D412-57; web.dev (vitals; Milliseconds make millions); W3C "What's new in WCAG 2.2"; Google LocalBusiness structured-data doc; Google Business Profile help (food ordering); Stripe SCA doc; NN/g PDF article; Baymard 2026 food-delivery benchmark article; Uber Eats France merchant pricing; LivePepper pricing; Hack'celeration (both comparisons); Fooderise comparison; SumUp guide; Parrain du Web; AFP via La Gazette France; GHR/HOTREC; TendanceHotellerie (Lightspeed poll; TheFork trends); Journal du Net (Rodière interview); Boursorama (DGCCRF delivery investigation); L'Hôtellerie Restauration (buffets); Demotivateur; Les Grands Buffets prices page; AVS FAQ; TPE Actu; MenuFans listing. **Every other link is cited from a search-result extract only** — the figure or wording should be re-checked on the page before it is quoted in a client-facing document.

---

## 1. User behaviour data: what visitors want, on which device, and what drives or kills conversion (incl. online vs phone booking and no-shows in France)

### Takeaway
The menu (with prices and real photos) is the main reason people open a restaurant site, most visits are on a phone, and speed plus an HTML (not PDF) menu are the best-evidenced conversion levers — but almost all restaurant-specific numbers are US vendor surveys. For France, the phone is still a major booking channel, no-shows run around 10% of bookings by vendor estimate, reminders and an easy cancel path are well supported, and card imprint works but meets consumer resistance outside high-end dining.

### Cited Findings

**What visitors look for (restaurant-specific, mostly vendor surveys)**
- [VENDOR, US, n=1,300 restaurant guests, article dated 2 Sept 2024; sampling method, question wording and fieldwork dates not disclosed] 80% visit a restaurant website primarily to see the menu; 75% expect a browsable online menu; 64% expect to be able to order online; 84% look at menu photos before ordering online; 61% rank menu-item photos among the most important features; 72% visit the website before dining in; 91% check it before ordering takeout/delivery; 66% prefer finding new restaurants via Google search; 74% look for social proof on the site; 74% check the site for offers; 69% say a confusing or poorly designed site makes them less likely to order; 75% say a bad online ordering experience has stopped them ordering — [Owner.com](https://www.owner.com/blog/restaurant-website-design)
- [VENDOR, 2ND] Toast headlines that only 32% of diners *always* check a restaurant's website before visiting — which conflicts with the 72–77% figures above; the difference is probably question wording ("always" vs "ever") — [Toast](https://pos.toasttab.com/blog/on-the-line/restaurant-reviews-and-ratings-data); contradicted in level by [Owner.com](https://www.owner.com/blog/restaurant-website-design)
- [VENDOR/2ND, US, underlying survey appears to be 2019] 56% of surveyed diners say a mobile-friendly website is very important; 36% have been discouraged from ordering because a site was not mobile-friendly; 45% specifically look for food photos (59% of 18–24s, 55% of 25–34s); 36% said food photography had discouraged them from visiting — [Gordon Food Service](https://www.gfs.com/en-us/ideas/the-importance-of-mobile-friendly-websites)

**Device share**
- [IND] Mobile phones (excluding tablets) generated 62.54% of global website traffic in Q2 2025 — [Statista / StatCounter](https://www.statista.com/statistics/277125/share-of-website-traffic-coming-from-mobile-devices/)
- [VENDOR/2ND, methodology undisclosed] Restaurant-specific estimates cluster at 68–78% mobile (e.g. "over 68%" attributed to Chowly, ">70%" attributed to Toast, 78.4% attributed to CuFinder); these are vendor blogs citing each other — [Webtonic roundup](https://www.webtonic.io/blog/food-service-catering-technical-seo-statistics)

**Speed**
- [Google data, March 2016, n=3.7K mobile sites, published 2017] 53% of mobile visits are abandoned if a page takes longer than 3 seconds to load; bounce probability rises 113% as load time goes from 1s to 7s — [Think with Google](https://thinkwithgoogle.com/intl/en-gb/marketing-strategies/app-and-mobile/mobile-page-speed-new-industry-benchmarks)
- [Commissioned by Google, run by 55 and Deloitte; 37 European/US brand sites, >30 million mobile sessions, 30 days at end of 2019] A 0.1s mobile speed improvement was associated with +8.4% retail conversions, +9.2% retail spend, +10.1% travel conversions; on lead-generation sites, form step 1 → submission progressed +21.6% — [web.dev case study](https://web.dev/case-studies/milliseconds-make-millions)

**Menu format (PDF vs HTML)**
- [IND, 9 Aug 2020, Nielsen & Kaley] NN/g: PDFs are "unfit for human consumption" online — slow to load, sized for paper, no site navigation, disorienting when they open in a new tab; on mobile they force pinching, zooming and sideways scrolling and can consume cellular data. One study participant waited almost 3 minutes for a cafeteria menu PDF. Recommendation: publish content as a web page; if a printable PDF is needed, offer it from an HTML gateway page — [Nielsen Norman Group](https://www.nngroup.com/articles/pdf-unfit-for-human-consumption/)

**Price transparency / hidden costs**
- [IND, general e-commerce, US] Baymard's average documented cart abandonment rate is 70.22% (50 studies, 2006–2025); extra costs (shipping, taxes, fees) are the leading UX-related cause, cited by about 40% of users who abandoned a checkout — [Baymard](https://baymard.com/lists/cart-abandonment-rate)

**Online vs phone booking in France**
- [IND but old: HOTREC European restaurant survey, preliminary results Oct 2018, relayed by GHR 20 June 2019; sample size not given] 88.3% of restaurant bookings were direct, of which 64.6% by phone; platforms 6%; the restaurant's own website booking module 6%. In France, 79% of restaurants with an online presence had no online booking system and 11% had only a contact form — [GHR](https://www.ghr.fr/europe-numerique/europe/chiffres-europeens/etude-sur-la-distribution-en-ligne-des-restaurants-en-france-et-en-europe)
- [VENDOR, 23 Sept 2025] TheFork's CEO Damien Rodière: for restaurants using TheFork's tools, "deux tiers des réservations sont faites en ligne" — [Journal du Net](https://www.journaldunet.com/big-data/1544547-damien-rodiere/)
- [VENDOR, 2ND] Booking vendor Tableo estimates about 48% of reservations now come from online channels — [Journal du Net](https://www.journaldunet.com/retail/1548169-la-reservation-integree-cle-d-un-restaurant-optimise-et-rentable/)
- [VENDOR-commissioned poll: Perspectus Global for Lightspeed, online, n=1,057 French adults who dine out, 9–31 Oct 2025, weighted] 27% prefer restaurants that offer digital reservation; the restaurant's own website is the most-cited booking channel (15%); 58% reported no booking difficulty in the past 12 months — [TendanceHotellerie](https://www.tendancehotellerie.fr/articles-breves/communique-de-presse/25243-article/les-consommateurs-francais-plebiscitent-la-digitalisation-de-l-experience-au-restaurant-selon-une-etude-lightspeed)

**No-shows in France and what reduces them**
- [AFP, 9 March 2025, quoting Zenchef's CEO Thomas Jeanjean — a vendor estimate] "10% des réservations sont en moyenne non honorées"; 70% of restaurateurs face no-shows; the loss can reach 15% of revenue — [La Gazette France / AFP](https://www.lagazettefrance.fr/article/restaurants-les-plateformes-tentent-de-contrer-le-fleau-des-reservations-non-honorees-par-les-clients)
- [VENDOR via AFP, 9 March 2025] TheFork says email + SMS reminders reduce no-shows by 30%; deleting diner accounts after four no-shows (policy introduced end 2024) cut no-shows by 10% — [La Gazette France / AFP](https://www.lagazettefrance.fr/article/restaurants-les-plateformes-tentent-de-contrer-le-fleau-des-reservations-non-honorees-par-les-clients)
- [VENDOR, press release 17 Nov 2025] TheFork: average no-show rate for app bookings fell by nearly 20% in 2025 (no absolute rate given) — [TendanceHotellerie](https://www.tendancehotellerie.fr/articles-breves/communique-de-presse/25188-article/thefork-devoile-les-grandes-tendances-food-de-2026)
- [VENDOR, 2ND, Spain not France] TheFork reported a 3.3% no-show rate in Spain in 2025 vs 3.6% in 2024 — [Vinetur](https://www.vinetur.com/2026022496663/la-restauracion-espanola-reduce-la-tasa-de-no-show-al-33-en-2025-segun-thefork.html)
- [AFP, 9 March 2025] Card imprint ("empreinte bancaire") is described by the platforms as the most effective tool, but "ce n'est pas rentré dans les mœurs" (Billy Pham, Bao Family, who saw bookings fall when it was required); GHR official Pascal Mousset: "Moi, je la demande à partir de cinq clients" — [La Gazette France / AFP](https://www.lagazettefrance.fr/article/restaurants-les-plateformes-tentent-de-contrer-le-fleau-des-reservations-non-honorees-par-les-clients)
- [Market-research firm, study of 39 starred restaurants — not representative of casual dining] Card imprint divides the no-show percentage by about 3; 92% of the starred restaurants surveyed required one — [IntoTheMinds](https://www.intotheminds.com/blog/empreinte-bancaire-restaurant/)
- [VENDOR, 2019] Zenchef claimed its card-imprint feature could take a no-show rate "de 25 à 1%" — [Meilleurtaux](https://banque.meilleurtaux.com/frais-bancaires/actualites/2019-mai/les-numeros-de-cartes-bleues-seront-ils-bientot-necessaires-pour-reserver-dans-un-restaurant.html)
- [VENDOR-commissioned poll, Oct 2025, n=1,057] 49% of French diners find a deposit deductible from the bill acceptable for some reservations (especially peak times); stated reasons for missing a booking without cancelling: unclear cancellation process (34%), last-minute change of plans (26%); about a quarter say automated reminders or one-click cancellation would help — [TendanceHotellerie / Lightspeed](https://www.tendancehotellerie.fr/articles-breves/communique-de-presse/25243-article/les-consommateurs-francais-plebiscitent-la-digitalisation-de-l-experience-au-restaurant-selon-une-etude-lightspeed)

### Inferences
- Design mobile-first for one-handed use: every available estimate puts phones at roughly two-thirds or more of restaurant web traffic, even though the restaurant-specific figures are weak.
- The home screen should answer, without scrolling far: what it is (buffet à volonté indien/pakistanais, halal status), the price today (adult/child, lunch/dinner), open-now status and hours, address/parking, and two primary actions (Réserver / Commander) plus tap-to-call.
- Menu and prices must be HTML text, not a PDF or an image; NN/g's PDF findings apply directly to the common French habit of posting "la carte" as a PDF.
- Keep the phone visible as a first-class path: the only independent channel data (2018) had phone at ~65% of bookings, and even TheFork's own 2025 figure leaves one-third offline.
- The cheapest no-show reducers are also the least conversion-hostile: SMS/email reminder with a one-tap "Annuler / Modifier" link. The Lightspeed poll shows unclear cancellation is the top stated reason for silent no-shows. Card imprint is defensible for large parties (the GHR official's "from five guests" is a usable precedent) and peak services, but applying it to every booking at a ~€16–24 buffet risks suppressing bookings.

### Gaps
- No reliable figure was found for *how quickly* visitors decide on a restaurant site (time-to-decision). Do not quote one.
- No independent, current (2024–2026) French figure for the online vs phone booking split; the only independent source is the 2018 HOTREC survey.
- No measured effect of WhatsApp reminders on no-shows was found; evidence covers SMS/email only, and only from TheFork.
- No France-wide no-show rate from an independent body (UMIH/GHR/INSEE). A Zonal/CGA figure of ~14% for France and Europe appeared in a search summary without a traceable source, so it is not cited above.
- No conversion data comparing HTML and PDF menus specifically for restaurants; the NN/g evidence is general.
- No data from Deloitte, Circana/NPD, Food Service Vision, Gira (other than a buffet-openings figure in section 8), Statista (beyond device share), Popmenu, BentoBox, Square, SevenRooms or OpenTable specific to these questions was retrieved.

---

## 2. Booking flow best practice (general, and buffet-specific: sessions, time limits, price by day/service, "à volonté" rules wording)

### Takeaway
Hard evidence supports short forms, no forced account, reminders with a visible cancel link, and a parallel phone path; the buffet-specific patterns (session-based slots, price shown per service inside the booking flow, positively worded rules) are not covered by published research and have to be reasoned from real operator examples, which are collected below.

### Cited Findings

**Form length, account creation, error prevention**
- [IND, general e-commerce] Baymard: an ideal checkout can be as short as 12–14 form elements (7–8 if counting only form fields) — [Baymard](https://baymard.com/research/checkout-usability)
- [IND] WCAG 2.2 adds criteria that bear directly on multi-step booking: 3.3.7 Redundant Entry (A) — information already entered in a process must be auto-filled or selectable, not re-typed; 3.3.8 Accessible Authentication (AA) — no cognitive test to log in; 2.5.8 Target Size (AA) — targets at least 24×24 CSS px; 2.5.7 Dragging Movements (AA); 2.4.11 Focus Not Obscured (AA) — relevant to sticky CTAs; 3.2.6 Consistent Help (A) — [W3C WAI](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- [IND, food-delivery context] Baymard found that many sites offered a poor date/time scheduling feature (one long list of dates and times, or a "double scroll" layout); a layered date-then-time selector tested well — [Baymard](https://baymard.com/research/online-food-delivery)

**Reminders, cancel links, deposits** (see section 1 for figures)
- [VENDOR-commissioned poll, Oct 2025] Unclear cancellation process is the top stated reason (34%) for missing a booking without cancelling — [TendanceHotellerie / Lightspeed](https://www.tendancehotellerie.fr/articles-breves/communique-de-presse/25243-article/les-consommateurs-francais-plebiscitent-la-digitalisation-de-l-experience-au-restaurant-selon-une-etude-lightspeed)
- [VENDOR via AFP, March 2025] TheFork describes automatic SMS/email reconfirmation as cutting no-shows by 30% — [La Gazette France / AFP](https://www.lagazettefrance.fr/article/restaurants-les-plateformes-tentent-de-contrer-le-fleau-des-reservations-non-honorees-par-les-clients)

**Reserve with Google**
- [IND] Google's reservation integration runs through partners in the Actions Center; partners must answer availability requests in under one second from the restaurant's live system — [Google Actions Center](https://developers.google.com/actions-center/verticals/reservations/e2e/overview?hl=fr)
- [VENDOR help centre, via search extract — direct fetch returned 403] With Zenchef's Reserve with Google integration, Google (not Zenchef) sends the confirmation, only 9 time slots are visible on the same page, and Google cannot show a reservation's end time — [Zenchef Help](https://help.zenchef.com/hc/en-gb/articles/16644935066397)

**Legal points that shape the booking flow**
- [IND, page verified 19 June 2026] No 14-day withdrawal right applies to "restauration ou loisirs fournis à une date déterminée", so a prepaid booking or deposit can be non-refundable if the terms say so; the absence of the right must itself be stated — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- [IND] If a card is saved to charge a no-show fee later, the card must be authenticated when saved (Setup Intent, usage off-session) and the customer must agree to a mandate covering permission, frequency and how the amount is determined; later off-session charges are then treated as merchant-initiated transactions, though exemptions are not guaranteed — [Stripe Docs](https://docs.stripe.com/strong-customer-authentication)
- [IND] A restaurant cannot refuse entry because of the presence of children (Code pénal art. 225-1, as cited by the DGCCRF restaurant fiche; search extract, direct fetch returned 403) — [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/restaurants-droits-et-obligations-des-professionnels)

**Real examples — sessions, time at table, prices, children**
- Les Grands Buffets (Narbonne), the best-known French buffet: arrivals for lunch 12:00–13:45 (doors close 16:30), dinner 19:15–21:15 (doors close midnight); a meal "lasts about 3 hours"; dessert/cheese buffets have announced closing times; single price €65.90 per person; "The menu does not include drinks, which will be charged on the day of the meal based on consumption"; "The advertised prices are net, service included"; free car park in front — [Les Grands Buffets](https://www.lesgrandsbuffets.com/en/practical-info/prices-opening-hours)
- Les Grands Buffets counts children of any age as adults from 1 Oct 2025 (no child rate), a change that drew press criticism — [Le Tribunal du Net](https://www.letribunaldunet.fr/actualites/chaise-bebe-grands-buffets-narbonne-2025.html)
- Les Grands Buffets' online system offers tables from 1 to 19 people; groups of 21 or more fall under separate conditions — [Les Grands Buffets](https://www.lesgrandsbuffets.com/en/?p=8222)
- Les Grands Buffets had 200,000 covers booked online for 2026 within weeks, and about 400,000 visitors a year — [L'Hôtellerie Restauration, 1 June 2026](https://www.lhotellerie-restauration.fr/actualite/buffets-a-volonte-un-festin-qui-fait-recette)
- Indian buffet price display by service (listings, may be out of date): Lyon (Vieux-Lyon) — €14.90 weekday lunch (€9 children), €17 weekend lunch, €20.90 evening — [Le Bonbon Lyon](https://www.lebonbon.fr/lyon/indiens/restaurant-indien-lyon-buffet-a-volonte-10-euros/); Toulouse, La Table Indienne — €11.90 lunch (€8 children), €14.90 evening (€9 children) — [Le Bonbon Toulouse](https://www.lebonbon.fr/toulouse/les-tops-food-et-drink/la-table-indienne-le-buffet-indien-a-volonte-en-plein-centre-de-toulouse/)
- Asian buffet child pricing by height rather than age: Délices Wok — adult €14.90; child 0.9–1.2 m €6.90; child 1.2–1.5 m €8.90 — [MenuFans listing](https://menufans.com/en-US/place/d%C3%A9lices-wok-019b60452539714f8c58a1c31853ec01)
- Kashmir Village itself (third-party listings, undated — verify with the client): 252 route des Trois Lucs, 13011 Marseille; buffet price range €15.90–€23.90; lunch from 12:00 (to 14:30 Mon–Thu, 15:00 Fri–Sat), dinner 19:00–23:00; booking advised at weekends — [Rankeat](https://rankeat.fr/restaurants/kashmir-village-marseille); [Le Bonbon Marseille](https://en.lebonbon.fr/marseille/tops-food-and-drink/3-best-indian-restaurants-in-marseille-to-feast-on-naans-chicken)

**Real examples — wording of "à volonté" rules**
- Saveurs d'Asie, Brie-Comte-Robert (website wording quoted by the press, 22 Aug 2022): "Le gaspillage n'a pas sa place. En cas d'abus, un supplément de 5 euros par portion non consommée vous sera donc facturé." — [Demotivateur](https://www.demotivateur.fr/article/pour-lutter-contre-le-gaspillage-alimentaire-ces-restaurants-vous-font-payer-une-amende-si-vous-ne-finissez-pas-votre-assiette-30619)
- Trois Sakuras, Lyon: the manager frames the fee as "un geste pour l'environnement", adding that avoiding waste matters culturally and that fresh ingredients are costly — [Demotivateur](https://www.demotivateur.fr/article/pour-lutter-contre-le-gaspillage-alimentaire-ces-restaurants-vous-font-payer-une-amende-si-vous-ne-finissez-pas-votre-assiette-30619)
- Hosaku, Namur (Belgium): surcharge up to €5 depending on quantity left; the owner's framing: "nous n'allons pas embêter les clients pour un ou deux morceaux dans l'assiette. Le but est d'éviter les abus." — [Paris Match Belgique](https://www.parismatch.be/lifestyle/food/2023/10/11/si-vous-ne-finissez-pas-votre-assiette-vous-devrez-payer-un-supplement-dans-ce-restaurant-HWV3ODEKR5BRRAS7LMNQVOPWBU/)
- Two buffets under one owner in Quimper charge €5 for an unfinished plate — [DH.net](https://www.dhnet.be/conso/consommation/2023/10/05/gaspillage-recyclage-energie-pain-tous-ces-frais-supplementaires-qui-rallongent-la-note-dans-les-bars-et-restaurants-TCMQM2CERVG3FPA7MIMYWVHXNQ/)
- Legal basis for "no doggy bag": restaurants must let customers take away unconsumed food on request since 1 July 2021, but the DGCCRF states "vous ne pouvez pas demander un doggy-bag s'il s'agit d'une offre à volonté ou de boissons consignées"; where a container is supplied it may be charged if the price is announced (DGCCRF wording via search extract; direct fetch returned 403) — [DGCCRF](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/restaurants-droits-et-obligations-des-professionnels); [TPE Actu](https://tpeactu.fr/2024/09/30/restaurant-doggy-bag-refus/)
- Trade press notes the weakness of surcharges as an anti-waste argument: the food left on the plate "ends up in the same place" — [L'Hôtellerie Restauration](https://www.lhotellerie-restauration.fr/actualite/buffets-a-volonte-un-festin-qui-fait-recette)

### Inferences
Recommended booking flow (design conclusions, not sourced facts):
- **Step order:** party size → date → service/time → contact details → confirmation, on one screen that expands progressively, with nothing but name, mobile number and (optional) email as typed fields. This stays well under Baymard's 7–8 field benchmark. Split party size into adults / children (with the child age or height bands the restaurant actually uses) because for a buffet that determines price and seating.
- **Sessions instead of a clock:** for a buffet with seatings, present services as labelled chips ("Midi · 12h00", "Midi · 13h30", "Soir · 19h00", "Soir · 21h00") with the price for that service and day shown on the chip, and state the table duration in plain words ("Table réservée pour 1h30"). Les Grands Buffets shows the pattern of announcing arrival windows, meal length and closing times up front. Showing the price inside the slot avoids the "extra cost at checkout" abandonment trigger.
- **Real availability with alternatives:** when a slot is full, show the nearest available services the same day and the same service on adjacent days rather than a dead end; offer "Me prévenir si une table se libère" (waitlist) and the phone number.
- **Large groups (8+ or whatever the dining room dictates):** do not block; switch to a short request form (date, numbers, occasion) with a promised response time and tap-to-call/WhatsApp. This is the natural place for a deposit or card imprint, mirroring the "from five guests" practice quoted by the GHR official.
- **Special requests as chips, not a blank textarea:** chaise haute, poussette, anniversaire (gâteau/bougie), fauteuil roulant / accès PMR, allergie (then free text). These are operationally useful and reassure families — the core buffet audience.
- **No account, ever, for booking.** Identify returning guests by phone number or a magic link if needed (also satisfies WCAG 3.3.8).
- **Confirmation:** on-screen summary + SMS (and email if given) containing date, service, party, address with map link, parking note, add-to-calendar (.ics / Google), and visible "Modifier" and "Annuler" links that work without logging in. Send a reminder the day before or the morning of, with the same links.
- **Persistent CTA:** a sticky bottom bar on mobile with "Réserver" and "Commander", plus a call icon; ensure it never hides the focused field (WCAG 2.4.11) and that targets exceed 24 px (aim for 44–48 px).
- **Reserve with Google:** worth enabling for discovery, but because Google's flow shows limited slots, sends its own confirmation and cannot show an end time, the buffet rules (duration, price per service) will not be conveyed there — repeat them in the SMS confirmation.
- **Rules wording — principle:** lead with the benefit, state the rule once, give the reason, and reserve the money sentence for abuse. The real examples show two tones: punitive ("supplément… vous sera donc facturé") and reassuring ("nous n'allons pas embêter les clients pour un ou deux morceaux… éviter les abus"). Draft copy to test (original, not quoted from any restaurant):
  - "Servez-vous autant de fois que vous le souhaitez — on préfère vous voir revenir au buffet que jeter une assiette."
  - "Le buffet se déguste sur place : par mesure d'hygiène, les plats du buffet ne peuvent pas être emportés. Envie d'en profiter à la maison ? Nos plats à emporter sont préparés à la commande."
  - "Petites faims, petites assiettes : merci de prendre ce que vous mangerez. En cas de gaspillage manifeste, un supplément de X € peut être appliqué."
  - "Votre table vous est réservée pendant 1h30, pour que chacun puisse être accueilli à l'heure."
- Any surcharge must be displayed before the customer commits (see price-display rules in section 5), so it belongs on the price panel and in the booking confirmation, not only on a sign in the dining room.

### Gaps
- No published usability research (Baymard, NN/g or other) was found on restaurant *reservation* widgets specifically — step order, guest checkout rates, or the conversion effect of showing alternative slots. The recommended pattern above is inferred.
- No source quantifies the effect of a sticky "Réserver" CTA, click-to-call or WhatsApp entry points on restaurant bookings.
- No French à volonté restaurant website was found that publishes an explicit two-seating schedule (e.g. 12:00 / 13:30) with a time limit; the session model is evidenced only by Les Grands Buffets' arrival windows. Whether Kashmir Village runs fixed seatings is unknown.
- No French legal text was found that specifically regulates anti-waste surcharges in à volonté formulas; legality rests on general price-information rules. A lawyer or the DDPP should confirm the wording.
- Les Grands Buffets' FAQ and current prepayment terms could not be opened (404 / PDFs not retrieved), so its cancellation and prepayment wording is not quoted.

---

## 3. Booking technology available in France in 2026

### Takeaway
Zenchef is the only major France-focused system with public pricing (€129–249/month excl. tax, €0 per cover) and it gates API access to its top plan; TheFork Manager combines a subscription with a per-cover commission on network bookings and does not publish prices; SevenRooms and OpenTable are quote-only; Resy/Tock are not a practical option in France. A fully bespoke UI is realistically achievable either with Zenchef Grow (API) or a custom build, where the running cost is mainly SMS at about €0.045–0.06 per message.

### Cited Findings

**Comparison table** (prices excl. VAT unless stated; "n/s" = not stated in any source retrieved)

| Tool | Pricing model and published figures | Widget / bespoke UI | Prepayment / card imprint | Google | Data / notes |
|---|---|---|---|---|---|
| **Zenchef** | Flat subscription, €0 commission per cover. Reserve €129/mo, Manage €169/mo, Grow €249/mo per venue (third-party reading of the official grid, 2026). Official page shows plans but not prices to the fetcher; promo "3 months free" for sign-ups by 30 Nov 2026 | Website widget on all plans, loaded via Zenchef SDK into an iframe from bookings.zenchef.com with open/close/toggle JS methods. **API access only on Grow**; API docs are not public and are requested by email; supported endpoints include reservations and availabilities; Zenchef monitors calls and may shut down an integration | Prepayments and deposits on all plans with card fees of 6% (Reserve), 4% (Manage), 2% (Grow). "Credit card hold" is listed as an **add-on** on all three plans on the official page (a third-party comparison says imprint is included — conflict). Requires a Zenchef Payment account | Reserve with Google included on all plans; Reserve with Meta is an add-on on Reserve, included on Manage/Grow | Dedicated CRM on all plans; waitlist from Manage; SMS €0.05–0.12 each depending on plan/country; a "minimum un an" commitment is mentioned — confirm in writing |
| **TheFork Manager** | Subscription **plus** commission on covers brought by the TheFork network; prices not public. Sources conflict: "€2 per cover, €59–89/month" (SumUp guide, undated); "~€139 excl. tax/month + €2–4 per cover" (competitor Eat App, 2026); "quote only; set-up fee €400; plans Visibility / Performance / Enterprise" (Hack'celeration, 2026); plan names "Essentiel / Pro / Premium" (affiliate blog, updated 19 Nov 2026) | Booking widget for the restaurant's own site; bookings from own site, Instagram and Facebook reported as commission-free; n/s on API | Deposit, card imprint and SMS reconfirmation only in the upper plans (Performance, Enterprise) per one comparison | Connected to Google reservations | Marketplace exposure in exchange for discounts (10–50%) and commission; diner accounts closed after 4 no-shows |
| **SevenRooms** | Quote only; vendor states no per-cover fees | n/s for France | n/s | n/s | Rich guest CRM; no France pricing found |
| **OpenTable** | Quote only in France (plans Core, Pro); US list price from $149/month; fees on covers from the OpenTable network, own-site bookings free per one comparison; annual contract with tacit renewal | n/s | n/s | n/s | Small consumer network in France (not quantified in sources) |
| **Resy / Tock** | No France pricing found; both owned by American Express; Tock app reported closing in 2026 with venues moving to Resy | n/s | Tock is built around prepaid experiences | n/s | Not a practical French-market option on the evidence found |
| **Guestonline** | Conflicting: "from €17/month"; "€77–137/month, €0 commission" (SumUp, undated). Ownership reported inconsistently: "acquired by CoverManager in 2023, pricing page now points to Zenchef sign-up" vs "Guestonline by Zenchef" | n/s | Prepayment and card imprint listed as features | Google partnership announced 2019 | Treat as being absorbed into a larger vendor; verify before choosing |
| **Tablebooker** | ~$65/month per one comparison; reported acquired by Zenchef (2024) and no longer actively developed | n/s | n/s | n/s | Ask for migration plan |
| **Formitable** | Merged into Zenchef; aggregator list prices $82–273/month | "Offers an API" per a directory | n/s | Reserve with Google integration | Customers being migrated to Zenchef |
| **resOS** (lightweight) | Free up to 25 bookings/month; €45 / €85 / €125 per month; €0 commission; no commitment | n/s | Online payments option €11.99/month | Google option €7.99/month | API option €11.99/month |
| **Custom build** | No licence fee; running costs = SMS/WhatsApp + hosting + payment fees | Total control of UI | Via a PSP (e.g. Stripe Setup Intents for imprint) | No "Reserve with Google" button without becoming or using a Google partner; a booking link can still be added to the profile | Restaurant owns all data |

Sources for the table:
- Zenchef plans, features, add-ons, fee percentages, promo — [Zenchef plans page](https://www.zenchef.com/plans)
- Zenchef prices €129/169/249, commitment note, TheFork set-up fee and plan names, OpenTable, Resy/Tock, Guestonline/Tablebooker ownership, resOS, methodology and affiliate disclosure ("prix lus en 2026", editorial ranking with affiliate links) — [Hack'celeration](https://hackceleration.com/fr/labs/meilleur/logiciel-reservation-restaurant)
- Zenchef API access process and monitoring — [Zenchef Help: API](https://help.zenchef.com/hc/en-gb/articles/27690768125597-Zenchef-API)
- Zenchef SDK/iframe mechanics — [WordPress plugin readme (third party)](https://wordpress.org/plugins/zenchef-widget-integration/)
- Zenchef card hold needs a Zenchef Payment account — [Zenchef Help: Credit Card Hold](https://help.zenchef.com/hc/en-gb/articles/360001931597)
- TheFork €2 per cover and €59–89/month; Guestonline €77–137/month — [SumUp guide (undated)](https://www.sumup.com/fr-fr/business-guide/site-reservation-restaurant/)
- TheFork ~€139 + €2–4 per cover (competitor estimate) — [Eat App](https://restaurant.eatapp.co/fr/blog/best-restaurant-reservation-software-apps-in-france-2026)
- TheFork plan names, prices not public, Google Reserve bookings reach the dashboard; author has an affiliate/referral interest — [Parrain du Web](https://parrainduweb.fr/blog/thefork-manager)
- TheFork commission is a percentage of average ticket on network-sourced clients; own-site/Instagram/Facebook bookings included — [La Fabrique du Net](https://www.lafabriquedunet.fr/logiciels/gestion/logiciel-gestion-restaurant/logiciel-reservation-restaurant)
- OpenTable US pricing — [Capterra](https://www.capterra.com/p/17313/OpenTable-for-Restaurants/pricing/)
- SevenRooms "no cover fees" claim — [SevenRooms](https://sevenrooms.com/opentable-comparison/)
- Guestonline "from €17/month" — [Logiciels.pro](https://www.logiciels.pro/guestonline/); "Guestonline by Zenchef" — [Eat App](https://restaurant.eatapp.co/blog/guestonline-alternative)
- Tablebooker price and status, Formitable/Tablebooker acquired by Zenchef — [RestoManager](https://restomanager.net/en/compare/tablebooker); [resOS](https://resos.com/alternatives-zenchef/)
- Formitable prices — [Capterra](https://www.capterra.ie/software/219139/formitable)

**Costs relevant to a custom build**
- SMS to France: Brevo about €0.045 per SMS (4.5 prepaid credits, read 7 Nov 2026) — [Kanal](https://getkanal.com/fr/blog/brevo-sms); OVHcloud about €0.054–0.06 excl. tax depending on pack size — [OVHcloud](https://www.ovhcloud.com/fr/sms/prices/); Twilio $0.0798 per outbound segment plus possible carrier fees — [Twilio](https://www.twilio.com/fr-fr/pricing/messaging)
- WhatsApp Business Platform, France, 2026 (third-party reading of Meta's grid; per-message pricing since July 2025): utility template €0.0248, marketing €0.0712; service-category replies free for the first 1,000 per month; providers may add their own fee — [EngageLab](https://www.engagelab.com/fr_FR/blog/whatsapp-api-pricing)
- Google's booking button is free of Google commission but runs through a partner tool that may charge — [Hack'celeration](https://hackceleration.com/fr/labs/meilleur/logiciel-reservation-restaurant)

**Market context**
- TheFork: about 55,000 partner restaurants in 11–12 countries; Zenchef: about 25,000 restaurants in France and northern Europe (AFP, March 2025) — [La Gazette France / AFP](https://www.lagazettefrance.fr/article/restaurants-les-plateformes-tentent-de-contrer-le-fleau-des-reservations-non-honorees-par-les-clients)
- A restaurateur and GHR official reported a sharp rise in platform prices in 2025 — [La Gazette France / AFP](https://www.lagazettefrance.fr/article/restaurants-les-plateformes-tentent-de-contrer-le-fleau-des-reservations-non-honorees-par-les-clients)

### Inferences
- **Keeping a bespoke UI:** three realistic routes. (1) Zenchef Grow at about €249/month (≈ €2,988/year) to drive availability and reservations through the API from a custom front end — subject to Zenchef approving and monitoring the integration. (2) Zenchef Reserve/Manage with the iframe widget opened from the site's own "Réserver" button: cheaper, but the booking screens are Zenchef's and how far they can be themed is undocumented publicly. (3) Custom build with own database + SMS: full control and data ownership; at, say, 1,500 bookings a month with confirmation + reminder, SMS cost would be roughly €135–180/month at €0.045–0.06 — the larger cost is building and maintaining availability logic, anti-spam, and the staff-side tablet view.
- For a session-based buffet, availability logic is simpler than for à la carte (capacity per seating rather than table-turn optimisation), which lowers the risk of a custom build compared with a typical restaurant.
- A custom build loses the one-tap "Réserver une table" button on Google unless a Google partner sits behind it; the mitigation is a booking link on the Business Profile pointing to the site's own flow.
- TheFork is a marketplace decision more than a software decision: for a value-priced buffet, discounts of 10–50% plus a per-cover fee are heavy relative to a ~€16–24 ticket. If used, treat it as a separate acquisition channel, not as the site's booking engine.
- WhatsApp utility messages (~€0.025) cost about half an SMS in France and allow buttons ("Confirmer / Annuler"); a sensible pattern is WhatsApp where the guest opts in, SMS as fallback.

### Gaps
- TheFork Manager's actual 2026 French tariff (subscription tiers and per-cover commission by service) is not published; the figures above conflict and come from third parties, some with a commercial interest.
- No public French pricing for SevenRooms, OpenTable, CoverManager; no evidence that Resy or Tock actively serve France.
- How far Zenchef's widget can be restyled (colours, fonts, steps) is not documented publicly; ask Zenchef for the widget configuration options and the API documentation before committing.
- Contractual data-ownership and export terms were not found for any vendor; ask each for export format and history.
- Koalendar/Calendly-type lightweight scheduling tools were not researched; no source found assessing them for restaurant use.
- Guestonline's current owner and status are reported inconsistently between sources.

---

## 4. Online ordering best practice (direct vs marketplaces, tools in France, menu UX for ordering, buffet takeaway models)

### Takeaway
Marketplace commissions in France sit around 30% for platform delivery and about 15% for pickup or self-delivery on Uber Eats' own published grid, while direct-ordering tools cost a flat €49–79/month or a 1.4–2.5% transaction fee; Baymard's 2026 benchmark shows even the big food apps perform "poor to mediocre", chiefly on dietary needs, customisation, reordering and scheduling. Buffets typically sell takeaway as a fixed-price fill-your-own box or as à la carte dishes, since buffet leftovers cannot legally be claimed as a doggy bag.

### Cited Findings

**Marketplace commissions in France**
- [Platform's own page, France, read 28 Nov 2026 — the page carried an inconsistent footnote and one conflicting pickup figure, so reconfirm] Uber Eats merchant plans: delivery by Uber couriers 30% (33% on Uber One member orders); "Livraison personnalisée" (own couriers) 15% (18% Uber One); pickup-only 15% (18% Uber One); weekly device fee €1.99–5.49; Uber Direct white-label delivery for the restaurant's own channels "à partir de 5,90 € HT par livraison" — [Uber Eats Merchants France](https://merchants.ubereats.com/fr/fr/pricing/)
- [VENDOR blog selling delivery-management software, May 2026; no external sources cited] Deliveroo: displayed range 14–30% (Lite 14%, Plus 22–25%, Marketplace+ 30–33%), with a standard restaurant effectively paying closer to 30–34% once extra fees are counted; Just Eat: 10–14% when the restaurant delivers, about 28–30% when Just Eat delivers; Uber Eats 15–30% by plan — [Fooderise comparison](https://www.fooderise.com/en/blog/uber-eats-vs-deliveroo-vs-just-eat-comparatif-restaurateurs); [Fooderise Deliveroo](https://www.fooderise.com/en/blog/commission-deliveroo-restaurant-france-pourcentage-2026)
- [2ND — search extract; year of completion and originating pages not verified] Deliveroo has been acquired by DoorDash (completion reported for 2 October) and reports about 33,000 partner restaurants in France — [RetailDetail](https://www.retaildetail.eu/company/deliveroo/); [LSA](https://www.lsa-conso.fr/deliveroo/)

**Direct ordering tools in France** (prices as read by the cited source in 2026; excl./incl. VAT often unspecified)

| Tool | Published price | Commission / payment fee | Notes |
|---|---|---|---|
| LivePepper | "From €59/month"; set-up fee from €599 (Standard, Expert) or €399 (Premium); 15% off annual; 30-day free trial | No commission; payment via PayPal, or Stripe/Ingenico/PayGreen with partner fees | Standard = click & collect; Expert adds delivery, Google Maps zones, loyalty, upselling, rush-hour management, data export; Premium adds a mobile app; own domain and customisable theme; custom design and Apple Pay/Google Pay are part of set-up |
| Eatself | €79/month (or €63/month billed yearly); no set-up fee; 30-day trial | No commission; payment fees not shown | Menu, click & collect, delivery, booking, table ordering, loyalty |
| Square Online | Free tier for pickup/delivery ordering; options from €10/month | 1.4% + €0.25 per European card payment; 2.9% + €0.25 outside EEA | Only tool in that ranking that starts at €0 |
| SumUp Order & Pay | Included in Caisse Plus at €49/month | 2.50% per transaction | QR at table, order link, pickup slots, upsell suggestions |
| Click Eat | €59/month | n/s | White-label click & collect and delivery with on-demand couriers |
| Lightspeed | Pro €249/month incl. till, click & collect, Order Anywhere | No commission on direct orders (Pro) | Makes sense only with the POS |
| Zelty, Obypay, Sunday, Innovorder, Zenchef ordering | No official public price for online ordering | n/s | Excluded from the 2026 ranking for that reason; quote needed |
| Flipdish, Deliverect | No price found | n/s | Deliverect is an order aggregator into the POS rather than a storefront; Otter Lite (comparable aggregator) starts at €34/month per venue |
| Stripe-based custom build | No licence | Card fees per Stripe's tariff (not retrieved) | Apple Pay / Google Pay and SCA handled through Payment Intents / Checkout |

Sources: [LivePepper price page](https://livepepper.com/price); [Hack'celeration online ordering comparison](https://hackceleration.com/fr/labs/meilleur/commande-en-ligne-restaurant); [La Fabrique du Net — Click Eat](https://www.lafabriquedunet.fr/logiciel/click-eat); [La Fabrique du Net — aggregators](https://www.lafabriquedunet.fr/logiciels/gestion/logiciel-gestion-restaurant/agregateur-commandes-restaurant); [Stripe SCA docs](https://docs.stripe.com/strong-customer-authentication)

**Menu and checkout UX for ordering**
- [IND, 13 Aug 2026] Baymard benchmarked Just Eat, KFC, Uber Eats, Domino's, DoorDash, McDonald's, Deliveroo and Burger King against 390+ UX parameters: overall performance ranged from "poor" to "mediocre", with none reaching "decent". Main failures: past orders not reachable from the homepage; no supported path for dietary needs at any decision point; category-specific filters missing; customisation options not described on the item page; missing breadcrumbs/back-paths in the ordering flow; fulfilment timing and tipping presented without enough detail to commit — [Baymard](https://baymard.com/blog/food-delivery-and-takeout-ux-benchmark-2026)
- [IND] Baymard's food delivery research: 600+ usability issues and 320+ guidelines; users who edit orders in the cart need to change preferences quickly or abandonment rises; pickup/delivery scheduling as one long list or a "double scroll" performs poorly, a layered date-then-time selector works — [Baymard](https://baymard.com/research/online-food-delivery)
- [IND, general checkout] Unexpected extra costs are the leading UX cause of abandonment (~40%); an ideal checkout needs only 7–8 form fields — [Baymard](https://baymard.com/lists/cart-abandonment-rate); [Baymard](https://baymard.com/research/checkout-usability)
- [VENDOR survey, US, 2024] 84% look at menu photos before ordering online; 87% say they are more likely to reorder from a restaurant with great online ordering — [Owner.com](https://www.owner.com/blog/restaurant-website-design)
- [IND] French e-commerce law requires: a summary with total price, the ability to correct the order, then final confirmation; the final button must read "Commande avec obligation de paiement" or an equally unambiguous formula; an acknowledgement must be sent by electronic means without undue delay; no surcharge for a given payment method — [Service Public Entreprendre, verified 19 June 2026](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- [IND] Card payments by European customers require SCA via 3D Secure; banks may still request authentication on low-risk payments; payments authenticated with 3DS shift fraud liability to the issuer — [Stripe Docs](https://docs.stripe.com/strong-customer-authentication)

**How buffets handle takeaway — real examples**
- Fill-your-own fixed-price box: Délices Wok sells a "Barquette à Emporter" at €6, a self-service tray filled at the buffet from that day's dishes (adult buffet €14.90) — [MenuFans listing](https://menufans.com/en-US/place/d%C3%A9lices-wok-019b60452539714f8c58a1c31853ec01)
- End-of-service boxes: Grand Fusion (Hésingue) sells take-away boxes for €5 at the end of service — [L'Hôtellerie Restauration, 1 June 2026](https://www.lhotellerie-restauration.fr/actualite/buffets-a-volonte-un-festin-qui-fait-recette)
- Surplus basket: Bouddha Wok (Houilles) lists a "panier buffet soir" on Too Good To Go at €6.99 instead of €18.00 — [Too Good To Go](https://www.toogoodtogo.com/fr/find/houilles/bouddhawok-houillespanierbuffetsoir/meal/panierbuffetsoir-40469769386937952)
- Indian "buffet box" as a delivery product (UK): a "Buffet Box" priced at £24.95 — [Just Eat UK listing](https://www.just-eat.co.uk/restaurants-hot-buffett-box-hamilton/menu)
- Catering trays (US): Indian buffet packages sold individually packaged or buffet-style, with a warning that condensation affects samosas and naan in aluminium trays and that food is best eaten within 15–20 minutes of delivery — [CaterCow](https://www.catercow.com/dishes/indian-buffet)
- Buffet economics: drinks are the main profit lever (a soft drink bought at €0.90 sold at €4.20) and food margins are thin — [L'Hôtellerie Restauration](https://www.lhotellerie-restauration.fr/actualite/buffets-a-volonte-un-festin-qui-fait-recette)

**Market size (weak sources)**
- [2ND, commercial site, method not given] French meal-delivery market about €7 bn in 2025, growing ~7% a year — [Modèles de Business Plan](https://modelesdebusinessplan.com/blogs/infos/marche-livraisons-repas-chiffres)
- [2ND, undated study] For independents that deliver, delivery is 26% of revenue, takeaway 33%, on-site 41% — [Republik Retail](https://www.republik-retail.fr/experience-client/livraison/pratiques/restauration-les-10-chiffres-a-retenir-du-marche-de-la-livraison-en-france.html)

### Inferences
- **Channel strategy:** make the site the cheapest place to order (pickup first, since it costs nothing to fulfil), and use marketplaces for reach. At a 30% commission a €30 order costs €9; a flat €59–79/month tool pays for itself after roughly 7–9 such orders a month. If delivery from the site is wanted without own drivers, Uber Direct's per-delivery fee (from €5.90 excl. tax) is the published white-label benchmark.
- **Bespoke UI vs tool:** LivePepper and similar tools offer themes and own-domain hosting but not a fully custom front end; a Stripe-based custom build gives full control and the lowest variable cost, at the price of building menu management, order tickets/printing and pickup-slot throttling.
- **Ordering flow pattern:** fulfilment choice first (À emporter / Livraison) with the earliest available time shown; menu as a single scrolling page with sticky horizontal category tabs; item cards with photo, price, spice and diet icons; item sheet with required modifiers first (niveau d'épices: doux / moyen / relevé; choix du naan; riz), then optional extras; sticky cart bar showing item count and total; cart with inline quantity/modifier editing and one or two relevant upsells (naan, lassi, dessert) rather than a carousel; minimum order and any fees displayed from the first screen; pickup time as day chips then time chips; guest checkout with phone number; Apple Pay / Google Pay above the card form; final button worded "Commander et payer" or "Commande avec obligation de paiement"; SMS confirmation with pickup time and address. Each element addresses a failure Baymard documented or a legal requirement cited above.
- **Reorder:** because Baymard found past orders hard to reach even on the major apps, a "Recommander ma dernière commande" shortcut (recognised by phone number or device) is a cheap differentiator.
- **Buffet takeaway product design:** three models are evidenced — (a) fixed-price fill-your-own box collected in person, (b) à la carte dishes cooked to order for pickup/delivery, (c) trays/platters for groups. For online ordering, (b) and (c) are the ones that can be sold remotely; a "Box Kashmir" (fixed-price composed meal: one curry, rice, naan, starter) translates the box idea into something orderable online. Naan and fried items travel poorly, so packaging and "ready at" timing matter.
- Keep the dine-in buffet and takeaway visibly distinct on the site so that "no doggy bag on the buffet" reads as a pointer to the takeaway offer rather than a refusal.

### Gaps
- No official Deliveroo or Just Eat France rate card was found; their figures come from one vendor blog. No UMIH/GHR survey or Autorité de la concurrence finding on commissions was retrieved.
- No public price for Zelty, Obypay, Sunday, Flipdish or Deliverect online-ordering modules; quotes needed. Stripe's French card tariff was not retrieved in this session.
- No French example of a buffet selling takeaway **by weight** (€/kg) was found despite targeted searches; the evidenced French model is the fixed-price box.
- No independent data on the share of French consumers who prefer ordering direct vs via a marketplace, and no Food Service Vision / Circana / Gira figures on click & collect were retrieved.
- Baymard's guideline-level results (photos, cart, guest checkout, payment for food ordering) are behind a paywall; only the public overview is cited.
- No evidence was found quantifying the conversion effect of Apple Pay / Google Pay or of upsell placement in restaurant ordering.

---

## 5. Menu and information design for a buffet, and food-information law (allergens, meat origin, prices, alcohol, halal)

### Takeaway
French law requires named allergens in writing for every dish, country of origin for beef, pork, lamb/mutton and poultry (in force again since 19 February 2025, including takeaway and delivery), and prices shown net with service included; "halal" has no legal definition, so the only safe claims are ones that can be evidenced (named certifier, supplier certificates). How to present a rotating buffet online is not covered by published research, so the structure below is reasoned from these obligations and from the user-behaviour evidence.

### Cited Findings

**Allergens**
- [IND, updated 23 Oct 2025] The 14 allergens (Annex II of Regulation (EU) 1169/2011): cereals containing gluten; crustaceans; eggs; fish; peanuts; soy; milk; tree nuts; celery; mustard; sesame seeds; sulphur dioxide and sulphites (above 10 mg/kg or 10 mg/l); lupin; molluscs. For non-prepackaged food and dishes served in an establishment the professional "doit mettre à disposition des clients une information écrite mentionnant tous les allergènes", directly and freely accessible, written near the product or the place of consumption for self-service items. Legal basis: Code de la consommation R412-12 to R412-16 — [Justice.fr / Service Public](https://www.justice.fr/fiche/allergenes-doivent-mentionnes-produit-alimentaire)
- [IND, verified 18 Feb 2025] Allergen information "doit figurer sur le menu ou sur un cahier tenu à la disposition des clients" — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387)
- The implementing decree is n° 2015-447 of 17 April 2015, in force since 1 July 2015 — [decree text (FAOLEX copy)](https://faolex.fao.org/docs/pdf/fra147954.pdf). Accepted media include tables, mentions on dishes, QR codes or digital display, and oral information "ne remplace jamais le support écrit" (accountancy firm's guide, not an official source) — [Keobiz](https://www.keobiz.fr/fiches-pratiques/ouvrir-restaurant-hotel/cote-restaurant-les-affichages-obligatoires-allergenes/)
- Conflict on takeaway: the Justice.fr fiche states the on-site rule "does not apply to takeaway meals" — [Justice.fr](https://www.justice.fr/fiche/allergenes-doivent-mentionnes-produit-alimentaire); but the DGCCRF's delivery investigation treated a delivery platform that did not let restaurants indicate allergens as non-compliant, "alors que la réglementation l'exige" — [Boursorama, 21 Aug 2025, reporting the DGCCRF publication of 8 Aug 2025](https://www.boursorama.com/budget/conso/actualites/livraison-de-repas-a-domicile-20-des-restaurants-sont-en-infraction-alerte-la-dgccrf-45fe08cdd09f418d4e5bb1ad713d1896)
- [2ND — search extract; the exact parliamentary question among several returned was not verified] A written question to the government in the 2015–2016 period stated that 75% of artisans (restaurateurs, bakers, caterers) "ne respectent pas l'obligation réglementaire sur les allergènes" — [Assemblée nationale question](https://questions.assemblee-nationale.fr/dyn/14/questions/QANR5L14QE94883.pdf)

**Origin of meat**
- [IND] Décret n° 2025-141 of 13 February 2025 (amending décret n° 2002-1465): since 19 February 2025, with no end date, restaurants — including "les établissements proposant des repas à consommer sur place et à emporter (ou à livrer)" — must show the origin of beef, pork, mutton/lamb and poultry. Wording: "Origine : (pays)" when born, raised and slaughtered in one country; for beef otherwise "Né et élevé : (pays) et abattu : (pays)"; for pork, sheep and poultry otherwise "Elevé : (pays) et abattu : (pays)". Display must be "lisible et visible" by posting, on menus, or another medium. The previous decree's application had ended on 29 February 2024 — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/actualites/A18108)
- [IND, verified 18 Feb 2025] The obligation covers meat in dishes and minced meat and pre-cooked meat; for cooked or pre-prepared meat of unknown exact origin, "origine UE" or "origine hors UE" may be used (décret n° 2024-171 of 4 March 2024); the rules apply "dans tout type de restauration" including takeaway and delivery — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387)
- Penalties are stated differently on two official pages: €1,500 for an individual and €7,500 for a company — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387); versus "1 500 € maximum", €3,000 for repeat offences — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/actualites/A18108)

**Price display**
- [IND, verified 18 Feb 2025] Arrêté du 27 mars 1987: menus and the daily menu must be posted outside during service and at least from 11:30 for lunch and 18:00 for dinner; whether drinks are included must be stated; "Le prix des plats et de toutes les boissons doit figurer sur la carte"; if the price includes service it must say "prix service compris"; the bill shows prices with taxes and service included — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387)
- [2ND — search extract across several legal-information sites; originating page not confirmed] The announced price is a net price, taxes and service included (arrêté of 27 March 1987 as amended by the arrêté of 29 June 1990) — [CCI Paris Île-de-France](https://www.entreprises.cci-paris-idf.fr//web/reglementation/activites-reglementees/metiers-de-la-restauration-et-hotellerie/obligations-affichage-restaurant); [LegalPlace](https://www.legalplace.fr/guides/affichage-obligatoire-restaurant/)
- For online sales, the total price including tax and the essential characteristics must be given before the consumer is bound — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)

**Alcohol**
- [IND, verified 19 June 2026] Selling alcohol online requires a drinks licence and the associated training, and a banner recalling the ban on sales to minors — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- [Trade body guide, 29 Oct 2021] Online sale is treated as takeaway sale and requires a (petite) licence à emporter; the ban on sales to minors applies online and is implemented by a declaration of majority (e.g. date of birth); any online communication presenting alcoholic products counts as advertising under the loi Evin and must carry the health message "L'abus d'alcool est dangereux pour la santé, à consommer avec modération"; content must be limited to sale information, with no incitement or depiction of consumers — [UGVC guide](https://ugvc.fr/wp-content/uploads/2021/11/Guide-pratique-application-des-obligations-legales-en-matiere-de-vente-dalcool-en-ligne-29102021.pdf)
- A restaurant serving alcohol must hold the corresponding licence and display it — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387)

**Halal claims**
- [2ND — this line and the "three Grand Mosques" line below come from a search extract that combined the two sources linked; which statement sits on which page was not verified] There is no mandatory legislation on halal certification in France; around 40–50 private certifying bodies coexist with differing criteria — [Turkish Halal Accreditation Agency country note](https://english.hak.gov.tr/international-relations/country-based-regulations/europe/france); [LSA](https://www.lsa-conso.fr/le-casse-tete-de-la-certification-halal,120114)
- Government position (answer to a parliamentary question): the State does not define or control the halal standard, but "le fait de se prévaloir d'un certificat ou d'un label… sans en avoir l'autorisation constitue une pratique commerciale réputée trompeuse" — [Assemblée nationale QE 3803](https://www.assemblee-nationale.fr/dyn/14/questions/QANR5L14QE3803.pdf)
- Only private bodies certify, each to its own criteria; a challenge leads only to after-the-fact sanctions for tromperie or pratique commerciale trompeuse — [Réussir / Les Marchés](https://www.reussir.fr/lesmarches/reglementation-du-halal-les-limites-de-la-certification-privee)
- The three Grand Mosques (Paris, Lyon, Évry-Courcouronnes) are approved by the Ministry of Agriculture to authorise slaughtermen — an approval of the act of slaughter, not of the whole chain; ARGML is attached to the Grande Mosquée de Lyon; SFCVH to the Grande Mosquée de Paris; Achahada appears in lists of certifiers without detail — [Turkish Halal Accreditation Agency country note](https://english.hak.gov.tr/international-relations/country-based-regulations/europe/france)
- AVS: a 1901-law association (founded 1991 per its site); it issues no certification without its own agents present, and their "permanent and continuous on-site presence" attests to halal status; it controls butchers and restaurants **only in Île-de-France, Lyon and Saint-Étienne**; restaurants under contract serve only AVS-certified meat; an app lists approved butchers and restaurants; AVS notes that Europe has no law protecting the term "halal" — [AVS FAQ](https://avs.fr/en/faq/); [AVS](https://avs.fr/en/)
- [2ND — search extract; originating page not confirmed, treat as background only] AVS is commonly described as the strictest body, with salaried controllers and a refusal of pre-slaughter stunning; stunning is the main point of divergence between certifiers — [Wikipedia: AVS](https://en.wikipedia.org/wiki/AVS_(halal_certification))

**Other food-information points**
- "Fait maison" applies only to dishes made on site from raw products under defined conditions — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F22387)
- DGCCRF 2023 investigation of delivery restaurants (646 establishments, 79 départements): 21% in anomaly; findings included missing meat origin, unfounded "fait maison / artisanal / frais / local / bio" claims and deception about ingredients; outcome 114 compliance injunctions, 19 criminal and 3 administrative reports, 248 warnings — [Boursorama, 21 Aug 2025](https://www.boursorama.com/budget/conso/actualites/livraison-de-repas-a-domicile-20-des-restaurants-sont-en-infraction-alerte-la-dgccrf-45fe08cdd09f418d4e5bb1ad713d1896)
- Food-safety rule relevant to buffet display: chilled displays must be at 3°C and a dish in the 10–63°C danger zone must be withdrawn — [AlloDocteurs / France 5](https://www.allodocteurs.fr/buffet-a-volonte-nos-astuces-pour-en-profiter-sans-sintoxiquer-45746.html)

### Inferences
Presenting a buffet with no fixed menu (design conclusions):
- **Organise by station, not by course list:** e.g. Entrées & chaat · Tandoor & grillades · Currys · Riz & biryanis · Naans & pains · Végétarien · Desserts · (other stations the restaurant actually runs). Each station gets a real photo and a short list of dishes "toujours au buffet" plus "en rotation".
- **"Aujourd'hui au buffet":** only if the restaurant can keep it current (a 30-second daily update from a phone). A stale "today" list is worse than none; a fallback is "Cette semaine" or a permanent "Nos incontournables" block.
- **Signature dishes** carry the persuasion load: 6–10 dishes with photo, one-line description, spice level, and allergen/diet icons.
- **Dietary filters** (végétarien, vegan, sans gluten, sans lactose, sans fruits à coque, niveau d'épices) double as the legally required allergen record if every dish in the data model carries its named allergens. Build one dish database that feeds the buffet page, the takeaway menu and a printable allergen table — this also covers the takeaway/delivery ambiguity noted above by simply providing the information everywhere.
- **Meat origin** should be a field on each meat dish and a summary line on the menu page ("Poulet : origine France" etc.), since the decree explicitly covers takeaway and delivery.
- **Price block:** a small table by service and day (midi semaine / soir semaine / week-end & jours fériés) × (adulte / enfant with the age or height band / tout-petits), with "Prix nets, service compris" and "Boissons non comprises" stated. Any anti-waste surcharge belongs here too.
- **Alcohol:** if drinks are merely listed on the dine-in menu page, add the health message; if alcohol is to be sold in online orders, the licence position and an age declaration must be settled first — simplest is to exclude alcohol from online ordering.
- **Halal:** state exactly what is true and provable — e.g. which meats are halal, the certifying body named on the supplier's certificates, and whether alcohol is served on the premises. Do not display a certifier's logo without that body's authorisation. Note that AVS does not control restaurants in Marseille according to its own FAQ, so an "AVS-certified restaurant" claim is not available locally; "viandes certifiées par [organisme] (certificats fournisseurs disponibles sur demande)" is the defensible form.

### Gaps
- No published research or benchmark was found on how to present a rotating buffet online (stations, "today on the buffet", filters); the structure above is inferred.
- The exact position on allergen information for distance selling of non-prepackaged food (Regulation 1169/2011 art. 14 and 44) was not verified against the legal text in this session; two official-sourced statements conflict. Treat "display allergens for every dish online" as the safe default and confirm with the DDPP.
- The DGCCRF fiche "Restaurants : droits et obligations des professionnels" and the Légifrance texts (arrêté du 27 mars 1987, décret 2015-447, décret 2025-141) could not be opened directly (403); content is from service-public pages and search extracts.
- No official source was found describing how ARGML, SFCVH/Mosquée de Paris or Achahada certify *restaurants* (as opposed to slaughter or products), nor which certifiers operate in Marseille.
- The exact licence category needed for a restaurant to include alcohol in takeaway/delivery orders was not confirmed from an official text.
- Which restaurant-specific rules apply to an anti-waste surcharge as a "price" under the 1987 arrêté was not found.

---

## 6. French legal / compliance for the website

### Takeaway
A restaurant site that takes orders and payment needs mentions légales, B2C CGV, a named consumer mediator, an order flow with a summary and an unambiguous pay button, and CNIL-compliant cookie handling; the European Accessibility Act has applied to e-commerce since 28 June 2025 but, per the DGCCRF, imposes no accessibility obligation on service providers with fewer than 10 employees and under €2 million turnover or balance sheet — so the restaurant's headcount decides whether it is legally in scope.

### Cited Findings

**Mentions légales, CGV, order process** (page verified 19 June 2026)
- Mentions légales must be easily accessible (in the CGV or a dedicated page): company name, legal form, registered office, share capital (or name and address for a sole trader); RCS/Siren number; email and telephone; intra-EU VAT number; host's name, address and telephone; licensing authority for regulated activities. Penalty: up to 1 year's imprisonment and €75,000 (individuals) / €375,000 (companies) — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- B2C CGV are mandatory on the site and must cover essential characteristics and total price incl. tax, identity and contact details, delivery date or time, legal guarantees, the withdrawal right (or its absence) and the mediator; penalty €3,000 (individual) / €15,000 (company) — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- Order process: detailed summary with total price → possibility to modify → final confirmation; button "Commande avec obligation de paiement" or an unambiguous equivalent; acknowledgement by electronic means without undue delay; no extra fee tied to a payment method — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- Withdrawal-right exceptions include rapidly perishable goods (food) and "hébergement, transport de biens, location de voiture, restauration ou loisirs fournis à une date déterminée"; failing to inform about the withdrawal right (including its absence) is punishable by €15,000 / €75,000 — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)

**Consumer mediator** (page verified 16 Oct 2026)
- Every professional selling to consumers must offer a consumer mediator, whatever its size or sector; the mediator must be on the CECMC list; name, postal address and website must appear on the company website and in the CGV; mediation is free for the consumer and paid by the professional; penalty €3,000 (sole trader) / €15,000 (company) — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F33338)

**Cookies and analytics (CNIL)**
- Consent is required before any non-essential tracker is read or written (e.g. personalised advertising, social-sharing buttons); refusing must be as simple as accepting; withdrawal must be as easy as giving consent and possible at any time; accepting terms of use is not valid consent; the organisation must be able to prove consent — [CNIL](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/que-dit-la-loi)
- Exempt from consent: the tracker storing the user's cookie choice; authentication; shopping-cart content and billing; interface personalisation such as language when intrinsic to the service; load balancing; and certain audience-measurement trackers under conditions — [CNIL](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/que-dit-la-loi)
- Audience measurement is exempt only if strictly limited to measuring the site's audience for the publisher's exclusive account, producing anonymous statistics only, with no cross-referencing with other processing, no transfer of non-anonymous data to third parties, and no cross-site tracking; CNIL recommends informing users, cookie lifetime of about 13 months without automatic renewal, and retention of at most 25 months. Offers whose provider reuses the data for its own purposes fall outside the exemption; providers may self-assess but may not call a product "certifiée" or "validée par la CNIL" (page dated 4 July 2025) — [CNIL](https://www.cnil.fr/fr/solutions-pour-la-mesure-daudience)
- CNIL guidance has named Google Analytics among offers that do not fit the exemption, and Matomo as a tool that can be configured to fit (2020-era page; a Q&A of 29 April 2026 accompanies amended guidelines, and some CNIL pages are flagged as being updated) — [CNIL](https://www.cnil.fr/fr/mesurer-la-frequentation-de-vos-sites-web-et-de-vos-applications)
- Data-protection notice at collection: controller, purpose, legal basis, mandatory/optional fields, recipients, retention, rights, right to complain to the CNIL; newsletters need explicit opt-in; pre-ticked boxes are prohibited — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)

**Accessibility (European Accessibility Act / RGAA)**
- [IND, DGCCRF consumer fiche, July 2025] E-commerce ("le commerce électronique") is among the services covered since 28 June 2025. Exemptions: "les entreprises employant moins de 10 salariés avec un chiffre d'affaires annuel ou total de bilan inférieur à 2 millions d'euros font l'objet d'une approche spécifique. Ainsi, aucune obligation en matière d'accessibilité ne s'impose aux prestataires de services"; also fundamental alteration of the service, and disproportionate burden. Service contracts concluded before 28 June 2025 may run unchanged until their term and at the latest 28 June 2030. Sanction: 5th-class contravention (Code de la consommation R.451-4-I). References listed: EN 301 549 V3.2.1, RGAA v4.2.1, WCAG 2.1; texts: Directive (EU) 2019/882, décret 2023-931 and arrêté of 9 October 2023, Code de la consommation L.412-13 and D.412-49 to D.412-62. Consumers report problems via SignalConso — [DGCCRF fiche (handicap.gouv.fr PDF)](https://handicap.gouv.fr/sites/handicap/files/2025-07/Fiche-conso-DGCCRF.pdf)
- A sister government fiche describes the size thresholds as cumulative criteria and says microenterprises are "encouragées à respecter les exigences d'accessibilité si elles le souhaitent" — [handicap.gouv.fr fiche](https://handicap.gouv.fr/sites/handicap/files/2025-07/Fiche-conso-services-livres-numeriques-logiciels.pdf)
- Service providers in scope must design services to the requirements, publish information on how the service meets them (written and oral, accessible, kept available), maintain compliance procedures, and correct and report non-conformities (Code de la consommation D412-57) — [Légifrance](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000048180389)
- An exemption or non-conformity is declared through an online procedure — [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/actualites/A18669); a legal-watch site adds that an undeclared, undocumented exemption is not an exemption, and reports a June 2026 court ruling that an e-commerce site "ne peut pas être un peu accessible" — [donneespersonnelles.fr](https://donneespersonnelles.fr/accessibilite-numerique-entreprises)
- The older RGAA regime (article 47 of the 2005 law) applies to private companies only above €250 million turnover; article L.412-13 separately and expressly targets e-commerce services — [BCLP](https://www.bclplaw.com/print/v2/content/1576417/understanding-french-website-accessibility-laws-a-complex-regulatory-overview.pdf)

**Online payment / SCA**
- SCA (PSD2) has applied since 14 September 2019: card payments by EEA customers require 3D Secure; saving a card for later off-session charges requires authenticating the card at set-up and a customer mandate; exemptions are not guaranteed — [Stripe Docs](https://docs.stripe.com/strong-customer-authentication)

### Inferences
- **EAA applicability to this client:** a buffet restaurant with a dining-room and kitchen team may well employ 10 or more people. If it has fewer than 10 employees and under €2 M turnover/balance sheet, the DGCCRF's statement means no legal accessibility obligation applies to its online service; if it has 10 or more, the online ordering-and-payment flow is an e-commerce service in scope, and a prudent reading includes the online booking flow. Either way, designing to WCAG 2.2 AA is the sound choice: it costs little at design stage, removes legal uncertainty if the business grows, and overlaps heavily with mobile conversion (target size, contrast, error handling, no redundant entry).
- **Analytics without a consent banner is feasible:** use a consent-exempt audience tool configured per CNIL conditions (e.g. self-hosted Matomo or an equivalent the provider has self-assessed), no advertising pixels, no social embeds that set cookies, maps loaded on click. Then the only banner needed is none — which removes a conversion obstacle on mobile. Adding Meta/TikTok pixels or standard Google Analytics would bring back the full consent requirement.
- A third-party booking widget or ordering iframe may set its own cookies; the WordPress plugin for Zenchef exposes hooks to delay the SDK until consent, which signals that this needs checking for any embedded tool.
- **Footer checklist:** Mentions légales · CGV (commande en ligne) · Politique de confidentialité · Médiateur de la consommation (name, address, site) · Allergènes · Déclaration d'accessibilité (if in scope, or voluntarily).
- Booking terms should state that a deposit/prepayment for a table on a given date is not subject to the 14-day withdrawal right, and set out the cancellation window in plain language next to the pay button.

### Gaps
- The text of article L.412-13 and the statutory definition of "commerce électronique" could not be retrieved from Légifrance; whether a booking flow *without payment* counts as an e-commerce service is not confirmed by an official source here.
- The exact fine amount for the 5th-class contravention and any daily penalty mechanism were not retrieved.
- CNIL's recommended duration for remembering a visitor's cookie choice (commonly cited as 6 months) was not on the pages retrieved; CNIL's current list of self-assessed audience tools was not retrieved.
- RGPD retention periods appropriate for booking data (phone numbers, allergies as potentially sensitive data) were not researched.
- UMIH/GHR-recommended consumer mediators for restaurants and their fees were not researched.

---

## 7. Local discovery (Google Business Profile, structured data, local SEO, Apple, social, reviews)

### Takeaway
Google remains the main discovery surface but is losing share to Apple Maps and AI assistants; the highest-leverage, evidenced actions are the correct primary category, controlling the "order" and "reserve" links on the Business Profile so they point to the restaurant's own site, complete LocalBusiness/Restaurant structured data, and a steady flow of recent reviews with text.

### Cited Findings

**Google Business Profile**
- Third-party ordering providers that claim a relationship with the restaurant are "automatically listed on your profile"; the owner can add its own link under **Food ordering → Add a link**, mark it **Set as preferred** (for pickup and/or delivery), and hide providers per fulfilment type; changes usually appear within a few hours — [Google Business Profile Help](https://support.google.com/business/answer/10842217?hl=en)
- A preferred link is shown with a "Preferred by business" label in Search and Maps; providers have five business days to remove a link on request — [Search Engine Journal](https://www.searchenginejournal.com/google-restaurants-opt-out-ordering-providers/594794/)
- Menus can be edited in the profile, item photos added, and a menu can be generated from a photo or PDF (labelled experimental) — [Search Engine Roundtable](https://www.seroundtable.com/gbp-batch-price-editing-moving-restaurant-menu-items-38814.html)
- Google is adding in-Maps ordering via POS partners (Square, Toast; Uber Eats announced as coming) and co-developing an open standard for AI agents to discover a restaurant, order and pay — [PPC Land](https://ppc.land/google-maps-gains-food-ordering-through-square-and-toast/)
- [Single uncorroborated source] One blog reports that Google shut off the Business Profile Q&A feature in November 2025 — [Katalyst](https://www.katalystos.com/blog/google-business-profile-for-restaurants)
- A "Réserver une table" button on Google requires a booking partner integrated with Google; Zenchef includes Reserve with Google on all plans and TheFork Manager bookings from Google reach its dashboard — [Zenchef plans](https://www.zenchef.com/plans); [Parrain du Web](https://parrainduweb.fr/blog/thefork-manager)

**Structured data**
- Google's LocalBusiness documentation: use the most specific subtype (Restaurant); required `name` and `address`; recommended `geo` (≥5 decimal places), `openingHoursSpecification` (with `validFrom`/`validThrough` for seasonal changes), `menu` (URL), `servesCuisine`, `priceRange` (<100 characters), `telephone`, `url`. `review`/`aggregateRating` are "only recommended for sites that capture reviews about other local businesses" — i.e. not for a restaurant marking up its own reviews. Booking/ordering directly in results goes through the Maps Booking API, and the Restaurant carousel is limited to a small set of providers — [Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/local-business)
- schema.org `acceptsReservations` on FoodEstablishment accepts a Boolean or a URL at which reservations can be made — [Google developer reference](https://developers.google.cn/gmail/markup/reference/types/FoodEstablishment?hl=en)

**Ranking factors and reviews**
- [Expert survey, 47 local SEO practitioners, published Nov 2025 — opinion, not Google documentation] Primary GBP category ranked first of 187 factors, followed by proximity to the searcher and keywords in the business name; high Google rating, number of reviews with text, review recency and a sustained inflow of reviews are among the heavily weighted factors — [Whitespark Local Search Ranking Factors](https://whitespark.ca/local-search-ranking-factors/)
- [VENDOR survey, 2026 edition, US-centred] 97% of consumers read reviews for local businesses; the average consumer uses six review sites; Google's share as a review source fell from 83% (2025) to 71% (2026) while Apple Maps rose from 14% to 27%; 45% use ChatGPT or other generative AI tools for local recommendations; a sharp increase in consumers who only use businesses rated 4.5 stars or more; after reading a positive review the most common next step (54%) is visiting the business's website — [BrightLocal](https://www.brightlocal.com/research/local-consumer-review-survey/)
- [VENDOR] TheFork invites diners to review about three hours after the meal; only verified diners can review — [Journal du Net, 23 Sept 2025](https://www.journaldunet.com/big-data/1544547-damien-rodiere/)
- [VENDOR, Nov 2025] TheFork: 75% of users trust their personal circle for recommendations, 20% content creators; AI-assisted searches on its app rose from 3% to 30% within months — [TendanceHotellerie](https://www.tendancehotellerie.fr/articles-breves/communique-de-presse/25188-article/thefork-devoile-les-grandes-tendances-food-de-2026)

**Apple**
- Apple Business Connect lets a business add Action links at the top of its Maps place card; suggested restaurant action types are Menu, Reserve, Waitlist, Pickup and Delivery; actions need Apple's approval (up to three business days); custom action links must start with https:// and cannot contain UTM parameters — [Apple Support](https://support.apple.com/guide/apple-business-connect/abcba5e65376/web); [Apple custom action links sheet](https://businessconnect.apple.com/promote/assets/custom-action-links.pdf)

**Social to site**
- Zenchef offers "Reserve with Meta" (booking from Instagram/Facebook) as an add-on on its entry plan and included on higher plans; TheFork Manager counts bookings from Instagram and Facebook as commission-free own-channel bookings — [Zenchef plans](https://www.zenchef.com/plans); [La Fabrique du Net](https://www.lafabriquedunet.fr/logiciels/gestion/logiciel-gestion-restaurant/logiciel-reservation-restaurant)

**Local competitive context (listings; verify)**
- Kashmir Village is listed at 252 route des Trois Lucs, 13011 Marseille (La Valentine), as an all-you-can-eat buffet mixing Indian/Pakistani dishes with Lebanese/Syrian starters, Japanese items and Maghrebi dishes; reviewers single out naans and grills — [Sluurpy](https://www.sluurpy.fr/marseille/restaurant/1997481/kashmir-village); [Rankeat](https://rankeat.fr/restaurants/kashmir-village-marseille)

### Inferences
- **Category and naming:** the primary GBP category drives which searches the profile can rank for. The client must choose between an Indian-restaurant primary category and a buffet one, and use the other (plus Pakistani, halal) as secondary categories; test which primary wins more of "restaurant indien Marseille" vs "buffet à volonté Marseille". Do not stuff keywords into the business name (against Google's guidelines even though the survey rates it as effective).
- **One page per search intent on the site**, each with unique content and the address in text: buffet à volonté (prices, services, rules), restaurant indien/pakistanais (cuisine, signature dishes), halal (exact statement and evidence), groupes & anniversaires, à emporter/livraison (with delivery area naming 11e/12e arrondissements and neighbouring communes), accès & parking (La Valentine). Proximity cannot be changed, but these pages address "restaurant halal Marseille 11e"-type queries.
- **Own the action links:** set the site's ordering URL as "Preferred by business" and hide marketplace providers for pickup; add the booking link; mirror both in Apple Business Connect (Reserve, Pickup, Menu) without UTM parameters on Apple.
- **Structured data:** Restaurant JSON-LD with name, address, geo, opening hours per service, `servesCuisine` (Indian, Pakistani), `priceRange`, `menu` URL, telephone, and `acceptsReservations` set to the booking URL. Do not add self-serving `aggregateRating` markup. `ReserveAction`/`OrderAction` under `potentialAction` are valid schema.org but no Google documentation retrieved promises a rich result for them.
- **Reviews:** ask after the meal (TheFork's three-hour timing is a usable benchmark) via the confirmation SMS thread or a table QR, linking straight to the Google review form; reply to every review. On the site, show the live Google rating and count with a link out, plus a few recent quoted reviews — real, dated and attributable. Given Apple Maps' rising share, check the Apple listing too.
- **AI assistants:** with 45% of consumers reportedly using generative AI for local recommendations, clear text facts on the site (prices, hours, halal statement, parking, child policy) in HTML rather than images improve the odds of being quoted accurately.
- **Instagram/TikTok path:** link-in-bio should land on a light page with the same two actions (Réserver / Commander) and today's price, not the homepage hero.

### Gaps
- No data specific to Marseille search demand or competition for "restaurant indien Marseille", "buffet à volonté Marseille" or "restaurant halal Marseille 11e" was gathered (no keyword-volume or SERP analysis in this session).
- The reported removal of GBP Q&A (Nov 2025) rests on one blog; verify in the client's profile.
- No Google documentation was retrieved confirming any search feature triggered by `ReserveAction`/`OrderAction` markup, nor current guidance on Menu structured data.
- TripAdvisor practices (listing optimisation, review collection) and TikTok/Instagram-to-site conversion data were not researched; no reliable figures found.
- Whether Google's in-Maps ordering and "Order with Google" are available in France in 2026 is not confirmed.
- BrightLocal figures are from US consumers; no French equivalent was found.

---

## 8. Trust and persuasion for a buffet

### Takeaway
The trust issues specific to buffets — freshness and hygiene, price clarity, and (here) halal clarity — can be addressed with verifiable signals: the public Alim'confiance rating, real photos of the actual buffet and tandoor, a complete price panel, and precise halal wording; distrust is triggered by hygiene incidents, vague or unprovable claims ("fait maison", "frais", "halal"), and costs or rules discovered late. Most of this section is reasoned from adjacent evidence, because no consumer study of buffet trust factors was found.

### Cited Findings
- [IND] Alim'confiance publishes official hygiene inspection results at four levels — "Très satisfaisant", "Satisfaisant", "À améliorer", "À corriger de manière urgente" — for one year from the inspection date; restaurants are covered; displaying the level on the premises is not mandatory — [Service Public](https://www.service-public.gouv.fr/particuliers/vosdroits/F34201)
- Results are available on the Alim'confiance site/app (checks carried out since 1 March 2017) and as an open dataset; full inspection reports are not published — [data.gouv.fr dataset](https://www.data.gouv.fr/fr/datasets/5593aab9c751df35d8a453ba/); [Que Choisir](https://www.quechoisir.org/actualite-niveau-d-hygiene-des-etablissements-alimentaires-questions-reponses-sur-alim-confiance-n26024)
- [Trade press, 1 June 2026] Nearly 1,000 new all-you-can-eat buffets opened in France in two years (Bernard Boutboul, Gira); customers value choice and freedom ("Avoir le choix, pouvoir se faire plaisir, manger ce qu'on veut : c'est un luxe pour tous les clients", manager of Grand Fusion); one operator advertises 60–70% of dishes as homemade; a buffet in Feytiat (Atlantis) closed after serious hygiene failures following customer complaints — [L'Hôtellerie Restauration](https://www.lhotellerie-restauration.fr/actualite/buffets-a-volonte-un-festin-qui-fait-recette)
- A premium, anti-waste buffet format is being positioned as "cool et durable" by chef Eloi Spinnler in Paris — [Time Out Paris](https://www.timeout.fr/paris/restaurants/envie-le-banquet); [L'Hôtellerie Restauration](https://www.lhotellerie-restauration.fr/actualite/le-buffet-premium-et-anti-gaspillage-vu-par-eloy-spinnler)
- Consumer-health advice on buffets focuses on temperature control: chilled items at 3°C, dishes withdrawn if in the 10–63°C zone — [AlloDocteurs / France 5](https://www.allodocteurs.fr/buffet-a-volonte-nos-astuces-pour-en-profiter-sans-sintoxiquer-45746.html)
- The DGCCRF found 21% of 646 delivery restaurants in anomaly in 2023, including unjustified "fait maison", "artisanal", "frais", "local", "bio" claims and ingredient deception "plus ou moins délibérées" — [Boursorama, 21 Aug 2025](https://www.boursorama.com/budget/conso/actualites/livraison-de-repas-a-domicile-20-des-restaurants-sont-en-infraction-alerte-la-dgccrf-45fe08cdd09f418d4e5bb1ad713d1896)
- [VENDOR survey, US, 2024] 84% look at menu photos before ordering; 74% look for social proof on the restaurant's site — [Owner.com](https://www.owner.com/blog/restaurant-website-design)
- [VENDOR/2ND, US] 36% of surveyed diners said food photography had discouraged them from visiting a restaurant — [Gordon Food Service](https://www.gfs.com/en-us/ideas/the-importance-of-mobile-friendly-websites)
- Unexpected extra costs are the leading UX cause of checkout abandonment (~40%) — [Baymard](https://baymard.com/lists/cart-abandonment-rate)
- Family-hostile pricing draws negative press: Les Grands Buffets' decision to charge children of any age the adult rate from 1 Oct 2025 was covered critically — [Le Tribunal du Net](https://www.letribunaldunet.fr/actualites/chaise-bebe-grands-buffets-narbonne-2025.html)
- Parking is treated as headline practical information by the leading French buffet ("There is a large free parking lot in front") — [Les Grands Buffets](https://www.lesgrandsbuffets.com/en/practical-info/prices-opening-hours)
- Claiming a halal certificate or label without authorisation is a deceptive commercial practice; AVS advises consumers against products with no named certification body — [Assemblée nationale QE 3803](https://www.assemblee-nationale.fr/dyn/14/questions/QANR5L14QE3803.pdf); [AVS FAQ](https://avs.fr/en/faq/)

### Inferences
What reassures (to design for):
- **Freshness and replenishment:** show the tandoor and live cooking in real photos or short muted video; say how the buffet is run in concrete terms ("naans cuits à la demande au tandoor", "plats renouvelés en petites quantités tout au long du service") — only if operationally true.
- **Hygiene:** if the Alim'confiance result is "Très satisfaisant" or "Satisfaisant", cite it with the inspection date and a link to the official record. It is a free, third-party, verifiable signal that few independents use. It expires from the public database after a year, so the site must not display a stale result.
- **Price clarity:** the complete price panel (section 5) near the top, with what is and is not included (drinks, desserts), child bands, and any surcharge. For a buffet, the fixed price *is* the proposition; hiding it removes the main reason to choose the format.
- **Real photos of the actual buffet and room** over stock imagery; photos that look unlike the place are a documented deterrent.
- **Family and group friendliness:** child prices, high chairs, pushchair access, birthday handling, group size the room can take, and parking/transport at La Valentine.
- **Halal clarity:** one precise sentence plus evidence, and a plain statement on alcohol; vagueness here costs the trust of exactly the audience searching "halal".
- **Social proof:** live Google rating and recent, dated reviews.

What triggers distrust (to avoid):
- Stock or heavily retouched food photos; a "today on the buffet" list that is obviously out of date; "fait maison", "frais" or "halal certifié" claims without substance (also a legal risk given DGCCRF enforcement); rules or surcharges that appear only at the table; an out-of-date menu PDF; unanswered negative reviews about hygiene; unclear opening hours on public holidays.
- A breadth-of-cuisines message (Indian, Pakistani, Lebanese, Japanese, Maghrebi all at once) can read as "nothing is a speciality"; leading with the Indian/Pakistani core and tandoor, and presenting the rest as "also on the buffet", is likely to be more credible. This is a judgement, not a tested finding.

### Gaps
- No consumer research (survey or experiment) on what builds or destroys trust in all-you-can-eat buffets specifically was found, in France or elsewhere.
- Kashmir Village's own Alim'confiance result was not looked up; it should be checked before any hygiene message is designed.
- No evidence was found on the conversion effect of displaying an official hygiene rating on a restaurant website.
- The restaurant's actual halal sourcing, certifier and alcohol policy are unknown and must come from the client.

---

## 9. Performance and accessibility benchmarks to target, and their measured impact

### Takeaway
Target Google's "good" Core Web Vitals at the 75th percentile on mobile (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1) and WCAG 2.2 AA for the booking and ordering flows; measured evidence links speed to conversion (about +8–10% conversions per 0.1 s in a Google-commissioned study), while the conversion benefit of accessibility is supported by overlap with form-usability findings rather than by direct measurement.

### Cited Findings

**Core Web Vitals**
- Good thresholds: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, assessed at the 75th percentile of page loads, segmented by mobile and desktop; all three are field metrics (Chrome UX Report); Lighthouse cannot measure INP, so Total Blocking Time is the lab proxy (page last updated 31 Oct 2024) — [web.dev](https://web.dev/articles/vitals)
- [Google-commissioned, 55 and Deloitte, end 2019, 37 brands, >30 M sessions] Per 0.1 s mobile speed improvement: retail conversions +8.4%, retail spend +9.2%, travel conversions +10.1%; lead-gen form start → submission +21.6%; retail product page → add to basket +9.1% — [web.dev](https://web.dev/case-studies/milliseconds-make-millions)
- [Case study published by Google, single retailer] Rakuten 24: an A/B test of a Core Web Vitals-optimised landing page showed +53.37% revenue per visitor and +33.13% conversion rate; visitors with LCP ≤ 1 s converted most — [web.dev](https://web.dev/case-studies/rakuten)
- [Google Analytics data, March 2016] 53% of mobile visits abandoned beyond 3 s load — [Think with Google](https://thinkwithgoogle.com/intl/en-gb/marketing-strategies/app-and-mobile/mobile-page-speed-new-industry-benchmarks)

**WCAG 2.2 AA — criteria most relevant to booking/order flows**
- New in 2.2: 2.4.11 Focus Not Obscured (AA); 2.5.7 Dragging Movements (AA); 2.5.8 Target Size Minimum 24×24 CSS px (AA); 3.2.6 Consistent Help (A); 3.3.7 Redundant Entry (A); 3.3.8 Accessible Authentication (AA) — [W3C WAI](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- French references for conformity: EN 301 549 V3.2.1, RGAA v4.2.1 and WCAG 2.1 are the documents the DGCCRF lists for the accessibility directive; sites must be perceptible, operable (all functions keyboard-accessible, enough time), understandable (predictable, help correcting input errors) and robust — [DGCCRF fiche](https://handicap.gouv.fr/sites/handicap/files/2025-07/Fiche-conso-DGCCRF.pdf)

**Form benchmarks**
- Ideal checkout: 12–14 form elements, 7–8 form fields — [Baymard](https://baymard.com/research/checkout-usability)

### Inferences
- **Targets for this build:** mobile field LCP ≤ 2.5 s (aim ≤ 1.8 s on 4G), INP ≤ 200 ms, CLS ≤ 0.1 on the home, menu, booking and checkout pages; hero image served in a modern format and sized for mobile; no layout shift when the sticky CTA, cookie notice (if any) or booking widget loads.
- **Third-party embeds are the main risk:** an iframe booking widget, an ordering storefront, a maps embed and social embeds each add script weight and can break INP/CLS. Load the booking/ordering module on interaction (tap on "Réserver") or build natively; replace the live map with a static image linking to Maps.
- **WCAG 2.2 AA checklist for the two flows:** tap targets ≥ 24 px (design at 44–48 px); visible focus never hidden behind the sticky bar; date and time pickers operable by tap and keyboard with no drag or swipe-only controls; no CAPTCHA puzzle and no password to book; never ask twice for name/phone between booking and ordering; consistent placement of "Besoin d'aide ? Appelez-nous"; text contrast ≥ 4.5:1 including text over food photos; real `<label>`s, correct `autocomplete` and `inputmode` (tel, email) so phones offer autofill; errors described in text next to the field; session chips and allergen icons with text alternatives; time limits (slot holds) announced and extendable. Items other than the six new 2.2 criteria are standard WCAG 2.1 AA requirements, listed from general knowledge rather than from a page retrieved in this session.
- Autofill plus correct input types probably yields more conversion on mobile than any visual change, since the booking form reduces to two or three typed fields.
- The legal reference in France is still WCAG 2.1 / RGAA 4.2.1 / EN 301 549 V3.2.1; designing to WCAG 2.2 AA exceeds it and is forward-compatible.

### Gaps
- No study was found that measures the conversion impact of accessibility improvements for restaurant or small e-commerce sites; the benefit claimed is by overlap with usability findings.
- No Core Web Vitals benchmark specific to restaurant websites (e.g. pass rate in CrUX for the category, or for French restaurant sites) was found.
- The Deloitte/55 study did not include restaurants; applying its percentages to restaurant booking is an extrapolation. The Rakuten result is a single-company case study published by Google.
- A secondary source reported flat conversion between CLS 0.10 and 0.15, which suggests the CLS-conversion link is weaker than the LCP link; it was not verified and is not cited as a finding.
