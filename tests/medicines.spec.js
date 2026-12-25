// TEMPORARY PROBE (25 Dec 2026), not for merging: records which requests fail when the medicine search,
// listing filters and booking times do not load. Read-only: order/booking requests are stopped.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders } = require('./guard');
const clean = (u) => u.replace(/__cf_chl[^&]*/g, 'cf').slice(0, 170);
const PAGES = [
  ['medicine search', '/medicines?letter=all&search=panadol'],
  ['peds lahore fee', '/doctors/lahore/pediatrician?fee=0%3A500'],
  ['new profile slots shamayela', '/doctors/lahore/gynecologist/prof-dr-shamayela-hanif'],
  ['new profile slots ehsan test', '/doctors/lahore/dermatologist/prof-dr-ehsan-bhatti-testing-account'],
  ['lab collection', '/labs/tests/cbc-test-price'],
  ['surgery dvt', '/surgeries/venous-thrombectomy-dvt'],
];
const BOOK = '/labs/marham-lab/book';
const cookieFor = (path) => `ab_${path.split('/').pop().replace(/^(asst-prof-dr|assoc-prof-dr|prof-dr|dr)-/, '')}`;
for (const [name, path] of PAGES) {
  test(`probe ${name}`, async ({ page, context }, info) => {
    await captureAndSilenceBeacons(page);
    await blockOrders(page);
    await page.waitForTimeout(2500);
    const rows = [];
    page.on('response', (r) => { const u = r.url(); if (/marham\.pk/.test(u) && (r.status() >= 400 || /\/api\/|_rsc/.test(u))) rows.push(`${r.status()} ${r.request().method()} ${clean(u)} cf-mitigated=${r.headers()['cf-mitigated'] || '-'}`); });
    page.on('pageerror', (e) => rows.push(`pageerror ${String(e.message).slice(0, 160)}`));
    page.on('requestfailed', (r) => { if (/marham\.pk/.test(r.url())) rows.push(`failed ${r.method()} ${clean(r.url())} ${r.failure() && r.failure().errorText}`); });
    if (/shamayela|ehsan/.test(name)) { try { await context.addCookies([{ name: cookieFor(path), value: 'new', domain: 'www.marham.pk', path: '/' }]); } catch (e) { console.log('PROBE cookie', e.message); } }
    const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    if (name === 'medicines') {
      const b = page.getByRole('searchbox', { name: 'Search medicines' });
      if (await b.count()) { await b.first().click(); await b.first().pressSequentially('panadol', { delay: 80 }); await page.waitForTimeout(4000); }
    }
    if (name === 'listing') { await page.getByRole('button', { name: /^today$/i }).first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(4000); }
    if (/slots/.test(name)) { await page.getByRole('button', { name: /book appointment|choose clinic/i }).locator('visible=true').first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(8000); }
    if (name === 'lab collection') { await page.locator(`a[href="${BOOK}"]`).locator('visible=true').first().click({ timeout: 8000 }).catch((e) => rows.push('click ' + e.message.slice(0, 80))); await page.waitForTimeout(8000); const m = (await page.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' '); console.log(`PROBE [${info.project.name}] lab page text: ${m.slice(0, 900)}`); }
    const text = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
    const flags = ['Something went wrong', 'No doctors matched', 'No open times', 'No medicines found', 'Web server is down', 'security verification'].filter((s) => text.includes(s));
    console.log(`PROBE [${info.project.name}] ${name}: page ${res && res.status()} final ${clean(page.url())} flags=${JSON.stringify(flags)} text="${text.slice(0, 160).replace(/\+?\d{10,}/g, '#')}"`);
    [...new Set(rows)].slice(0, 25).forEach((r) => console.log(`PROBE    ${name}: ${r}`));
  });
}
