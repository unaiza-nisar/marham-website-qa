# What is automated (coverage map)

Updated 30 Nov 2026. ✅ automated daily · 🟡 partly or manual · ❌ not automated yet.
When you add or change a test, update this list so anyone can answer "is X covered?" in one look.

## By page: what runs on each one
| Page | Loads + SEO tags + size | Screens | Speed (phone) | GA4 | Patient actions | Broken links |
|---|---|---|---|---|---|---|
| Home `/` | ✅ smoke, onpage | ✅ | ✅ | ✅ page_view | ✅ home.spec.js (below) | ✅ links.spec.js |
| Specialty listings (Peds, Gastro, Uro, Derm, Gyne; city + nationwide) | ✅ | ✅ | ✅ (5) | ✅ (Peds) | ❌ filters, sort, listing booking | ❌ |
| 19 doctor profiles under 50/50 | ✅ smoke | ❌ | ❌ | ✅ (1 profile) | ❌ | ❌ |
| 3 test profiles | ✅ | ✅ (1) | ❌ | ❌ | ✅ booking, booking-full | ❌ |
| /labs, /medicines, /surgeries | ✅ | ✅ | ✅ (/medicines) | ✅ (/labs) | ❌ | ❌ |
| Hospitals, Health Hub, Forum, login | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

To add a page to the basic checks, add its path to `KEY_PAGES` in `tests/urls.js`; for broken links, to `PAGES` in `tests/links.spec.js`.

## Home page (home.spec.js, phone and desktop)
| What | Status | Notes (30 Nov 2026) |
|---|---|---|
| Heading and service tiles shown (Video, In-clinic, Labs, Medicines, Hospitals, Health Hub) | ✅ | |
| Cookie banner shown to a first visit, closes, choice remembered | ✅ | Phone: banner covers the bottom bar until accepted (flagged) |
| Search: "dermatologist" → suggestion → Dermatologist listing | ✅ | |
| Search with no match tells the patient | ✅ | Nothing shown today (flagged) |
| In-clinic Visit → specialty → city listing | ✅ | List and listing show different doctor counts (recorded) |
| Video Consultation → specialty → listing | ✅ | Lands on /doctors/pediatrician, not a video-only list (recorded) |
| City picker changes the page (Karachi) | ✅ | |
| Menu: opens, main sections and links, closes | ✅ | |
| Helpline (phone): shows 0311-1222398 and calls it | ✅ | |
| App store links | ✅ | |
| Every marham.pk link works, no redirects | ✅ links.spec.js | Medicines tile links to /medicine, which redirects |
| Speed (phone) | ✅ speed.spec.js | |
| GA4: one page_view | ✅ tracking.spec.js | |
| Login from the home page | ❌ | Needs OTP |
| Ask a Question (forum) | ❌ | Would post publicly |
| Visual comparison with a saved "before" | ❌ | |

## Booking (in-clinic)
| What | Status | Where | Notes |
|---|---|---|---|
| Book button visible on the first screen (phone) | ✅ | booking.spec.js, speed.spec.js | Sticky bar counts |
| Fee on the booking step matches the profile | ✅ | booking.spec.js | |
| "Pay at clinic" shown | ✅ | booking.spec.js (booking step), booking-full.spec.js (thank-you page) | Booking step: missing (BK-004); thank-you page: shown |
| Old site: full booking to thank-you page | ✅ | booking-full.spec.js | Real booking on the Unaiza Nisar test profile |
| Old site: "Book Appointment" opens on a clinic option | ✅ | booking-full.spec.js | Opened on video on 30 Nov |
| Old site: OTP asked | ✅ (recorded) | booking-full.spec.js | Not asked today (code skips it) |
| New site: clinic → day → time → details → OTP screen | ✅ | booking-full.spec.js | Ehsan Bhatti test profile, new version forced by cookie |
| New site: OTP verify → booked | 🟡 manual | booking-full.spec.js with MANUAL_OTP=1 | Needs a person; automatic once developers give a test OTP on staging |
| Wrong OTP shows an error | ❌ | | Needs a test OTP |
| Booking appears in My appointments | ❌ | | |
| Cancel / reschedule | ❌ | | Out of scope for now (no cancel on the website) |
| Booking from a listing page (modal) | ❌ | | Next to add |

## Video consultation and payment
| What | Status | Where | Notes |
|---|---|---|---|
| Video booking form → payment options | ✅ | booking-full.spec.js | Card, bank transfer, Easypaisa, JazzCash |
| Amount and doctor on the payment pages | ✅ | booking-full.spec.js | |
| Card page: XPay form loads | ✅ | booking-full.spec.js | Never typed in |
| Paying (card, wallet, bank) | ❌ | | Needs XPay / wallet sandbox on a test environment |
| New-site video booking | ❌ | | Next to add |

## Pages, SEO and speed
| What | Status | Where |
|---|---|---|
| Key pages and 50/50 profiles load, indexable, canonical | ✅ | smoke.spec.js |
| robots.txt, sitemaps, redirects, upper-case URLs | ✅ | seo.spec.js |
| Titles, descriptions, H1, structured data, HTML size | ✅ | onpage.spec.js |
| Phone speed (lab LCP, CLS), no sideways scroll | ✅ | speed.spec.js |
| Real-user Core Web Vitals | ✅ (by the QA agent) | Chrome UX Report, not this repo |
| Screenshots on phone and desktop | ✅ | screens.spec.js |
| Visual comparison with a saved "before" | ❌ | Needs a baseline |
| Accessibility (axe) | ❌ | |

## Tracking
| What | Status | Where |
|---|---|---|
| GA4 page_view with site_version | ✅ | tracking.spec.js |
| GA4 events during booking | ✅ (recorded) | booking-full.spec.js (`ga4_events`) |
| GA4 appointment_booked fires once per booking | 🟡 | Only on the manual new-site run; the QA agent checks GA4 against the database daily |

## Not covered yet
- Search and filters on listings, login, lab tests, medicines orders.
- Patient and doctor apps (would need Appium or Maestro).
- API-level tests (slots, OTP, booking) — faster and more stable than browser tests.
