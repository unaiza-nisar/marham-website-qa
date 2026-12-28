// Sections beyond doctors: hospitals, Health Hub, forum, labs and medicines. HTTP only, read-only.
// Each test starts from the section's main page and follows a real link on it, so it keeps working
// when the content changes. Rules checked come from the SEO playbook and earlier QA tasks:
// - every page: loads (200), one H1, a self canonical, indexable, a title
// - hospitals: map links go straight to Google Maps, not through a short link (T27, L-O2)
// - Health Hub: a post names a reviewer and shows a date (D6)
// - forum: a thread with answers is indexable, a thread with no answers is noindex (D5d)
// - medicines: no Product / Offer markup (M2, T50 rule: no prices in schema)
// - labs: the lab page offers a way to book
const { test, expect } = require('@playwright/test');
const { politeGet } = require('./guard');
const { SPLIT_HOSPITAL, SPLIT_HOSPITAL_COOKIE, OLD_HOSPITAL } = require('./urls');

const SITE = 'https://www.marham.pk';
// Threads with many doctor answers (10 Dec 2026). If one is removed, replace it with another
// answered thread: the test reports it as "status 404".
const ANSWERED_THREADS = ['/forum/clinical-nutritionist/over-weight-184458', '/forum/physiotherapist/frozen-shoulder-disorder-169503'];
const SHORTENER = /\b(goo\.gl|maps\.app\.goo\.gl|cutt\.ly|bit\.ly|tinyurl\.com|page\.link)\//i;

async function fetchPage(request, path) {
  const res = await politeGet(request, path);
  const html = await res.text();
  return { status: res.status(), html, path };
}

const h1s = (html) => [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
const canonical = (html) => ((html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i) || [''])[0].match(/href=["']([^"']+)/) || [])[1] || '';
const robots = (html) => ((html.match(/<meta[^>]+name=["']robots["'][^>]*>/i) || [''])[0].match(/content=["']([^"']+)/) || [])[1] || '';
const title = (html) => ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();
const jsonLd = (html) => [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
const withoutScripts = (html) => html.replace(/<script\b[\s\S]*?<\/script>/gi, '');

// The basics every page must pass. Records what it found, so a failure is easy to read.
function basics(page, info, { indexable = true } = {}) {
  const heads = h1s(page.html);
  const canon = canonical(page.html);
  const rob = robots(page.html);
  info.annotations.push({ type: page.path, description: `status ${page.status} · H1 "${(heads[0] || '').slice(0, 60)}" (${heads.length}) · canonical ${canon.replace(SITE, '') || 'none'} · robots "${rob || 'none'}"` });
  expect(page.status, `${page.path} loads`).toBe(200);
  expect.soft(title(page.html).length, `${page.path} has a title`).toBeGreaterThan(10);
  expect.soft(heads.filter(Boolean).length, `${page.path} has exactly one H1 with text`).toBe(1);
  expect.soft(canon.replace(/\/$/, ''), `${page.path} canonical points to itself`).toBe((SITE + page.path).replace(/\/$/, ''));
  if (indexable) expect.soft(/noindex/i.test(rob), `${page.path} is indexable`).toBe(false);
}

function firstLink(html, re) {
  const m = withoutScripts(html).match(re);
  return m ? m[1].replace(SITE, '') : null;
}

test('hospitals: city page and a hospital page', async ({ request }, info) => {
  test.setTimeout(3 * 60_000);
  const city = await fetchPage(request, '/hospitals/lahore');
  basics(city, info);
  const path = firstLink(city.html, /href="((?:https:\/\/www\.marham\.pk)?\/hospitals\/lahore\/[a-z0-9-]+\/[a-z0-9-]+)"/);
  expect(path, 'the city page links to hospitals').toBeTruthy();
  const hosp = await fetchPage(request, path);
  basics(hosp, info);
  const doctorLinks = new Set([...withoutScripts(hosp.html).matchAll(/href="(?:https:\/\/www\.marham\.pk)?(\/doctors\/[a-z-]+\/[a-z-]+\/[a-z0-9-]+)"/g)].map((m) => m[1]));
  info.annotations.push({ type: 'hospital_doctors_linked', description: String(doctorLinks.size) });
  expect.soft(doctorLinks.size, 'the hospital page lists its doctors').toBeGreaterThan(0);
  const short = [...withoutScripts(hosp.html).matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => SHORTENER.test(h));
  if (short.length) info.annotations.push({ type: 'short_links', description: short.join(' | ').slice(0, 300) });
  expect.soft(short, 'map and other links go straight to the site, no short links (L-O2)').toEqual([]);
});

// The specialty links are the only filter on a hospital page (28 Dec 2026). On 15 Dec two of them,
// linked from the Lahore dermatologist listing, answered 404 (F14).
for (const { label, path, cookie } of [
  { label: 'Taj Karachi, new site', path: SPLIT_HOSPITAL, cookie: `${SPLIT_HOSPITAL_COOKIE}=new` },
  { label: 'Taj Karachi, old site', path: SPLIT_HOSPITAL, cookie: `${SPLIT_HOSPITAL_COOKIE}=legacy` },
  { label: 'KRL Islamabad', path: OLD_HOSPITAL, cookie: '' },
]) {
  test(`hospitals: every specialty link opens a page with doctors: ${label}`, async ({ request }, info) => {
    test.setTimeout(4 * 60_000);
    const get = (url) => politeGet(request, url, cookie ? { headers: { cookie } } : {});
    const res = await get(path);
    expect(res.status(), `${path} loads`).toBe(200);
    const linkRe = new RegExp(`href="(?:${SITE})?(${path}/[a-z0-9-]+)"`, 'g');
    const links = [...new Set([...withoutScripts(await res.text()).matchAll(linkRe)].map((m) => m[1]))];
    expect(links.length, 'the hospital page links to its specialties').toBeGreaterThan(0);
    const broken = [];
    const empty = [];
    for (const link of links) {
      const page = await get(link);
      const slug = link.split('/').pop();
      if (page.status() !== 200) { broken.push(`${slug}: ${page.status()}`); continue; }
      const heading = h1s(await page.text())[0] || '';
      // The heading starts with the number of doctors: "1 Cardiologist in Taj Medical Complex, Karachi".
      if (!/^[1-9]/.test(heading)) empty.push(`${slug}: "${heading}"`);
    }
    info.annotations.push({ type: 'specialty_links', description: `${links.length} checked; broken: ${broken.join(', ') || 'none'}; no doctors: ${empty.join(', ') || 'none'}` });
    expect.soft(broken, 'every specialty link works').toEqual([]);
    expect.soft(empty, 'every specialty page has doctors').toEqual([]);
  });
}

test('Health Hub: home and a post', async ({ request }, info) => {
  test.setTimeout(3 * 60_000);
  const home = await fetchPage(request, '/healthhub/');
  expect(home.status, '/healthhub/ loads').toBe(200);
  info.annotations.push({ type: 'healthhub_home_h1', description: `${h1s(home.html).filter(Boolean).length} H1 with text` });
  expect.soft(h1s(home.html).filter(Boolean).length, 'Health Hub home has one H1 with text').toBe(1);
  // A post: a slug with words, not WordPress system paths (wp-json, category, tag, author, page).
  const path = firstLink(home.html, /href="((?:https:\/\/www\.marham\.pk)?\/healthhub\/(?!wp-|category\/|tag\/|author\/|page\/)[a-z0-9]+(?:-[a-z0-9]+)+\/)"/);
  expect(path, 'the Health Hub home links to posts').toBeTruthy();
  const post = await fetchPage(request, path);
  basics(post, info);
  const ld = jsonLd(post.html);
  const reviewed = /reviewedBy|medically reviewed|reviewed by/i.test(ld + withoutScripts(post.html));
  const dated = /datePublished|dateModified/i.test(ld);
  info.annotations.push({ type: 'post_checks', description: `reviewer named: ${reviewed} · date in markup: ${dated}` });
  expect.soft(reviewed, 'the post names a medical reviewer (D6)').toBe(true);
  expect.soft(dated, 'the post has a published or updated date').toBe(true);
});

test('forum: home and threads follow the answered/indexable rule', async ({ request }, info) => {
  test.setTimeout(4 * 60_000);
  const home = await fetchPage(request, '/forum');
  basics(home, info);
  // The newest threads (usually not answered yet) plus long-running threads with many answers.
  const latest = [...new Set([...withoutScripts(home.html).matchAll(/href="((?:https:\/\/www\.marham\.pk)?\/forum\/[a-z0-9-]+\/[a-z0-9-]+-\d{5,})"/g)].map((m) => m[1].replace(SITE, '')))].slice(0, 4);
  const threads = [...latest, ...ANSWERED_THREADS];
  expect(threads.length, 'the forum home links to threads').toBeGreaterThan(0);
  const wrong = [];
  const seen = [];
  for (const path of threads) {
    const t = await fetchPage(request, path);
    if (t.status !== 200) { wrong.push(`${path}: status ${t.status}`); continue; }
    const ld = jsonLd(t.html);
    const answered = /"(acceptedAnswer|suggestedAnswer)"/.test(ld);
    const noindex = /noindex/i.test(robots(t.html));
    seen.push(`${path.split('/').pop().slice(-12)}: ${answered ? 'answered' : 'no answers'}, ${noindex ? 'noindex' : 'indexable'}`);
    if (answered && noindex) wrong.push(`${path}: has answers but is noindex`);
    if (!answered && !noindex) wrong.push(`${path}: no answers but indexable`);
  }
  info.annotations.push({ type: 'threads', description: seen.join(' | ') });
  expect.soft(wrong, 'answered threads are indexable and empty threads are noindex (D5d)').toEqual([]);
});

test('labs: list and a lab page', async ({ request }, info) => {
  test.setTimeout(3 * 60_000);
  const list = await fetchPage(request, '/labs');
  basics(list, info);
  const path = firstLink(list.html, /href="((?:https:\/\/www\.marham\.pk)?\/labs\/(?!tests\b)[a-z0-9-]+)"/);
  expect(path, '/labs links to a lab').toBeTruthy();
  const lab = await fetchPage(request, path);
  basics(lab, info);
  const kb = Math.round(Buffer.byteLength(lab.html) / 1024);
  info.annotations.push({ type: 'lab_html_kb', description: String(kb) });
  expect.soft(/\bbook\b/i.test(withoutScripts(lab.html)), 'the lab page offers a way to book').toBe(true);
  expect.soft(kb, 'lab page HTML under 600 KB (big pages are slow on phones)').toBeLessThanOrEqual(600);
});

test('medicines: a medicine page', async ({ request }, info) => {
  test.setTimeout(2 * 60_000);
  const med = await fetchPage(request, '/medicines/panadol-tablet');
  basics(med, info);
  const ld = jsonLd(med.html);
  const product = /"@type"\s*:\s*"(Product|Drug|Offer|AggregateOffer)"/.test(ld);
  info.annotations.push({ type: 'medicine_schema', description: `Product/Drug/Offer markup: ${product}` });
  expect.soft(product, 'no Product, Drug or Offer markup (M2)').toBe(false);
  expect.soft(/reviewedBy|reviewed by/i.test(ld + withoutScripts(med.html)), 'the page names a reviewer').toBe(true);
});
