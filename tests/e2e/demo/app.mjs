// The installed app on a phone (web/src/app): the home shows who is free, a barber's time opens the booking with him and
// the cut chosen, the confirmation offers the reminder, closing comes back to the app with the appointment on top, its
// page has the switch on, and the team turns its alerts on in « L’appli ». The phone's push service is stood in.
export const name = 'app: who is free, book, reminder on, back home, team alerts, poster';
export const viewport = { width: 390, height: 844 };

export const PUSH_STAND_IN = () => {
  const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // kept in localStorage, as a real subscription outlives the page
  const shape = (x) => ({ endpoint: x.endpoint, options: {}, toJSON: () => ({ endpoint: x.endpoint, keys: x.keys }), unsubscribe: async () => { localStorage.removeItem('e2e-sub'); return true; } });
  const read = () => { const x = localStorage.getItem('e2e-sub'); return x ? shape(JSON.parse(x)) : null; };
  const make = async () => {
    const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const p256dh = b64(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)));
    const auth = b64(crypto.getRandomValues(new Uint8Array(16)));
    localStorage.setItem('e2e-sub', JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-' + auth.slice(0, 6), keys: { p256dh, auth } }));
    return read();
  };
  if (!window.PushManager) return;
  PushManager.prototype.getSubscription = async () => read();
  PushManager.prototype.subscribe = async () => read() || make();
  let permission = localStorage.getItem('e2e-sub') ? 'granted' : 'default';
  Object.defineProperty(Notification, 'permission', { get: () => permission, configurable: true });
  Notification.requestPermission = async () => (permission = 'granted');
};

const must = (ok, what) => { if (!ok) throw new Error(what); };
const noSideScroll = async (page, where) => must(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), where + ': the page scrolls sideways');

export default async ({ h, page }) => {
  await page.context().addInitScript(PUSH_STAND_IN);
  await page.context().addInitScript(() => { localStorage.setItem('lx-install', String(Date.now())); localStorage.setItem('lx-cookies', '1'); });

  await page.goto(h.base + '/app');
  const row = page.locator('.ap-board li a').first();
  await row.waitFor();
  must(/Ouvert|Ouvre/.test(await page.locator('.ap-open').textContent()), 'the home does not say whether the salon is open');
  await noSideScroll(page, '/app');
  await page.waitForFunction(() => !document.querySelector('.op-cut'));
  await h.shot(page, 'app-home');

  // nothing booked yet: nothing to remind, so no switch
  const reminders = page.getByRole('switch', { name: 'Rappels sur ce téléphone' });
  must(!(await reminders.count()), 'a reminders switch is shown with nothing booked');

  const barber = await row.locator('.ap-name b').textContent();
  await row.click();
  await page.waitForURL(/\?reserver&app&barbier=/);
  await page.locator('.bk button', { hasText: /^Choisir|LE PLUS T/i }).first().click();
  const first = page.getByLabel('Prénom');
  for (let i = 0; i < 4 && !(await first.isVisible().catch(() => false)); i++) {
    await page.locator('.bk button:visible', { hasText: /^Continuer$/ }).first().click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(500);
  }
  await first.fill('Yanis');
  await page.getByLabel(/^Nom/).first().fill('Essai');
  await page.getByLabel(/Numéro|Téléphone|mobile/i).first().fill('0612000099');
  await page.locator('.bk button:visible', { hasText: /^Confirmer/ }).click();
  await page.locator('.bk button', { hasText: 'Me rappeler' }).click();
  await h.expectText(page, 'Rappel activé');
  await h.shot(page, 'app-booked');

  // closing the sheet comes back to the app, the appointment on top
  await page.locator('#bk-x').click();
  await page.waitForURL(/\/app$/);
  const hero = page.locator('.ap-ticket', { hasText: 'Prochain rendez-vous' });
  await hero.waitFor();
  must((await hero.textContent()).includes(barber), 'the appointment is not with ' + barber);
  must((await reminders.getAttribute('aria-checked')) === 'true', 'the reminders switch is off after booking');
  await page.locator('.ap-again').waitFor();

  // an iPhone's installed app starts with the cookie and nothing else: the appointment is still there
  const kept = (await page.context().cookies(h.base + '/app')).find((c) => c.name === 'lx-keep');
  must(kept && kept.path === '/app', 'the bookings are not kept in the cookie the installed app copies');
  await page.evaluate(() => { localStorage.removeItem('lx-me'); localStorage.removeItem('lx-app-next'); });
  await page.reload();
  await hero.waitFor();
  must((await hero.textContent()).includes(barber), 'the installed app lost the appointment');
  await hero.locator('.ap-acts a').first().click();
  await page.locator('.c-ticket').waitFor();
  await page.locator('[role="switch"][aria-checked="true"]').waitFor();
  await noSideScroll(page, '/r/');

  // the team: alerts on this phone, and the poster
  await h.loginOwner(page);
  await page.goto(h.base + '/comptoir/reglages/appli');
  const alerts = page.getByRole('switch', { name: /Sonner quand ça bouge/ });
  await alerts.click();
  await h.expectText(page, 'Ce téléphone sonne même Comptoir fermé.');
  must((await alerts.getAttribute('aria-checked')) === 'true', 'the team’s switch did not stay on');
  must(await page.locator('.poster .po-qr svg').isVisible(), 'no QR code on the poster');
  await noSideScroll(page, '/comptoir/reglages/appli');
  await h.shot(page, 'app-team');
};
