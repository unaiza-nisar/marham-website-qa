// Setup shared by the read-only page tests (consultation, directories, near-me, join-doctor).
// start(page) pauses, silences analytics and stops every request that could send something, then returns:
//   stopped            requests that were stopped: each test checks that it stays empty
//   allowRead(path)    lets the new site's own "load doctors" calls through on that page. They are POSTs
//                      to the page itself (Next.js server actions, header next-action) that only read doctors.
//   unlessRefused(fn)  runs a check that waits for data the page loads itself. If it fails and Cloudflare
//                      refused one of those requests (429), the test is skipped instead of failing.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, blockOrders, sleep } = require('./guard');

// These tests are short: without a pause they load pages faster than Cloudflare allows (seen 28 Dec 2026).
const PAUSE_MS = 8000;
// The site's own usage and speed counters: still stopped, but not a sign that something was sent.
const COUNTER = /\/api\/(user\/tracking|cwv\/record)$/;
const isMarham = (url) => /(^|\.)marham\.pk$/.test(new URL(url).hostname);

async function start(page) {
  await sleep(PAUSE_MS);
  await captureAndSilenceBeacons(page);
  const all = await blockOrders(page);
  const refused = [];
  page.on('response', (r) => {
    if (r.status() === 429 && /^(xhr|fetch)$/.test(r.request().resourceType()) && isMarham(r.url())) refused.push(r.url().split('?')[0]);
  });
  return {
    get stopped() { return all.filter((r) => !COUNTER.test(r)); },
    allowRead: (path) => page.route((u) => isMarham(u.href) && u.pathname === path, (route) => {
      const req = route.request();
      return req.method() === 'POST' && req.headers()['next-action'] ? route.continue() : route.fallback();
    }),
    unlessRefused: async (check) => {
      try {
        return await check();
      } catch (e) {
        test.skip(refused.length > 0, `Cloudflare refused ${refused[0]} (429): test problem, not a site result`);
        throw e;
      }
    },
  };
}

// Opens a page and checks what every indexable page needs: it loads, has a title, one H1 and its own canonical.
async function openPage(page, path) {
  const res = await page.goto(path, { waitUntil: 'load' });
  await skipIfBlocked(page, res);
  expect(res.status(), `${path} loads`).toBe(200);
  await expect(page, `${path} has a title`).toHaveTitle(/\S{3,}/);
  await expect.soft(page.locator('h1'), `${path} has exactly one H1`).toHaveCount(1);
  await expect.soft(page.locator('link[rel=canonical]'), `${path} canonical points to itself`).toHaveAttribute('href', new RegExp(`^https://www\\.marham\\.pk${path}/?$`));
  return res;
}

module.exports = { start, openPage };
