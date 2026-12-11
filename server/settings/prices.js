// @ts-check
// Les prix: the price change of the salon's preset (server/presets/architecte.js, pricesOf) that the system has already put
// in place by itself (commands/steps/preset-prices.js), so it is done once: a price the owner puts back by hand later is
// never raised again. Written by that step only.
export default /** @type {const} */ ({
  key: 'prices',
  defaults: () => ({ raised: '' }),
  schema: null
});
