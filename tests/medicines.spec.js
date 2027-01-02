// TEMPORARY PROBE (2 Jan 2027), not for merging. Read-only GET requests: finds "Available from <date>" labels
// whose date is already past, and prints how the page was cached.
const { test } = require('./fixtures');
const { politeGet } = require('./guard');
const { isNewStack } = require('./html');
const L = ['dermatologist', 'gynecologist', 'psychiatrist', 'orthopedic-surgeon', 'psychologist'].flatMap((s) => ['lahore', 'karachi', 'islamabad'].map((c) => `/doctors/${c}/${s}`));
const PATHS = [...L, '/doctors/lahore/dermatologist/dr-sehrish-ashraf', '/doctors/lahore/dermatologist/dr-sehrish-ashraf/callcenter', '/doctors/lahore/pediatrician', '/doctors/lahore/neuro-physician',
  '/doctors/lahore/psychiatrist/dr-momina-testing', '/doctors/lahore/dermatologist/prof-dr-ehsan-bhatti-testing-account', '/doctors/lahore/pediatrician/dr-unaiza-nisar-testing-account', '/doctors/lahore/psychiatrist/asst-prof-dr-naseem-chaudhry'];
const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
test('probe past dates', async ({ request }, info) => {
  test.skip(info.project.name !== 'mobile'); test.setTimeout(240000);
  for (const p of PATHS) {
    const r = await politeGet(request, p); const h = r.headers(); const html = await r.text(); const t = text(html);
    const from = {}; for (const m of t.matchAll(/Available from ([A-Z][a-z]{2} \d{1,2})/g)) from[m[1]] = (from[m[1]] || 0) + 1;
    console.log(`PROBE ${p} ${r.status()} ${isNewStack(html) ? 'NEW' : 'OLD'} url=${r.url()} cache=${h['cf-cache-status'] || '-'} age=${h.age || '-'} cc=${h['cache-control'] || '-'} lm=${h['last-modified'] || '-'} from=${JSON.stringify(from)} today=${(t.match(/Available Today/g) || []).length}`);
    if (/dermatologist/.test(p)) for (const m of t.matchAll(/.{110}Available from [A-Z][a-z]{2} \d{1,2}/g)) console.log(`PROBE    ${m[0]}`);
  }
});
// 2 Jan 2027: what the home page specialty list, the city choice and "Load More" on an old listing get back. Reads only.
const { captureAndSilenceBeacons } = require('./ga4');
const { HomePage } = require('./pages/home');
const { OldListingPage } = require('./pages/old-listing');
function log(page, name, info) {
  const t0 = Date.now(); const clean = (u) => u.replace(/__cf_chl[^&]*/g, 'cf').slice(0, 170);
  page.on('response', (r) => { const u = r.url(); if (/marham\.pk/.test(u) && (r.status() >= 400 || ['xhr', 'fetch', 'document'].includes(r.request().resourceType()))) console.log(`PROBE [${info.project.name}] ${name} +${Date.now() - t0}ms ${r.status()} ${r.request().method()} ${clean(u)} cf=${r.headers()['cf-mitigated'] || '-'}`); });
  page.on('requestfailed', (r) => { if (/marham\.pk/.test(r.url())) console.log(`PROBE [${info.project.name}] ${name} failed ${r.method()} ${clean(r.url())} ${r.failure() && r.failure().errorText}`); });
}
for (const tile of ['Video Consultation', 'In-clinic Visit']) test(`probe home ${tile}`, async ({ page }, info) => {
  await captureAndSilenceBeacons(page); log(page, tile, info); const home = new HomePage(page);
  await home.open(); await home.acceptCookies();
  const r = await home.pickSpecialty(tile, 'pediatrician').catch((e) => `NO LIST ${e.message.split('\n')[0]}`);
  await page.waitForTimeout(3000); console.log(`PROBE [${info.project.name}] ${tile} RESULT ${r} url=${page.url().slice(0, 120)} title=${await page.title()}`);
});
test('probe home city', async ({ page }, info) => {
  await captureAndSilenceBeacons(page); log(page, 'city', info); const home = new HomePage(page);
  await home.open(); await home.acceptCookies(); const before = await home.currentCity();
  await home.chooseCity(/karachi/i.test(before) ? 'Islamabad' : 'Karachi').catch((e) => console.log(`PROBE city choose ${e.message.split('\n')[0]}`));
  for (const s of [5, 15]) { await page.waitForTimeout(s * 1000); const h = await page.locator('h1,h2,h3').evaluateAll((e) => e.map((x) => x.innerText.trim()).filter((t) => /doctors? in|in karachi|in islamabad/i.test(t)).slice(0, 6)); console.log(`PROBE [${info.project.name}] city RESULT before="${before}" now="${await home.currentCity()}" headings=${JSON.stringify(h)}`); }
});
test('probe old load more', async ({ page }, info) => {
  await captureAndSilenceBeacons(page); log(page, 'loadmore', info); const l = new OldListingPage(page);
  await l.open('/doctors/lahore/gynecologist'); await l.expectLoaded(); const a = (await l.readCards()).length;
  await l.loadMore.click();
  for (const s of [2, 6, 10]) { await page.waitForTimeout(s * 1000); console.log(`PROBE [${info.project.name}] loadmore RESULT ${a} -> ${(await l.readCards()).length} after +${s}s url=${page.url()}`); }
});
