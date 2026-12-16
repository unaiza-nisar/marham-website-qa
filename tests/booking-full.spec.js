// Full booking flow on the TEST profiles only, at phone size, with real bookings
// (owner's decision, 30 Nov 2026). Patient name is always "QA TEST"; the phone number comes
// from the QA_PHONE secret and is never printed, traced or shown on a screenshot.
//
// Daily (GitHub, nobody watching):
//   1. Old site, in-clinic: books on the Momina test profile and checks the thank-you page.
//      (The old booking page does not ask for an OTP today; the test records whether it does.)
//   2. New site, in-clinic: Ehsan Bhatti test profile, forced to the new site with the 50/50 cookie.
//      Goes up to the OTP screen and stops (the OTP goes to WhatsApp; nobody can type it).
//   3. Video consultation (old site): Momina test profile, up to the card payment page (XPay).
//      It never types card details and never pays.
//   4. New site, video consultation: Ehsan Bhatti test profile. Stops just before "Book Video
//      Consultation" (no WhatsApp code is sent on the daily run).
// Manual (MANUAL_OTP=1, run on a laptop with --headed): test 2 waits for you to type the OTP
// in the browser window, then checks the booking is confirmed. Test 4 submits, waits for the OTP,
// then records the payment step. It never chooses a payment method and never pays.
//
// Site rule: QA TEST cannot have more than 2 "In Process" appointments with the same doctor.
// When a booking is refused for that reason the test is skipped with a "booking_limit" note
// (not failed): change the old test appointments' status in the admin panel, then re-run.
//
// Every booking ID is recorded as a "test_booking" annotation so the QA agent can tell test
// bookings apart from real ones. Cancelling them is out of scope for now (owner, 30 Nov 2026).
// The GA4 events each flow sends are recorded too ("ga4_events"); they are captured locally and
// never reach Marham's analytics.
//
// Selectors live in the page objects in tests/pages/.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, skipIfBookingLimit } = require('./guard');
const { markBug } = require('./mark');
const { OldBookingPage } = require('./pages/old-booking');
const { NewBookingPage } = require('./pages/new-booking');
const { ThanksPage, PaymentPage, THANKS } = require('./pages/after-booking');

const RAW_PHONE = String(process.env.QA_PHONE || '').replace(/\D/g, '');
const PHONE_10 = RAW_PHONE.slice(-10);              // 3xxxxxxxxx, for the new site (+92 is fixed)
const PHONE_LOCAL = PHONE_10 ? `0${PHONE_10}` : ''; // 03xxxxxxxxx, for the old site
const MANUAL = process.env.MANUAL_OTP === '1';
const PATIENT = 'QA TEST';
const BASE_URL = process.env.BASE_URL || 'https://www.marham.pk';

// The old-site tests need a profile the old site serves. Until 15 Dec this was the Unaiza Nisar test
// profile; it then moved to Pediatrics, which is new-site only, so the old booking page never opened
// (the 15 Dec night run timed out). Momina's profile is old-site only (checked 16 Dec 2026).
const OLD_PROFILE = '/doctors/lahore/psychiatrist/dr-momina-testing';
const OLD_DOCTOR = 'Dr. Momina Testing';
const NEW_PROFILE = '/doctors/lahore/dermatologist/prof-dr-ehsan-bhatti-testing-account';
const NEW_PROFILE_COOKIE = 'ab_ehsan-test'; // this profile's 50/50 split cookie

test.skip(!/^3\d{9}$/.test(PHONE_10), 'QA_PHONE secret is not set (or not a Pakistani mobile number)');

const recordEvents = (info, events) => info.annotations.push({
  type: 'ga4_events',
  description: [...new Set(events.map((e) => e.name))].join(', ') || 'none captured',
});

// If a test profile moves to the new site (as Unaiza Nisar's did on 15 Dec), the old-site tests
// would time out looking for the old form. Say so plainly instead.
async function expectOldSite(page) {
  const isNew = await page.evaluate(() => !!document.querySelector('script[src*="/_next/"]') || !!window.__next_f);
  expect(isNew, `${OLD_PROFILE} is now served by the new site: pick another old-site test profile for OLD_PROFILE`).toBe(false);
}

// GA4 events the new booking box sends on the OTP step (since the new site went live, 20 Oct 2026):
// the OTP screen opened, and the OTP was sent. The portal's OTP funnel counts these, so a missing
// event is a tracking bug even when the booking itself works. GA4 sends events in small batches,
// so wait up to 15 s for them. Beacons are captured locally and never reach Marham's GA4.
const OTP_EVENTS = ['opened_booking_otp_screen', 'booking_otp_sent'];
async function checkOtpEvents(page, info, events) {
  for (const name of OTP_EVENTS) {
    await expect.poll(() => events.some((e) => e.name === name), { message: `GA4 event "${name}" is sent`, timeout: 15_000 })
      .toBe(true).catch(() => {});
  }
  const seen = new Set(events.map((e) => e.name));
  const missing = OTP_EVENTS.filter((n) => !seen.has(n));
  info.annotations.push({ type: 'otp_ga4_events', description: OTP_EVENTS.map((n) => `${n}: ${seen.has(n) ? 'sent' : 'MISSING'}`).join(', ') });
  if (missing.length) {
    await markBug(page, info, null, `GA4 event(s) not sent on the OTP screen: ${missing.join(', ')}`);
  }
  expect.soft(missing, 'GA4 OTP events are sent (opened_booking_otp_screen, booking_otp_sent)').toEqual([]);
}

test('old site: in-clinic booking completes on the Momina test profile', async ({ page }, info) => {
  const events = await captureAndSilenceBeacons(page);
  const booking = new OldBookingPage(page);
  const res = await page.goto(OLD_PROFILE, { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await expectOldSite(page);
  await booking.openFromProfile('clinic');
  await skipIfBlocked(page, null);

  // The patient tapped "Book Appointment" (in-clinic), so the form should start on a clinic.
  // On 30 Nov 2026 it started on Video Consultation instead (button "Book Video Consultation").
  const startsOn = await booking.startsOn();
  info.annotations.push({ type: 'form_starts_on', description: startsOn });
  if (/video/i.test(startsOn)) {
    await markBug(page, info, booking.submit, `Tapped "Book Appointment" but the form starts on video: "${startsOn}"`);
  }
  expect.soft(startsOn, '"Book Appointment" opens the form on an in-clinic option').toMatch(/^book appointment$/i);

  await booking.chooseFirstClinic();
  const fee = await booking.selectedFee();
  const slot = await booking.pickSlot();
  await booking.fillDetails(PHONE_LOCAL, PATIENT);
  info.annotations.push({ type: 'slot', description: `${slot.day} ${slot.time}` }, { type: 'fee', description: String(fee) });

  const { otpAsked } = await booking.submitAndWait(THANKS);
  if (!otpAsked && !THANKS.test(page.url())) await skipIfBookingLimit(page, OLD_DOCTOR);
  info.annotations.push({ type: 'otp_asked', description: otpAsked ? 'yes' : 'no (booked without an OTP)' });
  if (otpAsked) {
    test.skip(!MANUAL, 'The old booking page now asks for an OTP; the daily run stops here (run MANUAL_OTP=1 to finish)');
    console.log('\n>>> Type the OTP from WhatsApp in the browser window (old site). Waiting up to 3 minutes...\n');
    await page.waitForURL(THANKS, { timeout: 180_000 }).catch(async (e) => {
      await skipIfBookingLimit(page, OLD_DOCTOR);
      throw e;
    });
  }

  const thanks = new ThanksPage(page);
  await thanks.check({ patient: PATIENT, fee });
  info.annotations.push({ type: 'test_booking', description: `old-site in-clinic appointment ${thanks.appointmentId()}` });
  recordEvents(info, events);
});

test('new site: in-clinic booking reaches the OTP step (manual run: completes) on the Ehsan Bhatti test profile', async ({ page, context }, info) => {
  if (MANUAL) test.setTimeout(300_000);
  const events = await captureAndSilenceBeacons(page);
  const booking = new NewBookingPage(page);
  await NewBookingPage.forceNewSite(context, BASE_URL, NEW_PROFILE_COOKIE);
  const res = await page.goto(NEW_PROFILE, { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  const variant = res && res.headers()['x-ab-variant'];
  info.annotations.push({ type: 'ab_variant', description: String(variant) });
  expect(variant, 'the 50/50 cookie serves the new site').toBe('new');

  const clinic = await booking.chooseFirstClinic();
  await booking.chooseTomorrow();
  const time = await booking.chooseLastTime();
  info.annotations.push({ type: 'slot', description: `${clinic.text.slice(0, 40)} · tomorrow ${time}` });
  await booking.fillDetails(PHONE_10, PATIENT);
  await booking.submitAndExpectOtp().catch(async (e) => {
    await skipIfBookingLimit(page, 'Prof. Dr. Ehsan Bhatti (Testing Account)');
    throw e;
  });

  await expect(page.getByText(/enter the code/i)).toBeVisible();
  await expect.soft(page.getByText(/whatsapp/i).first(), 'the OTP screen says where the code was sent').toBeVisible();
  await expect.soft(page.getByText(/new code in \d+\s?s/i), 'resend timer is shown').toBeVisible();
  await expect.soft(booking.verify, 'Verify is disabled until a code is typed').toBeDisabled();
  info.annotations.push({ type: 'otp_screen', description: 'shown' });
  await checkOtpEvents(page, info, events);

  if (!MANUAL) {
    info.annotations.push({ type: 'stopped_at', description: 'OTP screen (daily run; no booking created)' });
    recordEvents(info, events);
    return;
  }
  console.log('\n>>> Type the 4-digit OTP from WhatsApp in the browser window and tap "Verify and book". Waiting up to 4 minutes...\n');
  await page.waitForURL(THANKS, { timeout: 240_000 }).catch(async (e) => {
    await skipIfBookingLimit(page, 'Prof. Dr. Ehsan Bhatti (Testing Account)');
    throw e;
  });
  const thanks = new ThanksPage(page);
  await thanks.check({ patient: PATIENT, fee: clinic.fee });
  info.annotations.push({ type: 'test_booking', description: `new-site in-clinic appointment ${thanks.appointmentId()}` });
  recordEvents(info, events);
});

test('video consultation: booking reaches the card payment page with the right amount (no payment)', async ({ page }, info) => {
  const events = await captureAndSilenceBeacons(page);
  const booking = new OldBookingPage(page);
  const res = await page.goto(OLD_PROFILE, { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  await expectOldSite(page);
  await booking.openFromProfile('video');
  await skipIfBlocked(page, null);
  await expect(booking.submit).toHaveValue(/book video consultation/i);

  const fee = await booking.selectedFee();
  const slot = await booking.pickSlot();
  await booking.fillDetails(PHONE_LOCAL, PATIENT);
  info.annotations.push({ type: 'slot', description: `${slot.day} ${slot.time}` }, { type: 'video_fee', description: String(fee) });
  await booking.submit.click();

  // Step 1: choose how to pay.
  const payment = new PaymentPage(page);
  const methods = await payment.methods().catch(async (e) => {
    await skipIfBookingLimit(page, `${OLD_DOCTOR}, video`);
    throw e;
  });
  info.annotations.push({ type: 'payment_methods', description: methods.join(', ') });
  for (const m of ['checkout-gateway', 'bank_transfer', 'easy_paisa', 'jazz_cash']) {
    expect.soft(methods, `payment option ${m} is offered`).toContain(m);
  }
  await payment.checkSummary({ doctor: /Momina/i, fee });

  // Step 2: card payment page (XPay). Checked, never filled in.
  const requestId = await payment.openCard({ fee });
  info.annotations.push(
    { type: 'test_booking', description: `video request ${requestId}, unpaid` },
    { type: 'stopped_at', description: 'card payment page (no card typed, nothing paid)' },
  );
  recordEvents(info, events);
});

test('new site: video consultation reaches the payment step (daily: up to the Book button; manual: after the OTP)', async ({ page, context }, info) => {
  if (MANUAL) test.setTimeout(300_000);
  const events = await captureAndSilenceBeacons(page);
  const booking = new NewBookingPage(page);
  await NewBookingPage.forceNewSite(context, BASE_URL, NEW_PROFILE_COOKIE);
  const res = await page.goto(NEW_PROFILE, { waitUntil: 'domcontentloaded' });
  await skipIfBlocked(page, res);
  expect(res && res.headers()['x-ab-variant'], 'the 50/50 cookie serves the new site').toBe('new');

  const { fee } = await booking.chooseVideo();
  await booking.chooseTomorrow();
  const time = await booking.chooseLastTime();
  info.annotations.push({ type: 'slot', description: `video · tomorrow ${time} · Rs ${fee}` });
  await expect(booking.summary, 'the summary line names video consultation').toContainText(/video consultation/i);
  if (fee) await expect.soft(booking.summary, `the summary shows the video fee (Rs ${fee})`).toContainText(new RegExp(`Rs\\.?\\s?${fee.toLocaleString('en-US')}\\b`));
  await booking.fillDetails(PHONE_10, PATIENT, 'video');

  if (!MANUAL) {
    info.annotations.push({ type: 'stopped_at', description: 'Book Video Consultation (daily run; nothing submitted, no OTP sent)' });
    recordEvents(info, events);
    return;
  }
  await booking.submitAndExpectOtp('video').catch(async (e) => {
    await skipIfBookingLimit(page, 'Prof. Dr. Ehsan Bhatti (Testing Account), video');
    throw e;
  });
  console.log('\n>>> Type the 4-digit OTP from WhatsApp in the browser window and tap the verify button. Waiting up to 4 minutes...\n');
  // After the OTP the site should move to a payment step. Wait for the page to change.
  const start = page.url();
  await page.waitForURL((u) => u.href !== start && !/#/.test(u.href.replace(start, '')), { timeout: 240_000 }).catch(async (e) => {
    await skipIfBookingLimit(page, 'Prof. Dr. Ehsan Bhatti (Testing Account), video');
    throw e;
  });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(3000);
  const text = await page.locator('body').innerText();
  const options = await page.locator('[data-payment-method], [role=radio], button, a')
    .evaluateAll((els) => [...new Set(els.map((e) => (e.dataset.paymentMethod || e.getAttribute('aria-label') || e.innerText || '').replace(/\s+/g, ' ').trim())
      .filter((t) => /card|jazz ?cash|easy ?paisa|bank|wallet|debit|credit/i.test(t) && t.length < 60))]);
  const id = (page.url().match(/(\d{6,})/) || [])[1];
  info.annotations.push(
    { type: 'after_otp_url', description: page.url().replace(/[?#].*$/, '') },
    { type: 'payment_options', description: options.join(', ') || 'none found' },
    { type: 'stopped_at', description: 'payment step (nothing chosen, nothing paid)' },
  );
  if (id) info.annotations.push({ type: 'test_booking', description: `new-site video request ${id}, unpaid` });
  expect.soft(/thanks/.test(page.url()), 'a video consultation goes to payment, not straight to the thank-you page').toBe(false);
  expect.soft(options.length, 'payment options are offered').toBeGreaterThan(0);
  if (fee) expect.soft(text, `the payment step shows the video fee (Rs ${fee})`).toMatch(new RegExp(`Rs\\.?\\s?${fee.toLocaleString('en-US')}\\b`));
  recordEvents(info, events);
});
