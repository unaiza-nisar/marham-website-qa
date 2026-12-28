// Page object: the NEW (Next.js) booking box on a doctor profile.
// Steps: 1 clinic → 2 day → 3 time → patient details → "Book Appointment" → OTP screen.
// A newer version ("Choose a consultation", seen on the Unaiza Nisar test profile on 28 Dec 2026) has the
// same steps, but its button says "Send verification code" and it has no summary line.
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect } = require('@playwright/test');
const { setValue } = require('../guard');

class NewBookingPage {
  constructor(page) {
    this.page = page;
    this.dayButtons = page.getByRole('button', { name: /\d+\s+slots?/i });
    this.timeButtons = page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?(AM|PM)$/i });
    this.submit = page.locator('form button[type=submit]').filter({ hasText: /book appointment|send verification code/i });
    this.submitVideo = page.locator('form button[type=submit]').filter({ hasText: /book video consultation|send verification code/i });
    this.summary = page.locator('p').filter({ hasText: /·.*Rs\.?\s?[\d,]+/ }).first();
    this.otpInput = page.locator('input[autocomplete="one-time-code"]');
    this.verify = page.getByRole('button', { name: /verify and book/i });
  }

  // First in-clinic location (not the video card). Returns its text and fee.
  async chooseFirstClinic() {
    // The locations are a radio group. Never the video card.
    const clinic = this.page.getByRole('radio', { name: /Rs\.?\s?[\d,]+/ }).filter({ hasNotText: /video consultation/i }).first();
    await clinic.click();
    // The Book button can appear only once a time is chosen (test profile, 28 Dec 2026): fillDetails() checks it.
    await expect(clinic, 'the clinic is selected').toHaveAttribute('aria-checked', 'true');
    const text = (await clinic.innerText()).replace(/\s+/g, ' ');
    const fee = Number(((text.match(/Rs\.?\s?([\d,]+)/) || [])[1] || '').replace(/,/g, '')) || null;
    return { text, fee };
  }

  // The video option. Returns its fee.
  async chooseVideo() {
    const video = this.page.getByRole('radio', { name: /video consultation/i });
    await video.click();
    await expect(video, 'video consultation is selected').toHaveAttribute('aria-checked', 'true');
    const fee = Number((((await video.innerText()).match(/Rs\.?\s?([\d,]+)/) || [])[1] || '').replace(/,/g, '')) || null;
    return { fee };
  }

  async chooseTomorrow() {
    const tomorrow = this.dayButtons.filter({ hasText: /^Tomorrow/i });
    await ((await tomorrow.count()) ? tomorrow.first() : this.dayButtons.nth(1)).click();
  }

  // The last time shown (latest in the day), so a test booking is never for the next hour.
  async chooseLastTime() {
    await expect(this.timeButtons.first(), 'time slots are shown').toBeVisible();
    const last = this.timeButtons.nth((await this.timeButtons.count()) - 1);
    const time = (await last.innerText()).trim();
    await last.click();
    return time;
  }

  async fillDetails(phone10, patient, kind = 'clinic') {
    await setValue(this.page, 'input[type=tel]', phone10);
    const named = 'form input[placeholder="Add Patient Name"]'; // the newer version's name field has no placeholder
    await setValue(this.page, (await this.page.locator(named).count()) ? named : 'form input:not([type=tel]):not([type=hidden]):not([type=checkbox])', patient);
    const button = kind === 'video' ? this.submitVideo : this.submit;
    await expect(button, 'the Book button is enabled once phone and name are filled').toBeEnabled();
  }

  async submitAndExpectOtp(kind = 'clinic') {
    await (kind === 'video' ? this.submitVideo : this.submit).click();
    await expect(this.otpInput, 'the OTP screen opens').toBeVisible({ timeout: 30_000 });
  }
}

module.exports = { NewBookingPage };
