// Production, as the salon runs live (everything by e-mail, no SMS provider): the waiting list from start to end, on a
// phone 430 px wide.
//   1. The client opens the booking, looks at every barber's free times (« Voir les créneaux de tous les barbiers ») on a
//      day where every chair is taken, and leaves his first name and address (« Me prévenir si une place se libère »).
//      The « c'est noté » mail arrives at once, with the way off the list.
//   2. The salon takes a block off in the Comptoir: the place is offered at once (not at the next tick), by e-mail, kept
//      for him 30 minutes.
//   3. « Prendre la place » in that mail opens the site on his details, the place kept, his name and address filled:
//      one touch books it, and the list counts him placed.
// LX_VIDEO=<dir> records the client's phone (the film of the feature), the mails shown as they arrive.
// Run by tests/e2e/prod.mjs: export default async ({ browser, h }), h = { base, setup(), api() }.
import { mailEnv, mailsOf } from '../record-mail.mjs';

const box = mailEnv();
const CRON = 'e2e-cron-secret-0123456789';
export const env = { ...box.env, CRON_SECRET: CRON };
export const name = 'la liste d’attente par e-mail : inscription, place libérée proposée tout de suite, prise en un geste (430 px)';

const VIDEO = process.env.LX_VIDEO || '';
/** WL_SHOTS=<dir>: a picture of each panel of the list (not the film) */
const SHOTS = process.env.WL_SHOTS || '';
const shot = (page, n) => (SHOTS ? page.waitForTimeout(900).then(() => page.screenshot({ path: SHOTS + '/' + n + '.png' })) : Promise.resolve());
const PHONE = { viewport: { width: 430, height: 932 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const T = 10000;
const MAIL = 'yanis.attente@exemple.fr';
/** today + n in Paris, as YYYY-MM-DD */
const dayIn = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(Date.now() + n * 86400000));
const until = async (what, fn, n = 60) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } throw new Error('never happened: ' + what); };
const flat = (s) => String(s).replace(/\s/g, ' ');

export default async ({ browser, h }) => {
  let at = 'start';
  const step = (x) => { at = x; };
  try { await run(browser, h, step); } catch (e) { throw new Error(at + ': ' + e.message); }
};

async function run(browser, h, step) {
  const base = h.base.replace(/\/$/, '');
  await h.setup();
  const call = async (path, body, method) => { const r = await h.api(path, { body, ...(method ? { method } : {}) }); if (!r.ok) throw new Error(path + ': ' + r.status + ' ' + r.text); return r.json; };
  const pubGet = async (path) => { const r = await h.api(path, { session: false }); if (!r.ok) throw new Error(path + ': ' + r.status + ' ' + r.text); return r.json; };
  const barbers = [await call('/api/v1/staff', { name: 'JKut', role: 'barber' }), await call('/api/v1/staff', { name: 'Aland', role: 'barber' })];
  const cut = await call('/api/v1/services', { name: 'Coupe classique', category: 'Coupes', price: 2000, dur: 30 });
  // the live salon's way (by e-mail); this test salon has no quiet hours, so it runs at any time of day (live, an offer
  // waits for 8 h)
  await call('/api/v1/settings', { booking: { contact: 'email', cancelUntilHours: 0 }, messages: { quiet: { from: 0, to: 0, sunday: false, holidays: false } } }, 'PATCH');

  step('a day with every chair taken');
  const open = (await pubGet(`/api/public/availability?services=${cut.id}&from=${dayIn(2)}&days=8`)).days.filter((d) => d.open && d.slots.length > 4);
  if (!open.length) throw new Error('no open day in the next ten');
  const DAY = open[0].day;
  const blocks = {};
  for (const b of barbers) blocks[b.id] = (await call('/api/v1/blocks', { staffId: b.id, day: DAY, start: 0, end: 1440, label: 'Formation' })).ids;
  const left = (await pubGet(`/api/public/availability?services=${cut.id}&from=${DAY}&days=1&fresh=1`)).days[0];
  if (left.slots.length) throw new Error('the day still has free times: ' + JSON.stringify(left.slots));

  // the client's phone, then the salon's Comptoir, then the client again: three contexts in a row (three films, joined)
  const errors = [];
  const phone = async () => {
    const ctx = await browser.newContext({ ...PHONE, ...(VIDEO ? { recordVideo: { dir: VIDEO, size: PHONE.viewport } } : {}) });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return { ctx, page };
  };
  /** the film's subtitle: what the viewer is looking at, in a band at the top (re-laid after each page change) */
  const caption = async (page, text) => {
    if (!VIDEO) return;
    await page.evaluate((x) => {
      let el = document.getElementById('lx-film');
      if (!el) {
        el = document.createElement('div');
        el.id = 'lx-film';
        el.setAttribute('style', 'position:fixed;left:10px;right:10px;bottom:118px;z-index:2147483647;padding:12px 14px;border-radius:14px;background:rgba(20,18,16,.92);color:#fff;font:600 15px/1.35 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35);pointer-events:none');
        document.body.appendChild(el);
      }
      el.textContent = x;
    }, text);
  };
  const pause = (page, ms) => (VIDEO ? page.waitForTimeout(ms) : Promise.resolve());
  /** a mail shown on the phone as the client reads it (the film only) */
  const showMail = async (page, m, text) => {
    if (!VIDEO) return;
    await page.setContent(m.html, { waitUntil: 'load' });
    await caption(page, text);
    await pause(page, 3500);
    await page.mouse.wheel(0, 600);
    await pause(page, 2500);
  };
  const cookiesOk = async (page) => { const ok = page.locator('button.ck-ok'); if (await ok.count()) await ok.first().evaluate((el) => el.click()); };

  let client = await phone();
  let page = client.page;
  try {
    step('1. the site, every barber’s day, full');
    await page.goto(base + '/');
    await cookiesOk(page);
    await caption(page, '1 · Le client ouvre le site du salon pour réserver');
    await pause(page, 2000);
    await page.locator('.cta').first().click();
    await page.locator('.bk button.so', { hasText: 'Coupe classique' }).first().click();
    await caption(page, '2 · Il regarde le planning de tous les barbiers');
    await pause(page, 1500);
    await page.getByRole('button', { name: 'Voir les créneaux de tous les barbiers' }).click();
    const d = Number(DAY.slice(8));
    await until('the day in the strip', async () => {
      const all = page.locator('.bk button.dc:not(.dc-more)');
      const n = await all.count();
      for (let i = 0; i < n; i++) if (Number(await all.nth(i).locator('b').innerText()) === d) { await all.nth(i).click(); return true; }
      return false;
    });
    await page.locator('.full-t').filter({ hasText: 'c’est complet' }).waitFor({ timeout: T });
    if ((await page.locator('.wc').count()) !== 2) throw new Error('not one column per barber');
    await caption(page, '3 · Ce jour-là, tous les barbiers sont complets');
    await pause(page, 3000);

    step('1. « Me prévenir si une place se libère »');
    await page.getByRole('button', { name: 'Me prévenir si une place se libère' }).click();
    await page.locator('#w-email').waitFor({ timeout: T });
    if (await page.locator('#w-phone').count()) throw new Error('a salon that writes by e-mail asks for a number');
    const chips = await page.locator('.wl-o button').allInnerTexts();
    if (chips.map(flat).join('|') !== 'Toute la journée|Le matin|L’après-midi|En fin de journée') throw new Error('moments: ' + chips.join('|'));
    await page.locator('#wl-box').scrollIntoViewIfNeeded();
    await caption(page, '4 · Il se met sur la liste d’attente : moment de la journée, prénom, e-mail');
    await pause(page, 1500);
    await page.locator('#w-first').fill('Yanis');
    await pause(page, 400);
    await page.locator('#w-email').fill(MAIL);
    await pause(page, 1000);
    await page.getByRole('button', { name: 'Me prévenir si une place se libère' }).click();
    const ok = flat(await page.locator('.full-ok').innerText({ timeout: T }));
    if (!/C’est noté : on t’écrit à y•••@exemple\.fr/.test(ok)) throw new Error('said: ' + ok);
    await caption(page, '5 · C’est noté');
    await pause(page, 2500);
    const joined = await until('the « c’est noté » mail', () => mailsOf(box).find((m) => m.to === MAIL && /^Liste d’attente/.test(m.subject)));
    if (!/\?attente=/.test(joined.text)) throw new Error('no way off the list in: ' + joined.text);
    await showMail(page, joined, '6 · Il reçoit tout de suite un e-mail de confirmation');
    await client.ctx.close();

    step('2. the Comptoir: he is on the list; the salon frees a place, offered at once by e-mail');
    const list = await call('/api/v1/waitlist');
    if (list.items.length !== 1 || list.items[0].email !== MAIL) throw new Error('the Comptoir’s list: ' + JSON.stringify(list.items));
    const desk = await phone();
    await h.loginOwner(desk.page);
    await desk.page.goto(base + '/comptoir/relances/attente');
    await desk.page.getByText('Yanis').first().waitFor({ timeout: T });
    await desk.page.getByText(MAIL).first().waitFor({ timeout: T });
    await caption(desk.page, '7 · Côté salon (le Comptoir) : Yanis est sur la liste d’attente');
    await pause(desk.page, 3500);
    // no tick is rung: the request that frees the place sends the offer
    const r = await h.api('/api/v1/blocks/' + blocks[barbers[0].id][0], { method: 'DELETE' });
    if (!r.ok) throw new Error('block: ' + r.status + ' ' + r.text);
    const offer = await until('the offer mail, without a tick', () => mailsOf(box).find((m) => m.to === MAIL && /^Une place pour toi/.test(m.subject)), 80);
    if (!/gardée pour toi jusqu’à/.test(offer.text) || !/JKut/.test(offer.text)) throw new Error('offer: ' + offer.text);
    const link = (/https?:\/\/\S+\?offre=[^\s"<]+/.exec(offer.text) || [])[0];
    if (!link) throw new Error('no link in the offer');
    await desk.page.reload();
    await desk.page.getByText(/place gardée à/).first().waitFor({ timeout: T });
    await caption(desk.page, '8 · Une place se libère : elle lui est proposée tout seul, gardée 30 minutes');
    await pause(desk.page, 4000);
    await desk.ctx.close();

    step('3. « Prendre la place »: his details, the place kept, one touch');
    client = await phone();
    page = client.page;
    await showMail(page, offer, '9 · Il reçoit l’e-mail : « Une place pour toi »');
    if (VIDEO) {
      const a = page.locator('a', { hasText: 'Prendre la place' }).first();
      await a.scrollIntoViewIfNeeded();
      await pause(page, 800);
      await a.click();
    } else await page.goto(link);
    await page.locator('.hold').filter({ hasText: 'Place gardée pour toi' }).waitFor({ timeout: T });
    await page.locator('.wl-dec').getByRole('button', { name: 'Je ne peux pas, la laisser au suivant' }).waitFor({ timeout: T });
    if ((await page.locator('#f-first').inputValue()) !== 'Yanis') throw new Error('first name not filled');
    await cookiesOk(page);
    await caption(page, '10 · Un geste : la place est gardée pour lui, ses infos sont déjà remplies');
    await pause(page, 3500);
    await page.locator('.bk-foot .btn').click();
    await page.locator('.st.done').waitFor({ timeout: T });
    await caption(page, '11 · Réservé');
    await pause(page, 3500);
    const after = await call('/api/v1/waitlist');
    if (after.items.length || after.stats.booked !== 1 || after.stats.fromOffer !== 1) throw new Error('after: ' + JSON.stringify(after));
    await client.ctx.close();

    step('4. his entry from the mail, « Je ne peux pas », « Me retirer de la liste » (not filmed)');
    const DAY2 = open[1] ? open[1].day : null;
    if (!DAY2) throw new Error('no second open day');
    const b2 = {};
    for (const b of barbers) b2[b.id] = (await call('/api/v1/blocks', { staffId: b.id, day: DAY2, start: 0, end: 1440 })).ids;
    const MAIL2 = 'nadia.attente@exemple.fr';
    const j = await h.api('/api/public/waitlist', { session: false, body: { day: DAY2, staffId: 'any', serviceId: cut.id, first: 'Nadia', email: MAIL2, window: 'matin' } });
    if (!j.ok || !j.json.token) throw new Error('join: ' + j.status + ' ' + j.text);
    const joined2 = await until('Nadia’s « c’est noté »', () => mailsOf(box).find((m) => m.to === MAIL2 && /^Liste d’attente/.test(m.subject)));
    const mine = (/https?:\/\/\S+\?attente=[^\s"<]+/.exec(joined2.text) || [])[0];
    if (!mine || !/le matin/.test(joined2.text)) throw new Error('joined: ' + joined2.text);
    const ctx2 = await browser.newContext(PHONE);
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    try {
      await p2.goto(mine);
      await p2.locator('#wl-t').filter({ hasText: 'Tu es sur la liste' }).waitFor({ timeout: T });
      if (!/le matin/.test(flat(await p2.locator('.recap-w').last().innerText()))) throw new Error('the entry’s moment is not shown');
      await shot(p2, '1-ma-demande');
      await p2.getByRole('button', { name: 'Fermer' }).click();
      // a place frees itself: offered to her, she gives it back from the offer's page
      const del = await h.api('/api/v1/blocks/' + b2[barbers[1].id][0], { method: 'DELETE' });
      if (!del.ok) throw new Error('block 2: ' + del.status);
      const o2 = await until('Nadia’s offer', () => mailsOf(box).find((m) => m.to === MAIL2 && /^Une place pour toi/.test(m.subject)), 80);
      const l2 = (/https?:\/\/\S+\?offre=[^\s"<]+/.exec(o2.text) || [])[0];
      if (!/ à (8|9|10|11)\sh/.test(o2.subject)) throw new Error('not a morning place: ' + o2.subject);
      const w2 = () => call('/api/v1/waitlist').then((x) => x.items.find((i) => i.email === MAIL2));
      const first = (await w2()).offer;
      await p2.goto(l2);
      await p2.locator('.wl-dec').getByRole('button', { name: 'Je ne peux pas, la laisser au suivant' }).click();
      await p2.locator('#wl-t').filter({ hasText: 'La place passe au suivant' }).waitFor({ timeout: T });
      await shot(p2, '2-je-ne-peux-pas');
      // still on the list: never that place again (another free one in her morning may be offered at once)
      const back = await until('back on the list', async () => { const x = await w2(); return x && !(x.offer && x.offer.start === first.start && x.offer.staffId === first.staffId) ? x : null; });
      if (back.status !== 'waiting' && back.status !== 'offered') throw new Error('not back on the list: ' + back.status);
      await p2.getByRole('button', { name: 'Me retirer de la liste' }).click();
      await p2.locator('#wl-t').filter({ hasText: 'Tu es retiré de la liste' }).waitFor({ timeout: T });
      await shot(p2, '3-retire');
      if (await w2()) throw new Error('still on the list');
      // the link of an offer given back says so, and so does his entry's own link
      await p2.goto(l2);
      await p2.locator('#wl-t').filter({ hasText: 'Demande terminée' }).waitFor({ timeout: T });
      if (!/plus sur la liste/.test(flat(await p2.locator('.wl-txt').innerText()))) throw new Error('gone offer: ' + await p2.locator('.wl-txt').innerText());
      await shot(p2, '4-lien-termine');
    } finally { await ctx2.close(); }
    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
  } finally {
    await client.ctx.close().catch(() => {});
  }
}
