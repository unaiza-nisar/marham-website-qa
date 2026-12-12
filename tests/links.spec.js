// Broken links: every marham.pk link on the page must work (no 4xx/5xx), and should point straight
// at the final address (a link through a redirect wastes a hop for users and Google).
// HTTP only, spaced out by politeGet (tests/guard.js). Add pages to PAGES to check more.
const { test, expect } = require('@playwright/test');
const { politeGet } = require('./guard');

const PAGES = ['/'];
const MAX_LINKS = 150; // safety cap per page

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

for (const path of PAGES) {
  test(`links on ${path} all work`, async ({ request, baseURL }, info) => {
    test.setTimeout(15 * 60_000);
    const res = await politeGet(request, path);
    expect(res.status(), `${path} loads`).toBe(200);
    const links = internalLinks(await res.text(), baseURL || 'https://www.marham.pk').slice(0, MAX_LINKS);
    info.annotations.push({ type: 'links_checked', description: String(links.length) });

    const broken = [];
    const redirected = [];
    for (const link of links) {
      const first = await politeGet(request, link, { maxRedirects: 0, failOnStatusCode: false });
      let status = first.status();
      if (status >= 300 && status < 400) {
        const to = first.headers().location || '?';
        redirected.push(`${link} → ${to} (${status})`);
        status = (await politeGet(request, link, { failOnStatusCode: false })).status();
      }
      if (status >= 400) broken.push(`${link} (${status})`);
    }
    if (redirected.length) info.annotations.push({ type: 'redirected_links', description: redirected.join(' | ').slice(0, 1500) });
    if (broken.length) info.annotations.push({ type: 'broken_links', description: broken.join(' | ').slice(0, 1500) });
    expect.soft(redirected, 'links point straight at the final address (no redirect)').toEqual([]);
    expect(broken, 'no broken links').toEqual([]);
  });
}
