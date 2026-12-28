// Hospital pages, on phone and desktop: the specialty links (the only filter there), Load More, and
// booking from the page up to the booking form. Real doctors: read-only. Nothing is typed, the Book
// button of the form is never pressed, and every request that could book is stopped in the browser.
// - Taj Medical Complex Karachi is in the 50/50 test: each version is forced with its cookie
//   (ab_hosp-<city>-<hospital>-<area>) and checked with the x-ab-variant header.
// - KRL Hospital Islamabad is on one site (old on 28 Dec 2026), the hospital page with the most Google clicks.
// Page rules (H1, canonical, short map links, every specialty link works) are in sections.spec.js.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders, sleep } = require('./guard');
const { markBug } = require('./mark');
const { SPLIT_HOSPITAL, SPLIT_HOSPITAL_COOKIE, OLD_HOSPITAL } = require('./urls');
const { HospitalPage } = require('./pages/hospital');
const { BookingForm, watchRefused } = require('./pages/booking-form');

const TARGETS = [
  { label: 'Taj Karachi, new site', path: SPLIT_HOSPITAL, version: 'new' },
  { label: 'Taj Karachi, old site', path: SPLIT_HOSPITAL, version: 'legacy' },
  { label: 'KRL Islamabad', path: OLD_HOSPITAL, version: null },
];
const dupes = (names) => names.filter((n, i) => names.indexOf(n) !== i);
const has = (text, part) => text.toLowerCase().includes(part.toLowerCase());

// These tests are short, so without a pause they load pages faster than Cloudflare allows (28 Dec 2026:
// 16 of 26 blocked after 15 seconds).
const PAUSE_MS = 8000;

// The site's own usage counter, not a booking. blockOrders() still stops it.
const COUNTER = /\/api\/user\/tracking$/;

let stopped;
let refused;
test.beforeEach(async ({ page }) => {
  await sleep(PAUSE_MS);
  await captureAndSilenceBeacons(page);
  stopped = await blockOrders(page);
  refused = watchRefused(page);
});
test.afterEach(async () => {
  expect(stopped.filter((r) => !COUNTER.test(r)), 'nothing was booked or sent').toEqual([]);
});

// Runs a check that waits for data the page loads itself. If it fails and Cloudflare refused one of those
// requests, the test is skipped with a note instead of failing.
async function unlessRefused(check) {
  try {
    await check();
  } catch (e) {
    test.skip(refused.length > 0, `Cloudflare refused ${refused[0]} (429): test problem, not a site result`);
    throw e;
  }
}

// Opens the hospital page in the version asked for and waits for its doctors.
async function openHospital(page, { path, version }, info) {
  const hospital = new HospitalPage(page, path);
  if (version) {
    await page.context().addCookies([{ name: SPLIT_HOSPITAL_COOKIE, value: version, domain: new URL(info.project.use.baseURL).hostname, path: '/' }]);
  }
  const res = await hospital.open();
  await skipIfBlocked(page, res);
  const served = res.headers()['x-ab-variant'] || 'none';
  info.annotations.push({ type: 'site_version', description: `${hospital.site} site (x-ab-variant ${served})` });
  test.skip(!!version && served === 'none', `${path} is no longer in the 50/50 test (x-ab-variant missing): update TARGETS`);
  if (version) expect(served, `the ${version} version is served when asked for`).toBe(version);
  await expect(hospital.heading, 'the hospital name is the heading').toBeVisible();
  await expect(hospital.cards.first(), 'doctors are listed').toBeVisible();
  return hospital;
}

for (const target of TARGETS) {
  test.describe(`hospital page: ${target.label}`, () => {
    test('each doctor is listed once, at this hospital, with a fee, and Book opens this hospital', async ({ page }, info) => {
      const hospital = await openHospital(page, target, info);
      const name = await hospital.name();
      const cards = await hospital.readCards();
      info.annotations.push({ type: 'doctors_on_page_1', description: String(cards.length) });
      const bookable = cards.filter((c) => c.book);
      expect(bookable.length, 'some doctors can be booked').toBeGreaterThan(0);

      expect.soft(cards.filter((c) => !c.name || !c.profile).length, 'every card has a name that links to the profile').toBe(0);
      expect.soft(dupes(cards.map((c) => c.profile)), 'no doctor is listed twice').toEqual([]);
      const notHere = bookable.filter((c) => !c.locations.some((l) => has(l.hospital, name))).map((c) => c.name);
      expect.soft(notHere, `every doctor with Book Appointment shows ${name} as a location`).toEqual([]);
      const noFee = bookable.filter((c) => c.locations.some((l) => !l.fees.length)).map((c) => c.name);
      expect.soft(noFee, 'every location shows a fee').toEqual([]);

      // Owner's rule (28 Dec 2026): Book on a hospital page always opens that hospital. New-site links name
      // the hospital they open; old-site links name none, so the Book test below checks the form instead.
      const elsewhere = bookable.filter((c) => /#hospital-/.test(c.book)
        && !c.locations.some((l) => has(l.hospital, name) && c.book.endsWith(`#hospital-${l.id}`)));
      const opens = (c) => (c.locations.find((l) => c.book.endsWith(`#hospital-${l.id}`)) || { hospital: 'another place' }).hospital.split(',')[0]; // name only: the rest changes daily
      const other = elsewhere.map((c) => `${c.name}: ${opens(c)}`);
      info.annotations.push({ type: 'book_opens_other_clinic', description: other.join('; ') || 'none' });
      if (other.length) await markBug(page, info, hospital.card(elsewhere[0].name), `Book Appointment opens ${opens(elsewhere[0])}, not ${name}`);
      expect.soft(other, `every Book Appointment opens ${name}`).toEqual([]);
    });

    test('a specialty link shows only that hospital’s doctors of that specialty', async ({ page }, info) => {
      const hospital = await openHospital(page, target, info);
      const name = await hospital.name();
      const links = await hospital.specialties();
      // The first listed doctor whose main specialty (the one in the profile address) has a link: that
      // doctor must be in the filtered list. Doctors are not listed under the other specialties on the card.
      const main = (c) => links.find((l) => l.path.split('/').pop() === c.profile.split('/').slice(-2)[0]);
      const card = (await hospital.readCards()).find((c) => c.profile && main(c));
      expect(card, 'a listed doctor’s main specialty is one of the links').toBeTruthy();
      const doctor = card.name;
      const link = main(card);

      await hospital.tapSpecialty(link.path);
      await skipIfBlocked(page, null);
      await expect(hospital.heading, 'the heading names the hospital').toContainText(name);
      await expect(hospital.cards.first(), 'doctors are listed').toBeVisible();
      const heading = await hospital.heading.innerText();
      const cards = await hospital.readCards();
      info.annotations.push({ type: 'filter', description: `${link.name}: "${heading}", ${cards.length} shown (${doctor} expected)` });

      expect.soft(cards.map((c) => c.name), `${doctor} (${link.name}) is in the list`).toContain(doctor);
      const wrong = cards.filter((c) => !c.specialties.includes(link.name.toLowerCase())).map((c) => `${c.name}: ${c.specialties.join(', ')}`);
      if (wrong.length) await markBug(page, info, hospital.card(wrong[0].split(':')[0]), `Shown under ${link.name}, but the card says ${wrong[0]}`);
      expect.soft(wrong, `every doctor shown is a ${link.name}`).toEqual([]);
      const total = Number((heading.match(/^\d+/) || [])[0]);
      if (await hospital.loadMore.count()) expect.soft(total, 'the heading counts at least the doctors shown').toBeGreaterThanOrEqual(cards.length);
      else expect.soft(total, 'the number in the heading matches the doctors shown').toBe(cards.length);
    });

    test('Book Appointment opens the doctor’s booking form on this hospital, with the same fee (not sent)', async ({ page }, info) => {
      const hospital = await openHospital(page, target, info);
      const name = await hospital.name();
      const here = (c) => c.locations.find((l) => has(l.hospital, name));
      // New site: a doctor whose Book link names this hospital (the others fail the first test).
      const card = (await hospital.readCards()).find((c) => c.book && here(c)
        && (!/#hospital-/.test(c.book) || c.book.endsWith(`#hospital-${here(c).id}`)));
      expect(card, 'a doctor who can be booked at this hospital').toBeTruthy();
      const { id, fees } = here(card);

      const form = new BookingForm(page);
      await hospital.card(card.name).getByRole('link', { name: /^book appointment$/i }).locator('visible=true').first().click();
      await page.waitForURL(/\/callcenter(#|$)/, { timeout: 30_000 });
      await skipIfBlocked(page, null);
      const site = await form.waitLoaded();
      expect(new URL(page.url()).pathname, 'it is this doctor’s booking page').toBe(`${new URL(card.profile, page.url()).pathname}/callcenter`);

      const start = await form.selected();
      info.annotations.push({ type: 'booking_form', description: `${card.name} · ${site} form · opens on "${start.place.slice(0, 80)}", Rs ${start.fee}; card: ${name}, Rs ${fees.join(' / ')}` });
      if (/video consultation/i.test(start.place)) {
        await markBug(page, info, form.option('Video Consultation', '2217'), `"Book Appointment" at ${name} opens on Video Consultation (Rs ${start.fee})`);
      }
      expect.soft(start.place, `Book Appointment opens on ${name}`).toContain(name);

      // The patient’s next step: this hospital, its fee, its times. Then stop.
      if (!has(start.place, name)) await form.option(name, id).click();
      await expect.poll(async () => (await form.selected()).place, { message: `${name} can be selected` }).toContain(name);
      expect.soft(fees, 'the fee is the one on the hospital page').toContain((await form.selected()).fee);
      await unlessRefused(() => form.expectTimes());
      await expect(form.phone, 'the phone field is there').toBeVisible();
      await expect(form.patientName, 'the patient name field is there').toBeVisible();
    });
  });
}

for (const target of TARGETS.filter((t) => t.version)) {
  test(`hospital page: ${target.label}: Load More adds doctors without repeating any`, async ({ page }, info) => {
    const hospital = await openHospital(page, target, info);
    await hospital.allowLoadMore();
    const before = (await hospital.readCards()).map((c) => c.profile);
    await hospital.loadMore.click();
    await unlessRefused(() => expect.poll(() => hospital.cards.count(), { message: 'more doctors are added' }).toBeGreaterThan(before.length));
    const after = (await hospital.readCards()).map((c) => c.profile);
    info.annotations.push({ type: 'load_more', description: `${before.length} → ${after.length}` });
    expect(after.slice(0, before.length), 'the first doctors stay in place').toEqual(before);
    expect(dupes(after), 'no doctor appears twice').toEqual([]);
  });
}

test('hospital page, old site: tapping a doctor’s location opens the booking window (not sent)', async ({ page }, info) => {
  const hospital = await openHospital(page, TARGETS[1], info);
  const name = await hospital.name();
  const card = (await hospital.readCards()).find((c) => c.locations.some((l) => has(l.hospital, name)));
  const { id } = card.locations.find((l) => has(l.hospital, name));
  await hospital.card(card.name).locator(`.card-hospital[data-hospitalid="${id}"] .price`).click();
  const win = hospital.bookingWindow;
  await expect(win, 'the booking window opens').toBeVisible({ timeout: 25_000 });
  info.annotations.push({ type: 'booking_window', description: (await win.innerText()).replace(/\s+/g, ' ').slice(0, 160) });
  await expect.soft(win.locator('.hospitalName'), 'it names this hospital').toHaveText(name);
  // When the request for times fails, the window still opens, with the time left empty.
  await unlessRefused(() => expect(win.locator('.selectedTime'), 'a time is offered').toHaveText(/\d{1,2}:\d{2}/));
  await expect.soft(win.locator('#patient_phone'), 'the phone field is there').toBeVisible();
  await expect.soft(win.locator('#patient_name'), 'the patient name field is there').toBeVisible();
  await expect.soft(win.locator('#book_now'), 'the button says Book Appointment').toHaveValue(/^book appointment$/i);
});

test('hospitals in a city: Load More adds hospitals without repeating any', async ({ page }, info) => {
  const res = await page.goto('/hospitals/lahore', { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  const hospitals = page.locator('a.hosp_list_selected_hosp_name').locator('visible=true');
  const paths = () => hospitals.evaluateAll((as) => as.map((a) => new URL(a.href).pathname));
  await expect(hospitals.first(), 'hospitals are listed').toBeVisible();
  const before = await paths();
  await page.locator('#load_more_hospitals').click();
  await unlessRefused(() => expect.poll(() => hospitals.count(), { message: 'more hospitals are added' }).toBeGreaterThan(before.length));
  const after = await paths();
  info.annotations.push({ type: 'load_more', description: `${before.length} → ${after.length}` });
  expect(after.slice(0, before.length), 'the first hospitals stay in place').toEqual(before);
  expect(dupes(after), 'no hospital appears twice').toEqual([]);
});
