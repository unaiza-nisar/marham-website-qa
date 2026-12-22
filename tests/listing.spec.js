// Doctor listings on the NEW site: what a patient does there, on phone and desktop.
// Read-only: it filters, sorts, loads more and opens a doctor's booking page, but never books.
// Mapped on the live site on 4 Dec 2026 (/doctors/lahore/pediatrician, 612 doctors, 12 per page).
// Selectors live in tests/pages/listing.js.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked } = require('./guard');
const { markBug } = require('./mark');
const { ListingPage, CARD, toFee } = require('./pages/listing');

const MAIN = '/doctors/lahore/pediatrician';
// Other listings already on the new site: a quick check that each one works end to end.
const OTHERS = ['/doctors/karachi/gastroenterologist', '/doctors/islamabad/urologist', '/doctors/pediatrician'];

let listing;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  listing = new ListingPage(page);
});

async function openListing(page, path = MAIN) {
  const res = await listing.open(path);
  await skipIfBlocked(page, res);
  await listing.expectLoaded();
}

const isVideo = (l) => /video consultation/i.test(l.text);
const dupes = (names) => names.filter((n, i) => n && names.indexOf(n) !== i);

// Puts a red box around the cards that break a rule, with one note for all of them.
async function markCards(page, info, badNames, note) {
  if (!badNames.length) return;
  const cards = page.locator(CARD).filter({ hasText: new RegExp(badNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')) });
  await markBug(page, info, cards, `${note}: ${badNames.slice(0, 4).join(', ')}${badNames.length > 4 ? '…' : ''}`);
}

test('listing: doctor cards show a name, a fee and a way to book', async ({ page }, info) => {
  await openListing(page);
  await expect(listing.heading, 'the heading names the specialty and city').toHaveText(/pediatrician.*lahore/i);
  const cards = await listing.readCards();
  info.annotations.push({ type: 'cards_on_page_1', description: String(cards.length) });
  expect(cards.length, 'at least 10 doctors on the first page').toBeGreaterThanOrEqual(10);

  const noProfile = cards.filter((c) => !c.profile).map((c) => c.name);
  const noFee = cards.filter((c) => !c.locations.some((l) => toFee(l.text))).map((c) => c.name);
  const noBook = cards.filter((c) => !c.book.length && !c.locations.length).map((c) => c.name);
  await markCards(page, info, [...new Set([...noProfile, ...noFee, ...noBook])], 'Card missing a profile link, fee or Book button');
  expect.soft(noProfile, 'every card links to the doctor’s profile').toEqual([]);
  expect.soft(noFee, 'every card shows at least one fee').toEqual([]);
  expect.soft(noBook, 'every card has a Book button or a location to tap').toEqual([]);
  expect.soft(dupes(cards.map((c) => c.name)), 'no doctor is listed twice').toEqual([]);

  // Phone: where the first Book button sits (recorded, not judged: the site rule asks for the
  // main action on the first screen; on 4 Dec it was just below it).
  if ((page.viewportSize() || {}).width < 768) {
    const first = listing.cards.first().locator('a[href*="/callcenter"]').first();
    const box = await first.boundingBox();
    info.annotations.push({ type: 'first_book_y', description: `${box ? Math.round(box.y) : '?'} px (screen ${page.viewportSize().height} px)` });
  }
});

test('listing: Load More adds the next doctors without repeats', async ({ page }) => {
  await openListing(page);
  const before = (await listing.readCards()).map((c) => c.name);
  await expect(listing.loadMore, 'a Load More link is shown').toBeVisible();
  await listing.tapLoadMore();
  const after = (await listing.readCards()).map((c) => c.name);
  expect(after.length, 'more doctors are shown').toBeGreaterThan(before.length);
  expect(after.slice(0, before.length), 'the first doctors stay in place').toEqual(before);
  expect.soft(dupes(after), 'no doctor is listed twice after Load More').toEqual([]);
  await expect.soft(listing.loadMore, 'Load More now points to page 3').toHaveAttribute('href', /[?&]page=3\b/);
});

test('listing: "Online" shows only doctors with video consultation', async ({ page }, info) => {
  await openListing(page);
  await listing.tapToggle('Online', /[?&]type=2\b/);
  await expect(listing.toggle('Online')).toHaveAttribute('aria-pressed', 'true');
  const cards = await listing.readCards();
  expect(cards.length, 'doctors are shown').toBeGreaterThan(0);
  const bad = cards.filter((c) => !c.locations.some(isVideo)).map((c) => c.name);
  await markCards(page, info, bad, 'Online filter shows doctors without video consultation');
  expect.soft(bad, 'every doctor offers video consultation').toEqual([]);
});

test('listing: "In-clinic" shows only doctors with a clinic', async ({ page }, info) => {
  await openListing(page);
  await listing.tapToggle('In-clinic', /[?&]type=1\b/);
  await expect(listing.toggle('In-clinic')).toHaveAttribute('aria-pressed', 'true');
  const cards = await listing.readCards();
  expect(cards.length, 'doctors are shown').toBeGreaterThan(0);
  const bad = cards.filter((c) => !c.locations.some((l) => !isVideo(l))).map((c) => c.name);
  await markCards(page, info, bad, 'In-clinic filter shows doctors without a clinic');
  expect.soft(bad, 'every doctor has at least one clinic').toEqual([]);
});

test('listing: "Available today" shows only doctors available today', async ({ page }, info) => {
  await openListing(page);
  await listing.tapToggle('Available today', /[?&]today=1\b/);
  await expect(listing.toggle('Available today')).toHaveAttribute('aria-pressed', 'true');
  const cards = await listing.readCards();
  expect(cards.length, 'doctors are shown').toBeGreaterThan(0);
  const bad = cards.filter((c) => !c.availableToday).map((c) => c.name);
  await markCards(page, info, bad, 'Available today filter shows doctors not available today');
  expect.soft(bad, 'every doctor says "Available Today"').toEqual([]);
});

test('listing: fee "Up to Rs. 500" shows doctors with a fee of Rs. 500 or less', async ({ page }, info) => {
  await openListing(page);
  await listing.choose(listing.fee, '0:500', /[?&]fee=0(%3A|:)500\b/);
  const cards = await listing.readCards();
  expect(cards.length, 'doctors are shown').toBeGreaterThan(0);
  // A doctor fits if at least one of the fees on the card is Rs. 500 or less.
  const bad = cards.filter((c) => !c.locations.some((l) => { const f = toFee(l.text); return f !== null && f <= 500; }))
    .map((c) => `${c.name} (${c.locations.map((l) => toFee(l.text)).filter(Boolean).join('/')})`);
  info.annotations.push({ type: 'over_500', description: bad.join('; ') || 'none' });
  // On 4 Dec 2026 one doctor showed only Rs. 700 and Rs. 1,500 here. His booking page said the
  // video fee is Rs. 500, so the filter was right and the card's fee was wrong (see the next test).
  // So a doctor here without a low fee on the card is recorded (over_500), not failed: the next
  // test fails when a card's fee differs from the booking page, which is the real problem.
  // If the filter itself breaks, most cards will be over Rs. 500, so fail when more than half are.
  expect.soft(bad.length, 'the fee filter keeps (almost) only doctors with a fee of Rs. 500 or less')
    .toBeLessThanOrEqual(Math.floor(cards.length / 2));
});

test('listing: the fees on the cards match the doctors’ booking pages', async ({ page }, info) => {
  test.setTimeout(150_000);
  // The cheapest-fee list, where a wrong card fee shows up first (4 Dec 2026: card Rs. 700,
  // booking page Rs. 500 for the same video consultation).
  await openListing(page, `${MAIN}?fee=0%3A500`);
  const cards = await listing.readCards();
  const mismatches = [];
  let compared = 0;
  for (const card of cards) {
    const withFee = card.locations.filter((l) => toFee(l.text) !== null);
    if (!withFee.length) continue;
    const bookingPath = withFee[0].href.split('#')[0];
    await page.goto(bookingPath, { waitUntil: 'domcontentloaded' });
    await page.getByRole('radio').first().waitFor({ timeout: 20_000 }).catch(() => {});
    const onBooking = await page.getByRole('radio').evaluateAll((els) => Object.fromEntries(
      els.map((e) => [e.id, (e.textContent.match(/Rs\.?\s?([\d,]+)/) || [])[1]])));
    for (const l of withFee) {
      const id = l.href.split('#')[1];
      const bookingFee = onBooking[id] ? Number(onBooking[id].replace(/,/g, '')) : null;
      if (bookingFee === null) continue; // that location is not offered on the booking page
      compared += 1;
      if (bookingFee !== toFee(l.text)) {
        mismatches.push(`${card.name}, ${id === 'video-consultation' ? 'video' : id}: card Rs ${toFee(l.text)}, booking page Rs ${bookingFee}`);
      }
    }
  }
  info.annotations.push({ type: 'fees_compared', description: String(compared) },
    { type: 'fee_mismatches', description: mismatches.join('; ') || 'none' });
  expect(compared, 'some fees were compared').toBeGreaterThan(0);
  if (mismatches.length) {
    await page.goto(`${MAIN}?fee=0%3A500`, { waitUntil: 'domcontentloaded' });
    await listing.expectLoaded();
    await markCards(page, info, [...new Set(mismatches.map((m) => m.split(',')[0]))], 'Card fee differs from the booking page');
  }
  expect.soft(mismatches, 'every card fee matches the booking page').toEqual([]);
});

test('listing: sort by "Most experienced" puts the most experienced first', async ({ page }) => {
  await openListing(page);
  await listing.choose(listing.sort, 'experience:DESC', /[?&]sort=experience(%3A|:)DESC\b/);
  const years = (await listing.readCards()).map((c) => c.experience).filter((y) => y !== null);
  expect(years.length, 'experience is shown on the cards').toBeGreaterThan(0);
  const sorted = [...years].sort((a, b) => b - a);
  expect.soft(years, 'experience goes from most to least').toEqual(sorted);
});

test('listing: gender "Female doctors" changes the list', async ({ page }, info) => {
  await openListing(page);
  const before = (await listing.readCards()).map((c) => c.name);
  await listing.choose(listing.gender, 'female', /[?&]gender=female\b/);
  const after = (await listing.readCards()).map((c) => c.name);
  info.annotations.push({ type: 'female_first_names', description: after.slice(0, 5).join(', ') });
  expect(after.length, 'doctors are shown').toBeGreaterThan(0);
  // The cards do not show gender, so the test can only check that the list changed.
  expect.soft(after, 'the list is different from the unfiltered one').not.toEqual(before);
});

test('listing: "Book Appointment" opens the booking page on that clinic with the same fee', async ({ page }, info) => {
  await openListing(page);
  const card = (await listing.readCards()).find((c) => c.book.some((b) => /appointment/i.test(b.text)));
  test.skip(!card, 'no doctor on the first page has an in-clinic Book button');
  const book = card.book.find((b) => /appointment/i.test(b.text));
  const hospitalId = (book.href.match(/#hospital-(\d+)/) || [])[1];
  // The row for the same clinic: same link as the Book button, else the only clinic row on the card.
  const clinics = card.locations.filter((l) => !isVideo(l));
  const loc = clinics.find((l) => l.href === book.href) || (clinics.length === 1 ? clinics[0] : undefined);
  const fee = loc ? toFee(loc.text) : null;
  info.annotations.push({ type: 'doctor', description: `${card.name} · hospital ${hospitalId || 'not in the link'} · Rs ${fee}` },
    { type: 'book_link', description: book.href });

  await listing.cards.filter({ hasText: card.name }).first().getByRole('link', { name: /^book appointment$/i }).click();
  const { kind, root } = await listing.bookingOpened(/\/callcenter(?!#video)/);
  info.annotations.push({ type: 'booking_opened_as', description: kind });
  if (kind === 'page') await expect(page.locator('h1'), 'the booking page names the same doctor').toContainText(card.name);
  else await expect(root, 'the booking pop-up names the same doctor').toContainText(card.name);
  const checked = root.getByRole('radio', { checked: true });
  await expect(checked, 'a clinic is already selected').toHaveCount(1);
  await expect.soft(checked, 'the selected clinic is not video').not.toContainText(/video consultation/i);
  if (fee) await expect.soft(checked, `the selected clinic shows the card’s fee (Rs ${fee})`).toContainText(new RegExp(`Rs\\.?\\s?${fee.toLocaleString('en-US')}`));
  if (kind === 'page') {
    await expect.soft(page.getByRole('button', { name: /^book appointment$/i }), 'the button says "Book Appointment"').toBeVisible();
    await expect.soft(page.locator('meta[name="robots"]'), 'the booking page is not indexed').toHaveAttribute('content', /noindex/);
  }
});

test('listing: "Book Video Call" opens the booking page on video with the same fee', async ({ page }, info) => {
  await openListing(page);
  const card = (await listing.readCards()).find((c) => c.book.some((b) => /video/i.test(b.text)));
  test.skip(!card, 'no doctor on the first page has a Book Video Call button');
  const fee = toFee((card.locations.find(isVideo) || {}).text);
  info.annotations.push({ type: 'doctor', description: `${card.name} · video · Rs ${fee}` });

  await listing.cards.filter({ hasText: card.name }).first().getByRole('link', { name: /^book video call$/i }).click();
  const { kind, root } = await listing.bookingOpened(/\/callcenter#video-consultation/);
  info.annotations.push({ type: 'booking_opened_as', description: kind });
  const checked = root.getByRole('radio', { checked: true });
  await expect(checked, 'an option is already selected').toHaveCount(1);
  await expect.soft(checked, 'video consultation is selected').toContainText(/video consultation/i);
  if (fee) await expect.soft(checked, `it shows the card’s fee (Rs ${fee})`).toContainText(new RegExp(`Rs\\.?\\s?${fee.toLocaleString('en-US')}`));
  if (kind === 'page') await expect.soft(page.getByRole('button', { name: /^book video consultation$/i }), 'the button says "Book Video Consultation"').toBeVisible();
});

// Name as a patient would type it: without "Asst. Prof. Dr." and similar titles.
const plainName = (n) => n.replace(/^((asst|assist|assoc|prof|dr|mr|ms|mrs)\.?\s+)+/i, '').trim();

test('listing: searching a doctor’s name suggests the doctor and opens the profile', async ({ page }, info) => {
  // A doctor from page 3, so the doctor is not already on screen.
  await openListing(page, `${MAIN}?page=3`);
  const card = (await listing.readCards()).reverse().find((c) => c.name && c.profile && c.profile.startsWith(`${MAIN}/`));
  test.skip(!card, 'no doctor with a profile on page 3');
  const name = plainName(card.name);
  info.annotations.push({ type: 'searched', description: `${name} (${card.profile})` });

  await openListing(page);
  await listing.typeSearch(name);
  // Common names match doctors of other specialties too, so pick the pediatrician. The matched
  // words are highlighted as separate pieces, which can leave no space between them in the text,
  // so the name is matched with optional spaces.
  const nameRe = new RegExp(name.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'i');
  const option = listing.searchResults.getByRole('option')
    .filter({ hasText: nameRe })
    .filter({ hasText: /pediatrician/i }).first();
  await expect(option, 'the doctor is suggested while typing').toBeVisible({ timeout: 15_000 });
  await option.click();
  await page.waitForURL((u) => u.pathname === card.profile, { timeout: 30_000 });
  await expect(page.locator('h1').first(), 'the doctor’s profile opens').toContainText(name.split(' ')[0]);
});

test('listing: a search with no match tells the patient', async ({ page }, info) => {
  await openListing(page);
  await listing.typeSearch('qqzzxxw');
  await page.waitForTimeout(3000);
  const options = await listing.searchResults.getByRole('option').count().catch(() => 0);
  const message = await page.getByText(/no (results|doctors?|match)|not found|nothing found|couldn.?t find/i).first().isVisible().catch(() => false);
  info.annotations.push({ type: 'no_match', description: `suggestions=${options}, message=${message}` });
  expect(options, 'nothing is suggested for nonsense').toBe(0);
  if (!message) await markBug(page, info, listing.search, 'Search for "qqzzxxw": no results and no message');
  expect.soft(message, 'a "no results" message is shown').toBe(true);
});

for (const path of OTHERS) {
  test(`listing ${path}: cards load and Book opens the doctor’s booking page`, async ({ page }) => {
    await openListing(page, path);
    const cards = await listing.readCards();
    expect(cards.length, 'doctors are shown').toBeGreaterThanOrEqual(5);
    const first = cards.find((c) => c.book.length || c.locations.length);
    expect(first, 'a doctor with a way to book').toBeTruthy();
    const target = (first.book[0] || first.locations[0]).href;
    await listing.cards.filter({ hasText: first.name }).first().locator(`a[href="${target}"]`).first().click();
    const { kind, root } = await listing.bookingOpened();
    test.info().annotations.push({ type: 'booking_opened_as', description: kind });
    // Some doctors on a new-site listing still have an old-site booking page (16 Dec: Islamabad
    // urologists). The old page has no radio buttons; its booking button is #book_now.
    const oldPage = page.locator('#book_now');
    const newPage = root.getByRole('radio', { checked: true });
    await expect(oldPage.or(newPage).first(), 'the booking page shows a booking form').toBeVisible({ timeout: 20_000 });
    if (await oldPage.count()) {
      test.info().annotations.push({ type: 'booking_page', description: 'old site' });
      await expect(oldPage, 'the old booking page has its Book button').toBeVisible();
    } else {
      await expect(newPage, 'an option is selected on the booking page').toHaveCount(1);
    }
  });
}
