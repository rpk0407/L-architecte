// @ts-check
// The products of the salon's preset put in place by the system, once (a tick step). On 12 December 2026 the owner sent
// the board of the products sold at the counter and asked for them: this step adds each one the salon does not have yet,
// so the Comptoir can add it to a ticket. The site does not list them (the owner: « juste sur la partie des produits
// qu'ils rajoutent quand ils facturent, mais pas sur le site »). Like preset-prices.js:
// - only on a production salon the preset put in place: every barber of the preset is in its team;
// - a product the salon already has under that name (archived too, accents and case aside) is left as it is;
// - then settings.prices.shelf records the preset's productsOf: done once, a product archived later stays archived.
import { ARCHITECTE } from '../../presets/architecte.js';
import { presetPlan } from '../setup.js';
import { addProduct } from '../catalog.js';

/** a product's name as the step compares it: no accents, no case, single spaces */
export const shelfKey = (/** @type {string} */ n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export default {
  name: 'preset-products',
  /** @param {any} s @param {import('../../core/engine.js').Ctx} ctx */
  run(s, ctx) {
    const P = ARCHITECTE;
    if (s.mode !== 'production' || !P.productsOf || ((s.settings.prices && s.settings.prices.shelf) || '') >= P.productsOf) return;
    const plan = presetPlan(s, P, { today: ctx.local.day, now: ctx.now, min: ctx.local.min });
    // a salon the preset did not put in place (yet): its shelf is its own, and it is asked again at the next tick
    if (!plan.team.length || plan.team.some((t) => t.status !== 'exists')) return;
    const asCatalog = { ...ctx, can: (/** @type {string} */ c) => c === 'catalog' || ctx.can(c), need: (/** @type {string} */ c) => { if (c !== 'catalog') ctx.need(c); } };
    const have = new Set([...s.products.values()].map((x) => shelfKey(x.name)));
    for (const p of P.products) {
      if (have.has(shelfKey(p.name))) continue;
      addProduct.run(s, { ...p }, asCatalog);
      have.add(shelfKey(p.name));
    }
    ctx.emit('settings.updated', { patch: { prices: { shelf: P.productsOf } } });
  }
};
