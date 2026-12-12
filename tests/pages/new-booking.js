// Page object: the NEW (Next.js) booking box on a doctor profile.
// Steps: 1 clinic → 2 day → 3 time → patient details → "Book Appointment" → OTP screen.
// If the site changes, fix the selectors here once; the tests stay the same.
const { expect } = require('@playwright/test');
const { setValue } = require('../guard');

class NewBookingPage {
  constructor(page) {
    this.page = page;
    this.dayButtons = page.getByRole('button', { name: /\d+\s+slots?/i });
    this.timeButtons = page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?(AM|PM)$/i });
    this.submit = page.locator('form button[type=submit]').filter({ hasText: /book appointment/i });
    this.submitVideo = page.locator('form button[type=submit]').filter({ hasText: /book video consultation/i });
    this.summary = page.locator('p').filter({ hasText: /·.*Rs\.?\s?[\d,]+/ }).first();
    this.otpInput = page.locator('input[autocomplete="one-time-code"]');
    this.verify = page.getByRole('button', { name: /verify and book/i });
  }

  // Profiles in the 50/50 split pick a version by cookie (ab_<experiment>=new|legacy).
  static async forceNewSite(context, baseURL, cookieName) {
    const host = new URL(baseURL).hostname;
    await context.addCookies([{ name: cookieName, value: 'new', domain: host, path: '/' }]);
  }

  // First in-clinic location (not the video card). Returns its text and fee.
  async chooseFirstClinic() {
    // Since early Dec 2026 the locations are a radio group ("Select hospital or clinic"); before
    // that they were buttons. Accept either, and never the video card.
    const byRole = (role) => this.page.getByRole(role, { name: /Rs\.?\s?[\d,]+/ }).filter({ hasNotText: /video consultation/i });
    const clinic = byRole('radio').or(byRole('button')).first();
    await clinic.click();
    await expect(this.submit, 'the booking button switches to "Book Appointment" for a clinic').toBeVisible();
    const text = (await clinic.innerText()).replace(/\s+/g, ' ');
    const fee = Number(((text.match(/Rs\.?\s?([\d,]+)/) || [])[1] || '').replace(/,/g, '')) || null;
    return { text, fee };
  }

  // The video option. Returns its fee.
  async chooseVideo() {
    const video = this.page.getByRole('radio', { name: /video consultation/i });
    await video.click();
    await expect(video, 'video consultation is selected').toHaveAttribute('aria-checked', 'true');
    await expect(this.submitVideo, 'the button switches to "Book Video Consultation"').toBeVisible();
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
    await setValue(this.page, 'input[placeholder="Add Patient Name"]', patient);
    const button = kind === 'video' ? this.submitVideo : this.submit;
    await expect(button, 'the Book button is enabled once phone and name are filled').toBeEnabled();
  }

  async submitAndExpectOtp(kind = 'clinic') {
    await (kind === 'video' ? this.submitVideo : this.submit).click();
    await expect(this.otpInput, 'the OTP screen opens').toBeVisible({ timeout: 30_000 });
  }
}

module.exports = { NewBookingPage };
