// Page object: a doctor listing on the OLD (PHP) site, e.g. /doctors/lahore/gynecologist.
// Still old on 13 Dec 2026: Gynecology and Dermatology (and most other specialties).
// Mapped on the live site on 13 Dec 2026 (phone and desktop):
//   - cards: .shadow-card, 12 per page; name in a heading; one or more location boxes with a fee;
//     "Video Call" (/online-consultation/request?…) and "Book Appointment" (<profile>/callcenter).
//     Some cards are video-only doctors from other cities: no Book button, no profile in this city.
//   - quick chips: Clear Filters, Doctors Near Me, Fee Upto 500, Top Reviewed, Online Now
//     (links with href="/" handled by script; the list reloads in place, the URL stays the same)
//   - selects: #feeRange, #gender, #discount, #timeRange (the list reloads in place)
//   - "Load More" (a.loadMore) opens ?page=2, which shows pages 1 and 2 together.
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect } = require('@playwright/test');

const CARD = '.shadow-card';
const isOldSite = (html) => !/\/_next\//.test(html);

class OldListingPage {
  constructor(page) {
    this.page = page;
    this.heading = page.locator('h1').first();
    this.cards = page.locator(`${CARD}:has(h2, h3)`).locator('visible=true');
    this.loadMore = page.locator('a.loadMore').locator('visible=true').first();
    this.feeRange = page.locator('#feeRange');
    this.gender = page.locator('#gender');
    this.search = page.getByPlaceholder('Search by Doctors').locator('visible=true').first();
  }

  chip(name) { return this.page.locator('a').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).locator('visible=true').first(); }

  async open(path) {
    return this.page.goto(path, { waitUntil: 'domcontentloaded' });
  }

  async expectLoaded() {
    await expect(this.heading).toBeVisible();
    await expect(this.cards.first()).toBeVisible({ timeout: 15000 });
  }

  // [{ name, profile, fees:[n], book, video }] for the cards shown.
  async readCards() {
    return this.page.locator(`${CARD}:has(h2, h3)`).evaluateAll((cs) => cs
      .filter((c) => c.offsetParent !== null)
      .map((c) => {
        const h = c.querySelector('h2, h3');
        const text = (c.innerText || '').replace(/\s+/g, ' ');
        const links = [...c.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
        const profile = links.find((l) => /\/doctors\/[^/]+\/[^/]+\/[^/#?]+$/.test(l)) || null;
        return {
          name: h ? h.innerText.trim() : '',
          profile,
          fees: (text.match(/Rs\.?\s?[\d,]+/g) || []).map((x) => Number(x.replace(/[^\d]/g, ''))),
          book: links.find((l) => /\/callcenter$/.test(l)) || null,
          video: links.find((l) => /online-consultation\/request/.test(l)) || null,
        };
      }));
  }

  // The list reloads in place after a chip or a select: wait until the names change.
  async waitForNewList(before, timeout = 15000) {
    await expect.poll(async () => (await this.readCards()).map((c) => c.name).join('|'), { timeout, message: 'the list reloads' })
      .not.toBe(before.map((c) => c.name).join('|'));
  }
}

module.exports = { OldListingPage, isOldSite };
