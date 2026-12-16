// Doctor listings still on the OLD (PHP) site, on phone and desktop: Gynecology (the specialty with
// the most bookings) and Dermatology. Read-only: it uses the chips, filters and Load More, and opens
// a doctor's booking page and video request page, but never books.
// Mapped on the live site on 13 Dec 2026. Selectors live in tests/pages/old-listing.js.
// If a listing has moved to the new site, its tests are skipped with a note: listing.spec.js
// covers new-site listings.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders, politeGet } = require('./guard');
const { markBug } = require('./mark');
const { OldListingPage, isOldSite } = require('./pages/old-listing');

const MAIN = '/doctors/lahore/gynecologist';
const OTHERS = ['/doctors/lahore/dermatologist', '/doctors/karachi/gynecologist', '/doctors/karachi/dermatologist', '/doctors/gynecologist'];

let listing;
let stopped;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  stopped = await blockOrders(page);
  listing = new OldListingPage(page);
});
test.afterEach(async () => {
  expect(stopped, 'nothing was booked or sent').toEqual([]);
});

async function openOld(page, info, path = MAIN) {
  const res = await listing.open(path);
  await skipIfBlocked(page, res);
  const html = await page.content();
  test.skip(!isOldSite(html), `${path} is on the new site now (listing.spec.js covers it)`);
  info.annotations.push({ type: 'site_version', description: `${path}: old (PHP)` });
  await listing.expectLoaded();
}

const dupes = (names) => names.filter((n, i) => n && names.indexOf(n) !== i);

async function markCards(page, info, names, note) {
  if (!names.length) return;
  const re = new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
  await markBug(page, info, listing.cards.filter({ hasText: re }), `${note}: ${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''}`);
}

test('old listing: cards show a name, a fee and a way to book', async ({ page }, info) => {
  await openOld(page, info);
  await expect(listing.heading, 'the heading names the specialty and city').toHaveText(/gynecologist.*lahore/i);
  const cards = await listing.readCards();
  info.annotations.push({ type: 'cards_on_page_1', description: String(cards.length) });
  expect(cards.length, 'at least 10 doctors on the first page').toBeGreaterThanOrEqual(10);
  const noFee = cards.filter((c) => !c.fees.length).map((c) => c.name);
  const noWay = cards.filter((c) => !c.book && !c.video).map((c) => c.name);
  // Video-only doctors from other cities have no Book button and no profile here: recorded.
  const videoOnly = cards.filter((c) => !c.book && c.video).map((c) => c.name);
  info.annotations.push({ type: 'video_only_cards', description: videoOnly.join(', ') || 'none' });
  await markCards(page, info, [...new Set([...noFee, ...noWay])], 'Card missing a fee or a way to book');
  expect.soft(noFee, 'every card shows a fee').toEqual([]);
  expect.soft(noWay, 'every card has Book Appointment or Video Call').toEqual([]);
  expect.soft(dupes(cards.map((c) => c.name)), 'no doctor is listed twice').toEqual([]);
  if ((page.viewportSize() || {}).width < 768) {
    const box = await page.locator('a[href$="/callcenter"]').locator('visible=true').first().boundingBox();
    info.annotations.push({ type: 'first_book_y', description: `${box ? Math.round(box.y) : '?'} px (screen ${page.viewportSize().height} px)` });
  }
});

test('old listing: "Fee Upto 500" shows only doctors with a fee up to Rs. 500', async ({ page }, info) => {
  await openOld(page, info);
  const before = await listing.readCards();
  await listing.chip('Fee Upto 500').click();
  await listing.waitForNewList(before);
  const cards = await listing.readCards();
  info.annotations.push({ type: 'doctors_up_to_500', description: String(cards.length) });
  const over = cards.filter((c) => c.fees.length && Math.min(...c.fees) > 500).map((c) => c.name);
  await markCards(page, info, over, 'Shown under "Fee Upto 500" but every fee is higher');
  expect(over, 'each doctor has a fee of Rs. 500 or less').toEqual([]);
});

test('old listing: the fee range and gender filters change the list', async ({ page }, info) => {
  await openOld(page, info);
  // Fee range: the first range ("Below Rs. 1,000")
  let before = await listing.readCards();
  const label = await listing.feeRange.locator('option').nth(1).innerText();
  const max = Number((label.match(/[\d,]+/) || ['0'])[0].replace(/,/g, ''));
  await listing.feeRange.selectOption({ index: 1 });
  await listing.waitForNewList(before);
  const cards = await listing.readCards();
  const over = cards.filter((c) => c.fees.length && Math.min(...c.fees) > max).map((c) => c.name);
  // Recorded: how many shown doctors charge exactly the limit (the label says "Below").
  const atLimit = cards.filter((c) => c.fees.length && Math.min(...c.fees) === max).length;
  info.annotations.push({ type: 'fee_range', description: `"${label.trim()}": ${cards.length} doctors, ${atLimit} with the lowest fee exactly Rs. ${max}` });
  await markCards(page, info, over, `Shown under "${label.trim()}" but every fee is higher`);
  expect.soft(over, `each doctor has a fee within "${label.trim()}"`).toEqual([]);

  // Gender: Male. The card does not say the doctor's gender, so the check is that the list changes.
  await listing.open(MAIN);
  await listing.expectLoaded();
  before = await listing.readCards();
  await listing.gender.selectOption({ label: 'Male' });
  await listing.waitForNewList(before);
  expect((await listing.readCards()).length, 'doctors are shown for Male').toBeGreaterThan(0);
});

test('old listing: Load More adds doctors without repeating any', async ({ page }, info) => {
  await openOld(page, info);
  const before = await listing.readCards();
  await listing.loadMore.click();
  await expect(page).toHaveURL(/[?&]page=2/);
  await listing.expectLoaded();
  const after = await listing.readCards();
  info.annotations.push({ type: 'load_more', description: `${before.length} → ${after.length}` });
  expect(after.length, 'more doctors after Load More').toBeGreaterThan(before.length);
  const repeated = dupes(after.map((c) => c.name));
  await markCards(page, info, repeated, 'Doctor listed twice after Load More');
  expect.soft(repeated, 'no doctor appears twice').toEqual([]);
  // ?page=2 must point Google to the main listing (no duplicate page in search).
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${MAIN}$`));
});

// Follows a link hop by hop (no browser): returns { hops: [status…], final: path }.
async function follow(request, url) {
  const hops = [];
  let next = url;
  for (let i = 0; i < 4; i++) {
    const res = await politeGet(request, next, { maxRedirects: 0 });
    hops.push(res.status());
    if (res.status() < 300 || res.status() >= 400) break;
    next = new URL(res.headers().location, next).href;
  }
  return { hops, final: next.replace(/^https?:\/\/[^/]+/, '') };
}

for (const path of [MAIN, '/doctors/lahore/dermatologist']) {
test(`old listing: every Book Appointment link opens a booking page directly: ${path}`, async ({ page, request }, info) => {
  test.setTimeout(120000);
  await openOld(page, info, path);
  const cards = (await listing.readCards()).filter((c) => c.book);
  const viaRedirect = [];
  const notBooking = [];
  const broken = [];
  for (const c of cards) {
    const r = await follow(request, c.book);
    const end = r.hops[r.hops.length - 1];
    if (end !== 200) broken.push(`${c.name} (${r.hops.join('→')})`);
    else if (!/\/callcenter$/.test(r.final)) notBooking.push(`${c.name} → ${r.final}`);
    if (r.hops.length > 1) viaRedirect.push(c.name);
  }
  info.annotations.push({ type: 'book_links', description: `${cards.length} checked; through a redirect: ${viaRedirect.length}; land off the booking page: ${notBooking.length}` });
  if (notBooking.length) await markCards(page, info, notBooking.map((x) => x.split(' → ')[0]), 'Book Appointment lands on the profile, not the booking page');
  else if (viaRedirect.length) await markCards(page, info, viaRedirect, 'Book Appointment goes through a redirect');
  expect(broken, 'every Book link ends on a working page').toEqual([]);
  expect.soft(notBooking, 'Book Appointment opens the booking page, not the profile').toEqual([]);
  expect.soft(viaRedirect, 'Book links point straight at the booking page (no redirect)').toEqual([]);
});
}

test('old listing: Book Appointment opens the doctor’s booking page (no booking made)', async ({ page }, info) => {
  await openOld(page, info);
  const card = (await listing.readCards()).find((c) => c.book && /\/doctors\//.test(c.book));
  expect(card, 'a card with Book Appointment').toBeTruthy();
  await page.locator(`a[href="${card.book}"]`).locator('visible=true').first().click();
  await expect(page).toHaveURL(/\/callcenter/);
  await expect(page.locator('h1, h2').first(), 'the booking page loads').toBeVisible({ timeout: 15000 });
  expect(await page.title(), 'not an error page').not.toMatch(/404|not found|error/i);
  info.annotations.push({ type: 'booking_page', description: page.url().replace(/^https?:\/\/[^/]+/, '') });
});

test('old listing: Video Call opens the video request page (no request sent)', async ({ page }, info) => {
  await openOld(page, info);
  const card = (await listing.readCards()).find((c) => c.video);
  expect(card, 'a card with Video Call').toBeTruthy();
  await page.locator(`a[href="${card.video}"]`).locator('visible=true').first().click();
  await expect(page).toHaveURL(/online-consultation/);
  await expect(page.locator('h1, h2').first(), 'the page loads').toBeVisible({ timeout: 15000 });
  expect(await page.title(), 'not an error page').not.toMatch(/404|not found|error/i);
  info.annotations.push({ type: 'video_page', description: page.url().replace(/^https?:\/\/[^/]+/, '') });
});

for (const path of OTHERS) {
  test(`old listing works end to end: ${path}`, async ({ page }, info) => {
    await openOld(page, info, path);
    const cards = await listing.readCards();
    expect(cards.length, 'doctors are listed').toBeGreaterThanOrEqual(5);
    expect.soft(cards.filter((c) => !c.fees.length).map((c) => c.name), 'every card shows a fee').toEqual([]);
    expect.soft(cards.filter((c) => !c.book && !c.video).map((c) => c.name), 'every card has a way to book').toEqual([]);
    const book = cards.find((c) => c.book);
    if (book) {
      const r = await follow(page.request, book.book);
      info.annotations.push({ type: 'first_book_link', description: `${r.hops.join('→')} ${r.final}` });
      expect.soft(r.hops[r.hops.length - 1], `booking page of the first doctor (${r.final})`).toBe(200);
    }
  });
}
