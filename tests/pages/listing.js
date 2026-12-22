// Page object: a doctor listing on the NEW (Next.js) site, e.g. /doctors/lahore/pediatrician.
// Live on the new site (4 Dec 2026): Pediatrics, Gastroenterology and Urology, city and nationwide.
// What a patient can do here: filter (All / In-clinic / Online, Available today, gender, fee),
// sort (Recommended / Most experienced), "Load More", and tap a doctor's Book button or one of
// the doctor's locations. Booking opens the doctor's booking page (/<doctor>/callcenter...).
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
    // On phones the box says just "Search" since mid-Dec 2026 (seen in the 21 Dec run's screenshots).
    this.search = page.getByPlaceholder(/^\s*search( by doctors)?\s*$/i).filter({ visible: true }).first();
    this.searchResults = page.locator('#doctor-search-results');
  }

  // Types like a person (letter by letter), so the site's search-as-you-type runs.
  async typeSearch(text) {
    await this.search.click();
    await this.page.waitForTimeout(500);
    await this.search.pressSequentially(text, { delay: 90 });
  }

  // On phones "Available today" is just "Today" since mid-Dec 2026.
  toggle(name) {
    if (name === 'Available today') return this.page.getByRole('button', { name: /^\s*(available )?today\s*$/i }).filter({ visible: true }).first();
    return this.page.getByRole('button', { name, exact: true });
  }

  // Tapping a Book button on a card opens either the doctor's booking page (/<doctor>/callcenter...)
  // or, since mid-Dec 2026 (phone and desktop), a booking pop-up on top of the listing. Both are correct.
  // Waits for whichever comes and returns { kind: 'page' | 'popup', root }: look for things in root.
  async bookingOpened(urlPart = /\/callcenter/) {
    const popup = this.page.getByRole('dialog').filter({ hasText: /choose (a|an) (clinic|consultation)|choose date and time/i }).first();
    const kind = await Promise.any([
      this.page.waitForURL(urlPart, { timeout: 30_000 }).then(() => 'page'),
      popup.waitFor({ state: 'visible', timeout: 30_000 }).then(() => 'popup'),
    ]).catch(() => null);
    expect(kind, 'tapping Book opens the booking page or the booking pop-up').not.toBeNull();
    return { kind, root: kind === 'popup' ? popup : this.page.locator('body') };
  }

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
    // On phones the dropdowns can sit behind a "Filters" button (since mid-Dec 2026).
    const filters = this.page.getByRole('button', { name: /^\s*filters\s*$/i }).filter({ visible: true }).first();
    if (!(await select.isVisible()) && (await filters.count())) await filters.click();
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
  // Since mid-Dec 2026 cards below the screen use CSS content-visibility:auto, so the browser has
  // not laid them out and their innerText is empty (the 16 Dec run read 8 of 12 cards as blank).
  // So text is read from the HTML (textContent, one space between pieces), not from innerText.
  async readCards() {
    return this.cards.evaluateAll((cards) => cards.map((c) => {
      const text = (el) => {
        if (!el) return '';
        const parts = [];
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) parts.push(n.nodeValue);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
      };
      // The doctor's name (h3 …__name; not the …__nameRow around it, which also holds badges).
      const nameEl = c.querySelector('[class*="__name"]:not([class*="nameRow"])') || c.querySelector('[class*="__name"]');
      // The name links to the profile: /doctors/... for clinic doctors, /online-consultation/...
      // for video-only doctors.
      const nameLink = (nameEl && (nameEl.closest('a') || nameEl.querySelector('a')))
        || [...c.querySelectorAll('a[href]')].find((a) => !/callcenter|#/.test(a.getAttribute('href')));
      // Clinic rows no longer carry "#hospital-<id>" in their link (21 Dec 2026); video rows still
      // carry "#video-consultation". So match every /callcenter link that is not a Book button.
      const locations = [...c.querySelectorAll('a[href*="/callcenter"]')]
        .filter((a) => !/^\s*book/i.test(text(a)))
        .map((a) => ({ text: text(a), href: a.getAttribute('href') }));
      const book = [...c.querySelectorAll('a')].filter((a) => /^\s*book/i.test(text(a)))
        .map((a) => ({ text: text(a), href: a.getAttribute('href') }));
      const all = text(c);
      const exp = (all.match(/Experience\s*(\d+)\s*Yrs?/i) || [])[1];
      return {
        name: text(nameEl),
        profile: nameLink ? nameLink.getAttribute('href') : null,
        locations,
        book,
        experience: exp ? Number(exp) : null,
        availableToday: /Available Today/i.test(all),
      };
    }));
  }
}

// Booking badges on a card's locations (mapped 16 Dec 2026). Each badge is in the HTML twice: a
// phone copy and a desktop copy; CSS shows one of them. So read only the visible ones.
//  - "Instant booking"                  class badges-module__…__instantBooking (added 9 Dec)
//  - "Request · confirms in 0-60 min"   class badges-module__…__requestConfirm (added 14 Dec)
//  - "Fast Confirm"                     class badges-module__…__fastConfirm (older badge)
const BADGE = '[class*="badges-module__"][class*="__instantBooking"], [class*="badges-module__"][class*="__requestConfirm"], [class*="badges-module__"][class*="__fastConfirm"]';
const LOCATION = 'a[href*="/callcenter"]';

// For every card: the visible badge on each location row, and the card's Book links.
async function readBadges(page) {
  return page.locator(CARD).evaluateAll((cards, [BADGE, LOCATION]) => {
    const shown = (e) => {
      const s = getComputedStyle(e);
      return s.display !== 'none' && s.visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
    };
    const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/·\s*/g, '· ').trim();
    return cards.map((c, index) => {
      const links = [...c.querySelectorAll(LOCATION)];
      const rows = links.filter((a) => !/^\s*book/i.test(a.textContent)).map((a) => ({
        place: clean((a.querySelector('[class*="locationTitle"]') || a).textContent).slice(0, 60),
        video: /video consultation/i.test(a.textContent),
        badges: [...a.querySelectorAll(BADGE)].filter(shown).map((b) => clean(b.textContent)),
      }));
      const book = links.filter((a) => /^\s*book/i.test(a.textContent))
        .map((a) => ({ text: clean(a.textContent), href: a.getAttribute('href'), visible: shown(a) }));
      const nameEl = c.querySelector('[class*="__name"]:not([class*="nameRow"])') || {};
      return { index, name: clean(nameEl.textContent).slice(0, 60), rows, book };
    });
  }, [BADGE, LOCATION]);
}

module.exports = { ListingPage, CARD, BADGE, toFee, readBadges };
