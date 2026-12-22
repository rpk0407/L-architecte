// The opening plays at every entry, on the site and in the app (public/site.html night(), web/src/app/opening.ts): a
// booking link too (the sheet comes after it, a tap goes straight to it), and every return to the page. Booking from the
// app and coming back from it go without, so the two never run back to back.
export const name = 'the opening: every entry, the booking link, the app';
export const viewport = { width: 390, height: 844 };

const must = (ok, what) => { if (!ok) throw new Error(what); };
const COUNT = () => {
  window.__runs = 0;
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches('.hr-cut,.op-cut') || n.querySelector('.hr-cut,.op-cut'))) window.__runs++; })
    .observe(document, { childList: true, subtree: true });
};

export default async ({ h, page }) => {
  await page.context().addInitScript(COUNT);
  await page.context().addInitScript(() => { localStorage.setItem('lx-install', String(Date.now())); localStorage.setItem('lx-guide', '1'); });
  const runs = () => page.evaluate(() => window.__runs);
  const played = async (n, what) => { await page.waitForFunction((k) => window.__runs >= k, n, { timeout: 8000 }).catch(() => { throw new Error('no opening: ' + what); }); };
  const over = () => page.waitForFunction(() => !document.querySelector('.hr-cut, .op.on'), null, { timeout: 8000 });
  // away for a moment, then back: a phone switched to a message and back
  const awayAndBack = () => page.evaluate(() => {
    for (const v of ['hidden', 'visible']) { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }
  });

  await page.goto(h.base + '/');
  await played(1, 'the first visit');
  must(!(await page.locator('.ck').count()), 'the cookie notice covers the opening');
  await over();
  await page.locator('.ck').waitFor();
  await awayAndBack();
  await played(2, 'back after a moment');
  must(!(await page.locator('.ck').isVisible()), 'the cookie notice sits over the opening played again');
  await over();
  await page.locator('.ck').waitFor();
  await page.reload();
  await played(1, 'a reload');

  // a booking link: the opening first, then the sheet; once it is closed the address is an ordinary one again
  await page.goto(h.base + '/?reserver');
  await played(1, 'a booking link');
  must(!(await page.locator('.bk.open').count()), 'the sheet covers the opening');
  await page.locator('.bk.open').waitFor({ timeout: 9000 });
  await page.locator('#bk-x').click();
  await page.waitForFunction(() => !/reserver/.test(location.search));
  await page.reload();
  await played(1, 'a reload after booking');
  must(!(await page.locator('.bk.open').count()), 'the sheet came back on a reload');

  // a tap during the opening goes straight to the booking
  await page.goto(h.base + '/?reserver');
  await played(1, 'a booking link again');
  const t0 = Date.now();
  await page.mouse.click(195, 400);
  await page.locator('.bk.open').waitFor({ timeout: 1500 });
  must(Date.now() - t0 < 1500, 'a tap did not go straight to the booking');

  // the app: on opening, on return; a tap ends it
  await page.goto(h.base + '/app');
  await played(1, 'the app opened');
  await page.locator('#op').click();
  must(await page.evaluate(() => document.getElementById('op').hidden), 'a tap did not end the app’s opening');
  await awayAndBack();
  await played(2, 'the app come back to');
  await over();

  // from the app into a booking and back: no second opening on the way
  await page.locator('.ap-book').click();
  await page.locator('.bk.open').waitFor({ timeout: 9000 });
  must((await runs()) === 0, 'the app’s « Réserver » played the site’s opening too');
  await page.locator('#bk-x').click();
  await page.waitForURL(/\/app$/);
  await page.locator('.ap-top').waitFor();
  await page.waitForTimeout(600);
  must((await runs()) === 0, 'coming back from the booking played the opening again');
};
