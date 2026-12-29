// Temporary probe (29 Dec 2026): which city does the home search suggest, and where does it go? Never merge.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked } = require('./guard');
const { HomePage } = require('./pages/home');
for (const city of ['(none chosen)', 'Karachi'])
  for (const word of ['dermatologist', 'neurologist', 'pediatrician'])
    test(`probe home search ${city} ${word}`, async ({ page }, info) => {
      const log = (...a) => console.log('PROBE', info.project.name, city, word, '|', ...a);
      await page.waitForTimeout(8000);
      await captureAndSilenceBeacons(page);
      const home = new HomePage(page);
      await skipIfBlocked(page, await home.open());
      await home.acceptCookies();
      if (city === 'Karachi') await home.chooseCity(city);
      log('city shown:', JSON.stringify(await home.currentCity()));
      await home.search(word);
      const s = home.suggestions.filter({ hasText: new RegExp(`^\\s*${word}\\s*-\\s*in\\b`, 'i') }).first();
      await s.waitFor({ timeout: 15000 });
      log('suggestions:', JSON.stringify((await home.suggestions.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())));
      log('html:', (await s.evaluate((e) => e.outerHTML)).replace(/\s+/g, ' ').slice(0, 500));
      await s.click();
      await page.waitForURL(/\/doctors\//, { timeout: 30000, waitUntil: 'domcontentloaded' });
      log('lands on:', new URL(page.url()).pathname, '|', JSON.stringify(((await page.locator('h1').first().innerText().catch(() => '')) || '').trim()));
    });
