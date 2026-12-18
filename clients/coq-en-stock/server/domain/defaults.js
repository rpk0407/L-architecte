// @ts-check
// What the shop starts with. Everything here is a setting the managers change from the Comptoir (Réglages): nothing in
// the rules reads a constant of its own. Values marked "à confirmer" were read on the current site or assumed.

/** Quarters of a chicken: the unit the spit's stock is counted in (a whole is 4, a half 2, a piece 1). */
export const WHOLE = 4;

export const ALLERGENS = ['gluten', 'crustacés', 'œufs', 'poisson', 'arachides', 'soja', 'lait', 'fruits à coque', 'céleri', 'moutarde', 'sésame', 'sulfites', 'lupin', 'mollusques'];
export const CATEGORIES = ['rotisserie', 'accompagnement', 'traiteur', 'epicerie', 'cave', 'dessert'];
export const PAYMENTS = ['cb', 'especes', 'ticket', 'autre'];

export function defaultSettings() {
  const semaine = [[570, 840], [960, 1170]]; // 9h30–14h, 16h–19h30
  return {
    shop: { name: 'Coq en Stock', address: '95 rue de la République, 13002 Marseille', phone: '04 91 91 18 40', email: '', url: '' },
    /** 0 = Sunday. Minutes since midnight, Paris time. */
    hours: { 0: [], 1: semaine, 2: semaine, 3: semaine, 4: semaine, 5: semaine, 6: [[600, 1140]] },
    /** A public holiday with no decision: 'closed' keeps the site from taking orders that day until a manager says it is open. */
    holidays: 'closed',
    orders: {
      online: true,          // the site takes orders
      step: 15,              // a pickup slot every 15 minutes
      firstAfterOpen: 30,    // first slot 30 minutes after opening
      lastBeforeClose: 15,   // last slot 15 minutes before closing
      lead: 20,              // an order is for 20 minutes from now at the earliest
      perSlot: 6,            // orders per slot
      daysAhead: 6,          // how far ahead the site takes orders
      maxPerLine: 10,        // of one item in one order
      maxQuarters: 24,       // 6 chickens: beyond that the site says to call
      confirmQuarters: 16,   // from 4 chickens an order waits for the team's yes
      confirmTotal: 15000,   // and from 150 €
      cancelUntil: 30,       // the client changes or cancels up to 30 minutes before
      lateAfter: 20,         // minutes after the slot before the Comptoir says "pas venu"
      releaseAfter: 60,      // minutes after the slot before the chickens go back on sale and the order is marked absent
      blockAfterNoShows: 3   // a number that did not come 3 times must call to order (0: never)
    },
    broche: {
      cook: 75,              // minutes on the spit (à confirmer)
      auto: true,            // a planned batch is taken as started on time and out after `cook`; false: someone confirms each step
      keep: 0,               // minutes a chicken stays on sale once out (0: until closing)
      walkin: 0,             // chickens of each batch kept for the counter, never promised to an order
      batch: 12,             // chickens of a batch started with one tap
      low: 3,                // "plus que 3 poulets libres"
      /** The usual day: [start, chickens] per weekday (à confirmer). */
      plan: { 0: [], 1: [[585, 12], [660, 12], [975, 10], [1050, 10]], 2: [[585, 12], [660, 12], [975, 10], [1050, 10]], 3: [[585, 12], [660, 12], [975, 10], [1050, 10]], 4: [[585, 12], [660, 12], [975, 10], [1050, 10]], 5: [[585, 14], [660, 14], [975, 12], [1050, 12]], 6: [[615, 16], [690, 16], [960, 12], [1035, 12]] }
    },
    carte: {
      remindAt: 600,         // "la carte du jour n'est pas publiée" from 10h
      /** The dishes usually in the window, per weekday: what "Reprendre la carte habituelle" fills in. */
      usual: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }
    },
    messages: {
      on: true,              // texts and e-mails to clients
      confirm: true,         // "c'est noté" with the link to change or cancel
      ready: false,          // "votre commande est prête"
      reminder: true,        // the morning of the pickup, for an order taken a day or more ahead
      reminderAt: 540,       // at 9h
      quietFrom: 1260, quietTo: 480, // no text between 21h and 8h
      digest: true, digestAt: 510   // the managers' morning summary by e-mail, 8h30
    },
    data: { keepMonths: 24 }, // a client who has not ordered for 24 months is erased
    /** Buffets, cocktails, events and the companies' meal trays: requests from the site, confirmed by the team. */
    traiteur: {
      on: true,              // the site takes requests
      notice: 24,            // hours ahead at the least ("24h/48h avant" on the shop's card)
      delivery: true,        // "livraison incluse"
      plateau: {
        on: true, price: 1990, includes: '½ Saint-Marcellin et morceau de pain',
        entrees: ['Tartare de concombre façon tzatziki', 'Tartare de légumes façon ratatouille', 'Salade de pois chiche façon libanaise', 'Carottes râpées', 'Coleslaw (chou blanc/carotte)'],
        plats: ['Lasagnes', 'Parmentier de canard', 'Rougail saucisse + riz', 'Poulet tikka massala + riz', 'Gratin saumon épinards', 'Tagliatelles au saumon', 'Gratin de ravioles aux courgettes', 'Couscous poulet ou boulettes'],
        desserts: ['Brownie', 'Tarte aux pommes individuelle', 'Muffin aux fruits rouges', 'Découpe de mangue', 'Salade de fruits'],
        boissons: ['Evian', 'San Pellegrino']
      }
    }
  };
}

/**
 * The event menu ("Carte traiteur · buffet, cocktail, événement"), as the shop published it in April 2025.
 * [name, sold by, price in cents]. "Sold by": a number of pieces or portions, or a weight. À confirmer : the prices of today.
 */
export const TRAITEUR = {
  'Salades': [['Tartare de concombre façon tzatziki', '1', 390], ['Tartare de légumes façon ratatouille', '1', 390], ['Salade de pois chiche façon libanaise', '1', 390], ['Tartare de tomates', '1', 390], ['Carottes râpées', '1', 390],
    ['Céleri rémoulade', '1', 390], ['Coleslaw (chou blanc/carotte)', '1', 390], ['Salade de betterave', '1', 390], ['Macédoine', '1', 390], ['Assortiment découpe de légumes', '1', 390]],
  'Cakes et quiches': [['Quiche courgette chèvre tomate', '1', 550], ['Quiche saumon épinards', '1', 590], ['Pissaladière', '1', 350], ['Quiche légumes façon tian', '12', 7990], ['Quiche thon tomate', '12', 7990], ['Quiche poireau', '12', 7590],
    ['Quiche 3 fromages', '12', 7290], ['Quiche courgette chèvre', '12', 7590]],
  'Viandes et terrines froides': [['Rôti de bœuf', '20 parts', 7690], ['Rôti de dinde', '20 parts', 6090], ['Terrine de saumon à l’oseille', '12 parts', 6290], ['Terrine avocat crabe', '12 parts', 3490], ['Terrine 5 légumes', '12 parts', 3190],
    ['Terrine noix de Saint-Jacques', '12 parts', 4990]],
  'Fromages': [['Bresse Bleu', '200 g', 690], ['¼ Brie de Meaux', '725 g', 2490], ['Bûchette de chèvre', '180 g', 690], ['Comté 12 mois', '300 g', 1490], ['Camembert lait cru', '240 g', 890], ['Coulommiers', '320 g', 890], ['Cheddar affiné', '200 g', 990],
    ['Tomme de brebis au piment d’Espelette', '620 g', 2990], ['Tomme aux fleurs', '500 g', 2990], ['Cantal', '700 g', 2790]],
  'Charcuterie': [['Chiffonnade jambon aux herbes', '200 g', 1090], ['Jambon de dinde', '400 g', 1090], ['Saucisson à l’ail tranché', '250 g', 790], ['Pastrami tranché', '300 g', 1490], ['Mortadelle', '125 g', 790], ['Porchetta tranchée', '250 g', 1090],
    ['Coppa tranchée', '250 g', 1490], ['Chorizo tranché', '250 g', 1490], ['Chiffonnade saucisson sec', '200 g', 1190], ['Chiffonnade lomo', '200 g', 1290], ['Chiffonnade jambon sec espagnol', '200 g', 1190]],
  'Petites pièces salées cocktail': [['Assortiment verrines salées', '24', 4590], ['Mini bagels', '24', 3790], ['Assortiment focaccia', '32', 5200], ['Mini sandwichs pain polaire', '30', 2390], ['Assortiment mini quiches', '25', 1990]],
  'Sucré': [['Mini clafoutis griotte', '16', 1890], ['Mini moelleux noisettes', '12', 1590], ['Financier pomme', '12', 1590], ['Assortiment verrines sucrées', '24', 3890], ['Mini tropézienne', '24', 4290], ['Brownie', '1', 300],
    ['Tarte aux pommes individuelle', '1', 300], ['Muffin aux fruits rouges', '1', 300], ['Découpe de mangue', '1', 300], ['Salade de fruits', '1', 300]],
  'Vins et softs': [['Vin rouge', '1', 2000], ['Vin blanc', '1', 2000], ['Vin rosé', '1', 2000], ['Pétillant', '1', 2200], ['Champagne H. Blin', '1', 3500], ['Evian / San Pellegrino', '1', 300], ['Limonade', '1', 400], ['Thé glacé', '1', 400], ['Jus de fruits', '1', 400]]
};
const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/¼/g, 'quart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
/** The event menu as catalogue items: `menu: 'evenement'` keeps them out of the shop's daily carte and of pickup orders. */
export function defaultTraiteur() {
  const out = [];
  let order = 100;
  for (const [group, list] of Object.entries(TRAITEUR)) for (const [name, unit, price] of list)
    out.push({ id: 'ev-' + slug(name), name, short: name.toLowerCase(), price, quarters: 0, cat: 'traiteur', menu: 'evenement', group, unit, order: order++, fixed: false, orderable: false, photo: '', allergens: [], active: true });
  return out;
}

/** The items on sale at the start: what the current site and window show (prices in cents). */
export function defaultCatalog() {
  const fixe = (id, name, short, price, quarters, cat, order, extra = {}) => ({ id, name, short, price, quarters, cat, order, fixed: true, orderable: true, unit: 'pièce', photo: 'p-' + id + '.webp', allergens: [], active: true, ...extra });
  const plat = (id, name, order, allergens = []) => ({ id, name, short: name.toLowerCase(), price: 0, quarters: 0, cat: 'traiteur', order, fixed: false, orderable: false, unit: 'portion', photo: id + '.webp', allergens, active: true });
  return [
    fixe('entier', 'Poulet rôti entier', 'poulet entier', 1890, 4, 'rotisserie', 1),
    fixe('demi', 'Demi-poulet rôti', 'demi-poulet', 995, 2, 'rotisserie', 2),
    fixe('decoupe', 'Poulet rôti à la découpe', 'morceau', 495, 1, 'rotisserie', 3, { photo: 'vitrine.webp' }),
    fixe('grenailles', 'Pommes grenailles', 'grenailles', 300, 0, 'accompagnement', 4),
    fixe('legumes', 'Légumes de saison', 'légumes', 300, 0, 'accompagnement', 5),
    plat('poulet-olives', 'Poulet aux olives et poivrons', 10), plat('gratin', 'Gratin de pommes de terre', 11, ['lait']), plat('ratatouille', 'Ratatouille', 12),
    plat('puree', 'Purée maison', 13, ['lait']), plat('aubergines', 'Aubergines gratinées', 14, ['lait']), plat('epinards', 'Épinards à la crème', 15, ['lait']),
    plat('pois-chiches', 'Salade de pois chiches', 16),
    ...defaultTraiteur()
  ];
}
