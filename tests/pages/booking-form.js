// Page object: a doctor's booking page (/<doctor>/callcenter), whichever site serves it. Doctors on one
// hospital page can have either version, so a test asks this object instead of guessing.
// It reads and selects options only: it has no method that types details or submits.
// Mapped on 28 Dec 2026.
const { expect } = require('@playwright/test');
const { OldBookingPage } = require('./old-booking');
const { NewBookingPage } = require('./new-booking');

const feeIn = (s) => Number(((String(s).match(/Rs\.?\s?([\d,]+)/) || [])[1] || '').replace(/,/g, '')) || null;

// The page's own background requests (days, times, Load More) that were refused with 429: the test machine
// was too fast for Cloudflare, so what is missing is a test problem, not a site result. Returns the live list.
function watchRefused(page) {
  const refused = [];
  page.on('response', (r) => {
    if (r.status() === 429 && /^(xhr|fetch)$/.test(r.request().resourceType()) && /(^|\.)marham\.pk$/.test(new URL(r.url()).hostname)) {
      refused.push(r.url().split('?')[0]);
    }
  });
  return refused;
}

class BookingForm {
  constructor(page) {
    this.page = page;
    this.old = new OldBookingPage(page);
    this.new = new NewBookingPage(page);
    this.checked = page.getByRole('radio', { checked: true });
  }

  // Waits for either form. Returns 'old' or 'new'.
  async waitLoaded() {
    await expect(this.old.submit.or(this.checked).first(), 'the booking page shows a booking form').toBeVisible({ timeout: 20_000 });
    this.site = (await this.old.submit.count()) ? 'old' : 'new';
    return this.site;
  }

  // The option selected now: { place, fee }.
  async selected() {
    if (this.site === 'new') {
      const text = (await this.checked.innerText()).replace(/\s+/g, ' ').trim();
      return { place: text, fee: feeIn(text) };
    }
    const place = await this.page.evaluate(() => {
      /* global doctorHospitals, hospitalId */
      try { return doctorHospitals[String(hospitalId)][0].hospitalName; } catch { return ''; }
    });
    return { place, fee: await this.old.selectedFee() };
  }

  option(place, id) {
    return this.site === 'old' ? this.page.locator(`#tab-li-${id}`) : this.page.getByRole('radio').filter({ hasText: place }).first();
  }

  // Free days and times for the selected clinic. Only looks; the lists load after the clinic is chosen.
  async expectTimes() {
    if (this.site === 'old') {
      const filled = (sel) => this.page.locator(`${sel} option`).evaluateAll((os) => os.filter((o) => o.value).length);
      await expect.poll(() => filled('#days_slots'), { message: 'the booking form lists days' }).toBeGreaterThan(0);
      await expect.poll(() => filled('#time_slots'), { message: 'the booking form lists times' }).toBeGreaterThan(0);
      return;
    }
    // The day and the number can be written without a space ("Tomorrow12 slots", since 28 Dec 2026).
    await expect(this.new.dayButtons.filter({ hasText: /(^|\D)[1-9]\d*\s+slots?\b/i }).first(), 'a day with free slots is offered').toBeVisible();
  }

  get phone() { return this.site === 'old' ? this.page.locator('#patient_phone') : this.page.locator('input[type=tel]').first(); }
  get patientName() { return this.site === 'old' ? this.page.locator('#patient_name') : this.page.getByPlaceholder(/patient name/i).first(); }
}

module.exports = { BookingForm, watchRefused };
