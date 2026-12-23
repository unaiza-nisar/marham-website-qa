// Page object: the home page (www.marham.pk/, old jQuery stack on 30 Nov 2026).
// Phone and desktop differ: on a phone, tapping the search box opens a full-screen search window
// (#search-modal) and the menu sits behind the ☰ button; on desktop both are on the page.
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect, test } = require('@playwright/test');
const { CHALLENGE } = require('../guard');

const HELPLINE = '0311-1222398'; // the one helpline number (tracker T18 / Q2)

class HomePage {
  constructor(page) {
    this.page = page;
    this.cookieBanner = page.locator('#gdpr-consent-banner');
    this.cookieAgree = this.cookieBanner.getByRole('button', { name: /i agree/i });
    this.searchModal = page.locator('#search-modal');
    this.specialtyModal = page.locator('#modal-specialty');
    this.helplineModal = page.locator('#helpline-modal');
    this.city = page.locator('.dropdown-location').first();
    this.menuToggle = page.locator('.nav-btn').first();
    this.menuOpen = page.locator('#nav-check');
    this.suggestions = page.locator('.aa-suggestion:visible');
  }

  isPhone() { return (this.page.viewportSize() || { width: 1280 }).width < 768; }

  // The page's heading: on a phone the <h1> is hidden and an <h2> with the same words is shown.
  heading() {
    return this.page.getByRole('heading', { name: /find the best doctor/i }).filter({ visible: true }).first();
  }

  async open() {
    const res = await this.page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(this.heading(), 'the home page has loaded').toBeVisible();
    return res;
  }

  async acceptCookies() {
    if (await this.cookieBanner.isVisible().catch(() => false)) {
      await this.cookieAgree.click();
      await expect(this.cookieBanner).toBeHidden();
    }
  }

  // The service tile with this title (e.g. "Video Consultation", "Labs").
  // The page holds a phone copy and a desktop copy of each tile; only one is visible.
  tile(name) {
    return this.page.locator('a[href="#modal-specialty"], a.lab-card')
      .filter({ hasText: new RegExp(`^\\s*${name}`, 'i') }).filter({ visible: true }).first();
  }

  // Types a search the way a patient does and waits for the suggestion list.
  async search(text) {
    // The search box is #search-bar (its id appears twice in the page, so only the visible one).
    // On a phone, tapping it opens a full-screen search window where the typing happens.
    const pageBox = this.page.locator('#search-bar:visible').first();
    await pageBox.click();
    let box = pageBox;
    if (this.isPhone()) {
      await expect(this.searchModal, 'the search window opens').toBeVisible();
      // While the window opens, the site moves the cursor twice: to the city box (~0.2 s) and then
      // to the window itself (~0.7 s). Letters typed before that are lost (seen 4 Dec 2026), so wait
      // for the window to settle, then tap the search box.
      await this.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'search-modal', null, { timeout: 3_000 })
        .catch(() => {});
      box = this.page.locator('#search-bar-mobile');
      await box.click();
      await expect(box, 'the cursor is in the search box').toBeFocused();
    }
    await box.fill('');
    await box.pressSequentially(text, { delay: 60 });
    if ((await box.inputValue()) !== text) {
      // Letters still lost: type the word once more.
      this.retypedSearch = true;
      await box.fill('');
      await box.pressSequentially(text, { delay: 60 });
    }
    await expect(box, `the search box holds "${text}"`).toHaveValue(text);
    return box;
  }

  // Opens the specialty list from a tile and taps one specialty (by its slug, e.g. "pediatrician").
  async pickSpecialty(tileName, slug) {
    await this.tile(tileName).click();
    await expect(this.specialtyModal, 'the specialty list opens').toBeVisible();
    const item = this.specialtyModal.locator(`a.speciality[data-slug="${slug}"]:visible`).first();
    // A first-time visitor is asked for a city before the specialties (In-clinic Visit).
    const lahore = this.specialtyModal.locator('a.speciality-modal-city:visible').filter({ hasText: /^\s*lahore\s*$/i }).first();
    await expect(item.or(lahore), 'the window shows specialties or a city list').toBeVisible({ timeout: 15_000 });
    if (!(await item.isVisible()) && (await lahore.isVisible())) {
      this.askedCity = true;
      // Tapping a city loads its specialties with a background request. On the GitHub machine the list
      // sometimes stays on the cities (21-23 Dec 2026). Record what those requests answered, so a
      // Cloudflare block ("not run") can be told apart from a site bug ("fail").
      const calls = [];
      const onDone = (r) => { if (/^(xhr|fetch)$/.test(r.request().resourceType()) && /marham\.pk$/.test(new URL(r.url()).hostname)) calls.push(r); };
      const onFail = (r) => { if (/^(xhr|fetch)$/.test(r.resourceType()) && /marham\.pk$/.test(new URL(r.url()).hostname)) calls.push(r); };
      this.page.on('response', onDone);
      this.page.on('requestfailed', onFail);
      await lahore.click();
      await item.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {});
      this.page.off('response', onDone);
      this.page.off('requestfailed', onFail);
      let blocked = false;
      const seen = [];
      for (const c of calls) {
        const path = new URL(c.url()).pathname;
        if (!c.status) { seen.push(`${path}: failed (${(c.failure() || {}).errorText})`); continue; }
        const body = c.status() >= 400 ? await c.text().catch(() => '') : '';
        if (c.status() === 429 || c.headers()['cf-mitigated'] || CHALLENGE.test(body)) blocked = true;
        seen.push(`${path}: ${c.status()}`);
      }
      const listed = await item.isVisible();
      const note = `${listed ? 'list shown' : 'list NOT shown'} · ${seen.join(' | ') || 'no request sent'}`.slice(0, 400);
      test.info().annotations.push({ type: 'specialty_requests', description: note });
      console.log(`specialty_requests: ${note}`); // also in the job log, for partial runs whose report is not published
      test.skip(!listed && blocked, 'Cloudflare blocked the request that loads the specialty list: test problem, not a site result');
    }
    await expect(item, `"${slug}" is in the list`).toBeVisible({ timeout: 15_000 });
    const label = (await item.innerText()).replace(/\s+/g, ' ').trim();
    await item.click();
    return label; // e.g. "Pediatrician 788 Doctors Available"
  }

  // The selected city: phone shows it next to the heading, desktop in the city box.
  async currentCity() {
    if (this.isPhone()) return (await this.city.innerText()).trim();
    return this.page.locator('#city-search-bar:visible').first().inputValue();
  }

  async chooseCity(name) {
    const exact = new RegExp(`^\\s*${name}\\s*$`, 'i');
    if (this.isPhone()) {
      await this.city.click();
      await expect(this.searchModal, 'the city list opens').toBeVisible();
      await this.searchModal.locator('a.ga-event-search-result-city').filter({ hasText: exact }).first().click();
      await expect(this.city).toHaveText(new RegExp(name, 'i'));
    } else {
      const box = this.page.locator('#city-search-bar:visible').first();
      await box.click();
      await box.fill('');
      await box.pressSequentially(name, { delay: 60 });
      await this.suggestions.filter({ hasText: exact }).first().click();
      await expect(box).toHaveValue(new RegExp(name, 'i'));
    }
  }
}

module.exports = { HomePage, HELPLINE };
