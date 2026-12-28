# marham-website-qa

QA automation for www.marham.pk, written in Playwright and run by GitHub Actions.
Owner: Unaiza Nisar (SQA Lead). The Marham QA agent reads the results every morning at 07:25 PKT.

**Latest public report (daily full run):** https://unaiza-nisar.github.io/marham-website-qa/
It only shows public pages of www.marham.pk. The test phone number never appears in it.

What's automated and what isn't: [docs/COVERAGE.md](docs/COVERAGE.md).

## How to run

### On GitHub (no setup needed)
1. Open **Actions → marham-website-qa → Run workflow**.
2. Choose **which tests** and **which site** (live or preview), then **Run workflow**.
3. When it finishes, open the run: the **Summary** page shows what passed and failed and any test bookings made; the full report (screenshots, videos, traces) is under **Artifacts** (`qa-report-<tests>`).

| Choice | What runs |
|---|---|
| all | everything (this is the daily 06:40 PKT run) |
| after-deploy | smoke + home + booking (no submit) + tracking: a quick check after a release |
| booking-full | real test bookings: old site, new site up to OTP, video up to payment |
| booking | Book button and fee on the 3 test profiles (no submit) |
| home | home page: search, tiles, city, menu, helpline, cookie banner (phone and desktop) |
| links | every marham.pk link works on home, a Peds listing, a 50/50 profile, /labs, /medicines, /surgeries and a hospital page |
| badges | "Instant booking" and "Request · confirms in 0-60 min" badges on new-site listing cards (phone and desktop) |
| surgeries | /surgeries and one surgery page: one H1, no sideways scroll on a phone, a visible way to book or ask (never sent) |
| consultation | online consultation: specialty search, A–Z list, old addresses, and the video booking form of a test profile (never sent) |
| directories | diseases, symptoms and services: search, categories, the doctors they open, Load More, every Book button (never sent) |
| near-me | "Doctors Near Me" on a new-site and an old-site listing, with and without location permission |
| join-doctor | doctor sign-up form: required fields, wrong values, documents (never sent) |
| a11y | accessibility (axe-core) on home, a Peds listing, a test profile, /labs, /medicines: fails on serious or critical problems |
| smoke, seo, onpage, speed, tracking, screens | one group |

Only the daily kind of run (all tests on the live site) updates the public report and the results the QA agent reads. Other runs never overwrite them.

**After a deploy (for developers):** the after-deploy group can be started from a release pipeline with a GitHub token that can access this repo:
```
curl -X POST -H "Authorization: Bearer <token>" -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/unaiza-nisar/marham-website-qa/dispatches \
  -d '{"event_type":"deploy-smoke"}'
```

### On your laptop
One-time setup: install [Node.js](https://nodejs.org) (LTS), then:
```
git clone https://github.com/unaiza-nisar/marham-website-qa.git
cd marham-website-qa
npm install
npx playwright install chromium
```

| You want | Command |
|---|---|
| Pick tests in a window and watch them run (easiest) | `npm run test:ui` |
| Everything | `npm test` |
| One group | `npm run test:smoke` (also `test:seo`, `test:onpage`, `test:speed`, `test:tracking`, `test:screens`, `test:home`, `test:links`, `test:booking`, `test:booking-full`, `test:after-deploy`) |
| One test by name | `npx playwright test -g "video consultation"` |
| Watch the browser | add `--headed` (with npm: `npm run test:booking -- --headed`) |
| Step through slowly | add `--debug` |
| Test the preview site | set `BASE_URL=https://preview.marham.pk` first |
| Open the last report | `npm run report` |

The booking-full tests need the test phone number first (it is never saved in the code):
- Windows (PowerShell): `$env:QA_PHONE="03xxxxxxxxx"`
- Mac or Linux: `export QA_PHONE=03xxxxxxxxx`

### Full booking with the OTP (manual)
The OTP goes to WhatsApp, so only a person can finish the new-site booking. Run it with a visible browser and type the code in that window when the terminal asks (you have 4 minutes):

Windows (PowerShell):
```
$env:QA_PHONE="03xxxxxxxxx"; $env:MANUAL_OTP="1"; npx playwright test --project=booking-full --headed
```
Mac or Linux:
```
QA_PHONE=03xxxxxxxxx MANUAL_OTP=1 npx playwright test --project=booking-full --headed
```

## What each group checks
- **smoke**: key pages and the 19 profiles under 50/50 testing load (200), are indexable, have a lower-case www canonical, and new-site pages are still on the new site.
- **seo**: robots.txt, the sitemaps, upper-case URLs (a 301 to lower-case or a 404 is fine; a duplicate 200 page is not), http/non-www redirects, CDN caching.
- **onpage**: title readable (words not run together), title 30-65 and description 70-160 characters, one H1, valid JSON-LD, no `{{placeholders}}`, HTML under 600 KB.
- **speed** (phone): lab LCP and CLS, no sideways scrolling, and the first Book button on the first screen or in a sticky bar. Lab numbers are a daily trend, not Google's real-user data.
- **tracking**: the GA4 page_view beacon fires once with `site_version=next` on new pages. All beacons are answered locally, so test visits never reach Marham's analytics or ad accounts.
- **screens**: first-screen screenshots of 14 pages on phone and desktop.
- **home** (phone and desktop): heading and service tiles; cookie banner (shown, closes, remembered; on a phone it must not cover the bottom bar); search "dermatologist" → suggestion → listing; a search with no match shows a message; In-clinic Visit and Video Consultation → specialty → listing; city picker; menu; Helpline number (phone); app store links. It never submits anything.
- **links**: every www.marham.pk link on 7 pages (home, a Peds listing, a 50/50 profile, /labs, /medicines, /surgeries, a hospital) answers without an error, and points straight at its final address (no redirect).
- **booking**: on the 3 test profiles, at phone size: the Book button is on the first screen (the sticky bar counts), and the fee on the booking step matches the profile. It does not submit.
- **booking-full** (real test bookings, patient "QA TEST", 3 test profiles only):
  1. Old site, in-clinic (Momina test profile; Unaiza Nisar's moved to the new site on 15 Dec): Book Appointment → clinic → day/time → phone and name → booked → thank-you page (name, fee, "Pay at clinic", noindex). Records whether an OTP was asked, and flags the form opening on video.
  2. New site, in-clinic (Ehsan Bhatti test profile, forced to the new site with the `ab_ehsan-test=new` cookie): same steps up to the OTP screen, and checks GA4 sends `opened_booking_otp_screen` and `booking_otp_sent`. The daily run stops there; a manual run finishes it.
  3. Video consultation, old site (Momina test profile): booking → payment options (card, bank transfer, Easypaisa, JazzCash) → card page (XPay form loads, right amount). It never types card details and never pays.
  Booking IDs are listed as `test_booking`, and the GA4 events each flow sent as `ga4_events`. The tests don't cancel bookings.

## What a failure shows
- **Red-boxed screenshot**: the problem boxed in red with a short note. Failures with no single element get the whole screen framed in red. HTTP-only checks report in text.
- **Video**: only for failed booking and speed checks (never for booking-full, which handles the phone number).
- **Trace**: a step-by-step replay of every failed browser check (open the test, then "Trace").
- **Not run** instead of failed: when Cloudflare blocks the test machine (429 or a security page), the check is skipped and says so; it is a test problem, not a site bug.

## How the code is organised
```
tests/
  *.spec.js          the tests, one file per group
  pages/             page objects: where each page's buttons and fields are found
                     (old-booking.js, new-booking.js, after-booking.js); fix selectors here
  pages/home.js      the home page's search box, tiles, menu, city picker and pop-ups
  urls.js            the page lists (key pages, 50/50 profiles, the 3 test profiles)
  guard.js           polite requests, Cloudflare handling, sticky-button and safe-typing helpers
  mark.js            red-box screenshots (hides the test phone number)
  fixtures.js        shared test setup; ga4.js captures and silences analytics; html.js reads HTML
scripts/summarize.mjs  results for the QA agent and the run's Summary page
.github/workflows/qa.yml  when and what GitHub runs
docs/COVERAGE.md     what is automated, what is partly, what isn't
```

## Rules
- This repo never changes the website, GTM or GA4.
- Real bookings only in booking-full, only on the 3 test profiles, as "QA TEST". Never a real doctor.
- The test phone number is the repository secret `QA_PHONE` (Settings → Secrets and variables → Actions). It is never written in code, the report, traces or screenshots.
- Code never types an OTP, a password or card details, and never pays.
