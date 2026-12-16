// Booking badges on new-site listing cards: "Instant booking" (added to the website code 9 Dec 2026)
// and "Request · confirms in 0-60 min" (added 14 Dec 2026). Phone and desktop. Read-only: it opens
// one booking page from a badged card and never books.
//
// What we saw on the live site on 16 Dec 2026 (the rule these tests check):
//  - Gastroenterology listings (Lahore, Karachi, nationwide): every location row on a card (each
//    clinic and the video consultation) shows exactly one of the two new badges. Most rows say
//    "Instant booking"; a few say "Request · confirms in 0-60 min". Same on phone and desktop.
//  - Pediatrics and Urology listings do not show the new badges yet. They show the older
//    "Fast Confirm" badge on most rows. This is recorded, not judged, so the test keeps passing
//    when the new badges reach these listings.
//  - Each badge is in the page twice (a phone copy and a desktop copy); only one is visible.
// Selectors live in tests/pages/listing.js.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders, politeGet } = require('./guard');
const { markBug } = require('./mark');
const { ListingPage, CARD, BADGE, readBadges } = require('./pages/listing');

const NEW_BADGES = ['Instant booking', 'Request · confirms in 0-60 min'];
const OLD_BADGE = 'Fast Confirm';
const WITH_BADGES = ['/doctors/lahore/gastroenterologist', '/doctors/karachi/gastroenterologist', '/doctors/gastroenterologist'];
const WITHOUT_BADGES_YET = ['/doctors/lahore/pediatrician', '/doctors/lahore/urologist'];

let listing;
let stopped;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  stopped = await blockOrders(page); // nothing is sent; a booking can never be made by mistake
  listing = new ListingPage(page);
});

async function openListing(page, path) {
  const res = await listing.open(path);
  await skipIfBlocked(page, res);
  await listing.expectLoaded();
  return readBadges(page);
}

// Red box around the badges on the named cards.
async function markBadges(page, info, cardIndexes, note) {
  const cards = page.locator(CARD);
  const target = cardIndexes.length ? cards.nth(cardIndexes[0]).locator(BADGE).filter({ visible: true }) : null;
  await markBug(page, info, target && (await target.count()) ? target : (cardIndexes.length ? cards.nth(cardIndexes[0]) : null), note);
}

for (const path of WITH_BADGES) {
  test(`badges on ${path}: every location shows "Instant booking" or "confirms in 0-60 min"`, async ({ page }, info) => {
    const cards = await openListing(page, path);
    const rows = cards.flatMap((c) => c.rows.map((r) => ({ ...r, card: c.index, name: c.name })));
    const count = (t) => rows.filter((r) => r.badges.includes(t)).length;
    info.annotations.push({ type: 'badges', description: `${cards.length} cards, ${rows.length} location rows: `
      + `Instant booking ${count(NEW_BADGES[0])}, confirms in 0-60 min ${count(NEW_BADGES[1])}, Fast Confirm ${count(OLD_BADGE)}, `
      + `none ${rows.filter((r) => !r.badges.length).length}` });
    expect(rows.length, 'the cards have location rows').toBeGreaterThan(0);

    // 1. Badge text is exactly one of the two new badges (spelling, and no old badge mixed in).
    const odd = rows.filter((r) => r.badges.some((b) => !NEW_BADGES.includes(b)));
    if (odd.length) await markBadges(page, info, [odd[0].card], `Unexpected badge text: "${odd[0].badges.join('", "')}" (${odd[0].name})`);
    expect.soft(odd.map((r) => `${r.name} · ${r.place}: ${r.badges.join(' + ')}`), 'badge text is "Instant booking" or "Request · confirms in 0-60 min"').toEqual([]);

    // 2. Each location row shows exactly one badge (phone and desktop copies never both visible).
    const twice = rows.filter((r) => r.badges.length > 1);
    const missing = rows.filter((r) => r.badges.length === 0);
    if (!odd.length && (twice.length || missing.length)) {
      const bad = twice[0] || missing[0];
      await markBug(page, info, page.locator(CARD).nth(bad.card), `${twice.length ? 'Two badges' : 'No badge'} on a location: ${bad.name} · ${bad.place}`);
    }
    expect.soft(twice.map((r) => `${r.name} · ${r.place}`), 'no location shows two badges at once').toEqual([]);
    expect.soft(missing.map((r) => `${r.name} · ${r.place}`), 'every location shows a booking badge').toEqual([]);
    expect(count(NEW_BADGES[0]) + count(NEW_BADGES[1]), 'the new badges are shown on this listing').toBeGreaterThan(0);
  });
}

test('a badged card has a visible Book button that opens the booking page (nothing booked)', async ({ page, request }, info) => {
  const path = WITH_BADGES[0];
  const cards = await openListing(page, path);
  const badged = cards.filter((c) => c.rows.some((r) => r.badges.some((b) => NEW_BADGES.includes(b))));
  expect(badged.length, 'some cards have a new badge').toBeGreaterThan(0);

  // Every badged card has a Book button the patient can see, pointing at a booking page.
  const noBook = badged.filter((c) => !c.book.some((b) => b.visible && /\/callcenter/.test(b.href || '')));
  if (noBook.length) await markBug(page, info, page.locator(CARD).nth(noBook[0].index), `Badged card without a visible Book button: ${noBook[0].name}`);
  expect.soft(noBook.map((c) => c.name), 'every badged card has a visible Book button').toEqual([]);

  // Every Book link on the badged cards answers 200 (HTTP, spaced out; at most 12).
  const hrefs = [...new Set(badged.flatMap((c) => c.book.map((b) => (b.href || '').split('#')[0])).filter(Boolean))].slice(0, 12);
  const broken = [];
  for (const href of hrefs) {
    const res = await politeGet(request, href, { failOnStatusCode: false });
    if (res.status() !== 200) broken.push(`${href} (${res.status()})`);
  }
  info.annotations.push({ type: 'book_links_checked', description: String(hrefs.length) });
  expect.soft(broken, 'Book links on badged cards open (200)').toEqual([]);

  // Tap "Book Appointment" (or "Book Video Call" for a video-only doctor) on the first badged card.
  const first = badged.find((c) => c.book.some((b) => b.visible)) || badged[0];
  const card = page.locator(CARD).nth(first.index);
  const book = card.getByRole('link', { name: /^book appointment$/i }).or(card.getByRole('link', { name: /^book video call$/i })).first();
  await expect(book, `${first.name}: Book button is visible`).toBeVisible();
  await book.click();
  await page.waitForURL(/\/callcenter/, { timeout: 20_000 });
  await skipIfBlocked(page, null);
  await expect(page, 'the booking page names the doctor').toHaveTitle(/book/i);
  // The booking page shows the locations to choose from, with the same badges.
  const options = page.getByRole('radio');
  await expect(options.first(), 'the booking page lists the clinics / video option').toBeVisible({ timeout: 20_000 });
  await expect.soft(page.getByText(/instant booking|confirms in 0-60 min/i).filter({ visible: true }).first(),
    'the booking page shows the same booking badge').toBeVisible();
  info.annotations.push({ type: 'opened', description: page.url().replace(/[?].*$/, '') });
  expect(stopped, 'nothing was sent to Marham (no booking)').toEqual([]);
});

for (const path of WITHOUT_BADGES_YET) {
  test(`badges on ${path}: recorded (new badges not expected yet)`, async ({ page }, info) => {
    const cards = await openListing(page, path);
    const rows = cards.flatMap((c) => c.rows);
    const all = rows.flatMap((r) => r.badges);
    const n = (t) => all.filter((b) => b === t).length;
    info.annotations.push({ type: 'badges', description: `${rows.length} location rows: Instant booking ${n(NEW_BADGES[0])}, `
      + `confirms in 0-60 min ${n(NEW_BADGES[1])}, Fast Confirm ${n(OLD_BADGE)}, none ${rows.filter((r) => !r.badges.length).length}` });
    // Whatever is shown must be one of the known badge texts (a typo or a broken label is a bug).
    const unknown = [...new Set(all.filter((b) => ![...NEW_BADGES, OLD_BADGE].includes(b)))];
    expect.soft(unknown, 'badge texts are known ones').toEqual([]);
    expect(rows.flatMap((r) => r.badges.length > 1 ? [r.place] : []), 'no location shows two badges at once').toEqual([]);
  });
}
