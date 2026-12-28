// 19 busy doctor profiles, at phone size, each on the site it should be on (siteOf() in urls.js).
// Until 28 Dec 2026 they were in the 50/50 test and each was opened as both versions.
// Real doctors: read-only. It taps Book and checks the booking step, but never types a phone
// number or a name and never submits.
// Per profile it checks:
//   1. it is served by the site its specialty is on;
//   2. "Book Appointment" (or "Book Video Call" for video-only doctors) is on the first screen;
//   3. after tapping it: days and times are offered, the patient-details step is there, and the
//      fee on the booking step is one of the fees shown on the profile.
// Mapped on 4 Dec 2026. One profile (Atiq ur Rehman) redirects to an old video-consultation
// page, so it is skipped with a note.
const { test, expect } = require('./fixtures');
const { captureAndSilenceBeacons } = require('./ga4');
const { skipIfBlocked, topVisible, sleep } = require('./guard');
const { markBug } = require('./mark');
const { AB_PROFILES, siteOf } = require('./urls');
const { isNewStack } = require('./html');
const { OldBookingPage } = require('./pages/old-booking');

test.describe.configure({ mode: 'parallel' });

const FEE_RE = /Rs\.?\s?([\d,]{2,})/g;
const feesIn = (text) => [...new Set([...String(text).matchAll(FEE_RE)].map((m) => Number(m[1].replace(/,/g, ''))))];
const slug = (path) => path.split('/').pop();

const bookButton = (page, name) => page.getByRole('link', { name }).or(page.getByRole('button', { name }));

for (const path of AB_PROFILES) {
  for (const version of [siteOf(path)]) {
    test(`profile ${slug(path)} (${version}): Book on the first screen, booking step works`, async ({ page }, info) => {
      await sleep(8000); // without a pause Cloudflare blocked 18 of the 19 (28 Dec 2026)
      await captureAndSilenceBeacons(page);
      const res = await page.goto(path, { waitUntil: 'domcontentloaded' });
      await skipIfBlocked(page, res);

      // 1. Right page, right version.
      const landed = new URL(page.url()).pathname;
      if (landed !== path) {
        info.annotations.push({ type: 'redirected', description: `${path} → ${landed}` });
        test.skip(true, `The profile redirects to ${landed}, so there is no profile to check here`);
      }
      const served = isNewStack(await res.text()) ? 'new' : 'legacy';
      info.annotations.push({ type: 'served', description: served });
      expect(served, `the profile is on the ${version === 'new' ? 'new' : 'old'} site`).toBe(version);
      await expect(page.locator('h1').first(), 'the doctor’s name is the heading').toBeVisible();
      const profileFees = feesIn(await page.locator('body').innerText());
      info.annotations.push({ type: 'profile_fees', description: profileFees.join(', ') || 'none' });

      // 2. The Book button a phone user sees first.
      const clinic = await bookButton(page, /^book appointment$/i).count();
      const kind = clinic ? 'clinic' : 'video';
      const book = await topVisible(bookButton(page, kind === 'clinic' ? /^book appointment$/i : /^book video call$/i));
      await expect(book, `a "Book ${kind === 'clinic' ? 'Appointment' : 'Video Call'}" button is shown`).toBeVisible();
      const box = await book.boundingBox();
      const vh = page.viewportSize().height;
      const bottom = Math.round(box.y + box.height);
      info.annotations.push({ type: 'book_button', description: `${kind}, ${Math.round(box.y)}–${bottom} px of ${vh}` });
      if (bottom > vh) await markBug(page, info, book, `Book button is ${bottom}px down; the first screen ends at ${vh}px (${version})`, { foldLine: true });
      expect.soft(bottom, 'the Book button is on the first screen').toBeLessThanOrEqual(vh);

      // 3. The booking step. Nothing is typed and nothing is submitted.
      let bookingFee = null;
      if (version === 'new') {
        await book.click();
        const checked = page.getByRole('radio', { checked: true });
        await expect(checked, 'an option is selected in the booking box').toHaveCount(1);
        if (kind === 'clinic') await expect.soft(checked, 'Book Appointment selects a clinic, not video').not.toContainText(/video consultation/i);
        const day = page.getByRole('button', { name: /\b[1-9]\d*\s+slots?\b/i }).first();
        const noTimes = page.getByRole('alert').filter({ hasText: /no open times/i });
        await expect(day.or(noTimes), 'the booking box shows days or a message').toBeVisible({ timeout: 15_000 });
        if (await noTimes.isVisible()) {
          // 4 Dec 2026, Dr. Kanwal Zehra Zaidi (new): the clinic says "Available Today" but this says no times.
          const said = (await checked.innerText()).replace(/\s+/g, ' ').slice(0, 90);
          info.annotations.push({ type: 'no_open_times', description: said });
          await markBug(page, info, noTimes, `No times offered for the selected clinic, which says: "${said}" (${version})`);
        }
        await expect(day, 'a day with free slots is offered').toBeVisible();
        await day.click();
        await expect(page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?(AM|PM)$/i }).first(), 'times are offered for that day').toBeVisible();
        await expect(page.locator('input[type=tel]').first(), 'the phone number field is there').toBeVisible();
        await expect(page.getByPlaceholder(/patient name/i).first(), 'the patient name field is there').toBeVisible();
        bookingFee = feesIn(await checked.innerText())[0] || null;
      } else {
        const booking = new OldBookingPage(page);
        await booking.openFromProfile(kind);
        await skipIfBlocked(page, null);
        const slot = await booking.pickSlot(); // checks days and times are listed; selects, never books
        info.annotations.push({ type: 'slot_offered', description: `${slot.day} ${slot.time}` });
        await expect(page.locator('#patient_phone'), 'the phone number field is there').toBeVisible();
        await expect(page.locator('#patient_name'), 'the patient name field is there').toBeVisible();
        bookingFee = await booking.selectedFee();
      }
      info.annotations.push({ type: 'booking_fee', description: String(bookingFee) });
      if (bookingFee && profileFees.length && !profileFees.includes(bookingFee)) {
        await markBug(page, info, null, `Booking step fee Rs ${bookingFee} is not shown on the profile (profile: ${profileFees.join(', ')}; ${version})`);
      }
      if (bookingFee && profileFees.length) {
        expect.soft(profileFees, `the booking fee (Rs ${bookingFee}) is one of the profile's fees`).toContain(bookingFee);
      }
    });
  }
}
