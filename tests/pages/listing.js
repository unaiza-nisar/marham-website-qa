// Page object: a doctor listing on the NEW (Next.js) site, e.g. /doctors/lahore/pediatrician.
// Live on the new site (4 Dec 2026): Pediatrics, Gastroenterology and Urology, city and nationwide.
// What a patient can do here: filter (All / In-clinic / Online, Available today, gender, fee),
// sort (Recommended / Most experienced), "Load More", and tap a doctor's Book button or one of
// the doctor's locations. Booking opens the doctor's booking page (/<doctor>/callcenter#...).
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect } = require('@playwright/test');

// The card's CSS class has a build hash in it (doctor-card-module__gjzi0q__card), so match the
// stable parts only.
const CARD = '[class*="doctor-card-module__"][class*="__card"]';
const FEE_RE = /Rs\.?\s?([\d,]+)/;
const toFee = (s) => {
  const m = String(s || '').match(FEE_RE);
  return m ? Number(m[1].replace(/,/g, '')) : null;
};

class ListingPage {
  constructor(page) {
    this.page = page;
    this.cards = page.locator(CARD);
    this.heading = page.locator('h1').first();
    this.loadMore = page.getByRole('link', { name: /load more/i });
    this.gender = page.locator('#doctor-gender');
    this.fee = page.locator('#doctor-fee');
    this.sort = page.locator('#doctor-sort');
    // Search box above the list ("Search by Doctors"); suggestions appear in #doctor-search-results
    // as role=option items (mapped 13 Dec 2026). Tapping a doctor opens the profile.
    this.search = page.getByPlaceholder('Search by Doctors');
    this.searchResults = page.locator('#doctor-search-results');
  }

  // Types like a person (letter by letter), so the site's search-as-you-type runs.
  async typeSearch(text) {
    await this.search.click();
    await this.page.waitForTimeout(500);
    await this.search.pressSequentially(text, { delay: 90 });
  }

  toggle(name) { return this.page.getByRole('button', { name, exact: true }); }

  async open(path) {
    return this.page.goto(path, { waitUntil: 'domcontentloaded' });
  }

  async expectLoaded() {
    await expect(this.heading, 'the listing heading is shown').toBeVisible();
    await expect(this.cards.first(), 'doctor cards are shown').toBeVisible();
  }

  // After a filter or "Load More", wait until the page has stopped changing for 0.8 s.
  async settle() {
    await this.page.evaluate(() => new Promise((resolve) => {
      let timer;
      const done = () => { obs.disconnect(); resolve(true); };
      const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(done, 800); });
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      timer = setTimeout(done, 800);
      setTimeout(done, 15_000);
    }));
  }

  // Taps a filter button or picks a dropdown value, then waits for the URL and the list.
  async tapToggle(name, urlPart) {
    await this.toggle(name).click();
    await this.page.waitForURL(urlPart, { timeout: 15_000 });
    await this.settle();
  }

  async choose(select, value, urlPart) {
    await select.selectOption(value);
    await this.page.waitForURL(urlPart, { timeout: 15_000 });
    await this.settle();
  }

  async tapLoadMore() {
    await this.loadMore.click();
    await this.page.waitForURL(/[?&]page=2\b/, { timeout: 15_000 });
    await this.settle();
  }

  // Everything the tests need from the cards on screen, read in one go.
  async readCards() {
    return this.cards.evaluateAll((cards) => cards.map((c) => {
      const nameEl = c.querySelector('[class*="__name"]');
      // The name links to the profile: /doctors/... for clinic doctors, /online-consultation/...
      // for video-only doctors.
      const nameLink = (nameEl && (nameEl.closest('a') || nameEl.querySelector('a')))
        || [...c.querySelectorAll('a[href]')].find((a) => !/callcenter|#/.test(a.getAttribute('href')));
      const locations = [...c.querySelectorAll('a[href*="/callcenter#"]')]
        .filter((a) => !/^\s*book/i.test(a.innerText))
        .map((a) => ({ text: a.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') }));
      const book = [...c.querySelectorAll('a')].filter((a) => /^\s*book/i.test(a.innerText))
        .map((a) => ({ text: a.innerText.trim(), href: a.getAttribute('href') }));
      const exp = (c.innerText.match(/Experience\s*\n?\s*(\d+)\s*Yrs?/i) || [])[1];
      return {
        name: (nameEl ? nameEl.innerText : '').split('\n')[0].trim(),
        profile: nameLink ? nameLink.getAttribute('href') : null,
        locations,
        book,
        experience: exp ? Number(exp) : null,
        availableToday: /Available Today/i.test(c.innerText),
      };
    }));
  }
}

module.exports = { ListingPage, CARD, toFee };
