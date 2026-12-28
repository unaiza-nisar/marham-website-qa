// Page object: a hospital page (/hospitals/<city>/<hospital>/<area>) on the OLD (PHP) or NEW (Next.js) site.
// Mapped on the live site on 28 Dec 2026 (phone and desktop):
//   - the only filter is "Specialists in <hospital>": a link per specialty, which opens
//     <hospital page>/<specialty>. New site on a phone: links after the 8th sit in a closed <details>.
//   - Load More: old = #loadMore, adds doctors in place (GET /api/listing/load-hospital-doctors);
//     new = a link to ?page=2 that adds doctors in place through a Next.js server action (a POST to
//     the hospital page itself; see allowLoadMore).
//   - old: "Book Appointment" → <doctor>/callcenter (no hospital in the link); tapping one of the doctor's
//     locations opens a booking window (#selectApoointmentOrOcModal; the typo is the site's).
//   - new: "Book Appointment" and the locations → <doctor>/callcenter#hospital-<id>.
// If the site changes, fix the selectors here once; the tests stay the same.
const { CARD: NEW_CARD } = require('./listing');

const OLD_CARD = '.shadow-card:has(h3):has(a[href*="/doctors/"])';
const LOAD_MORE_POST = 'next-action';

class HospitalPage {
  constructor(page, path) {
    this.page = page;
    this.path = path;
    this.site = null; // 'old' or 'new', set by open()
    this.heading = page.locator('h1').first();
    this.bookingWindow = page.locator('#selectApoointmentOrOcModal');
  }

  async open() {
    const res = await this.page.goto(this.path, { waitUntil: 'domcontentloaded' });
    this.site = /\/_next\//.test(await this.page.content()) ? 'new' : 'old';
    return res;
  }

  get cards() { return this.page.locator(this.site === 'new' ? NEW_CARD : OLD_CARD).locator('visible=true'); }
  get loadMore() {
    return this.site === 'new' ? this.page.getByRole('link', { name: /^load more$/i }) : this.page.locator('#loadMore');
  }
  card(name) { return this.cards.filter({ has: this.page.getByRole('heading', { level: 3, name }) }).first(); }

  // "Taj Medical Complex, Karachi" → "Taj Medical Complex"
  async name() { return (await this.heading.innerText()).replace(/,[^,]*$/, '').trim(); }

  // Specialty links: [{ name, path }]
  async specialties() {
    return this.page.locator(`a[href*="${this.path}/"]`).evaluateAll((as, base) => as
      .map((a) => ({ name: a.textContent.replace(/\s+/g, ' ').trim(), path: new URL(a.href).pathname }))
      .filter((s) => s.name && s.path.startsWith(`${base}/`)), this.path);
  }

  // Taps a specialty the way a patient does: opens the closed part of the list first if needed.
  async tapSpecialty(path) {
    const link = this.page.locator(`a[href$="${path}"]`).first();
    if (!(await link.isVisible())) {
      await this.page.locator('details').filter({ has: link }).locator('summary').first().click();
    }
    await link.click();
    await this.page.waitForURL((u) => u.pathname === path, { timeout: 30_000 });
  }

  // [{ name, specialties, locations: [{ hospital, id, fees }], book, video, profile }] for the cards shown.
  // Text comes from textContent: the new site does not lay out cards below the screen.
  async readCards() {
    return this.cards.evaluateAll((cards, isNew) => cards.map((c) => {
      const text = (el) => {
        if (!el) return '';
        const parts = [];
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) parts.push(n.nodeValue);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
      };
      const fees = (s) => (s.match(/Rs\.?\s?[\d,]+/g) || []).map((x) => Number(x.replace(/\D/g, '')));
      const links = [...c.querySelectorAll('a[href]')];
      const href = (re) => { const a = links.find((x) => re.test(text(x))); return a ? a.getAttribute('href') : null; };
      const rows = isNew
        ? links.filter((a) => /\/callcenter#hospital-/.test(a.getAttribute('href')) && !/^book/i.test(text(a)))
          .map((a) => ({ hospital: text(a), id: a.getAttribute('href').split('#hospital-')[1], fees: fees(text(a)) }))
        : [...c.querySelectorAll('.card-hospital[data-hospitalid]')]
          .map((d) => ({ hospital: text(d), id: d.dataset.hospitalid, fees: fees(text(d)) }));
      return {
        name: text(c.querySelector('h3')),
        specialties: text(c.querySelector(isNew ? '[class*="__speciality"]' : 'p.mb-0.text-sm')).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
        locations: rows,
        book: href(/^book appointment$/i),
        video: href(/^book video call$/i),
        profile: (links.find((a) => /\/doctors\/[^/]+\/[^/]+\/[^/#?]+$/.test(a.getAttribute('href'))) || { getAttribute: () => null }).getAttribute('href'),
      };
    }), this.site === 'new');
  }

  // blockOrders() stops every POST. The new site's Load More is a POST to the hospital page (a server
  // action that only reads doctors), so let that one request through. Call after blockOrders().
  async allowLoadMore() {
    await this.page.route((u) => u.pathname === this.path, (route) => {
      const req = route.request();
      return req.method() === 'POST' && req.headers()[LOAD_MORE_POST] ? route.continue() : route.fallback();
    });
  }
}

module.exports = { HospitalPage };
