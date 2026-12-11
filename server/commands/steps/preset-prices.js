// @ts-check
// The prices of the salon's preset put in place by the system, once (a tick step). On 11 December 2026 every price went up
// by 2 € (the Silver by 2,11 €) to cover the fees of a payment online, and the owner, with no time for the « prix à mettre
// à jour » of Réglages › Mise en route, asked that it be done without him. So this step does what that button does for
// the price lines (commands/setup.js presetPlan, repricePatch), and nothing else:
// - only on a production salon the preset put in place: every barber of the preset is in its team;
// - only on a line still at the price an earlier version gave (`prev`): a price set by hand is kept;
// - with the preset's words that said the old price (« 16 € la visite », « À partir de 60 € »), words he wrote are his.
// Then settings.prices.raised records the preset's pricesOf: done once, a price put back by hand later stays as he put it.
// The appointments already booked keep the price they were booked at (commands/sales.js).
import { ARCHITECTE } from '../../presets/architecte.js';
import { presetPlan, repricePatch } from '../setup.js';
import { updateService } from '../catalog.js';

export default {
  name: 'preset-prices',
  /** @param {any} s @param {import('../../core/engine.js').Ctx} ctx */
  run(s, ctx) {
    const P = ARCHITECTE;
    if (s.mode !== 'production' || !P.pricesOf || ((s.settings.prices && s.settings.prices.raised) || '') >= P.pricesOf) return;
    const plan = presetPlan(s, P, { today: ctx.local.day, now: ctx.now, min: ctx.local.min });
    // a salon the preset did not put in place (yet): its prices are its own, and it is asked again at the next tick
    if (!plan.team.length || plan.team.some((t) => t.status !== 'exists')) return;
    const asCatalog = { ...ctx, can: (/** @type {string} */ c) => c === 'catalog' || ctx.can(c), need: (/** @type {string} */ c) => { if (c !== 'catalog') ctx.need(c); } };
    for (const x of plan.services) {
      if (x.priceWas == null || !x.id) continue;
      updateService.run(s, { id: x.id, patch: repricePatch(P.services[x.order], s.services.get(x.id), x.priceWas) }, asCatalog);
    }
    ctx.emit('settings.updated', { patch: { prices: { raised: P.pricesOf } } });
  }
};
