// Shared helpers that keep test problems from being reported as site bugs.
// - politeGet(): spaces out HTTP checks and waits out Cloudflare 429s; if the site still
//   rate-limits us, the check is skipped ("not run"), not failed.
// - skipIfBlocked(): a browser check that lands on Cloudflare's security page is skipped.
// - topVisible(): the Book button a phone user sees first (the sticky bar), not the first in the HTML.
// - setValue(): fills an input without the value appearing in the public report's step list.
const { test } = require('@playwright/test');

const GAP_MS = Number(process.env.QA_REQUEST_GAP_MS || 1500); // between HTTP checks, per worker
let lastRequestAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function politeGet(request, path, opts = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const wait = lastRequestAt + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    const res = await request.get(path, opts);
    if (res.status() !== 429) return res;
    const retryAfter = Number(res.headers()['retry-after']) || 10;
    await sleep(Math.min(retryAfter, 30) * 1000);
  }
  const info = test.info();
  info.annotations.push({ type: 'rate_limited', description: `${path}: 429 three times` });
  test.skip(true, `Cloudflare rate-limited the test machine (429) on ${path}: test problem, not a site result`);
}

const CHALLENGE = /performing security verification|just a moment|attention required|verify you are human/i;

async function skipIfBlocked(page, response) {
  const status = response ? response.status() : 0;
  const title = await page.title().catch(() => '');
  if (status === 429 || CHALLENGE.test(title)) {
    test.info().annotations.push({ type: 'blocked', description: `${page.url()}: ${status} ${title}`.slice(0, 200) });
    test.skip(true, 'Cloudflare blocked the test machine (429 or security page): test problem, not a site result');
  }
}

// The visible match nearest the top of the screen (a sticky bar beats a button lower in the page).
async function topVisible(locator) {
  const n = await locator.count();
  let best = null;
  for (let i = 0; i < n; i++) {
    const el = locator.nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    const box = await el.boundingBox();
    if (box && (!best || box.y < best.box.y)) best = { el, box };
  }
  return best ? best.el : locator.first();
}

// Sets an input's value the way typing does (works for React and jQuery pages).
// The value is passed to the page, not to a Playwright action, so it is not printed in the report.
async function setValue(page, selector, value) {
  await page.locator(selector).first().waitFor({ state: 'visible' });
  await page.evaluate(([sel, v]) => {
    const el = document.querySelector(sel);
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    el.focus();
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
  }, [selector, value]);
}


// Site rule (owner, 4 Dec 2026): a patient with 2 appointments "In Process" with the same doctor
// cannot book that doctor a 3rd time. Test bookings use the same patient every day, so this will
// happen. When a booking does not go through, call this: if the page shows a message like that,
// the test is skipped (not failed) with a clear note to change the old appointments' status in
// the admin panel. If the message is new to us, nothing is skipped and the normal failure shows
// the page, so the pattern can be updated.
const LIMIT_RE = /already (have|has|booked)|(appointments?|booking|request)s? (is|are)? ?(already )?in process|pending (appointment|booking|request)|can(not|['’]t) book|not allowed to book|booking limit|maximum (number of )?(appointments|bookings)/i;
const MESSAGE_AREAS = '[role=alert], [role=alertdialog], [role=dialog], [role=status], .swal2-popup, .toast, .alert, .modal.show, .text-danger, .invalid-feedback, .error, .error-message';

async function skipIfBookingLimit(page, doctor) {
  const texts = await page.locator(MESSAGE_AREAS).evaluateAll((els) => els
    .filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
    .map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim())
    .filter((t) => t && t.length < 400)).catch(() => []);
  // The old booking page shows its message in a plain box that none of the areas above match (25 and
  // 26 Dec 2026: "You have already booked two appointments with Dr. ..."), so look for that sentence too.
  const plain = page.getByText(/already booked (two|2) appointments/i).filter({ visible: true }).last();
  if (await plain.count()) texts.push((await plain.innerText()).replace(/\s+/g, ' ').trim());
  const hit = texts.find((t) => LIMIT_RE.test(t));
  if (!hit) return;
  const note = `Booking blocked by the 2-open-appointments rule (${doctor}): "${hit.slice(0, 160)}". `
    + 'Change the status of the open QA TEST appointments with this doctor in the admin panel, then re-run.';
  test.info().annotations.push({ type: 'booking_limit', description: note });
  console.log(`\n>>> ${note}\n`);
  test.skip(true, note);
}

// Safety net for order and booking forms (labs, medicines, listings): any POST/PUT/PATCH/DELETE to a
// Marham address is stopped before it leaves the browser, so no real order or booking can ever be
// made, even if a click lands on a submit button by mistake. Cloudflare's own calls pass.
// Page-view and doctor-impression counters (QUIET) are stopped too, so test runs do not add to the
// doctors' impression numbers, but they are not reported. Returns the list of other stopped
// requests: each test checks it stays empty.
const QUIET = /\/api\/(track-page|listing\/add-doctor-impressions)\b/;
async function blockOrders(page) {
  const stopped = [];
  await page.route('**/*', (route) => {
    const req = route.request();
    const url = req.url();
    let host = '';
    try { host = new URL(url).hostname; } catch { /* ignore */ }
    if (req.method() !== 'GET' && /(^|\.)marham\.pk$/.test(host) && !/\/cdn-cgi\//.test(url)) {
      if (!QUIET.test(url)) stopped.push(`${req.method()} ${url.split('?')[0]}`);
      return route.abort();
    }
    return route.continue();
  });
  return stopped;
}

module.exports = { politeGet, skipIfBlocked, skipIfBookingLimit, topVisible, setValue, sleep, blockOrders };
