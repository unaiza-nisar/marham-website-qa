// The 50/50 listing split (T1): pulmonologist, neuro physician, ENT and neurosurgeon listings in
// Lahore, Karachi, Islamabad and Rawalpindi, from 19 Nov to 28 Dec 2026. All 16 are now 100% new, so
// the test checks that nobody gets the old page, not even a visitor with the old legacy cookie.
// How the split worked: each visitor was put in
// "new" or "legacy" (header x-ab-variant, cookie ab_list-<city>-<specialty>, path = the listing
// folder, so the doctor profiles and booking pages under it follow the same group).
// HTTP only, read-only. Checked by hand on 10 Dec 2026 (qa/2026-12-10.md in SeoOptimization).
//
// What it checks, per page:
// 1. Each group really gets its own site: legacy = the old PHP page (GTM tag, no /_next/),
//    new = the new site (/_next/). On 10 Dec three Islamabad pages served a new-site page to the
//    legacy group too: this check fails until that is fixed.
// 2. Fresh visitors are still being split (both versions seen), or, once a page is moved to
//    100% new, only the new version is served.
// 3. Which version Googlebot gets (recorded). T1's problem: Google only sees "new" while half of
//    visitors get the old page. When a page is 100% new, Googlebot must get new.
// 4. The group sticks on a doctor profile under the listing (legacy cookie → legacy profile).
//
// When a page goes 100% new, change its mode below from 'split' to 'new'.
const { test, expect, request: pw } = require('@playwright/test');
const { politeGet } = require('./guard');

// A new, empty visitor for every request: the site sets the group cookie on the first visit, and a
// shared request context would keep sending it, so every "fresh" visit would get the same group.
async function getAsNewVisitor(baseURL, path, headers = {}) {
  const ctx = await pw.newContext({
    baseURL,
    userAgent: headers['User-Agent'] || 'MarhamQA/1.0 (+qa-agent; read-only) Playwright',
    extraHTTPHeaders: { 'X-Marham-QA': '1', ...(process.env.QA_CF_TOKEN ? { 'X-QA-Token': process.env.QA_CF_TOKEN } : {}), ...Object.fromEntries(Object.entries(headers).filter(([k]) => k !== 'User-Agent')) },
  });
  try {
    const res = await politeGet(ctx, path);
    return { status: res.status(), header: variantOf(res), html: await res.text() };
  } finally {
    await ctx.dispose();
  }
}

const CITY_CODE = { lahore: 'lhr', karachi: 'khi', islamabad: 'isl', rawalpindi: 'rwp' };
const SPECIALTIES = ['pulmonologist', 'neuro-physician', 'ent-specialist', 'neuro-surgeon'];
const MODE = {}; // 'city/specialty' -> 'split' | 'new'
for (const city of Object.keys(CITY_CODE)) for (const s of SPECIALTIES) MODE[`${city}/${s}`] = 'new';

const FRESH_VISITS = Object.values(MODE).includes('split') ? 10 : 3; // fresh visits per page; with a true 50/50, one version missing from all 10 happens 0.2% of the time
const GOOGLEBOT = 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const variantOf = (res) => (res.headers()['x-ab-variant'] || '').trim().toLowerCase() || 'none';
function stackOf(html) {
  if (/\/_next\//.test(html)) return 'new';
  if (/GTM-5QSCKXR/.test(html)) return 'legacy';
  return 'unknown';
}

for (const [key, mode] of Object.entries(MODE)) {
  const [city, specialty] = key.split('/');
  const path = `/doctors/${key}`;
  const cookieName = `ab_list-${CITY_CODE[city]}-${specialty}`;

  test(`${mode === 'new' ? 'new site for everyone' : '50/50 split'}: ${path}`, async ({ baseURL }, info) => {
    test.setTimeout(5 * 60_000);
    info.annotations.push({ type: 'mode', description: mode });

    // 1. Each group gets its own site.
    const served = {};
    for (const group of ['legacy', 'new']) {
      const r = await getAsNewVisitor(baseURL, path, { Cookie: `${cookieName}=${group}` });
      expect(r.status, `${path} loads for the ${group} group`).toBe(200);
      served[group] = { header: r.header, stack: stackOf(r.html), html: r.html };
      info.annotations.push({ type: `${group}_group_gets`, description: `header ${served[group].header}, page ${served[group].stack}` });
    }
    if (mode === 'split') {
      expect.soft(served.legacy.header, 'legacy group: header says legacy').toBe('legacy');
      expect.soft(served.legacy.stack, 'legacy group: gets the old (PHP) page').toBe('legacy');
    } else {
      expect.soft(served.legacy.stack, 'a visitor with the old legacy cookie gets the new site too').toBe('new');
    }
    expect.soft(served.new.stack, 'new group: gets the new site').toBe('new');

    // 2. Fresh visitors (no cookie).
    const seen = { new: 0, legacy: 0, none: 0 };
    for (let i = 0; i < FRESH_VISITS; i++) {
      const r = await getAsNewVisitor(baseURL, path);
      const v = mode === 'split' ? r.header : stackOf(r.html); // the group header is gone once the split stops
      seen[v in seen ? v : 'none'] += 1;
    }
    info.annotations.push({ type: 'fresh_visits', description: `new ${seen.new}, legacy ${seen.legacy}, unknown ${seen.none} (of ${FRESH_VISITS})` });
    if (mode === 'split') {
      expect.soft(seen.new > 0 && seen.legacy > 0, 'fresh visitors get both versions (split still running)').toBe(true);
    } else {
      expect(seen.new, 'page is 100% new: every visitor gets the new site').toBe(FRESH_VISITS);
    }

    // 3. Googlebot.
    const bot = await getAsNewVisitor(baseURL, path, { 'User-Agent': GOOGLEBOT });
    const botStack = stackOf(bot.html);
    info.annotations.push({ type: 'googlebot_gets', description: `header ${bot.header}, page ${botStack}` });
    if (mode === 'new') expect(botStack, 'Googlebot gets the new site').toBe('new');

    // 4. The group sticks on a doctor profile under the listing.
    const slug = (served.legacy.html.match(new RegExp(`href="(?:https://www\\.marham\\.pk)?${path}/((?:dr|prof|assoc|asst|assist)-[a-z0-9-]+)"`)) || [])[1];
    if (slug && mode === 'split') {
      const prof = await getAsNewVisitor(baseURL, `${path}/${slug}`, { Cookie: `${cookieName}=legacy` });
      info.annotations.push({ type: 'profile_checked', description: `${path}/${slug}: header ${prof.header}` });
      expect.soft(prof.header, 'a doctor profile under the listing keeps the legacy group').toBe('legacy');
    }
  });
}
