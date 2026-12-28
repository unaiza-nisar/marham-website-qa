// "Find a doctor by disease, symptom or service", on phone and desktop. Read-only.
// Mapped on the live site on 28 Dec 2026:
//  - /diseases (80 common) and /diseases/all (new site): a search box with suggestions and category
//    buttons "Skin & hair (7)"; /diseases/<name> has the first doctors, and Load More.
//  - /all-services (new site): about 990 services with a search that filters the page;
//    /all-services/<name> is a doctor listing with filters.
//  - /symptoms (old site): common symptoms, categories that open a window, and a search. Every symptom
//    ends on a doctor listing with ?symptom=<name>. The listing's city is the visitor's.
const { test, expect } = require('./fixtures');
const { skipIfBlocked, politeGet, sleep } = require('./guard');
const { markBug } = require('./mark');
const { start, openPage } = require('./readonly');
const { ListingPage } = require('./pages/listing');

let session;
test.beforeEach(async ({ page }) => { session = await start(page); });
test.afterEach(() => { expect(session.stopped, 'nothing was booked or sent').toEqual([]); });

const dupes = (names) => names.filter((n, i) => names.indexOf(n) !== i);
const paths = (links) => links.evaluateAll((as) => as.map((a) => new URL(a.href).pathname));

// ---- Diseases ----
const diseaseLinks = (page) => page.locator('a[href^="/diseases/"]:not([href="/diseases/all"])').filter({ visible: true });
const diseaseSearch = (page) => page.getByPlaceholder(/search diseases/i);

for (const [path, category] of [['/diseases', 'Skin & hair'], ['/diseases/all', 'Dental']]) {
  test(`diseases: ${path} lists diseases, and a category shows only its own`, async ({ page }, info) => {
    await openPage(page, path);
    const chip = (name) => page.getByRole('button', { name: new RegExp(`^${name} \\(\\d+\\)$`) });
    const count = async (name) => Number((await chip(name).innerText()).match(/\((\d+)\)/)[1]);
    const total = await count('All');
    await expect(diseaseLinks(page), `"All (${total})" matches the list`).toHaveCount(total);
    expect.soft(dupes(await paths(diseaseLinks(page))), 'no disease is listed twice').toEqual([]);

    const n = await count(category);
    await chip(category).click();
    await expect(diseaseLinks(page), `"${category} (${n})" shows ${n} diseases`).toHaveCount(n);
    info.annotations.push({ type: 'diseases', description: `${total} in all, ${n} under ${category}` });
  });
}

test('diseases: searching a disease opens its page', async ({ page }) => {
  await openPage(page, '/diseases');
  await diseaseSearch(page).click();
  await diseaseSearch(page).pressSequentially('vertigo', { delay: 80 });
  await session.unlessRefused(() => page.getByRole('option', { name: 'Vertigo', exact: true }).click());
  await page.waitForURL(/\/diseases\/vertigo$/);
  await expect(page.locator('h1')).toContainText(/vertigo/i);
});

test('diseases: a search with no match tells the patient', async ({ page }) => {
  await openPage(page, '/diseases');
  await diseaseSearch(page).click();
  await diseaseSearch(page).pressSequentially('zzqqxx', { delay: 80 });
  await session.unlessRefused(() => expect(page.getByText(/no disease found/i)).toBeVisible());
});

// ---- Services ----
const serviceLinks = (page) => page.locator('a[href^="/all-services/"]').filter({ visible: true });
const serviceSearch = (page) => page.getByRole('searchbox', { name: /search services/i });

test('services: searching a service shows only matches, and opens its doctors', async ({ page }, info) => {
  await openPage(page, '/all-services');
  const before = await serviceLinks(page).count();
  expect(before, 'services are listed').toBeGreaterThan(100);
  await serviceSearch(page).pressSequentially('braces', { delay: 80 });
  const status = page.getByText(/^\d+ of \d+ services match/);
  await expect(status, 'the page says how many services match').toBeVisible();
  const n = Number((await status.innerText()).match(/^\d+/)[0]);
  await expect(serviceLinks(page), 'the number matches the list').toHaveCount(n);
  const names = await serviceLinks(page).allInnerTexts();
  info.annotations.push({ type: 'service_search', description: `${before} → ${names.join(', ')}` });
  expect(names.filter((s) => !/braces/i.test(s)), 'only services with "braces"').toEqual([]);

  await serviceLinks(page).filter({ hasText: /^\s*Braces\s*$/ }).first().click();
  await page.waitForURL(/\/all-services\/braces$/);
  await expect(page.locator('h1')).toContainText(/braces/i);
});

test('services: a search with no match tells the patient', async ({ page }) => {
  await openPage(page, '/all-services');
  await serviceSearch(page).pressSequentially('zzqqxx', { delay: 80 });
  await expect(page.getByText(/no services match .zzqqxx/i)).toBeVisible();
});

// ---- The doctors on a disease page and a service page ----
// Book leads to a booking page, or to a video doctor's /online-consultation/… profile, which has the
// booking form (#book_now) on it. A profile without that form is a dead end: the patient can only call
// (28 Dec 2026: the first doctor on /all-services/braces).
async function opensBooking(request, href) {
  const res = await politeGet(request, href.split('#')[0]);
  if (res.status() !== 200) return false;
  return /\/callcenter$|\/online-consultation\/request$/.test(new URL(res.url()).pathname) || /id=["']book_now["']/.test(await res.text());
}

for (const path of ['/diseases/vertigo', '/all-services/braces']) {
  test(`${path}: doctors are listed with a way to book, and Load More adds others`, async ({ page }, info) => {
    await openPage(page, path);
    const listing = new ListingPage(page);
    await listing.expectLoaded();
    const cards = await listing.readCards();
    expect.soft(cards.filter((c) => !c.name || !c.profile).length, 'every card has a name that links to the profile').toBe(0);
    expect.soft(cards.filter((c) => !c.book.length).map((c) => c.name), 'every doctor has a Book button').toEqual([]);
    expect.soft(dupes(cards.map((c) => c.profile)), 'no doctor is listed twice').toEqual([]);

    await session.allowRead(path);
    const answers = [];
    page.on('response', (r) => { if (r.request().headers()['next-action']) answers.push(r.status()); });
    await listing.loadMore.click();
    // The doctors are added in place, or the next page opens. Either way there must be new ones.
    const fresh = async () => (await listing.readCards().catch(() => [])).filter((c) => !cards.some((b) => b.profile === c.profile));
    await session.unlessRefused(() => expect.poll(async () => (await fresh()).length, { message: 'more doctors are shown', timeout: 30_000 }).toBeGreaterThan(0));
    const after = await listing.readCards();
    const added = after.some((c) => c.profile === cards[0].profile) && after.length > cards.length;
    if (added) expect.soft(dupes(after.map((c) => c.profile)), 'Load More repeats no doctor').toEqual([]);
    info.annotations.push({ type: 'load_more', description: `${cards.length} doctors, then ${(await fresh()).length} new ones at ${new URL(page.url()).pathname}${new URL(page.url()).search}; background answer: ${answers.join(', ') || 'none'}` });
  });

  test(`${path}: every Book button leads to a booking form`, async ({ page, request }, info) => {
    test.setTimeout(120_000);
    await openPage(page, path);
    const listing = new ListingPage(page);
    await listing.expectLoaded();
    const cards = (await listing.readCards()).filter((c) => c.book.length);
    const deadEnds = [];
    for (const c of cards) if (!(await opensBooking(request, c.book[0].href))) deadEnds.push(c.name);
    info.annotations.push({ type: 'book_buttons', description: `${cards.length} doctors checked; no booking form: ${deadEnds.join(', ') || 'none'}` });
    if (deadEnds.length) await markBug(page, info, listing.cards.filter({ hasText: deadEnds[0] }).first(), `Book buttons of ${deadEnds[0]} open the profile, which has no booking form`);
    expect(deadEnds, 'doctors whose Book button does not open a booking form').toEqual([]);
  });

  test(`${path}: "Online" shows only doctors with video, and Book Video Call opens the booking form on video (not sent)`, async ({ page, request }, info) => {
    test.setTimeout(120_000);
    await openPage(page, path);
    const listing = new ListingPage(page);
    await listing.expectLoaded();
    await listing.toggle('Online').click();
    await expect(listing.toggle('Online'), 'the filter is on').toHaveAttribute('aria-pressed', 'true');
    const video = (c) => c.book.find((b) => /video/i.test(b.text));
    // The button turns on before the list changes, and the filter can reload the page, which interrupts
    // the wait. So read the list again until it is filtered.
    let cards = [];
    await expect(async () => {
      await listing.settle();
      cards = await listing.readCards();
      expect(cards.length, 'doctors are listed').toBeGreaterThan(0);
      expect(cards.filter((c) => !video(c)).map((c) => c.name), 'every doctor has Book Video Call').toEqual([]);
    }).toPass({ timeout: 30_000 });

    // The first doctor who can be booked online (the others fail the test above).
    let index = 0;
    while (index < cards.length && !(video(cards[index]) && await opensBooking(request, video(cards[index]).href))) index += 1;
    expect(index, 'a doctor who can be booked by video').toBeLessThan(cards.length);
    await sleep(8000); // that check just read the same address: a tap straight after it gets Cloudflare's security page
    let opened = null;
    page.on('response', (r) => { if (r.request().isNavigationRequest() && r.frame() === page.mainFrame()) opened = r; });
    await listing.cards.nth(index).getByRole('link', { name: /^book video call$/i }).filter({ visible: true }).click();
    await page.waitForURL(/\/callcenter|\/online-consultation\//, { timeout: 30_000 });
    await skipIfBlocked(page, opened);
    info.annotations.push({ type: 'booking_page', description: `${cards[index].name}: ${new URL(page.url()).pathname}` });
    const oldForm = page.locator('#book_now');
    const newForm = page.getByRole('radio', { checked: true });
    try {
      await expect(oldForm.or(newForm).first(), 'the booking form is shown').toBeVisible({ timeout: 20_000 });
    } catch (e) {
      await skipIfBlocked(page, opened); // the security page can also appear after the page has opened
      info.annotations.push({ type: 'page_shown', description: `${opened ? opened.status() : '?'} "${await page.title()}": ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300)}` });
      throw e;
    }
    // A video doctor's own profile offers nothing but video, so there is no choice to check there.
    if (/\/online-consultation\/(?!request)/.test(page.url())) return;
    if (await oldForm.count()) await expect(oldForm, 'it opens on video').toHaveValue(/video consultation/i);
    else await expect(newForm.first(), 'it opens on video').toContainText(/video consultation/i);
  });
}

// ---- Symptoms ----
// The page saves every search ("save-symptom-search") and waits for the answer, which names the
// specialty, before it opens the doctors. The tests answer that request themselves, so no test search
// reaches the site's records. So the symptom → specialty choice made by the server is not tested here.
async function answerSearches(page, slug) {
  await page.route(/\/api\/mobile\/symptoms\/save-(symptom|not-found)-search$/, (route) => route.fulfill({ json: { status: true, speciality_slug: slug } }));
}

async function expectDoctorsFor(page, symptom) {
  await page.waitForURL((u) => u.pathname.startsWith('/doctors/') && u.searchParams.get('symptom') === symptom, { timeout: 30_000 });
  await skipIfBlocked(page, null);
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /^book (appointment|video call)$/i }).filter({ visible: true }).first(), 'doctors can be booked').toBeVisible();
}

test('symptoms: the page has a heading patients can see that says what it is', async ({ page }, info) => {
  await openPage(page, '/symptoms');
  const h1 = page.locator('h1').first();
  if (!(await h1.isVisible())) await markBug(page, info, null, `F13: the page's only H1 is "${(await h1.textContent()).trim()}" and it is hidden`);
  await expect.soft(h1, 'the H1 is about symptoms, not "Recent Searches" (F13)').toContainText(/symptom/i);
  await expect.soft(page, 'the title spells "Symptoms" correctly (F13)').toHaveTitle(/symptoms/i);
});

test('symptoms: tapping a common symptom opens doctors for it', async ({ page }) => {
  await openPage(page, '/symptoms');
  await page.locator('a.symptom-home[data-symptom="fever"]').filter({ visible: true }).first().click();
  await expectDoctorsFor(page, 'fever');
});

test('symptoms: a category lists its symptoms, and one of them opens doctors', async ({ page }, info) => {
  await openPage(page, '/symptoms');
  await page.locator('.popular-symptom-modal').filter({ hasText: 'Skin & Hair' }).filter({ visible: true }).first().click();
  const items = page.locator('#symptoms-modal-data .symptom-redirect').filter({ visible: true });
  await session.unlessRefused(() => expect(items.first(), 'the window lists symptoms').toBeVisible());
  info.annotations.push({ type: 'skin_and_hair', description: (await items.allInnerTexts()).map((t) => t.trim()).join(', ') });
  const symptom = await items.first().getAttribute('data-item-slug');
  await items.first().click();
  await expectDoctorsFor(page, symptom);
});

test('symptoms: searching a symptom opens doctors for it', async ({ page }) => {
  await answerSearches(page, 'general-physician');
  await openPage(page, '/symptoms');
  await page.locator('#symptomPageSearch').click();
  await page.locator('#symptomPageSearch').pressSequentially('fever', { delay: 100 });
  await page.locator('#symptomPageSearchautocomplete-list > div').filter({ hasText: /^\s*fever\s*$/i }).first().click();
  await expectDoctorsFor(page, 'fever');
});

test('symptoms: a search with no match tells the patient', async ({ page }) => {
  await answerSearches(page, '');
  await openPage(page, '/symptoms');
  await page.locator('#symptomPageSearch').click();
  await page.locator('#symptomPageSearch').pressSequentially('zzqqxx', { delay: 100 });
  await expect(page.getByText(/no record found/i)).toBeVisible();
});
