// Page object: lab tests on the NEW (Next.js) site. Mapped on the live site on 13 Dec 2026 (phone).
//   /labs                     lab home: popular tests, labs, "View all tests"
//   /labs/tests               all tests: search, chips, categories, "No fasting", "Same-day report",
//                             sort, "Add" on each card, then "Book home collection"
//   /labs/tests/<slug>-price  one test: price per lab and a Book link per lab
//   /labs/marham-lab/book     home collection: step 1 Collection (address, day, time),
//                             step 2 Your details (name, phone, age, gender) and "Confirm collection"
// The tests never press "Confirm collection" and never type a phone number.
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect } = require('@playwright/test');

// Card classes carry a build hash (lab-tests-explorer-module__XNTs7a__card), so match stable parts.
// The list wrapper's class (…__cards) also contains "__card", so cards are found by a class token
// that ENDS in "__card" (see readCards below), not by a CSS selector.
const LIST = '[class*="lab-tests-explorer-module__"][class*="__cards"]';
const PRICE_RE = /Rs\.?\s?([\d,]+)/;
const toPrice = (s) => {
  const m = String(s || '').match(PRICE_RE);
  return m ? Number(m[1].replace(/,/g, '')) : null;
};

class LabTestsPage {
  constructor(page) {
    this.page = page;
    this.heading = page.locator('h1').first();
    // The page has two search boxes with the same label (one for phone, one for desktop).
    this.search = page.getByRole('textbox', { name: 'Search lab tests' }).locator('visible=true').first();
    // Each button's accessible name is "Add <test name>"; its visible text is just "Add"/"Added".
    // Tests done only at partner labs have no Add button.
    this.addButtons = page.locator('button', { hasText: /^\s*Add\s*$/ });
    this.addedButtons = page.locator('button', { hasText: /^\s*Added\s*$/ });
    this.noFasting = page.getByRole('button', { name: /^No fasting/ });
    this.sameDay = page.getByRole('button', { name: /^Same-day report/ });
    this.sort = page.locator('#lab-test-sort');
    this.bookHome = page.getByRole('button', { name: /Book home collection/i })
      .or(page.getByRole('link', { name: /Book home collection/i })).locator('visible=true').first();
  }

  async open(path = '/labs/tests') {
    const res = await this.page.goto(path, { waitUntil: 'domcontentloaded' });
    return res;
  }

  async expectLoaded() {
    await expect(this.heading).toBeVisible();
    await expect(this.addButtons.first()).toBeVisible({ timeout: 15000 });
  }

  category(name) { return this.page.getByRole('button', { name: new RegExp(`^${name}\\s+\\d+`) }); }

  async typeSearch(text) {
    await this.search.click();
    await this.search.pressSequentially(text, { delay: 60 });
    await this.page.waitForTimeout(1200);
  }

  // The cards shown in the main list: [{ name, text, price, canAdd }]. Hidden cards
  // (filtered out or beyond "Show 12 more") are left out.
  async readCards() {
    return this.page.locator(`${LIST} h3`).evaluateAll((hs) => hs
      .filter((h) => h.offsetParent !== null)
      .map((h) => {
        let card = h;
        while (card && !(card.classList && [...card.classList].some((c) => /__card$/.test(c)))) card = card.parentElement;
        const text = ((card || h).innerText || '').replace(/\s+/g, ' ').trim();
        const m = text.match(/Rs\.?\s?([\d,]+)/);
        const canAdd = !!card && [...card.querySelectorAll('button')].some((b) => /^\s*Add(ed)?\s*$/.test(b.innerText));
        return { name: h.innerText.trim(), text, price: m ? Number(m[1].replace(/,/g, '')) : null, canAdd };
      }));
  }

  // The count above the list: "110 tests", or "2 of 110 tests" after a search or filter.
  // Returns { shown, total } (NaN when the label is missing).
  async countLabel() {
    const t = await this.page.getByText(/^\d+( of \d+)? tests?$/).first().innerText({ timeout: 5000 }).catch(() => '');
    const m = t.match(/^(\d+)(?: of (\d+))?/);
    if (!m) return { shown: NaN, total: NaN };
    return { shown: Number(m[1]), total: Number(m[2] || m[1]) };
  }
}

class LabBookingPage {
  constructor(page) {
    this.page = page;
    this.city = page.getByRole('textbox', { name: /city/i }).first();
    this.address = page.getByRole('textbox', { name: /Full address/i }).first();
    this.days = page.getByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+\d{1,2}\s+[A-Z][a-z]{2}/ });
    this.times = page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?(AM|PM)$/ });
    this.continueBtn = page.getByRole('button', { name: /^Continue$/ });
    this.name = page.getByRole('textbox', { name: /Patient name/i });
    this.phone = page.getByRole('textbox', { name: /Contact number/i }).or(page.getByPlaceholder(/03xx/));
    this.age = page.getByRole('spinbutton', { name: /Age/i }).or(page.getByRole('textbox', { name: /Age/i })).first();
    this.gender = page.getByRole('combobox', { name: /Gender/i }).first();
    this.confirm = page.getByRole('button', { name: /Confirm collection/i });
    this.slip = page.getByText(/collection slip/i).first();
  }

  async slipText() {
    // The slip is the box that holds "COLLECTION SLIP"; read the nearest block around it.
    return this.slip.locator('xpath=ancestor::*[self::aside or self::section or self::div][2]').innerText().catch(() => '');
  }
}

module.exports = { LabTestsPage, LabBookingPage, toPrice };
