// Medicines on the NEW site, on phone and desktop: search, a medicine page, and the order form.
// Mapped on the live site on 13 Dec 2026.
//
// SAFETY: no medicine order is ever placed.
// - blockOrders() stops every POST/PUT/PATCH/DELETE to marham.pk before it leaves the browser.
// - On /medicines/delivery the only Submit is on the EMPTY form (to see the error messages).
//   No name, phone number or address is typed.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders } = require('./guard');
const { markBug } = require('./mark');

const MED = '/medicines/panadol-tablet';
const ORDER = '/medicines/delivery';

let stopped;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  stopped = await blockOrders(page);
});
test.afterEach(async () => {
  expect(stopped, 'no order request was sent').toEqual([]);
});

const searchBox = (page) => page.getByRole('searchbox', { name: 'Search medicines' });
const medLinks = (page, re) => page.locator('a[href^="/medicines/"]').locator('visible=true').filter({ hasText: re });

test('medicine search: typing suggests medicines and Search lists them', async ({ page }) => {
  const res = await page.goto('/medicines', { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await expect(page.locator('h1').first()).toHaveText(/medicine/i);
  await searchBox(page).click();
  await searchBox(page).pressSequentially('panadol', { delay: 80 });
  await expect.poll(() => medLinks(page, /panadol/i).count(), { message: 'suggestions appear while typing', timeout: 8000 })
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/[?&]search=panadol/);
  const results = medLinks(page, /panadol/i);
  expect(await results.count(), 'Search lists Panadol medicines').toBeGreaterThan(0);
  await results.filter({ hasText: /^Panadol Tablet/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`${MED}$`));
  await expect(page.locator('h1').first()).toHaveText(/panadol/i);
});

test('medicine search: no match says so', async ({ page }, info) => {
  const res = await page.goto('/medicines?letter=all&search=qqzzxxw', { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  const msg = page.getByText(/no medicines found/i).first();
  const shown = await msg.isVisible().catch(() => false);
  if (!shown) await markBug(page, info, page.locator('main'), 'No message when a medicine search finds nothing');
  expect(shown, '"No medicines found" is shown').toBe(true);
});

test('medicine page: has a heading, a prescription note and a way to order', async ({ page }, info) => {
  const res = await page.goto(MED, { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await expect(page.locator('h1').first()).toHaveText(/panadol/i);
  await expect(page.locator('a[href="#prescription-requirement"]').first(), 'a link to the prescription note').toBeAttached();
  const order = page.locator(`a[href*="${ORDER}"]`).locator('visible=true');
  expect(await order.count(), 'the page links to the order form').toBeGreaterThan(0);
  // Where the first order link sits on the phone (recorded, not judged).
  const box = await order.first().boundingBox();
  info.annotations.push({ type: 'first_order_link_y', description: `${box ? Math.round(box.y) : '?'} px` });
  await order.first().click();
  await expect(page).toHaveURL(new RegExp(`${ORDER}`));
});

test('medicine order form: an empty Submit shows what is missing and sends nothing', async ({ page }, info) => {
  const res = await page.goto(ORDER, { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await expect(page.locator('h1').first()).toHaveText(/order medicine/i);
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  const body = await page.locator('main').innerText();
  for (const [what, re] of [
    ['medicines or prescription', /prescription is required|write your medicines/i],
    ['patient name', /please enter name/i],
    ['phone number', /please enter phone number/i],
    ['city', /please select city/i],
    ['address', /please enter address/i],
  ]) {
    expect.soft(body, `an error for the missing ${what}`).toMatch(re);
  }
  // City list: home delivery is in Pakistan. On 13 Dec the list also had cities in Turkey and
  // Saudi Arabia (shared city table); flagged as a soft finding.
  const city = page.getByRole('combobox', { name: /city/i }).or(page.locator('select')).first();
  const options = await city.evaluate((s) => [...s.options].map((o) => o.text.trim()));
  expect(options, 'Lahore is a choice').toContain('Lahore');
  const foreign = options.filter((o) => /^(Istanbul|Izmir|Kayseri|Konya|Ankara|Riyadh|Jeddah|Dubai|Doha)$/i.test(o));
  info.annotations.push({ type: 'cities', description: `${options.length - 1} cities; outside Pakistan: ${foreign.join(', ') || 'none'}` });
  if (foreign.length) await markBug(page, info, city, `Delivery city list includes cities outside Pakistan: ${foreign.join(', ')}`);
  expect.soft(foreign, 'only cities Marham delivers to').toEqual([]);
});
