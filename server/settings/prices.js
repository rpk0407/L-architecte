// @ts-check
// Les prix: the price change of the salon's preset (server/presets/architecte.js, pricesOf) that the system has already put
// in place by itself (commands/steps/preset-prices.js), so it is done once: a price the owner puts back by hand later is
// never raised again. shelf: the same for the preset's products (commands/steps/preset-products.js), added once. Written
// by those steps only.
export default /** @type {const} */ ({
  key: 'prices',
  defaults: () => ({ raised: '', shelf: '' }),
  schema: null
});
