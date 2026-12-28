// @ts-check
const { defineConfig, devices } = require('@playwright/test');

// Checks against the live site. Only booking-full.spec.js submits bookings, on the 3 test
// profiles, as "QA TEST"; nothing ever types an OTP or card details (the owner types the OTP
// herself on a manual run).
module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 1,                // one retry so a network blip is not reported as a bug
  workers: 2,                // be gentle with the live site
  fullyParallel: false,
  reporter: [
    ['list'],
    ['json', { outputFile: 'results/results.json' }],
    ['html', { outputFolder: 'results/html', open: 'never' }],
  ],
  use: {
    baseURL: process.env.BASE_URL || 'https://www.marham.pk',
    userAgent: 'MarhamQA/1.0 (+qa-agent; read-only) Playwright',
    trace: 'retain-on-failure',
    // Failure screenshots are taken by tests/fixtures.js and tests/mark.js, with the problem
    // boxed in red, so Playwright's own unmarked failure screenshot is turned off.
    screenshot: 'off',
    // Videos: only the high-priority browser checks (booking.spec.js, speed.spec.js) keep one,
    // and only when they fail. See test.use({ video }) at the top of those files.
    video: 'off',
    // X-QA-Token: a secret code Cloudflare can use to let this test machine through its security
    // page (repository secret QA_CF_TOKEN + a Cloudflare rule made by a developer). Never printed.
    extraHTTPHeaders: { 'X-Marham-QA': '1', ...(process.env.QA_CF_TOKEN ? { 'X-QA-Token': process.env.QA_CF_TOKEN } : {}) },
  },
  projects: [
    { name: 'api', testMatch: /(smoke|seo|onpage|links|split|sections|basics)\.spec\.js/ },
    { name: 'mobile', testMatch: /(booking|tracking|screens|speed|home|listing|old-listing|profiles|labs|medicines|a11y|badges|surgeries|consultation|directories|near-me|join-doctor)\.spec\.js/, use: { ...devices['Pixel 7'] } },
    { name: 'desktop', testMatch: /(tracking|screens|home|listing|old-listing|labs|medicines|a11y|badges|surgeries|consultation|directories|near-me|join-doctor)\.spec\.js/, use: { ...devices['Desktop Chrome'] } },
    // Real bookings: never retried (a retry would book twice), and no trace or video, because the
    // public report must never show the test phone number.
    { name: 'booking-full', testMatch: /booking-full\.spec\.js/, retries: 0,
      use: { ...devices['Pixel 7'], trace: 'off', video: 'off' } },
  ],
});
