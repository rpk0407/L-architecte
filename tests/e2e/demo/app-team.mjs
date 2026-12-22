// A barber's own app, on his linked phone: the card that sets it up, his name and colour on the home-screen icon, his
// alerts and what rings them; the gérant sees he is ready; without network the team app says its own words.
import { PUSH_STAND_IN } from './app.mjs';

export const name = 'app: a barber’s own, set up from his home, his switches, who is ready, offline';
export const viewport = { width: 390, height: 844 };

const must = (ok, what) => { if (!ok) throw new Error(what); };
const noSideScroll = async (page, where) => must(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), where + ': the page scrolls sideways');

export default async ({ h, page }) => {
  await page.context().addInitScript(PUSH_STAND_IN);
  await h.setup();
  const boot = (await h.api('/api/v1/bootstrap')).json;
  const jkut = boot.staff.find((x) => x.name === 'JKut');
  const link = await h.api('/api/v1/staff/' + jkut.id + '/phone-link', { method: 'POST', headers: { origin: h.base }, body: {} });
  must(link.status === 200, 'no phone link: ' + link.text);

  await page.goto(h.base + '/comptoir/lier/' + link.json.url.split('/').pop());
  await page.getByRole('button', { name: 'Lier mon téléphone' }).click();
  await page.locator('.keypad').waitFor({ timeout: 8000 });
  await page.keyboard.type('2468');
  await page.keyboard.press('Enter');
  await page.locator('#page-title h1').waitFor({ timeout: 10000 });

  // the icon he would add now carries his name and colour
  const card = page.getByRole('region', { name: 'Ton appli' });
  await card.waitFor({ timeout: 8000 });
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').getAttribute('href'))).json());
  must(manifest.short_name === 'JKut' && manifest.start_url === '/comptoir', 'the manifest is not his: ' + JSON.stringify(manifest));
  const icon = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href'))).headers.get('content-type'));
  must(/image\/png/.test(icon || ''), 'his icon does not load');
  await card.getByRole('button', { name: 'Comment' }).click();
  await card.getByText(/Ajouter à l’écran d’accueil|Sur l’écran d’accueil/).waitFor();
  await noSideScroll(page, 'the card');
  await h.shot(page, 'team-setup');
  await card.getByRole('button', { name: 'Activer' }).click();
  await h.expectText(page, 'Ce téléphone sonne même Comptoir fermé.');
  await card.getByRole('button', { name: 'Activer' }).waitFor({ state: 'detached' });

  // what rings him, his own switches; the team's overview is not his
  await page.goto(h.base + '/comptoir/reglages/appli');
  const morning = page.getByRole('switch', { name: /Ma journée, le matin/ });
  await morning.waitFor();
  must((await morning.getAttribute('aria-checked')) === 'true', 'the morning summary is off by default');
  await morning.click();
  await h.expectText(page, 'Enregistré');
  await page.locator('[role="switch"][aria-checked="false"]', { hasText: 'Ma journée, le matin' }).waitFor();
  must(!(await page.getByRole('heading', { name: 'L’équipe est prête ?' }).count()), 'a barber sees the team’s overview');
  await noSideScroll(page, '/comptoir/reglages/appli');
  await h.shot(page, 'team-rings');

  // no network: the team app says so in its own words, never the client's
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.goto(h.base + '/comptoir/agenda');
  await h.expectText(page, 'Le Comptoir a besoin d’internet');
  must(!(await page.getByRole('link', { name: 'Appeler le salon' }).isVisible()), 'the team is told to call itself');
  await h.shot(page, 'team-offline');
  await page.context().setOffline(false);

  // the gérant, on his own phone
  const boss = await h.newPage({ viewport });
  await h.loginOwner(boss);
  await boss.goto(h.base + '/comptoir/reglages/appli');
  const row = boss.locator('.ap-team', { hasText: 'JKut' });
  await row.getByText('alertes actives').waitFor({ timeout: 8000 });
  await boss.locator('.ap-team', { hasText: 'Frank' }).getByText('pas encore').waitFor();
  await noSideScroll(boss, 'the overview');
  await h.shot(boss, 'team-ready');
};
