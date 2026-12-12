// Lab tests on the NEW site, on phone and desktop: find a test, filter, sort, add it and reach the
// home-collection form. Mapped on the live site on 13 Dec 2026. Selectors live in tests/pages/labs.js.
//
// SAFETY: no lab order is ever placed.
// - blockOrders() stops every POST/PUT/PATCH/DELETE to marham.pk before it leaves the browser.
// - The tests never press "Confirm collection" and never type a phone number.
// - The address typed in step 1 says "QA TEST"; it is never sent (step 2 is not confirmed).
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders } = require('./guard');
const { markBug } = require('./mark');
const { LabTestsPage, LabBookingPage } = require('./pages/labs');

const TESTS = '/labs/tests';
const BOOK = '/labs/marham-lab/book';

let labs;
let stopped;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  stopped = await blockOrders(page);
  labs = new LabTestsPage(page);
});

test.afterEach(async () => {
  // Nothing in these tests should try to send an order.
  expect(stopped, 'no order or booking request was sent').toEqual([]);
});

async function openTests(page) {
  const res = await labs.open(TESTS);
  await skipIfBlocked(page, res);
  await labs.expectLoaded();
}

test('labs home: links to tests and labs work', async ({ page }) => {
  const res = await page.goto('/labs', { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await expect(page.locator('h1').first(), 'the page has a heading').toHaveText(/lab/i);
  const testLinks = page.locator('a[href^="/labs/tests/"]');
  const labLinks = page.locator('a[href^="/labs/"]:not([href^="/labs/tests"])');
  expect(await testLinks.count(), 'popular tests are linked').toBeGreaterThan(3);
  expect(await labLinks.count(), 'labs are linked').toBeGreaterThan(1);
  const all = page.locator('a[href="/labs/tests"]').locator('visible=true').first();
  await expect(all, '"View all tests" is shown').toBeVisible();
  await all.click();
  await expect(page).toHaveURL(/\/labs\/tests$/);
  await expect(page.locator('h1').first()).toHaveText(/lab test/i);
});

test('lab tests: the list shows names, prices and an Add button', async ({ page }, info) => {
  await openTests(page);
  const cards = await labs.readCards();
  const { total } = await labs.countLabel();
  info.annotations.push({ type: 'tests_listed', description: `${cards.length} shown of ${total}` });
  expect(cards.length, 'at least 10 tests on the first screen of the list').toBeGreaterThanOrEqual(10);
  expect(total, 'the count above the list is shown').toBeGreaterThanOrEqual(cards.length);
  const noPrice = cards.filter((c) => !c.price).map((c) => c.name);
  expect.soft(noPrice, 'every test shows a price').toEqual([]);
  // Tests done only at partner labs have no Add button: recorded, not judged.
  const noAdd = cards.filter((c) => !c.canAdd).map((c) => c.name);
  info.annotations.push({ type: 'without_add', description: noAdd.join(', ') || 'none' });
  expect(cards.filter((c) => c.canAdd).length, 'most tests can be added').toBeGreaterThan(cards.length / 2);
});

test('lab tests: searching a common name finds the test', async ({ page }, info) => {
  await openTests(page);
  // Patients type the everyday name ("blood cp"), not the lab name (CBC).
  await labs.typeSearch('blood cp');
  const names = (await labs.readCards()).map((c) => c.name);
  info.annotations.push({ type: 'blood_cp_results', description: names.join(', ') });
  expect(names, '"blood cp" finds CBC').toContainEqual(expect.stringMatching(/^CBC\b/));
  const { shown } = await labs.countLabel();
  expect(shown, 'the count above the list matches the results').toBe(names.length);
});

test('lab tests: a search with no match tells the patient', async ({ page }, info) => {
  await openTests(page);
  await labs.typeSearch('qqzzxxw');
  expect((await labs.readCards()).length, 'no tests shown for nonsense').toBe(0);
  // On 13 Dec the list said: We could not find “qqzzxxw”, then offered a call to the team.
  const msg = page.getByText(/could ?n[o’']t find|no (lab )?tests? (found|match)|nothing (found|matches)/i).locator('visible=true');
  const hasMsg = (await msg.count()) > 0;
  if (!hasMsg) {
    await markBug(page, info, labs.search, 'No message when a lab test search finds nothing');
  }
  expect.soft(hasMsg, 'the page says nothing was found').toBe(true);
  if (hasMsg) {
    // Where the message sits (recorded, not judged): on a phone it is below the filters.
    const box = await msg.first().boundingBox();
    info.annotations.push({ type: 'no_match_message_y', description: `${box ? Math.round(box.y) : '?'} px (screen ${(page.viewportSize() || {}).height} px)` });
  }
});

test('lab tests: category, "No fasting" and price sort work', async ({ page }) => {
  await openTests(page);
  // Category
  await labs.category('Thyroid and hormones').click();
  await expect.poll(async () => (await labs.countLabel()).shown, { message: 'the category narrows the list' })
    .toBeLessThan((await labs.countLabel()).total);
  await expect(page.locator('h2').first(), 'the list heading names the category').toHaveText(/thyroid/i);
  await labs.category('All').click();
  // No fasting
  await labs.noFasting.click();
  await page.waitForTimeout(800);
  const fasting = (await labs.readCards()).filter((c) => /fasting required/i.test(c.text)).map((c) => c.name);
  expect(fasting, '"No fasting" leaves no test that needs fasting').toEqual([]);
  await labs.noFasting.click();
  // Price: low to high
  await labs.sort.selectOption('price');
  await page.waitForTimeout(1000);
  const prices = (await labs.readCards()).map((c) => c.price).filter((p) => p != null);
  expect(prices.length).toBeGreaterThan(3);
  expect(prices, 'cheapest first').toEqual([...prices].sort((a, b) => a - b));
});

test('lab tests: Add a test and reach home collection with it on the slip', async ({ page }) => {
  await openTests(page);
  const first = (await labs.readCards()).find((c) => c.canAdd);
  await labs.addButtons.first().click();
  await expect(labs.addedButtons.first(), 'the button changes to "Added"').toBeVisible();
  await expect(page.getByText(/1 test added/i).first(), 'the basket shows 1 test').toBeVisible();
  await labs.bookHome.click();
  await expect(page).toHaveURL(new RegExp(`${BOOK}$`));
  const book = new LabBookingPage(page);
  await expect(book.slip, 'the collection slip is shown').toBeVisible();
  const slip = await book.slipText();
  expect(slip, 'the slip names the test that was added').toContain(first.name);
  expect(slip.replace(/\s+/g, ' '), 'the slip shows the same price as the list').toContain(`Rs. ${first.price.toLocaleString('en-US')}`);
});

test('lab test page: price in the heading matches Marham Lab, Book carries the test', async ({ page }) => {
  const res = await page.goto('/labs/tests/cbc-test-price', { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  const h1 = await page.locator('h1').first().innerText();
  const m = h1.match(/Rs\.?\s?([\d,]+)/);
  expect(m, 'the heading states a price').not.toBeNull();
  const price = Number(m[1].replace(/,/g, ''));
  const bookLink = page.locator(`a[href="${BOOK}"]`).locator('visible=true').first();
  await expect(bookLink, 'a Book link for Marham Lab').toBeVisible();
  await bookLink.click();
  await expect(page).toHaveURL(new RegExp(`${BOOK}$`));
  const slip = (await new LabBookingPage(page).slipText()).replace(/\s+/g, ' ');
  expect(slip, 'the slip has CBC').toMatch(/CBC/);
  expect(slip, 'the slip price equals the heading price').toContain(`Rs. ${price.toLocaleString('en-US')}`);
});

test('home collection: Continue needs address, day and time; Confirm stays off without a phone', async ({ page }) => {
  const res = await page.goto('/labs/tests/cbc-test-price', { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await page.locator(`a[href="${BOOK}"]`).locator('visible=true').first().click();
  await expect(page).toHaveURL(new RegExp(`${BOOK}$`));
  const book = new LabBookingPage(page);
  // The page is for the booking step only: it must not be indexed. Read from the server HTML
  // (what Google gets); after an in-app tap the browser's head may not show the tag.
  const html = await (await page.request.get(BOOK)).text();
  expect.soft(html, 'the booking page is noindex').toMatch(/<meta name="robots" content="[^"]*noindex/i);

  // Step 1: Collection
  await expect(book.city, 'city is set to Lahore (home collection is Lahore only)').toHaveValue(/lahore/i);
  await expect(book.continueBtn, 'Continue is off before anything is filled').toBeDisabled();
  await book.address.fill('QA TEST address - automated check, please ignore');
  await expect(book.continueBtn, 'still off without a day and time').toBeDisabled();
  await book.days.filter({ hasText: /free/i }).first().click();
  await book.times.first().click();
  await expect(book.continueBtn, 'on once address, day and time are picked').toBeEnabled();
  await book.continueBtn.click();

  // Step 2: Your details. Name, age and gender only; never a phone number, never Confirm.
  await expect(book.name).toBeVisible();
  await expect(book.phone).toBeVisible();
  await expect(book.confirm, 'Confirm is off before the details').toBeDisabled();
  await book.name.fill('QA TEST');
  await book.age.fill('30');
  await book.gender.selectOption({ index: 1 });
  await expect(book.confirm, 'Confirm stays off without a contact number').toBeDisabled();
});
