// "Doctors Near Me" on a doctor listing, new and old site, on phone and desktop. Read-only.
// The browser pretends to be in Lahore (city centre). Mapped on the live site on 28 Dec 2026:
//  - new site (Peds Lahore): a button; the doctors are loaded by a server action with the phone's
//    position; "Clinics nearest to your location first" and "Show all doctors" appear.
//  - old site (Derm Lahore): a chip (#doctors-near-me); the list reloads with nearMe=1&lat=…&lng=….
//  - neither shows a distance, so the tests check the position sent and the city, not the exact order.
const { test, expect } = require('./fixtures');
const { start, openPage } = require('./readonly');
const { ListingPage } = require('./pages/listing');
const { OldListingPage } = require('./pages/old-listing');

const LAHORE = { latitude: 31.5204, longitude: 74.3587 };
const NEW_LISTING = '/doctors/lahore/pediatrician';
const OLD_LISTING = '/doctors/lahore/dermatologist';

let session;
test.beforeEach(async ({ page }) => { session = await start(page); });
test.afterEach(() => { expect(session.stopped, 'nothing was booked or sent').toEqual([]); });

const shareLocation = async (context) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(LAHORE);
};
const names = (cards) => cards.map((c) => c.name);

test('near me, new site: shows nearby doctors in the city, and turning it off brings the full list back', async ({ page, context }, info) => {
  await shareLocation(context);
  await session.allowRead(NEW_LISTING);
  await openPage(page, NEW_LISTING);
  const listing = new ListingPage(page);
  await listing.expectLoaded();
  const before = names(await listing.readCards());
  const nearMe = page.getByRole('button', { name: /doctors near me/i });

  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === 'POST' && !!r.headers()['next-action']),
    nearMe.click(),
  ]);
  expect(request.postData(), 'the phone’s position is used').toContain(`${LAHORE.latitude},${LAHORE.longitude}`);
  await session.unlessRefused(() => expect(page.getByText(/nearest to your location/i), 'the page says the nearest clinics come first').toBeVisible());
  await expect(nearMe).toHaveAttribute('aria-pressed', 'true');
  const answer = await request.response().catch(() => null);
  info.annotations.push({ type: 'near_me_answer', description: String(answer ? answer.status() : 'none') });
  // The message appears before the doctors do, so wait for the list itself.
  await session.unlessRefused(() => expect.poll(async () => names(await listing.readCards()), { message: 'the list changes', timeout: 20_000 }).not.toEqual(before));
  await listing.settle();
  const cards = await listing.readCards();
  info.annotations.push({ type: 'near_me', description: names(cards).join(', ') });
  expect(cards.length, 'doctors are listed').toBeGreaterThan(0);
  const cardTexts = await listing.cards.evaluateAll((cs) => cs.map((c) => c.textContent.replace(/\s+/g, ' ')));
  expect.soft(cardTexts.filter((t) => !/lahore/i.test(t)), 'every doctor has a clinic in Lahore').toEqual([]);

  await nearMe.click();
  await expect(nearMe).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => names(await listing.readCards()), { message: 'the full list is back' }).toEqual(before);
});

test('near me, new site: without location permission the page explains what to do and keeps the list', async ({ page }) => {
  await openPage(page, NEW_LISTING);
  const listing = new ListingPage(page);
  await listing.expectLoaded();
  const before = names(await listing.readCards());
  const nearMe = page.getByRole('button', { name: /doctors near me/i });
  await nearMe.click();
  await expect(page.getByText(/turn on location|allow.*location|location.*(blocked|denied)/i).first(), 'the page explains how to share the location').toBeVisible();
  await expect(nearMe, 'the filter is not shown as on').toHaveAttribute('aria-pressed', 'false');
  expect(names(await listing.readCards()), 'the doctors stay').toEqual(before);
});

test('near me, old site: shows nearby doctors in the city', async ({ page, context }, info) => {
  await shareLocation(context);
  await openPage(page, OLD_LISTING);
  const listing = new OldListingPage(page);
  await listing.expectLoaded();
  const before = await listing.readCards();
  const [request] = await Promise.all([
    page.waitForRequest(/\/api\/listing\/load-more-doctors\?.*nearMe=1/),
    listing.chip('Doctors Near Me').click(),
  ]);
  const sent = new URL(request.url()).searchParams;
  expect([Number(sent.get('lat')), Number(sent.get('lng'))], 'the phone’s position is used').toEqual([LAHORE.latitude, LAHORE.longitude]);
  await session.unlessRefused(() => listing.waitForNewList(before));
  const cards = await listing.readCards();
  info.annotations.push({ type: 'near_me', description: names(cards).join(', ') });
  expect(cards.length, 'doctors are listed').toBeGreaterThan(0);
  const cardTexts = await listing.cards.evaluateAll((cs) => cs.map((c) => c.textContent.replace(/\s+/g, ' ')));
  expect.soft(cardTexts.filter((t) => !/lahore/i.test(t)), 'every doctor has a clinic in Lahore').toEqual([]);
});

test('near me, old site: without location permission the page asks for it and keeps the list', async ({ page }) => {
  await openPage(page, OLD_LISTING);
  const listing = new OldListingPage(page);
  await listing.expectLoaded();
  const before = names(await listing.readCards());
  const message = page.waitForEvent('dialog').then(async (d) => { const text = d.message(); await d.accept(); return text; });
  await listing.chip('Doctors Near Me').click();
  expect(await message, 'the message asks for the location').toMatch(/allow.*location/i);
  expect(names(await listing.readCards()), 'the doctors stay').toEqual(before);
});
