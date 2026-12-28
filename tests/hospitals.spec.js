// TEMPORARY PROBE 2, not for merging: hospital specialty links, Load More and Book. Read-only.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders } = require('./guard');
const T = '/hospitals/karachi/taj-medical-complex/saddar';
const s = T.split('/');
const NAMES = [s[3], s.slice(3).join('-'), s.slice(2).join('-'), 'hosp-' + s.slice(2).join('-'), 'hospital-' + s.slice(2).join('-')];
test('cookie', async ({ request }, info) => {
  if (info.project.name !== 'mobile') return;
  for (const n of NAMES) { const out = []; for (const v of ['new', 'legacy', 'new', 'legacy']) { const r = await request.get(T, { headers: { cookie: `ab_${n}=${v}` } }); out.push(`${v}>${r.headers()['x-ab-variant']}`); await new Promise((x) => setTimeout(x, 1500)); } console.log(`PROBE cookie ab_${n}: ${out}`); }
});
async function go(page, context, v, path) {
  await captureAndSilenceBeacons(page); const stopped = await blockOrders(page);
  for (const n of NAMES) await context.addCookies([{ name: `ab_${n}`, value: v, domain: 'www.marham.pk', path: '/' }]);
  const r = await page.goto(path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500); return { r, stopped };
}
const txt = (page, sel) => page.locator(sel).evaluateAll((es) => es.map((e) => `${e.getClientRects().length ? '' : '(hidden)'}${e.tagName}#${e.id}.${String(e.className).slice(0, 60)}[${e.getAttribute('href') || e.getAttribute('data-hospitalid') || ''}] ${(e.innerText || e.value || '').replace(/\s+/g, ' ').slice(0, 140)}`));
for (const v of ['new', 'legacy']) {
  const card = v === 'new' ? '[class*="doctor-card-module__"][class*="__card"]' : '.shadow-card';
  test(`filter ${v}`, async ({ page, context }, info) => {
    test.setTimeout(120000); const L = (x) => console.log(`PROBE [${info.project.name}] filter ${v} | ${x}`);
    const { stopped } = await go(page, context, v, T);
    L('before ' + (await txt(page, `${card} h3`)).join(' ; ').slice(0, 900));
    const more = page.locator('a,button').filter({ hasText: /load more|view all|show more/i }); L('more: ' + (await txt(page, 'a[href*="page="]')).join(' ; ') + ' || ' + (await more.evaluateAll((es) => es.map((e) => e.outerHTML.slice(0, 300)))).join(' ; '));
    const reqs = []; page.on('request', (r) => { if (/marham\.pk/.test(r.url()) && !/static|\.(js|css|webp|svg|png|jpg|woff2)/.test(r.url())) reqs.push(`${r.method()} ${r.url().slice(0, 200)}`); });
    if (await more.count()) { await more.locator('visible=true').first().click({ timeout: 8000 }).catch((e) => L('click ' + e.message.slice(0, 100))); await page.waitForTimeout(6000); L(`after more url=${page.url()} cards=${await page.locator(`${card} h3`).count()} names=${(await page.locator(`${card} h3`).allTextContents()).map((x) => x.trim()).join(';')}`); L('reqs ' + reqs.join(' ; ')); }
    await page.goto(T, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2000);
    for (const sp of ['cardiologist', 'eye-surgeon']) {
      await page.goto(T, { waitUntil: 'domcontentloaded' });
      await page.locator(`a[href$="/saddar/${sp}"]`).locator('visible=true').first().click(); await page.waitForTimeout(5000);
      L(`${sp} url=${page.url()} title=${await page.title()} next=${/\/_next\//.test(await page.content())} h=${(await txt(page, 'h1,h2')).slice(0, 4).join(' ; ')}`);
      L(`${sp} cards ${(await page.locator(card).evaluateAll((cs) => cs.map((c) => (c.innerText || c.textContent).replace(/\s+/g, ' ').slice(0, 110)))).join(' ;; ').slice(0, 1800)}`);
      L(`${sp} othercards new=${await page.locator('[class*="doctor-card-module__"][class*="__card"]').count()} old=${await page.locator('.shadow-card').count()} robots=${await page.locator('meta[name=robots]').first().getAttribute('content').catch(() => '')} canon=${await page.locator('link[rel=canonical]').first().getAttribute('href').catch(() => '')}`);
      L(`${sp} filters ${(await txt(page, 'main select, select, a[class*="speciality"]')).slice(0, 12).join(' ; ')}`);
    }
    L('stopped ' + stopped.join(';'));
  });
  test(`book ${v}`, async ({ page, context }, info) => {
    test.setTimeout(120000); const L = (x) => console.log(`PROBE [${info.project.name}] book ${v} | ${x}`);
    const { stopped } = await go(page, context, v, T);
    L('first card links ' + (await page.locator(card).first().locator('a,[onclick]').evaluateAll((es) => es.map((e) => `${e.getClientRects().length ? '' : '(hidden)'}${(e.innerText || '').replace(/\s+/g, ' ').slice(0, 60)} -> ${e.getAttribute('href') || e.getAttribute('onclick')}`))).join(' ; '));
    const b = page.locator(card).first().getByText(/^\s*book appointment\s*$/i).locator('visible=true').first();
    await b.click({ timeout: 8000 }).catch((e) => L('click ' + e.message.slice(0, 200))); await page.waitForTimeout(8000);
    L(`url=${page.url()} title=${await page.title()} next=${/\/_next\//.test(await page.content())}`);
    L('text ' + (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 2500));
    L('controls ' + (await txt(page, 'input,select,button,[role=radio],.card-hospital')).slice(0, 60).join(' ; '));
    L('checked ' + (await page.locator('input:checked,[aria-checked=true],[aria-selected=true],[aria-pressed=true]').evaluateAll((es) => es.map((e) => `${e.outerHTML.slice(0, 200)} :: ${(e.closest('label') || e).innerText || ''}`))).join(' ; '));
    L('old state ' + JSON.stringify(await page.evaluate(() => { try { return { h: String(hospitalId), f: doctorHospitals[String(hospitalId)][0].docFee, n: doctorHospitals[String(hospitalId)][0].hospitalName }; } catch (e) { return String(e); } })));
    if (v === 'legacy') {
      await page.goto(T, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);
      await page.locator(card).first().locator('[data-hospitalid="106"]').locator('visible=true').first().click({ timeout: 8000 }).catch((e) => L('row click ' + e.message.slice(0, 200))); await page.waitForTimeout(6000);
      L(`row url=${page.url()}`); L('row dialogs ' + (await txt(page, '.modal.show, [role=dialog], .modal')).join(' ; ').slice(0, 1500)); L('row controls ' + (await txt(page, '#days_slots,#time_slots,#patient_phone,#patient_name,#book_now,#hospital_name,.card-hospital')).join(' ; ').slice(0, 2500));
    }
    L('stopped ' + stopped.join(';'));
  });
}
