// Surgeries: the /surgeries list and one surgery page, on phone and desktop. Read-only.
// Mapped on the live site on 16 Dec 2026 (both pages are on the new site):
//  - /surgeries lists surgeries and procedures, each linking to /surgeries/<name>.
//  - A surgery page (e.g. /surgeries/hijama) has one H1 ("<Surgery> | Best Surgeons"), a question
//    form (question, contact number, name, city) with a "Book a Free Call" button, and a
//    "Video consultation" link. The form is never filled in or sent: every POST is stopped.
//  - Known bug UX-001: the page could be scrolled sideways on a phone. On 16 Dec it was not seen at
//    360, 375 or 412 px; the test checks all three widths so it shows if it comes back.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders } = require('./guard');
const { markBug } = require('./mark');

const LIST = '/surgeries';
const PHONE_WIDTHS = [360, 375, 412];

let stopped;
test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
  stopped = await blockOrders(page);
});

const isPhone = (page) => (page.viewportSize() || {}).width < 768;

async function open(page, path) {
  const res = await page.goto(path, { waitUntil: 'load' });
  await skipIfBlocked(page, res);
  expect(res.status(), `${path} loads`).toBe(200);
  return res;
}

// The elements that stick out to the right of the screen (the cause of sideways scroll).
async function sideways(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const over = document.documentElement.scrollWidth - vw;
    const wide = [...document.querySelectorAll('body *')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.right > vw + 1 && getComputedStyle(e).position !== 'fixed';
    });
    // Keep the outermost ones only.
    const top = wide.filter((e) => !wide.some((o) => o !== e && o.contains(e)));
    top.forEach((e) => e.setAttribute('data-qa-wide', '1'));
    return { over, count: top.length, what: top.slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0].slice(0, 50)}`) };
  });
}

// On a phone: the page must not scroll sideways at 360, 375 and 412 px.
async function checkNoSideways(page, info, path) {
  if (!isPhone(page)) return;
  const size = page.viewportSize();
  const bad = [];
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: size.height });
    await page.waitForTimeout(500); // let the layout settle after the resize
    const s = await sideways(page);
    if (s.over > 1) {
      bad.push(`${width}px: ${s.over}px too wide (${s.what.join(', ')})`);
      if (bad.length === 1) await markBug(page, info, '[data-qa-wide]', `UX-001: page scrolls sideways at ${width}px (${s.over}px too wide)`);
    }
  }
  await page.setViewportSize(size);
  info.annotations.push({ type: 'sideways_scroll', description: `${path}: ${bad.join(' | ') || 'none at 360, 375, 412 px'}` });
  expect.soft(bad, `${path} does not scroll sideways on a phone (UX-001)`).toEqual([]);
}

async function surgeryLinks(page) {
  const hrefs = await page.locator('a[href*="/surgeries/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  return [...new Set(hrefs.map((h) => new URL(h, 'https://www.marham.pk').pathname).filter((p) => /^\/surgeries\/[a-z0-9-]+$/.test(p)))];
}

test('surgeries list: loads with one heading and links to surgeries', async ({ page }, info) => {
  await open(page, LIST);
  await expect(page, 'the page has a title').toHaveTitle(/surger/i);
  await expect(page.locator('h1'), 'exactly one H1').toHaveCount(1);
  await expect(page.locator('h1'), 'the H1 is about surgeries').toContainText(/surger/i);
  const links = await surgeryLinks(page);
  info.annotations.push({ type: 'surgery_links', description: String(links.length) });
  expect(links.length, 'the list links to surgery pages').toBeGreaterThanOrEqual(5);
  await checkNoSideways(page, info, LIST);
  expect(stopped, 'nothing was sent to Marham').toEqual([]);
});

test('surgery page: loads, one heading, a visible way to ask or book (never sent)', async ({ page }, info) => {
  await open(page, LIST);
  const [path] = await surgeryLinks(page);
  expect(path, 'the list links to at least one surgery page').toBeTruthy();
  await open(page, path);
  info.annotations.push({ type: 'page', description: path });

  await expect(page.locator('h1'), 'exactly one H1').toHaveCount(1);
  await expect(page.locator('h1'), 'the H1 is shown').toBeVisible();
  const h1 = (await page.locator('h1').innerText()).trim();
  expect(h1.length, 'the H1 has text').toBeGreaterThan(3);

  // A way to book or ask: the "Book a Free Call" form, or a video consultation link.
  const book = page.getByRole('button', { name: /book a free call/i });
  const video = page.getByRole('link', { name: /video consultation/i });
  const hasBook = await book.first().isVisible().catch(() => false);
  const hasVideo = await video.first().isVisible().catch(() => false);
  info.annotations.push({ type: 'ways_to_book', description: `Book a Free Call: ${hasBook ? 'yes' : 'no'}, Video consultation link: ${hasVideo ? 'yes' : 'no'}` });
  if (!hasBook && !hasVideo) await markBug(page, info, null, `No visible way to book or ask on ${path}`);
  expect(hasBook || hasVideo, 'a visible way to book or ask (Book a Free Call or Video consultation)').toBe(true);
  if (hasBook) {
    // The form has the fields a patient needs; it is checked, never filled in or sent.
    const form = page.locator('form').filter({ has: book });
    for (const [label, sel] of [['contact number', 'input[type=tel]'], ['name', 'input[name*=name i]'], ['city', 'input[name*=city i]']]) {
      await expect.soft(form.locator(sel), `the form asks for ${label}`).toHaveCount(1);
    }
  }
  await checkNoSideways(page, info, path);
  expect(stopped, 'nothing was sent to Marham').toEqual([]);
});
