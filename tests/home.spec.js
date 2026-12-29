// Home page (www.marham.pk/): what a patient does there, on phone and desktop.
// Read-only: it searches, opens lists and menus and follows links, but never submits anything.
// Page checks that apply to every key page (loads, SEO tags, size, screenshots) are in
// smoke/onpage/screens; broken links are in links.spec.js; speed in speed.spec.js.
// Selectors live in tests/pages/home.js.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked } = require('./guard');
const { markBug } = require('./mark');
const { HomePage, HELPLINE } = require('./pages/home');

let home;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  home = new HomePage(page);
});

async function openHome(page) {
  const res = await home.open();
  await skipIfBlocked(page, res);
  await home.acceptCookies();
}

test('home: main heading and service tiles are shown', async ({ page }, info) => {
  await openHome(page);
  await expect(home.heading()).toBeVisible();
  await expect(page.getByText(/how can we help you today/i).filter({ visible: true }).first()).toBeVisible();
  // SEO: there must be exactly one <h1>. On a phone it is hidden (an <h2> shows the words instead).
  const h1 = await page.locator('h1').evaluateAll((els) => els.map((e) => ({ text: e.innerText.trim(), shown: !!(e.offsetWidth || e.offsetHeight) })));
  info.annotations.push({ type: 'h1', description: JSON.stringify(h1) });
  expect.soft(h1.length, 'exactly one <h1>').toBe(1);
  for (const name of ['Video Consultation', 'In-clinic Visit', 'Labs', 'Medicines', 'Hospitals', 'Health Hub']) {
    await expect.soft(home.tile(name), `"${name}" tile is shown`).toBeVisible();
  }
});

test('home: cookie banner is shown to a first-time visitor and closes', async ({ page, context }, info) => {
  const res = await home.open();
  await skipIfBlocked(page, res);
  await expect(home.cookieBanner, 'cookie banner is shown').toBeVisible();
  if (home.isPhone()) {
    // On 30 Nov 2026 the banner covered the bottom bar (Home, Login, Helpline) until accepted.
    const covered = await page.evaluate(() => {
      const bar = [...document.querySelectorAll('.cz-handheld-toolbar-item')].find((e) => e.offsetParent !== null);
      if (!bar) return null;
      const r = bar.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!(top && top.closest('#gdpr-consent-banner'));
    });
    info.annotations.push({ type: 'banner_covers_bottom_bar', description: String(covered) });
    if (covered) await markBug(page, info, home.cookieBanner, 'Cookie banner covers the bottom bar (Home, Login, Helpline)');
    expect.soft(covered, 'the cookie banner does not cover the bottom bar').not.toBe(true);
  }
  await home.cookieAgree.click();
  await expect(home.cookieBanner, 'banner closes after "I Agree"').toBeHidden();
  const consent = (await context.cookies()).find((c) => c.name === 'user_gdpr_consent');
  expect(consent && consent.value, 'the choice is remembered (cookie user_gdpr_consent=1)').toBe('1');
});

test('home: search suggests a specialty and opens its listing', async ({ page }, info) => {
  await openHome(page);
  await home.search('dermatologist');
  const specialty = home.suggestions.filter({ hasText: /^\s*dermatologist\s*-\s*in\b/i }).first();
  await expect(specialty, 'a "Dermatologist - in <city>" suggestion appears').toBeVisible({ timeout: 15_000 });
  info.annotations.push({ type: 'suggestions', description: String(await home.suggestions.count()) });
  // The suggestion names the place it opens: "in Pakistan" when no city is chosen (since 28 Dec 2026),
  // otherwise "in <city>". The listing must be the one for that place.
  const place = (await specialty.innerText()).replace(/\s+/g, ' ').trim().replace(/^.*\bin\s+/i, '');
  info.annotations.push({ type: 'suggested_place', description: place });
  const path = /^pakistan$/i.test(place) ? '/doctors/dermatologist' : `/doctors/${place.toLowerCase().replace(/\s+/g, '-')}/dermatologist`;
  await specialty.click();
  await page.waitForURL((url) => url.pathname.replace(/\/$/, '') === path, { timeout: 30_000 });
  await skipIfBlocked(page);
  await expect(page.getByRole('heading', { name: new RegExp(`dermatologists?\\b.*\\b${place}`, 'i') }).filter({ visible: true }).first(), `the listing heading names the specialty and "${place}"`).toBeVisible();
});

test('home: a search with no match tells the patient', async ({ page }, info) => {
  await openHome(page);
  const box = await home.search('qqzzxx');
  await page.waitForTimeout(2500); // let the suggestion request come back
  const visibleSuggestions = await home.suggestions.count();
  const message = page.getByText(/no (results|match|doctor)|not found|nothing found|try (another|a different)/i).first();
  const told = await message.isVisible().catch(() => false);
  info.annotations.push({ type: 'no_match', description: `suggestions=${visibleSuggestions}, message=${told}` });
  // On 30 Nov 2026 nothing appeared: no suggestions and no message.
  if (!told) await markBug(page, info, box, 'Search for "qqzzxx": no results and no message');
  expect.soft(told, 'a "no results" message is shown').toBe(true);
});

test('home: In-clinic Visit → specialty → city listing', async ({ page }, info) => {
  await openHome(page);
  const label = await home.pickSpecialty('In-clinic Visit', 'pediatrician');
  info.annotations.push({ type: 'asked_for_city', description: String(!!home.askedCity) });
  await page.waitForURL(/\/doctors\/[a-z-]+\/pediatrician\/?(\?|$)/, { timeout: 30_000 });
  const h1 = (await page.getByRole('heading', { name: /pediatrician/i }).filter({ visible: true }).first().innerText()).trim();
  // The list and the listing count doctors differently; recorded so the two can be compared.
  info.annotations.push({ type: 'counts', description: `list: "${label}" · listing: "${h1}"` });
  expect(h1).toMatch(/pediatrician/i);
});

test('home: Video Consultation → specialty → a doctor listing', async ({ page }, info) => {
  await openHome(page);
  await home.pickSpecialty('Video Consultation', 'pediatrician');
  await page.waitForURL(/\/(doctors|online-consultation)\//, { timeout: 30_000 });
  // On 30 Nov 2026 this opened /doctors/pediatrician (all doctors, not only video).
  info.annotations.push({ type: 'lands_on', description: new URL(page.url()).pathname });
  await expect(page.getByRole('heading', { name: /pediatrician/i }).filter({ visible: true }).first(), 'the listing heading names the specialty').toBeVisible();
});

test('home: choosing a city updates the page', async ({ page }, info) => {
  await openHome(page);
  const before = await home.currentCity();
  const city = /karachi/i.test(before) ? 'Islamabad' : 'Karachi';
  info.annotations.push({ type: 'city', description: `${before} → ${city}` });
  await home.chooseCity(city);
  await expect(page.getByRole('heading', { name: new RegExp(`doctors in ${city}`, 'i') }).first(), `the doctors section switches to ${city}`).toBeVisible();
});

test('home: the menu opens and lists the main sections', async ({ page }) => {
  await openHome(page);
  if (home.isPhone()) {
    await home.menuToggle.click();
    await expect(home.menuOpen, 'the ☰ menu opens').toBeChecked();
  }
  const nav = page.locator('.nav');
  for (const [name, href] of [['Surgeries', /\/surgeries$/], ['Health Hub', /\/healthhub\/?$/], ['Forum', /\/forum$/], ['Join as Doctor', /\/register\/doctor$/]]) {
    const link = nav.getByRole('link', { name: new RegExp(`^${name}$`, 'i') }).first();
    await expect.soft(link, `menu shows "${name}"`).toBeVisible();
    await expect.soft(link, `"${name}" goes to the right page`).toHaveAttribute('href', href);
  }
  if (home.isPhone()) {
    await home.menuToggle.click();
    await expect(home.menuOpen, 'the ☰ menu closes').not.toBeChecked();
  }
});

test('home (phone): Helpline shows the helpline number and calls it', async ({ page }) => {
  test.skip(!home.isPhone(), 'the Helpline button is in the phone bottom bar');
  await openHome(page);
  await page.locator('a[href="#helpline-modal"]:visible').first().click();
  await expect(home.helplineModal, 'the helpline window opens').toBeVisible();
  const call = home.helplineModal.getByRole('button', { name: HELPLINE }).first();
  await expect(call, `shows ${HELPLINE}`).toBeVisible();
  await expect(call, `tapping it calls ${HELPLINE}`).toHaveAttribute('onclick', new RegExp(`tel:${HELPLINE}`));
});

test('home: app download links point to the stores', async ({ page }) => {
  await openHome(page);
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect.soft(hrefs.some((h) => /play\.google\.com\/store\/apps\/details\?id=controllers\.marham/.test(h)), 'Google Play link').toBe(true);
  expect.soft(hrefs.some((h) => /apps\.apple\.com\/.+id1095243102/.test(h)), 'App Store link').toBe(true);
});
