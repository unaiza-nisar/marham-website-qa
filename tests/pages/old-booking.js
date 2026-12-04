// Page object: the OLD (jQuery) booking pages.
//  - in-clinic: /doctors/<city>/<specialty>/<doctor>/callcenter
//  - video:     /online-consultation/request?d_id=...
// Both share one form: #days_slots, #time_slots, #patient_phone, #patient_name, #book_now.
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect } = require('@playwright/test');
const { topVisible, setValue, sleep } = require('../guard');

class OldBookingPage {
  constructor(page) {
    this.page = page;
    this.submit = page.locator('#book_now');
    this.otpBox = page.locator('#marham-otp-outer');
    this.clinicCards = page.locator('.card-hospital').filter({ hasNotText: /video consultation/i });
  }

  // From a profile, tap the Book button a phone user sees first (the sticky bar).
  async openFromProfile(kind) {
    const name = kind === 'video' ? /^book video call$/i : /^book appointment$/i;
    const book = await topVisible(this.page.getByRole('link', { name }).or(this.page.getByRole('button', { name })));
    await book.click();
    await this.page.waitForURL(kind === 'video' ? /online-consultation\/request/ : /\/callcenter/, { timeout: 20_000 });
  }

  // What the form's button says when it opens ("Book Appointment" or "Book Video Consultation").
  async startsOn() { return this.submit.inputValue(); }

  async chooseFirstClinic() {
    await this.clinicCards.first().click();
    await expect(this.submit, 'an in-clinic option is selected').toHaveValue(/^book appointment$/i, { timeout: 10_000 });
  }

  // Fee of the selected clinic or video option, from the page's own data.
  async selectedFee() {
    return this.page.evaluate(() => {
      /* global doctorHospitals, hospitalId */
      try { return Number(doctorHospitals[String(hospitalId)][0].docFee); } catch { return null; }
    });
  }

  // The 2nd listed day and an afternoon time, so a test booking is never for the next hour.
  async pickSlot() {
    const days = await this.page.locator('#days_slots option').evaluateAll((os) => [...new Set(os.map((o) => o.value))]);
    expect(days.length, 'the booking page lists days').toBeGreaterThan(0);
    const day = days[Math.min(1, days.length - 1)];
    await this.choose('#days_slots', day);
    await sleep(2500); // the time list reloads for the new day (no load signal on the old page)
    const times = await this.page.locator('#time_slots option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    expect(times.length, 'the booking page lists times for that day').toBeGreaterThan(0);
    const pm = times.filter((t) => /PM/i.test(t));
    const list = pm.length ? pm : times;
    const time = list[Math.floor(list.length / 2)];
    await this.choose('#time_slots', time);
    return { day, time };
  }

  async choose(selector, value) {
    await this.page.evaluate(([sel, v]) => {
      const s = document.querySelector(sel);
      s.value = v;
      if (window.jQuery) window.jQuery(s).trigger('change'); else s.dispatchEvent(new Event('change', { bubbles: true }));
    }, [selector, value]);
  }

  async fillDetails(phoneLocal, patient) {
    await setValue(this.page, '#patient_phone', phoneLocal);
    await setValue(this.page, '#patient_name', patient);
    const valid = await this.page.evaluate(() => {
      /* global number */
      return typeof number !== 'undefined' && number.isValidNumber ? number.isValidNumber() : null;
    });
    expect(valid, 'the page accepts the phone number').not.toBe(false);
  }

  // Submits, then waits for whichever comes first: a page change or the OTP box.
  async submitAndWait(nextUrl) {
    await this.submit.click();
    await Promise.race([
      this.page.waitForURL(nextUrl, { timeout: 30_000 }),
      this.otpBox.waitFor({ state: 'visible', timeout: 30_000 }),
    ]).catch(() => {});
    return { otpAsked: await this.otpBox.isVisible().catch(() => false) };
  }
}

module.exports = { OldBookingPage };
