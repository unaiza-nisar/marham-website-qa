// TEMPORARY PROBE, not for merging: prints how hospital pages are built. Read-only.
const { test } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { blockOrders } = require('./guard');
const PAGES = ['/hospitals', '/hospitals/lahore', '/hospitals/karachi/taj-medical-complex/saddar', '/hospitals/islamabad/krl-hospital/sector-g-9-1', '/hospitals/lahore/13-b-hospital/garden-town', 'FIRST'];
for (const p of PAGES) for (const v of (/taj|13-b/.test(p) ? ['new', 'legacy'] : ['any'])) {
  test(`probe ${p} ${v}`, async ({ page, context }, info) => {
    test.setTimeout(90000);
    await captureAndSilenceBeacons(page); await blockOrders(page);
    let path = p;
    if (p === 'FIRST') { await page.goto('/hospitals/lahore', { waitUntil: 'domcontentloaded' }); path = await page.evaluate(() => [...document.querySelectorAll('a[href*="/hospitals/lahore/"]')].map((a) => new URL(a.href).pathname).find((x) => x.split('/').length === 5)); }
    const slug = path.split('/');
    if (v !== 'any') for (const n of [slug[3], slug.slice(3).join('-'), slug.slice(2).join('-'), 'hosp-' + slug.slice(2).join('-'), 'hospital-' + slug.slice(2).join('-')]) await context.addCookies([{ name: `ab_${n}`, value: v, domain: 'www.marham.pk', path: '/' }]);
    const reqs = [];
    page.on('request', (r) => { if (/marham\.pk/.test(r.url()) && /api|_rsc|ajax/.test(r.url())) reqs.push(r.method() + ' ' + r.url().slice(0, 160)); });
    const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
    const h = res.headers();
    await page.waitForTimeout(4000);
    const d = await page.evaluate(() => {
      const t = (e) => (e.innerText || e.textContent || '').replace(/\s+/g, ' ').trim();
      const vis = (e) => !!e.getClientRects().length;
      const D = (e) => `${e.tagName.toLowerCase()}#${e.id}.${String(e.getAttribute('class') || '').slice(0, 70)}`;
      return {
        title: document.title, next: /\/_next\//.test(document.documentElement.outerHTML),
        heads: [...document.querySelectorAll('h1,h2,h3')].slice(0, 30).map((e) => `${e.tagName}${vis(e) ? '' : '(hidden)'}:${t(e).slice(0, 60)}`),
        controls: [...document.querySelectorAll('select,input,button,[role=tab],[role=button]')].slice(0, 60).map((e) => `${D(e)}${vis(e) ? '' : '(hidden)'} name=${e.name || ''} type=${e.type || ''} ph=${e.placeholder || ''} aria=${e.getAttribute('aria-label') || ''} "${e.tagName === 'SELECT' ? [...e.options].slice(0, 8).map((o) => o.value + '=' + t(o)).join(',') : t(e).slice(0, 50)}"`),
        links: [...document.querySelectorAll('a[href]')].filter((a) => a.closest('header,footer,nav') === null).slice(0, 110).map((a) => `${vis(a) ? '' : '(hidden)'}"${t(a).slice(0, 45)}" ${a.getAttribute('href').replace('https://www.marham.pk', '').slice(0, 120)} .${String(a.className).slice(0, 40)}`),
        book: document.querySelectorAll('a[href*="callcenter"]').length,
      };
    });
    const card = await page.evaluate(() => { const b = [...document.querySelectorAll('a[href*="callcenter"]')].find((e) => e.getClientRects().length); if (!b) return ''; let c = b; for (let i = 0; i < 12 && c.parentElement && !c.querySelector('h2,h3'); i++) c = c.parentElement; return c.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/\s+/g, ' ').slice(0, 5000); });
    const L = (s) => console.log(`PROBE [${info.project.name}] ${path} ${v} | ${s}`);
    L(`status ${res.status()} variant=${h['x-ab-variant']} set-cookie=${(h['set-cookie'] || '').split('\n').map((x) => x.split(';')[0].slice(0, 60)).filter((x) => /ab_/.test(x))} next=${d.next} book=${d.book} title=${d.title}`);
    if (info.project.name === 'mobile') { for (const k of ['heads', 'controls', 'links']) d[k].forEach((x) => L(`${k} ${x}`)); L('card ' + card); }
    else d.controls.forEach((x) => L(`controls ${x}`));
    reqs.slice(0, 15).forEach((r) => L('req ' + r));
  });
}
