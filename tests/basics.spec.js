// Site basics over HTTP, read-only: footer links, the info and legal pages, and what happens on a
// page that does not exist. Mapped on the live site on 13 Dec 2026.
// Rules:
// - footer: every marham.pk link in it opens a page (200), straight, with no redirect
// - info/legal pages: 200, a title, one H1, indexable, a canonical; titles not shared between pages
// - a missing page: 404, "not found" for the visitor, noindex (never 200 "soft 404", never 5xx)
// - a missing doctor under a specialty: 404 or one redirect to the listing, never a server error
//   (old doctor URLs keep arriving from Google and other sites after a doctor leaves)
const { test, expect } = require('@playwright/test');
const { politeGet } = require('./guard');
const { metaRobots, canonical, title } = require('./html');

const SITE = 'https://www.marham.pk';
const h1s = (html) => [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
const pathOf = (u) => String(u).replace(/^https?:\/\/[^/]+/, '') || '/';

const INFO_PAGES = ['/termsofuse-privacy', '/about', '/contact', '/doctors', '/doctors/cities', '/doctors/all'];
// Pages that do not exist, one per section (made-up slugs).
const MISSING = ['/this-page-does-not-exist-qa', '/doctors/lahore/not-a-specialty-qa', '/labs/not-a-lab-qa',
  '/labs/tests/not-a-test-qa', '/medicines/not-a-medicine-qa', '/hospitals/lahore/not-a-hospital-qa'];
// A doctor who does not exist, under specialties on the new site (Peds, Gastro, Uro, the 4-specialty
// split) and on the old site (Gyne, Derm).
const MISSING_DOCTOR = ['/doctors/lahore/pediatrician', '/doctors/karachi/pediatrician', '/doctors/lahore/gastroenterologist',
  '/doctors/lahore/urologist', '/doctors/karachi/urologist', '/doctors/lahore/pulmonologist',
  '/doctors/lahore/gynecologist', '/doctors/lahore/dermatologist'].map((p) => `${p}/dr-not-a-real-doctor-qa`);

test('footer: every marham.pk link opens a page without a redirect', async ({ request }, info) => {
  test.setTimeout(120000);
  const links = new Set();
  for (const page of ['/', '/doctors/lahore/gynecologist', '/doctors/lahore/pediatrician']) {
    const html = await (await politeGet(request, page)).text();
    const footer = (html.match(/<footer\b[\s\S]*?<\/footer>/gi) || []).join('\n');
    info.annotations.push({ type: `footer_${page}`, description: footer ? `${(footer.match(/<a\b/gi) || []).length} links` : 'no <footer>' });
    for (const m of footer.matchAll(/href=["']([^"'#]+)["']/gi)) {
      const href = m[1];
      if (/^(https?:)?\/\/(www\.)?marham\.pk/i.test(href) || href.startsWith('/')) links.add(pathOf(href));
    }
  }
  expect(links.size, 'the footer has marham.pk links').toBeGreaterThan(2);
  const problems = [];
  for (const l of links) {
    const res = await politeGet(request, l, { maxRedirects: 0 });
    if (res.status() !== 200) problems.push(`${l}: ${res.status()}${res.headers().location ? ` → ${pathOf(res.headers().location)}` : ''}`);
  }
  info.annotations.push({ type: 'footer_links', description: [...links].join(', ') });
  expect.soft(problems, 'footer links open directly').toEqual([]);
});

test('info and legal pages: load, have a title and one H1, are indexable', async ({ request }, info) => {
  test.setTimeout(120000);
  const titles = {};
  for (const p of INFO_PAGES) {
    const res = await politeGet(request, p, { maxRedirects: 0 });
    expect.soft(res.status(), `${p} loads`).toBe(200);
    if (res.status() !== 200) continue;
    const html = await res.text();
    const t = title(html);
    titles[p] = t;
    expect.soft(t.length, `${p} has a title`).toBeGreaterThan(5);
    expect.soft(h1s(html).filter(Boolean).length, `${p} has one H1 with text`).toBe(1);
    expect.soft(metaRobots(html), `${p} is indexable`).not.toMatch(/noindex/);
    expect.soft(canonical(html), `${p} has a canonical`).toBeTruthy();
    info.annotations.push({ type: p, description: `${Math.round(html.length / 1024)} KB · "${t}"` });
  }
  // Shared titles make Google pick one page and drop the others.
  const byTitle = {};
  for (const [p, t] of Object.entries(titles)) (byTitle[t] = byTitle[t] || []).push(p);
  const shared = Object.entries(byTitle).filter(([, ps]) => ps.length > 1).map(([t, ps]) => `"${t}": ${ps.join(', ')}`);
  expect.soft(shared, 'each page has its own title').toEqual([]);
});

test('a missing page answers 404 "not found" and is noindex', async ({ request }) => {
  test.setTimeout(120000);
  for (const p of MISSING) {
    const res = await politeGet(request, p, { maxRedirects: 0 });
    const html = await res.text();
    expect.soft(res.status(), `${p}: status 404`).toBe(404);
    expect.soft(`${title(html)} ${h1s(html).join(' ')}`, `${p}: tells the visitor the page was not found`).toMatch(/not found/i);
    expect.soft(metaRobots(html), `${p}: noindex`).toMatch(/noindex/);
  }
});

test('a missing doctor answers 404 or redirects to the listing, never a server error', async ({ request }, info) => {
  test.setTimeout(150000);
  const results = [];
  for (const p of MISSING_DOCTOR) {
    const res = await politeGet(request, p, { maxRedirects: 0 });
    const s = res.status();
    const to = res.headers().location ? pathOf(res.headers().location) : '';
    results.push(`${p.replace('/dr-not-a-real-doctor-qa', '')}: ${s}${to ? ` → ${to}` : ''}`);
    const listing = p.replace(/\/[^/]+$/, '');
    const ok = s === 404 || ([301, 308].includes(s) && to === listing);
    expect.soft(ok, `${p}: 404 or a redirect to ${listing} (got ${s}${to ? ` → ${to}` : ''})`).toBe(true);
  }
  info.annotations.push({ type: 'missing_doctor', description: results.join(' · ') });
});
