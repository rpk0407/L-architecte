// « La preuve » from Google: GET /api/public/reviews reads the salon's place with GOOGLE_PLACES_KEY, server side, at most
// twice a day per instance; keeps the good, recent reviews with their author and link; says live: false without a key or
// an answer, so the site keeps its own figures. The key is never in the answer.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { testRuntime, browser } from './client.js';
import { shapeReviews, placeIdOf, forgetReviews, REFRESH_MS, RETRY_MS } from '../../server/lib/google-reviews.js';

const KEY = 'AIza-test-key-0000000000000000000000';
const PLACE = 'ChIJJSWkBLy_yRIRbgAQcMwb-JY';
const review = (o) => ({
  rating: 5, publishTime: '2026-12-01T10:00:00Z',
  originalText: { text: 'Super accueil, coupe nickel, je recommande.', languageCode: 'fr' },
  text: { text: 'Super accueil, coupe nickel, je recommande.', languageCode: 'fr' },
  authorAttribution: { displayName: 'Karim B.', uri: 'https://www.google.com/maps/contrib/1' },
  googleMapsUri: 'https://www.google.com/maps/reviews/data=1', ...o
});
const ANSWER = {
  rating: 4.96, userRatingCount: 321, googleMapsUri: 'https://maps.google.com/?cid=1',
  reviews: [
    review({ publishTime: '2026-11-02T10:00:00Z', authorAttribution: { displayName: 'Ancien' } }),
    review({ publishTime: '2026-12-05T10:00:00Z', authorAttribution: { displayName: 'Récent' } }),
    review({ rating: 2, authorAttribution: { displayName: 'Déçu' } }),
    review({ originalText: { text: 'Top' }, text: { text: 'Top' }, authorAttribution: { displayName: 'Court' } }),
    review({ publishTime: '2026-11-20T10:00:00Z', authorAttribution: { displayName: 'Milieu' } })
  ]
};

function google(answer = ANSWER, status = 200) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url: String(url), headers: init.headers }); return new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } }); };
  return { f, calls };
}

beforeEach(() => forgetReviews());

test('the place id comes from the salon’s review link', () => {
  assert.equal(placeIdOf({ reviewUrl: 'https://search.google.com/local/writereview?placeid=' + PLACE }), PLACE);
  assert.equal(placeIdOf({ reviewUrl: '', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=x&query_place_id=' + PLACE }), PLACE);
  assert.equal(placeIdOf({ reviewUrl: 'https://g.page/r/abc/review' }), '');
});

test('only good reviews with words, newest first, three at most, each with its author and link', () => {
  const d = shapeReviews(ANSWER);
  assert.equal(d.rating, 5);
  assert.equal(d.count, 321);
  assert.deepEqual(d.reviews.map((x) => x.name), ['Récent', 'Milieu', 'Ancien']);
  assert.ok(d.reviews.every((x) => /^https:\/\//.test(x.url)));
  assert.equal(shapeReviews({ rating: 0, userRatingCount: 0 }), null, 'no rating: nothing');
});

test('with the key: Google once, its figures and reviews, the key never in the answer', async () => {
  const rt = await testRuntime({ env: { GOOGLE_PLACES_KEY: KEY } });
  const g = google();
  rt.fetch = g.f;
  const b = browser(rt);
  const r = await b.get('/api/public/reviews');
  assert.equal(r.status, 200);
  assert.equal(r.json.live, true);
  assert.equal(r.json.count, 321);
  assert.equal(r.json.reviews.length, 3);
  assert.ok(!r.text.includes(KEY), 'the key stays on the server');
  assert.match(r.headers.get('cache-control'), /s-maxage=21600/);
  assert.equal(g.calls.length, 1);
  assert.ok(g.calls[0].url.startsWith('https://places.googleapis.com/v1/places/' + PLACE));
  assert.equal(g.calls[0].headers['X-Goog-Api-Key'], KEY);
  assert.equal(g.calls[0].headers['X-Goog-FieldMask'], 'rating,userRatingCount,reviews,googleMapsUri');
  // the next visitors, and any query string, are answered from memory
  await b.get('/api/public/reviews?x=1');
  await browser(rt).get('/api/public/reviews');
  assert.equal(g.calls.length, 1, 'Google is asked once');
});

test('without the key: live false, Google never asked', async () => {
  const rt = await testRuntime();
  const g = google();
  rt.fetch = g.f;
  const r = await browser(rt).get('/api/public/reviews');
  assert.deepEqual(r.json, { live: false });
  assert.equal(g.calls.length, 0);
});

test('Google refusing: live false, asked again only after a while; the last good answer stays', async () => {
  const clock = { now: Date.parse('2026-12-10T09:00:00Z') };
  const realNow = Date.now;
  Date.now = () => clock.now;
  try {
    const rt = await testRuntime({ env: { GOOGLE_PLACES_KEY: KEY } });
    let g = google({ error: { code: 403 } }, 403);
    rt.fetch = g.f;
    const b = browser(rt);
    assert.equal((await b.get('/api/public/reviews')).json.live, false);
    assert.equal((await b.get('/api/public/reviews')).json.live, false);
    assert.equal(g.calls.length, 1, 'not asked again at once');
    clock.now += RETRY_MS + 1;
    g = google();
    rt.fetch = g.f;
    assert.equal((await b.get('/api/public/reviews')).json.live, true);
    // half a day later Google fails: the last answer is still shown
    clock.now += REFRESH_MS + 1;
    rt.fetch = google({}, 500).f;
    const r = await b.get('/api/public/reviews');
    assert.equal(r.json.live, true);
    assert.equal(r.json.count, 321);
  } finally { Date.now = realNow; }
});
