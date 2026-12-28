// Online consultation, on phone and desktop. Read-only: nothing is typed in a booking form or sent.
// Mapped on the live site on 28 Dec 2026 (all on the old site):
//  - /online-consultation: specialty search with suggestions, top specialties, an A-Z list. Every
//    specialty opens its doctor listing (/doctors/<specialty>).
//  - /online-consultation/<specialty>[/<city>] redirects to the doctor listing.
//  - /online-consultation/<specialty>/<city>/<doctor>-<id>: the doctor's old video page. "Video Call"
//    opens the video booking form, /online-consultation/request?d_id=<id>. Test profile only.
const { test, expect } = require('./fixtures');
const { skipIfBlocked, politeGet } = require('./guard');
const { start, openPage } = require('./readonly');
const { OldBookingPage } = require('./pages/old-booking');

const HUB = '/online-consultation';
// Prof. Dr. Ehsan Bhatti (Testing Account), one of the 3 test profiles in urls.js; 6596 is his video id.
const TEST_DOCTOR = '/online-consultation/dermatologist/lahore/prof-dr-ehsan-bhatti-testing-account-6596';

let session;
test.beforeEach(async ({ page }) => { session = await start(page); });
test.afterEach(() => { expect(session.stopped, 'nothing was booked or sent').toEqual([]); });

const searchBox = (page) => page.getByRole('searchbox', { name: /search a doctor speciality/i });
const videoButtons = (page) => page.getByRole('link', { name: /^book video call$/i }).filter({ visible: true });

test('online consultation: every top specialty shows how many doctors it has', async ({ page }, info) => {
  await openPage(page, HUB);
  await expect(page.locator('h1')).toContainText(/online doctor consultation/i);
  const cards = await page.locator('a.oc-card').evaluateAll((as) => as.map((a) => ({ path: new URL(a.href).pathname, text: a.textContent.replace(/\s+/g, ' ').trim() })));
  info.annotations.push({ type: 'top_specialties', description: cards.map((c) => c.text.replace(' View Doctors →', '')).join('; ') });
  expect(cards.length, 'top specialties are listed').toBeGreaterThanOrEqual(5);
  expect.soft(cards.filter((c) => !/\b[1-9][\d,]* doctors? available/i.test(c.text)), 'every specialty has doctors available').toEqual([]);
  expect.soft(cards.filter((c) => !/^\/doctors\/[a-z0-9-]+$/.test(c.path)), 'every specialty opens a doctor listing').toEqual([]);
});

test('online consultation: searching a specialty opens doctors who offer video calls', async ({ page }) => {
  await openPage(page, HUB);
  await searchBox(page).pressSequentially('derma', { delay: 80 });
  await page.locator('a.oc-suggest__row').filter({ hasText: 'Dermatologist' }).first().click();
  await page.waitForURL(/\/doctors\/dermatologist$/);
  await skipIfBlocked(page, null);
  await expect(page.locator('h1')).toContainText(/dermatologist/i);
  await expect(videoButtons(page).first(), 'doctors with "Book Video Call" are listed').toBeVisible();
});

test('online consultation: the Search button shows the specialty with a link to its doctors', async ({ page }) => {
  await openPage(page, HUB);
  await searchBox(page).pressSequentially('gynecologist', { delay: 50 });
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  const link = page.getByRole('link', { name: /view available doctors/i });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', /\/doctors\/gynecologist$/);
});

test('online consultation: a search with no match tells the patient', async ({ page }) => {
  await openPage(page, HUB);
  await searchBox(page).pressSequentially('zzqqxx', { delay: 80 });
  await expect(page.getByText(/no speciality called .zzqqxx/i)).toBeVisible();
});

test('online consultation: a letter in the A-Z list shows only specialties with that letter', async ({ page }, info) => {
  await openPage(page, HUB);
  const list = page.locator('section').filter({ has: page.getByRole('heading', { name: 'All Specialities' }) }).last();
  const names = () => list.locator('a[href*="/doctors/"]').filter({ visible: true }).evaluateAll((as) => as.map((a) => a.textContent.replace(/\s+/g, ' ').trim()));
  const all = await names();
  await list.getByRole('button', { name: 'D', exact: true }).click();
  await expect.poll(async () => (await names()).length, { message: 'the list gets shorter' }).toBeLessThan(all.length);
  const shown = await names();
  info.annotations.push({ type: 'letter_D', description: `${all.length} → ${shown.length}: ${shown.join('; ')}` });
  expect(shown.length, 'some specialties start with D').toBeGreaterThan(0);
  expect(shown.filter((n) => !/^d/i.test(n)), 'only specialties that start with D').toEqual([]);
});

for (const [from, to] of [
  ['/online-consultation/dermatologist', '/doctors/dermatologist'],
  ['/online-consultation/dermatologist/lahore', '/doctors/lahore/dermatologist'],
]) {
  test(`online consultation: the old address ${from} goes to the doctor listing in one step`, async ({ request }) => {
    const res = await politeGet(request, from, { maxRedirects: 0 });
    expect(res.status(), 'a permanent redirect').toBe(301);
    expect(new URL(res.headers().location, 'https://www.marham.pk').pathname).toBe(to);
    expect((await politeGet(request, to, { maxRedirects: 0 })).status(), `${to} loads`).toBe(200);
  });
}

test('online consultation: Video Call on a doctor’s page opens the booking form on video, same fee (test profile, not sent)', async ({ page }, info) => {
  const res = await page.goto(TEST_DOCTOR, { waitUntil: 'load' });
  await skipIfBlocked(page, res);
  expect(res.status(), 'the video page loads').toBe(200);
  await expect(page.locator('h1')).toContainText(/ehsan bhatti/i);
  const form = new OldBookingPage(page);
  await expect(form.submit, 'the form is for a video consultation').toHaveValue(/book video consultation/i);
  const videoRow = page.locator('a[href*="/online-consultation/request"]').filter({ hasText: /Rs\./ }).filter({ visible: true }).first();
  const fee = Number(((await videoRow.innerText()).match(/Rs\.?\s*([\d,]+)/) || [])[1].replace(/,/g, ''));

  await page.getByRole('link', { name: /^(book )?video call$/i }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/online-consultation\/request\?.*d_id=6596/);
  await skipIfBlocked(page, null);
  await expect(form.submit, 'the booking form opens on video').toHaveValue(/book video consultation/i);
  const formFee = await form.selectedFee();
  info.annotations.push({ type: 'video_fee', description: `doctor page Rs. ${fee}, booking form Rs. ${formFee}` });
  expect.soft(formFee, 'the fee is the one on the doctor’s page').toBe(fee);
  const filled = (sel) => page.locator(`${sel} option`).evaluateAll((os) => os.filter((o) => o.value).length);
  await session.unlessRefused(() => expect.poll(() => filled('#days_slots'), { message: 'days are offered' }).toBeGreaterThan(0));
  await session.unlessRefused(() => expect.poll(() => filled('#time_slots'), { message: 'times are offered' }).toBeGreaterThan(0));
  for (const id of ['#patient_phone', '#patient_name', '#promo_code']) await expect.soft(page.locator(id), `${id} is there`).toBeVisible();
});
