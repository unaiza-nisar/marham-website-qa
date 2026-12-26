// TEMPORARY PROBE (26 Dec 2026), not for merging. Read-only: order/booking requests are stopped.
// 1. Load More on the phone listing: tapped at once and after the page has settled.
// 2. What the request for booking times answers for two doctors.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders } = require('./guard');
const CARD = '[class*="doctor-card-module__"][class*="__card"]';
const clean = (u) => u.replace(/__cf_chl[^&]*/g, 'cf').slice(0, 170);
const names = (page) => page.locator(CARD).evaluateAll((cs) => cs.map((c) => ((c.querySelector('[class*="__name"]:not([class*="nameRow"])') || {}).textContent || '').trim()));

for (const [label, wait] of [['at once', 0], ['at once again', 0], ['after 2 s', 2000], ['after 6 s', 6000], ['after 6 s again', 6000]]) {
  test(`probe load more ${label}`, async ({ page }, info) => {
    await captureAndSilenceBeacons(page); await blockOrders(page);
    const rows = [];
    await page.goto('/doctors/lahore/pediatrician', { waitUntil: 'domcontentloaded' });
    await page.locator(CARD).first().waitFor();
    if (wait) await page.waitForTimeout(wait);
    page.on('response', (r) => { const q = r.request(); if (/marham\.pk/.test(r.url()) && (q.isNavigationRequest() || /page=2|_rsc/.test(r.url()))) rows.push(`${r.status()} ${q.isNavigationRequest() ? 'FULL PAGE' : q.resourceType()} ${clean(r.url())} cf=${r.headers()['cf-mitigated'] || '-'}`); });
    const before = await names(page);
    await page.getByRole('link', { name: /load more/i }).click();
    await page.waitForURL(/[?&]page=2\b/, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(6000);
    const after = await names(page);
    const kept = before.filter((n) => after.includes(n)).length;
    const text = (await page.locator('main').innerText().catch(() => '')).match(/Showing[^\n]*/);
    console.log(`PROBE [${info.project.name}] load more ${label}: before ${before.length} (${before[0]}), after ${after.length} (${after[0]}), first doctors kept ${kept}, "${text}", url ${clean(page.url())}, prev link ${await page.getByRole('link', { name: /previous|load previous/i }).count()}`);
    [...new Set(rows)].filter((r) => /page=2|FULL/.test(r)).slice(0, 8).forEach((r) => console.log(`PROBE    ${label}: ${r}`));
  });
}
const cookieFor = (path) => `ab_${path.split('/').pop().replace(/^(asst-prof-dr|assoc-prof-dr|prof-dr|dr)-/, '')}`;
for (const path of require('./urls').AB_PROFILES.filter((p) => /kanwal|shazia-jatoi|shamayela/.test(p))) {
  test(`probe times ${path}`, async ({ page, context }, info) => {
    await captureAndSilenceBeacons(page); await blockOrders(page);
    await context.addCookies([{ name: cookieFor(path), value: 'new', domain: 'www.marham.pk', path: '/' }]);
    const rows = [];
    page.on('response', async (r) => { if (/available-slots/.test(r.url())) { const b = (await r.text().catch(() => '')).replace(/\s+/g, ' '); rows.push(`${r.status()} ${clean(r.url())} cf=${r.headers()['cf-mitigated'] || '-'} post=${(r.request().postData() || '').slice(0, 120)} body(${b.length})=${b.slice(0, 260)}`); } });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: /^book appointment$/i }).locator('visible=true').first().click({ timeout: 8000 }).catch((e) => rows.push('click ' + e.message.slice(0, 80)));
    await page.waitForTimeout(6000);
    const radios = page.getByRole('radio');
    const n = await radios.count();
    for (let i = 0; i < Math.min(n, 6); i++) {
      await radios.nth(i).click({ timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(4000);
      const said = (await radios.nth(i).innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90);
      const days = await page.getByRole('button', { name: /\b[1-9]\d*\s+slots?\b/i }).count();
      const none = await page.getByRole('alert').filter({ hasText: /no open times/i }).count();
      console.log(`PROBE [${info.project.name}] times ${path.split('/').pop()} option ${i + 1}/${n} "${said}": days with slots ${days}, "No open times" ${none}`);
    }
    [...new Set(rows)].slice(0, 12).forEach((r) => console.log(`PROBE    times ${path.split('/').pop()}: ${r}`));
  });
}
