// TEMPORARY PROBE 2 (26 Dec 2026), not for merging. Read-only: nothing is typed, nothing is submitted.
// 1. Load More with the real test's own steps, with and without the order blocker, on 3 listings.
// 2. Times per clinic on the OLD booking page for two doctors whose clinics show none on the new one.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders, skipIfBlocked } = require('./guard');
const { ListingPage } = require('./pages/listing');
const clean = (u) => u.replace(/__cf_chl[^&]*/g, 'cf').slice(0, 170);
const L = '/doctors/lahore/pediatrician';
for (const [label, path, block] of [['as in test 1', L, 0], ['as in test 2', L, 0], ['as in test 3', L, 0], ['with blocker', L, 1], ['karachi gastro', '/doctors/karachi/gastroenterologist', 0], ['lahore uro', '/doctors/lahore/urologist', 0]]) {
  test(`probe load more ${label}`, async ({ page }, info) => {
    await captureAndSilenceBeacons(page); if (block) await blockOrders(page);
    const rows = [];
    page.on('response', (r) => { const q = r.request(); if (/marham\.pk/.test(r.url()) && (/page=2/.test(r.url()) || q.isNavigationRequest() || r.status() >= 400)) rows.push(`${r.status()} ${q.isNavigationRequest() ? 'FULL PAGE' : q.resourceType()} ${clean(r.url())} cf=${r.headers()['cf-mitigated'] || '-'}`); });
    page.on('pageerror', (e) => rows.push(`pageerror ${String(e.message).slice(0, 140)}`));
    const listing = new ListingPage(page);
    const res = await listing.open(path); await skipIfBlocked(page, res); await listing.expectLoaded();
    const before = (await listing.readCards()).map((c) => c.name);
    await page.evaluate(() => { window.__same = 1; });
    await listing.tapLoadMore().catch((e) => rows.push('tap ' + e.message.slice(0, 80)));
    await page.waitForTimeout(3000);
    const after = (await listing.readCards()).map((c) => c.name);
    const same = await page.evaluate(() => window.__same === 1);
    console.log(`PROBE [${info.project.name}] load more ${label}: ${before.length} -> ${after.length}, first doctors kept ${before.filter((n) => after.includes(n)).length}, page reloaded ${!same}, url ${clean(page.url())}`);
    [...new Set(rows)].slice(0, 10).forEach((r) => console.log(`PROBE    ${label}: ${r}`));
  });
}
for (const path of require('./urls').AB_PROFILES.filter((p) => /kanwal|shazia-jatoi/.test(p))) {
  test(`probe old times ${path}`, async ({ page, context }, info) => {
    await captureAndSilenceBeacons(page); await blockOrders(page);
    await context.addCookies([{ name: `ab_${path.split('/').pop().replace(/^(asst-prof-dr|assoc-prof-dr|prof-dr|dr)-/, '')}`, value: 'legacy', domain: 'www.marham.pk', path: '/' }]);
    const res = await page.goto(path + '/callcenter', { waitUntil: 'domcontentloaded' }); await skipIfBlocked(page, res);
    await page.waitForTimeout(3000);
    const cards = page.locator('.card-hospital'); const n = await cards.count();
    for (let i = 0; i < Math.min(n, 6); i++) {
      await cards.nth(i).click({ timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(3500);
      const said = (await cards.nth(i).innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 110);
      const opt = async (s) => page.locator(s + ' option').evaluateAll((os) => os.map((o) => o.textContent.trim()));
      const d = await opt('#days_slots'); const t = await opt('#time_slots');
      console.log(`PROBE [${info.project.name}] OLD ${path.split('/').pop()} ${i + 1}/${n} "${said}": days ${d.length} (${d.slice(0, 3).join(', ')}), times ${t.length} (${t.slice(0, 3).join(', ')})`);
    }
  });
}
