// Accessibility (WCAG 2.2 AA, automated part) on key pages, phone and desktop, with axe-core
// (@axe-core/playwright). axe finds about a third of accessibility problems (contrast, names,
// labels, tap size, keyboard access to scroll areas); a person still has to check keyboard use
// and screen readers.
//
// How it is judged (since 16 Dec 2026): any serious or critical problem fails the test, with a
// red box on the first place it was found. Every problem is counted by rule in the annotations
// ("serious_by_rule", "minor_by_rule"), and the full axe output is attached as axe-results.json.
// Rules already seen on 13 Dec are labelled "known since 13 Dec" so new ones stand out.
// Read-only: it only loads pages.
const { test, expect } = require('./fixtures');
const { default: AxeBuilder } = require('@axe-core/playwright');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked } = require('./guard');
const { markBug } = require('./mark');
const { TEST_PROFILES } = require('./urls');

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const SERIOUS = ['serious', 'critical'];

// Serious problems seen on 13 Dec 2026, by page (for labelling only; they still fail the test).
const SEEN_13_DEC = {
  home: ['color-contrast', 'nested-interactive', 'scrollable-region-focusable', 'target-size'],
  'Lahore pediatrician listing': ['scrollable-region-focusable', 'target-size'],
};

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'Lahore pediatrician listing', path: '/doctors/lahore/pediatrician' },
  // Unaiza Nisar test profile: new site (Pediatrics) since 15 Dec.
  { name: 'test profile', path: TEST_PROFILES[1] },
  { name: 'labs', path: '/labs' },
  { name: 'medicines', path: '/medicines' },
];

test.beforeEach(async ({ page }) => {
  await captureAndSilenceBeacons(page);
});

const byRule = (list) => list.map((v) => `${v.id} ${v.nodes.length}`).join(' · ') || 'none';

for (const p of PAGES) {
  test(`accessibility: ${p.name} has no serious or critical problems`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const res = await page.goto(p.path, { waitUntil: 'load' });
    await skipIfBlocked(page, res);
    expect(res.status(), `${p.path} loads`).toBe(200);
    // Ready when the footer is in the page (the home page's H1 is hidden on phones, so not the H1).
    await expect(page.locator('footer').first(), 'the page content is shown before scanning').toBeAttached({ timeout: 15_000 });
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});

    // Basics a screen reader needs on every page.
    expect.soft(await page.title(), 'the page has a title').not.toBe('');
    expect.soft(await page.locator('html').getAttribute('lang'), 'the page declares its language').toBeTruthy();

    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(result.passes.length, 'axe actually checked the page').toBeGreaterThan(5);
    await info.attach('axe-results.json', { body: JSON.stringify(result.violations, null, 2), contentType: 'application/json' });

    const serious = result.violations.filter((v) => SERIOUS.includes(v.impact));
    const minor = result.violations.filter((v) => !SERIOUS.includes(v.impact));
    const seen = SEEN_13_DEC[p.name] || [];
    info.annotations.push(
      { type: 'page', description: p.path },
      { type: 'serious_by_rule', description: byRule(serious) },
      { type: 'minor_by_rule', description: byRule(minor) },
    );
    const gone = seen.filter((id) => !serious.some((v) => v.id === id));
    if (gone.length) info.annotations.push({ type: 'fixed_since_13_dec', description: gone.join(', ') });

    if (serious.length) {
      const first = serious[0];
      await markBug(page, info, page.locator(first.nodes[0].target.join(' ')).first(),
        `Accessibility (${first.impact}): ${first.help} (${first.id}, ${first.nodes.length} place(s))`);
    }
    expect(serious.map((v) => `${v.impact} ${v.id}${seen.includes(v.id) ? ' (known since 13 Dec)' : ' (NEW)'}: `
      + `${v.help} (${v.nodes.length} place(s)), e.g. ${v.nodes[0].target.join(' ')}`),
    'no serious or critical accessibility problems').toEqual([]);
  });
}
