// @ts-check
// The salon's Google rating and its latest reviews, for « La preuve » on the site (GET /api/public/reviews).
// Read from Google's Places API (New) with the key GOOGLE_PLACES_KEY, server side only: the key never reaches a browser.
// Asked at most every REFRESH_MS per server instance, whatever the traffic (the CDN keeps the answer too): a few dozen
// calls a month, inside Google's free monthly allowance for Place Details. A failed call is retried after RETRY_MS and
// the last good answer stays in the meantime; with no key, no place or no answer yet, the site keeps its own figures.

export const REFRESH_MS = 12 * 3600e3;
export const RETRY_MS = 15 * 60e3;
const TIMEOUT_MS = 6000;
/** what is asked of Google: the fields billed, nothing else */
const FIELDS = 'rating,userRatingCount,reviews,googleMapsUri';

/** The place id in the salon's review link (Réglages › Salon, …?placeid=… or …query_place_id=…), '' when none. @param {any} shop */
export function placeIdOf(shop) {
  for (const u of [shop && shop.reviewUrl, shop && shop.mapsUrl]) {
    const m = typeof u === 'string' ? /[?&](?:placeid|query_place_id)=([A-Za-z0-9_-]{10,200})(?:&|$)/.exec(u) : null;
    if (m) return m[1];
  }
  return '';
}

const clip = (/** @type {any} */ x, /** @type {number} */ n) => (typeof x === 'string' ? x.trim().slice(0, n) : '');

/**
 * Google's answer, cut to what the site shows: the rating, the count, and the reviews worth quoting (4 or 5 stars, with
 * words), newest first, three at most. Each keeps its author and its link on Google (Google's attribution rules).
 * @param {any} j @returns {{ rating: number, count: number, url: string, reviews: { name: string, text: string, rating: number, at: string, url: string }[] } | null}
 */
export function shapeReviews(j) {
  const rating = j && typeof j.rating === 'number' && j.rating >= 1 && j.rating <= 5 ? Math.round(j.rating * 10) / 10 : 0;
  const count = j && Number.isInteger(j.userRatingCount) && j.userRatingCount > 0 ? j.userRatingCount : 0;
  if (!rating || !count) return null;
  const reviews = (Array.isArray(j.reviews) ? j.reviews : [])
    .map((x) => ({
      name: clip(x && x.authorAttribution && x.authorAttribution.displayName, 60),
      // the client's own words (originalText), Google's translation only when there is no original
      text: clip((x && x.originalText && x.originalText.text) || (x && x.text && x.text.text), 1200).replace(/\s+/g, ' '),
      rating: x && typeof x.rating === 'number' ? x.rating : 0,
      at: x && typeof x.publishTime === 'string' && !Number.isNaN(Date.parse(x.publishTime)) ? new Date(Date.parse(x.publishTime)).toISOString() : '',
      url: [x && x.googleMapsUri, x && x.authorAttribution && x.authorAttribution.uri].find((u) => typeof u === 'string' && /^https:\/\/[^\s"<>]+$/.test(u)) || ''
    }))
    .filter((x) => x.name && x.text.length >= 12 && x.rating >= 4 && x.at)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, 3);
  const url = typeof j.googleMapsUri === 'string' && /^https:\/\/[^\s"<>]+$/.test(j.googleMapsUri) ? j.googleMapsUri : '';
  return { rating, count, url, reviews };
}

/** @type {Map<string, { at: number, tried: number, data: any, p: Promise<any>|null }>} */
const memo = new Map();
export function forgetReviews() { memo.clear(); }

/**
 * The salon's reviews as last read from Google (null: none yet). Asks Google again when the last answer is older than
 * REFRESH_MS (RETRY_MS after a failure); one call at a time per place.
 * @param {{ key: string, placeId: string, now: number, fetchImpl?: typeof fetch }} o
 */
export async function googleReviews({ key, placeId, now, fetchImpl = fetch }) {
  if (!key || !placeId) return null;
  const k = placeId;
  const m = memo.get(k) || { at: 0, tried: 0, data: null, p: null };
  memo.set(k, m);
  if (m.p) { await m.p; return m.data; }
  if ((m.data && now - m.at < REFRESH_MS) || (m.tried && now - m.tried < RETRY_MS)) return m.data;
  {
    m.tried = now;
    m.p = (async () => {
      try {
        const res = await fetchImpl('https://places.googleapis.com/v1/places/' + encodeURIComponent(placeId) + '?languageCode=fr&regionCode=FR', {
          headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS, accept: 'application/json' },
          signal: AbortSignal.timeout(TIMEOUT_MS)
        });
        if (!res.ok) { console.error('[lx] Google reviews: HTTP ' + res.status); return; }
        const d = shapeReviews(await res.json());
        if (d) { m.data = d; m.at = now; } else console.error('[lx] Google reviews: no rating in the answer');
      } catch (e) {
        console.error('[lx] Google reviews: ' + (e && /** @type {any} */ (e).name === 'TimeoutError' ? 'timeout' : 'unreachable'));
      } finally { m.p = null; }
    })();
  }
  await m.p;
  return m.data;
}
