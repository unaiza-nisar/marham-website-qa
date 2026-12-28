// TEMPORARY PROBE 2, not for merging: hospital specialty links, Load More and Book. Read-only.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders } = require('./guard');
const T = '/hospitals/karachi/taj-medical-complex/saddar';
const s = T.split('/');
const NAMES = [s[3], s.slice(3).join('-'), s.slice(2).join('-'), 'hosp-' + s.slice(2).join('-'), 'hospital-' + s.slice(2).join('-')];
async function go(page, context, v, path) {
  await captureAndSilenceBeacons(page); const stopped = await blockOrders(page);
  for (const n of NAMES) await context.addCookies([{ name: `ab_${n}`, value: v, domain: 'www.marham.pk', path: '/' }]);
  const r = await page.goto(path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500); return { r, stopped };
}
const txt = (page, sel) => page.locator(sel).evaluateAll((es) => es.map((e) => `${e.getClientRects().length ? '' : '(hidden)'}${e.tagName}#${e.id}.${String(e.className).slice(0, 60)}[${e.getAttribute('href') || e.getAttribute('data-hospitalid') || ''}] ${(e.innerText || e.value || '').replace(/\s+/g, ' ').slice(0, 140)}`));

const CK = 'ab_hosp-karachi-taj-medical-complex-saddar';
const log = (info, w) => (x) => console.log(`PROBE [${info.project.name}] ${w} | ${x}`);
async function visit(page, context, v, path) { await context.addCookies([{ name: CK, value: v, domain: 'www.marham.pk', path: '/' }]); await page.goto(path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000); }
test('new: specialties and load more', async ({ page, context }, info) => {
  test.setTimeout(100000); const L = log(info, 'new');
  await captureAndSilenceBeacons(page); const stopped = await blockOrders(page);
  await page.route((u) => u.pathname === T, (r) => { const q = r.request(); if (q.method() === 'POST') L(`POST next-action=${q.headers()['next-action']} body=${(q.postData() || '').slice(0, 200)}`); return q.method() === 'POST' && q.headers()['next-action'] ? r.continue() : r.fallback(); });
  await visit(page, context, 'new', T);
  L('spec html ' + await page.locator('a[href$="/saddar/cardiologist"]').first().evaluate((e) => { let c = e; for (let i = 0; i < 4; i++) c = c.parentElement; const st = []; for (let x = e, i = 0; i < 6; i++, x = x.parentElement) { const g = getComputedStyle(x), b = x.getBoundingClientRect(); st.push(`${x.tagName}.${x.className} d=${g.display} v=${g.visibility} cv=${g.contentVisibility} h=${b.height} w=${b.width} o=${g.overflow}`); } return st.join(' | ') + ' HTML ' + c.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '').slice(0, 900); }).catch((e) => e.message));
  L('n spec links ' + await page.locator('a[href*="/saddar/"]').evaluateAll((es) => es.map((e) => `${e.textContent}:${e.checkVisibility()}`).join(',')));
  const names = async () => (await page.locator('[class*="doctor-card-module__"][class*="__card"] h3').allTextContents()).map((x) => x.trim());
  L('before ' + (await names()).join(';'));
  await page.getByRole('link', { name: /load more/i }).click(); await page.waitForTimeout(6000);
  L(`after ${page.url()} ${(await names()).join(';')}`); L('stopped ' + stopped);
  await page.goto(T, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);
  L('again next=' + /\/_next\//.test(await page.content()) + ' title=' + await page.title() + ' url=' + page.url() + ' links=' + await page.locator('a[href*="/saddar/"]').count());
});
test('legacy: book', async ({ page, context }, info) => {
  test.setTimeout(150000); const L = log(info, 'legacy');
  await captureAndSilenceBeacons(page); const stopped = await blockOrders(page);
  const dc = page.locator('.shadow-card:has(a[href$="/callcenter"])');
  const state = () => page.evaluate(() => { try { return { h: String(hospitalId), f: doctorHospitals[String(hospitalId)][0].docFee, n: doctorHospitals[String(hospitalId)][0].hospitalName, btn: document.querySelector('#book_now').value }; } catch (e) { return String(e); } });
  for (const i of [0, 2]) {
    await visit(page, context, 'legacy', T); L(`cards ${await dc.count()}`);
    await dc.nth(i).locator('a[href$="/callcenter"]').locator('visible=true').first().click(); await page.waitForTimeout(5000);
    L(`button ${i} url=${page.url()} state=${JSON.stringify(await state())} next=${/\/_next\//.test(await page.content())}`);
  }
  await visit(page, context, 'legacy', T);
  const row = dc.first().locator('[data-hospitalid="106"]').locator('visible=true').first();
  await row.click({ position: { x: 20, y: 60 } }).catch((e) => L(e.message.slice(0, 300))); await page.waitForTimeout(5000);
  L(`row url=${page.url()} state=${JSON.stringify(await state())}`);
  L('row modals ' + (await page.locator('.modal').evaluateAll((ms) => ms.map((m) => `#${m.id} display=${getComputedStyle(m).display} ${m.innerText.replace(/\s+/g, ' ').slice(0, 700)}`))).join(' ;; '));
  L('row modal html ' + (await page.locator('#selectApoointmentOrOcModal').evaluate((m) => m.outerHTML.replace(/<(style|script|svg)[\s\S]*?<\/\1>/g, '').replace(/\s+/g, ' ').slice(0, 5000)).catch((e) => e.message)));
  L('fn ' + await page.evaluate(() => String(window.openModalSelectAppointmentOrOc).slice(0, 2500)));
  L('stopped ' + stopped);
});
test('city: load more', async ({ page }, info) => {
  const L = log(info, 'city'); await captureAndSilenceBeacons(page); const stopped = await blockOrders(page);
  await page.goto('/hospitals/lahore', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);
  const names = async () => (await page.locator('a.hosp_list_selected_hosp_name').allInnerTexts()).join(';');
  L('before ' + await names()); const reqs = []; page.on('request', (r) => { if (/marham\.pk\/(api|hosp)/.test(r.url())) reqs.push(r.method() + ' ' + r.url()); });
  await page.locator('#load_more_hospitals').click(); await page.waitForTimeout(5000); L(`after ${page.url()} ${await names()} reqs ${reqs} stopped ${stopped}`);
  L('card ' + await page.locator('a.hosp_list_selected_hosp_name').first().evaluate((e) => { let c = e; while (c && !/card/.test(c.className)) c = c.parentElement; return (c || e).outerHTML.replace(/\s+/g, ' ').slice(0, 2500); }));
});
