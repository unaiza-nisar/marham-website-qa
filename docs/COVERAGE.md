# What is automated (coverage map)

Updated 13 Dec 2026. ✅ automated daily · 🟡 partly or manual · ❌ not automated yet.
When you add or change a test, update this list so anyone can answer "is X covered?" in one look.

## By page: what runs on each one
| Page | Loads + SEO tags + size | Screens | Speed (phone) | GA4 | Patient actions | Broken links |
|---|---|---|---|---|---|---|
| Home `/` | ✅ smoke, onpage | ✅ | ✅ | ✅ page_view | ✅ home.spec.js (below) | ✅ links.spec.js |
| Specialty listings (Peds, Gastro, Uro, Derm, Gyne; city + nationwide) | ✅ | ✅ | ✅ (5) | ✅ (Peds) | ✅ listing.spec.js (new-site listings, below) | ❌ |
| 19 doctor profiles under 50/50 | ✅ smoke | ❌ | ❌ | ✅ (1 profile) | ✅ profiles.spec.js, both versions (below) | ❌ |
| 3 test profiles | ✅ | ✅ (1) | ❌ | ❌ | ✅ booking, booking-full | ❌ |
| /labs, /medicines, /surgeries | ✅ | ✅ | ✅ (/medicines) | ✅ (/labs) | ✅ labs.spec.js, medicines.spec.js (below); /surgeries ❌ | ❌ |
| 4-specialty 50/50 listing split (pulmo, neuro physician, ENT, neurosurgeon × LHR, KHI, ISB, RWP) | ✅ split.spec.js | ❌ | ❌ | ❌ | ✅ each group gets its own site, Googlebot version | ❌ |
| Hospitals (city + a hospital), Health Hub (home + a post), Forum (home + threads), a lab, a medicine | ✅ sections.spec.js | ❌ | ❌ | ❌ | ✅ section rules (below) | ❌ |
| Login | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

To add a page to the basic checks, add its path to `KEY_PAGES` in `tests/urls.js`; for broken links, to `PAGES` in `tests/links.spec.js`.

## Home page (home.spec.js, phone and desktop)
| What | Status | Notes (30 Nov 2026) |
|---|---|---|
| Heading and service tiles shown (Video, In-clinic, Labs, Medicines, Hospitals, Health Hub) | ✅ | |
| Cookie banner shown to a first visit, closes, choice remembered | ✅ | Phone: banner covers the bottom bar until accepted (flagged) |
| Search: "dermatologist" → suggestion → Dermatologist listing | ✅ | Phone: the site moves the cursor to the city box, then the window, in the first ~0.7 s; letters typed then are lost (test waits; minor) |
| Search with no match tells the patient | ✅ | Nothing shown today (flagged) |
| In-clinic Visit → specialty → city listing | ✅ | A first visit is asked for a city first (test picks Lahore). List and listing show different doctor counts (recorded) |
| Video Consultation → specialty → listing | ✅ | Lands on /doctors/pediatrician, not a video-only list (recorded) |
| City picker changes the page (Karachi) | ✅ | |
| Menu: opens, main sections and links, closes | ✅ | |
| Helpline (phone): shows 0311-1222398 and calls it | ✅ | |
| App store links | ✅ | |
| Every marham.pk link works, no redirects | ✅ links.spec.js | No broken links. Redirecting: 3 lab links (/labs/lahore/chughtai-lab → /labs/chughtai-lab) and /medicine → /medicines/delivery. Since 13 Dec, text inside the page's scripts is not counted as a link |
| Speed (phone) | ✅ speed.spec.js | |
| GA4: one page_view | ✅ tracking.spec.js | |
| Login from the home page | ❌ | Needs OTP |
| Ask a Question (forum) | ❌ | Would post publicly |
| Visual comparison with a saved "before" | ❌ | |

## Doctor listings, new site (listing.spec.js, phone and desktop) — passed a real run on 4 Dec 2026
Main page: /doctors/lahore/pediatrician. Read-only: never books.
| What | Status | Notes (4 Dec 2026) |
|---|---|---|
| Cards: name links to the profile, a fee, a way to book; no doctor twice | ✅ | Video-only doctors' profiles are under /online-consultation/ |
| Load More adds the next 12, no repeats, URL ?page=2 | ✅ | |
| Online (type=2) shows only doctors with video | ✅ | |
| In-clinic (type=1) shows only doctors with a clinic | ✅ | |
| Available today (today=1) | ✅ | |
| Fee "Up to Rs. 500" (fee=0:500) | ✅ | One doctor had no fee ≤ 500 on his card: the card fee was wrong (next row) |
| **Card fees match the booking page** | ✅ (fails today) | **Bug:** Dr. Taimoor Shahid, video: card Rs. 700, booking page Rs. 500 |
| Sort by Most experienced | ✅ | |
| Gender: Female doctors (list changes) | ✅ | Cards don't show gender, so only the change is checked |
| Book Appointment → booking page on that clinic, same fee, noindex | ✅ | /<doctor>/callcenter#hospital-ID |
| Book Video Call → booking page on video, same fee | ✅ | |
| Gastro Karachi, Urology Islamabad, Peds Pakistan: cards load, Book opens the booking page | ✅ | |
| Phone: first Book button on the first screen | 🟡 recorded | ~824 px on an 812 px screen (just below) |
| Search box: a doctor's name (from page 3) is suggested and opens the profile | ✅ | Added 13 Dec. Common names list other specialties first; the test picks the right one |
| Search box: no match tells the patient | ✅ (fails today) | **Bug:** nonsense search shows nothing, no "no results" message (phone and desktop), same as the home page |
| Doctors Near Me (needs location permission) | ❌ | |

## The 19 profiles in the 50/50 test (profiles.spec.js, phone) — passed a real run on 4 Dec 2026
Each profile is opened as **new** and as **legacy** (cookie `ab_<doctor>`). Read-only: taps Book, never types or submits.
| What | Status | Notes (4 Dec 2026) |
|---|---|---|
| The version asked for is served (x-ab-variant) | ✅ | All 18 profiles that load |
| Book button on the first screen | ✅ | Both versions: ~780–830 px of 839 (sticky bar) |
| Booking step: days and times offered, phone and name fields there | ✅ | **Bug:** Dr. Kanwal Zehra Zaidi (new): Atia General Hospital says "Available Today 07:00–09:00 PM" but the time box says "No open times… in the next few weeks"; Book stays disabled. Legacy offers slots |
| Booking fee is one of the profile's fees | ✅ | |
| Which clinic "Book Appointment" picks | 🟡 recorded | New and legacy often pick a different clinic and fee (e.g. Dr. Aisha Ahmad: new Rs 3,000, legacy Rs 2,000) |
| Assoc. Prof. Dr. Mohammad Atiq ur Rehman | ⏭ skipped | Redirects to an old /online-consultation/ page in both versions, so it is not really in the 50/50 test |

## 50/50 listing split (split.spec.js, HTTP) — added 13 Dec 2026 (T1)
16 pages. Each is fetched as the legacy group and as the new group (cookie `ab_list-<city>-<specialty>`), 6 times as a fresh visitor, and as Googlebot. Change a page's mode in the file from `split` to `new` when it goes 100% new.
| What | Status | Notes (13 Dec 2026) |
|---|---|---|
| Legacy group gets the old (PHP) page, new group gets the new site | ✅ (fails today on 3) | **Bug:** Islamabad pulmonologist, neuro physician and neurosurgeon serve a new-site page to the legacy group too |
| Fresh visitors still get both versions | ✅ | Becomes "only new" once a page is set to `new` |
| Which version Googlebot gets | ✅ recorded | Always new today (the T1 issue while the split runs) |
| A doctor profile under the listing keeps the visitor's group | ✅ | |

## Other sections (sections.spec.js, HTTP) — added 13 Dec 2026
Each test starts from the section's main page and follows a real link on it. Every page: 200, one H1, self canonical, indexable, a title.
| What | Status | Notes (13 Dec 2026) |
|---|---|---|
| Hospitals: city page + a hospital; hospital lists its doctors; no short links | ✅ (fails today) | **Bug:** Evercare Lahore map link is a goo.gl short link (T27, 939 hospitals) |
| Health Hub: home has one H1 with text; a post names a reviewer and has a date | ✅ (fails today) | **Bug:** Health Hub home's only H1 is the logo image (no text). Posts: reviewer and date ✅ |
| Forum: answered threads indexable, empty threads noindex (D5d) | ✅ | Newest 4 threads + 2 long-running answered threads |
| Labs: list + a lab; a way to book; HTML under 600 KB | ✅ (fails today) | **Bug:** Marham Lab page is 949 KB (Chughtai Lab 2.6 MB) |
| Medicines: no Product/Drug/Offer markup; reviewer named | ✅ | |

## Lab tests (labs.spec.js, phone and desktop) — added 13 Dec 2026, 8 tests
Never places an order: every POST/PUT/PATCH/DELETE to marham.pk is stopped in the browser
(`blockOrders()` in guard.js, and each test checks nothing was sent), "Confirm collection" is never
pressed and no phone number is typed.

| What | Status | Notes |
|---|---|---|
| /labs links to tests and labs; "View all tests" opens /labs/tests | ✅ | |
| List shows name, price and Add on each test | ✅ | Tests done only at partner labs (e.g. 17-OH Progesterone) have no Add button: recorded |
| Search by the everyday name ("blood cp" finds CBC); the count matches the results | ✅ | |
| Search with no match says so | ✅ | "We could not find …" plus a call option. On a phone it sits below the filters (position recorded) |
| Category, "No fasting", "Price: low to high" | ✅ | |
| Add → "1 test added" → Book home collection → slip has the same test and price | ✅ | |
| Test page (CBC): heading price = Marham Lab price on the slip | ✅ | |
| Home collection: Continue needs address + day + time; Confirm stays off without a phone; page is noindex | ✅ | City fixed to Lahore |

## Medicines (medicines.spec.js, phone and desktop) — added 13 Dec 2026, 4 tests
Never places an order: same request block; the order form is only submitted empty.

| What | Status | Notes |
|---|---|---|
| Search: suggestions while typing, Search lists results, a result opens the medicine page | ✅ | |
| Search with no match shows "No medicines found" | ✅ | |
| Medicine page: heading, prescription note, link to the order form | ✅ | Position of the first order link recorded |
| Order form: empty Submit shows an error for each required field and sends nothing | ✅ | |
| Delivery city list has only cities Marham delivers to | ✅ (fails today) | **Bug:** list includes Istanbul, Izmir, Kayseri, Konya and Riyadh |

## Booking (in-clinic)
| What | Status | Where | Notes |
|---|---|---|---|
| Book button visible on the first screen (phone) | ✅ | booking.spec.js, speed.spec.js | Sticky bar counts |
| Fee on the booking step matches the profile | ✅ | booking.spec.js | |
| "Pay at clinic" shown | ✅ | booking.spec.js (booking step), booking-full.spec.js (thank-you page) | Booking step: missing (BK-004); thank-you page: shown |
| Old site: full booking to thank-you page | ✅ | booking-full.spec.js | Real booking on the Unaiza Nisar test profile |
| Old site: "Book Appointment" opens on a clinic option | ✅ | booking-full.spec.js | Opened on video on 30 Nov |
| Old site: OTP asked | ✅ (recorded) | booking-full.spec.js | Not asked today (code skips it) |
| New site: clinic → day → time → details → OTP screen | ✅ | booking-full.spec.js | Ehsan Bhatti test profile, new version forced by cookie. Clinics are a radio list since Dec; the new site also starts on video |
| New site: OTP verify → booked | 🟡 manual | booking-full.spec.js with MANUAL_OTP=1 | Passed 4 Dec (booking 1007021379). Needs a person; automatic once developers give a test OTP on staging |
| 2-open-appointments rule | ✅ (skips) | booking-full.spec.js | QA TEST can't have more than 2 "In Process" appointments with one doctor: the test is skipped with a `booking_limit` note; change the old ones' status in the admin panel. Not yet seen in a run |
| Wrong OTP shows an error | ❌ | | Needs a test OTP |
| Booking appears in My appointments | ❌ | | |
| Cancel / reschedule | ❌ | | Out of scope for now (no cancel on the website) |
| Booking from a listing page | ✅ (up to the booking page) | listing.spec.js | The listing's Book opens /callcenter#…; booking there is the same form as the profile |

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

## Test machine blocked by Cloudflare
On the 12 Dec daily run, 32 checks were "not run" because Cloudflare showed its security page to GitHub's machine. Since 13 Dec a security page that appears mid-check is also reported as "not run", not as a bug. Fix (needs a developer): a Cloudflare rule that lets requests with the header `X-QA-Token: <secret>` through, and the same secret saved in GitHub as `QA_CF_TOKEN` (Settings → Secrets → Actions). The tests already send it when the secret exists.

## Not covered yet
- Login; the last step of a lab or medicine order (would place a real order; the tests stop before it); hospital booking.
- Patient and doctor apps (would need Appium or Maestro).
- API-level tests (slots, OTP, booking) — faster and more stable than browser tests.
