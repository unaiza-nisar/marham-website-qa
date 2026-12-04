// Page objects for what comes after the booking form:
//  - ThanksPage:  /doctors/.../thanks/<appointment id>  (in-clinic, old and new site)
//  - PaymentPage: /payment/methods, then /payment/<n>/<video request id> (card, XPay)
// Nothing here ever types card details or pays.
const { expect } = require('@playwright/test');

const THANKS = /\/thanks\/(\d+)/;
const feeRe = (fee) => new RegExp(`Rs\\.?\\s?${Number(fee).toLocaleString('en-US').replace(/,/g, ',?')}\\b`);

class ThanksPage {
  constructor(page) { this.page = page; }

  appointmentId() { return (this.page.url().match(THANKS) || [])[1] || null; }

  async check({ patient, fee }) {
    await expect(this.page, 'booking ends on the thank-you page').toHaveURL(THANKS);
    await expect(this.page.getByRole('heading', { name: /appointment request received/i })).toBeVisible();
    const text = await this.page.locator('body').innerText();
    expect.soft(text, 'thank-you page shows the patient name').toContain(patient);
    expect.soft(text, 'thank-you page says payment is at the clinic').toMatch(/pay at (the )?clinic/i);
    if (fee) expect.soft(text, `thank-you page shows the fee Rs ${fee}`).toMatch(feeRe(fee));
    const robots = await this.page.locator('meta[name=robots]').getAttribute('content').catch(() => null);
    expect.soft(robots || '', 'thank-you page is not indexed by Google').toMatch(/noindex/i);
  }
}

class PaymentPage {
  constructor(page) { this.page = page; }

  async methods() {
    await this.page.waitForURL(/\/payment\/methods/, { timeout: 30_000 });
    return this.page.locator('[data-payment-method]').evaluateAll((els) => els.map((e) => e.dataset.paymentMethod));
  }

  async checkSummary({ doctor, fee }) {
    const text = await this.page.locator('body').innerText();
    if (doctor) expect.soft(text, 'payment page names the doctor').toMatch(doctor);
    if (fee) expect.soft(text, `payment page shows Rs ${fee}`).toMatch(feeRe(fee));
  }

  // Opens the card page and checks the XPay card form loads. Returns the video request id.
  async openCard({ fee }) {
    await this.page.locator('[data-payment-method="checkout-gateway"]').first().click();
    await this.page.waitForURL(/\/payment\/\d+\/\d+/, { timeout: 30_000 });
    await expect(this.page.locator('iframe[src*="js.xstak.com"]'), 'XPay card form loads').toBeAttached({ timeout: 30_000 });
    await expect.soft(this.page.getByText(/pay now/i).first(), 'Pay Now is shown').toBeVisible();
    if (fee) expect.soft(await this.page.locator('body').innerText(), `card page shows Rs ${fee}`).toMatch(feeRe(fee));
    return (this.page.url().match(/\/payment\/\d+\/(\d+)/) || [])[1] || null;
  }
}

module.exports = { ThanksPage, PaymentPage, THANKS };
