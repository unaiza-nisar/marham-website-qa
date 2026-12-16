// Broken links: every marham.pk link on the page must work (no 4xx/5xx), and should point straight
// at the final address (a link through a redirect wastes a hop for users and Google).
// HTTP only, spaced out by politeGet (tests/guard.js). Add pages to PAGES to check more.
// A link already checked on an earlier page (header, footer) is not fetched again; its result is reused.
const { test, expect } = require('@playwright/test');
const { politeGet } = require('./guard');
const { AB_PROFILES } = require('./urls');

// path: a fixed page; find: a page found at run time (the first link on `from` matching `match`).
const PAGES = [
  { name: '/', path: '/', max: 150 }, // title kept as before: "links on / all work"
  { name: 'Lahore pediatrician listing', path: '/doctors/lahore/pediatrician', max: 100 },
  { name: 'a 50/50 doctor profile', path: AB_PROFILES[0], max: 100 },
  { name: 'labs', path: '/labs', max: 100 },
  { name: 'medicines', path: '/medicines', max: 100 },
  { name: 'surgeries', path: '/surgeries', max: 100 },
  { name: 'a hospital page', from: '/hospitals/lahore', match: /^\/hospitals\/lahore\/[a-z0-9-]+\/[a-z0-9-]+$/, max: 100 },
];

const seen = new Map(); // link -> { status, to } (per worker)

function internalLinks(html, base) {
  const out = new Set();
  // Only real links: text inside <script> and <style> (e.g. a template like href="+suggestion.url+")
  // is page code, not a link a visitor or Google can follow.
  html = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#][^"']*)["']/gi)) {
    let u;
    try { u = new URL(m[1].replace(/&amp;/g, '&'), base); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || u.hostname !== 'www.marham.pk') continue;
    u.hash = '';
    out.add(u.pathname + u.search);
  }
  return [...out];
}

async function check(request, link) {
  if (seen.has(link)) return seen.get(link);
  const first = await politeGet(request, link, { maxRedirects: 0, failOnStatusCode: false });
  let status = first.status();
  let to = null;
  if (status >= 300 && status < 400) {
    to = `${first.headers().location || '?'} (${status})`;
    status = (await politeGet(request, link, { failOnStatusCode: false })).status();
  }
  const result = { status, to };
  seen.set(link, result);
  return result;
}

for (const p of PAGES) {
  test(`links on ${p.name} all work`, async ({ request, baseURL }, info) => {
    test.setTimeout(15 * 60_000);
    const base = baseURL || 'https://www.marham.pk';
    let path = p.path;
    if (!path) {
      const from = await politeGet(request, p.from);
      expect(from.status(), `${p.from} loads`).toBe(200);
      path = internalLinks(await from.text(), base).find((l) => p.match.test(l));
      expect(path, `${p.from} links to ${p.name}`).toBeTruthy();
    }
    info.annotations.push({ type: 'page', description: path });
    const res = await politeGet(request, path);
    expect(res.status(), `${path} loads`).toBe(200);
    // A 50/50 page: which version was checked (old or new site).
    if (res.headers()['x-ab-variant']) info.annotations.push({ type: 'version', description: res.headers()['x-ab-variant'] });
    const links = internalLinks(await res.text(), base).filter((l) => l !== path).slice(0, p.max);
    info.annotations.push({ type: 'links_checked', description: String(links.length) });

    const broken = [];
    const redirected = [];
    for (const link of links) {
      const { status, to } = await check(request, link);
      if (to) redirected.push(`${link} → ${to}`);
      if (status >= 400) broken.push(`${link} (${status})`);
    }
    if (redirected.length) info.annotations.push({ type: 'redirected_links', description: redirected.join(' | ').slice(0, 1500) });
    if (broken.length) info.annotations.push({ type: 'broken_links', description: broken.join(' | ').slice(0, 1500) });
    expect.soft(redirected, `links on ${path} point straight at the final address (no redirect)`).toEqual([]);
    expect(broken, `no broken links on ${path}`).toEqual([]);
  });
}
