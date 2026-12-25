// TEMPORARY PROBE (25 Dec 2026), not for merging: records which requests fail when the medicine search,
// listing filters and booking times do not load. Read-only: order/booking requests are stopped.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders } = require('./guard');
const clean = (u) => u.replace(/__cf_chl[^&]*/g, 'cf').slice(0, 170);
const PAGES = [
  ['medicine search', '/medicines?letter=all&search=panadol'],
  ['medicines', '/medicines'],
  ['listing', '/doctors/lahore/pediatrician'],
  ['listing fee filter', '/doctors/lahore/pediatrician?fee=0%3A500'],
  ['listing karachi today', '/doctors/karachi/gastroenterologist?available=today'],
  ['profile slots', '/doctors/lahore/gynecologist/prof-dr-shamayela-hanif'],
  ['labs', '/labs'],
  ['surgery dvt', '/surgeries/venous-thrombectomy-dvt'],
  ['surgery carotid', '/surgeries/carotid-endarterectomy'],
];
for (const [name, path] of PAGES) {
  test(`probe ${name}`, async ({ page, context }, info) => {
    await captureAndSilenceBeacons(page);
    await blockOrders(page);
    await page.waitForTimeout(2500);
    const rows = [];
    page.on('response', (r) => { const u = r.url(); if (/marham\.pk/.test(u) && (r.status() >= 400 || /\/api\/|_rsc/.test(u))) rows.push(`${r.status()} ${r.request().method()} ${clean(u)} cf-mitigated=${r.headers()['cf-mitigated'] || '-'}`); });
    page.on('pageerror', (e) => rows.push(`pageerror ${String(e.message).slice(0, 160)}`));
    page.on('requestfailed', (r) => { if (/marham\.pk/.test(r.url())) rows.push(`failed ${r.method()} ${clean(r.url())} ${r.failure() && r.failure().errorText}`); });
    const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    if (name === 'medicines') {
      const b = page.getByRole('searchbox', { name: 'Search medicines' });
      if (await b.count()) { await b.first().click(); await b.first().pressSequentially('panadol', { delay: 80 }); await page.waitForTimeout(4000); }
    }
    if (name === 'listing') { await page.getByRole('button', { name: /^today$/i }).first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(4000); }
    if (name === 'profile slots') { await page.getByRole('button', { name: /book appointment/i }).locator('visible=true').first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(8000); }
    const text = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
    const flags = ['Something went wrong', 'No doctors matched', 'No open times', 'No medicines found', 'Web server is down', 'security verification'].filter((s) => text.includes(s));
    console.log(`PROBE [${info.project.name}] ${name}: page ${res && res.status()} final ${clean(page.url())} flags=${JSON.stringify(flags)} text="${text.slice(0, 160).replace(/\+?\d{10,}/g, '#')}"`);
    [...new Set(rows)].slice(0, 25).forEach((r) => console.log(`PROBE    ${name}: ${r}`));
  });
}
