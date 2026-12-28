# What is automated (coverage map)

Updated 28 Dec 2026. ✅ automated daily · 🟡 partly or manual · ❌ not automated yet.
When you add or change a test, update this list so anyone can answer "is X covered?" in one look.

## By page: what runs on each one
| Page | Loads + SEO tags + size | Screens | Speed (phone) | GA4 | Patient actions | Broken links |
|---|---|---|---|---|---|---|
| Home `/` | ✅ smoke, onpage | ✅ | ✅ | ✅ page_view | ✅ home.spec.js (below) | ✅ links.spec.js |
| Specialty listings (Peds, Gastro, Uro, Derm, Gyne; city + nationwide) | ✅ | ✅ | ✅ (5) | ✅ (Peds) | ✅ listing.spec.js (new site), old-listing.spec.js (Gyne, Derm), badges.spec.js (booking badges) | ✅ Lahore Peds (links.spec.js), footer (basics.spec.js) |
| 19 doctor profiles under 50/50 | ✅ smoke | ❌ | ❌ | ✅ (1 profile) | ✅ profiles.spec.js, both versions (below) | ✅ 1 profile (links.spec.js) |
| 3 test profiles | ✅ | ✅ (1) | ❌ | ✅ OTP events (booking-full) | ✅ booking, booking-full | ❌ |
| /labs, /medicines, /surgeries | ✅ | ✅ | ✅ (/medicines) | ✅ (/labs) | ✅ labs.spec.js, medicines.spec.js, surgeries.spec.js (below) | ✅ links.spec.js |
| 4-specialty 50/50 listing split (pulmo, neuro physician, ENT, neurosurgeon × LHR, KHI, ISB, RWP) | ✅ split.spec.js | ❌ | ❌ | ❌ | ✅ each group gets its own site, Googlebot version | ❌ |
| Hospitals (city + a hospital), Health Hub (home + a post), Forum (home + threads), a lab, a medicine | ✅ sections.spec.js | ❌ | ❌ | ❌ | ✅ section rules (below) | ✅ a hospital (links.spec.js) |
| Footer, info and legal pages (/termsofuse-privacy, /about, /contact, /doctors, /doctors/cities, /doctors/all), 404 pages | ✅ basics.spec.js | ❌ | ❌ | ❌ | ✅ (below) | ✅ footer |
| /online-consultation, /diseases, /symptoms, /all-services, /register/doctor | ✅ (title, H1, canonical) | ❌ | ❌ | ❌ | ✅ consultation.spec.js, directories.spec.js, join-doctor.spec.js (below) | ❌ |
| Accessibility: home, Lahore Peds listing, a test profile, /labs, /medicines | | | | | ✅ a11y.spec.js (below) | |
| Login | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

Broken links (links.spec.js, HTTP) run on: home, /doctors/lahore/pediatrician, the first 50/50 profile in
`AB_PROFILES`, /labs, /medicines, /surgeries and the first hospital linked from /hospitals/lahore. A link
seen on an earlier page (header, footer) is checked once and reused. Up to 150 links on home, 100 elsewhere.
On 16 Dec (two runs, same result): /labs, /medicines, /surgeries clean. **Broken:** "Read Answer by Dr. Umer
Mushtaq" on his old-site profile goes to /forum/dermatologist/acne-15 (404). **Redirects** (soft): home and the
profile link /labs/<city>/<lab> (308 to /labs/<lab>) and /medicine (301 to /medicines/delivery); the Peds listing
links a video-only doctor's /online-consultation/… page that 308s to /doctors/…; forum answer links on the profile
308 to /forum/dermatologist; the hospital page links /<hospital>/general-physician, which 308s back to itself.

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
| Gastro Karachi, Urology Islamabad, Peds Pakistan: cards load, Book opens the booking page | ✅ | Since 16 Dec an old-site booking page is accepted too (Islamabad urologists still book on the old site) |
| Cards below the screen are read from the HTML | ✅ | Since mid-Dec the site uses content-visibility:auto, so off-screen cards have no innerText; the tests read textContent (fixed 16 Dec: 6 tests had been failing on blank cards) |
| Phone: first Book button on the first screen | 🟡 recorded | ~824 px on an 812 px screen (just below) |
| Search box: a doctor's name (from page 3) is suggested and opens the profile | ✅ | Added 13 Dec. Common names list other specialties first; the test picks the right one. **Fails since 16 Dec (to confirm):** the suggestion opens the doctor's /online-consultation/… page, not the /doctors/… profile the card links to |
| Search box: no match tells the patient | ✅ (fails today) | **Bug:** nonsense search shows nothing, no "no results" message (phone and desktop), same as the home page |
| Doctors Near Me (needs location permission) | ✅ | near-me.spec.js, below |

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

## Old-site listings: Gynecology and Dermatology (old-listing.spec.js, phone and desktop) — added 13 Dec 2026
Read-only. Every POST is stopped in the browser; page-view and doctor-impression counters are stopped
too (quietly), so test runs don't add to doctors' impression numbers. If a listing moves to the new
site, its tests are skipped with a note (listing.spec.js covers it).

| What | Status | Notes |
|---|---|---|
| Lahore Gyne: cards show name, fee, Book Appointment or Video Call; no doctor twice | ✅ | Video-only doctors from other cities (no Book button) are recorded |
| "Fee Upto 500" chip: every doctor has a fee of Rs. 500 or less | ✅ | |
| Fee range "Below Rs. 1,000" and gender filter change the list | ✅ | Recorded: how many shown doctors charge exactly Rs. 1,000 (label says "Below") |
| Load More opens ?page=2 with more doctors, none twice; canonical points to the main listing | ✅ | |
| Book Appointment opens the booking page; Video Call opens the video request page | ✅ | Nothing is booked or sent |
| Every Book Appointment link opens the booking page directly (Lahore Gyne, Lahore Derm) | ✅ (fails today) | **Bug (Lahore Derm):** 5 of 12 Book links go through a redirect (/online-consultation/… → /doctors/…/callcenter); 2 of them land on the doctor's online profile, not a booking page. Lahore Gyne: all direct |
| Lahore Derm, Karachi Gyne, Karachi Derm, nationwide Gyne work end to end | ✅ | |

## Site basics (basics.spec.js, HTTP) — added 13 Dec 2026
| What | Status | Notes |
|---|---|---|
| Footer: every marham.pk link (16 across 3 page types) opens directly | ✅ | |
| Info and legal pages: 200, title, one H1, indexable, canonical; titles not shared | ✅ (fails today) | **Bug:** /doctors, /doctors/cities and /doctors/all share one title |
| A missing page (6 sections) answers 404, says "not found", noindex | ✅ | |
| A missing doctor under a specialty answers 404 or redirects to the listing | ✅ (fails today) | **Bug:** server error (500, empty page) for a missing doctor under Lahore and Karachi Pediatrician and Lahore Urologist; Lahore Gastro, Karachi Uro, Gyne and Derm redirect to the listing correctly |

## Accessibility (a11y.spec.js, phone and desktop) — added 13 Dec, changed 16 Dec 2026
axe-core 4.14.1 (@axe-core/playwright), WCAG 2.2 AA rules; finds about a third of accessibility
problems (a person still checks keyboard and screen-reader use). Since 16 Dec **any serious or
critical problem fails the test** (before, only new ones did). Each run lists problems by rule
(`serious_by_rule`, `minor_by_rule`), marks rules seen on 13 Dec as "known since 13 Dec", and
attaches the full axe output.

| Page | Phone, 16 Dec | Desktop, 16 Dec |
|---|---|---|
| Home | ❌ fails: colour contrast (bottom bar labels, 2), a control inside a control (#user-profile-name), symptom rows not reachable by keyboard (2), "Forum" tap target 21 px high | ❌ fails: same, without the contrast problem |
| Lahore Peds listing | ❌ fails: "interests" chip rows on doctor cards not reachable by keyboard (7), city links 16 px high (2) | ✅ |
| Test profile (Unaiza Nisar, new site) | ✅ | ✅ |
| /labs | ✅ | ✅ |
| /medicines | ✅ | ✅ |

## Online consultation (consultation.spec.js, phone and desktop) — added 28 Dec 2026, 8 tests
Read-only: every request that could book or send something is stopped, and each test checks that nothing was sent.
The same is true for the three files below.

| What | Status | Notes (28 Dec) |
|---|---|---|
| Every top specialty shows how many doctors it has and links to a listing | ✅ | The page says 225 doctors for Dermatologist; the listing it opens is headed 1,367, because it is not limited to video doctors (recorded) |
| Specialty search: a suggestion opens doctors with video calls; the Search button; no match | ✅ | |
| A–Z list: a letter shows its specialties | ✅ | |
| Two old addresses go to the doctor listing in one step | ✅ | |
| Video booking form of the Ehsan test profile: fee, days and times, fields | ✅ | Filled in and sent only by booking-full.spec.js |

## Diseases, symptoms and services (directories.spec.js, phone and desktop) — added 28 Dec 2026, 17 tests
| What | Status | Notes (28 Dec) |
|---|---|---|
| /diseases (80) and /diseases/all (485): the count matches the list, a category shows only its own, search, no match | ✅ | |
| /all-services (992): search shows only matches and opens the doctors; no match | ✅ | |
| /diseases/vertigo and /all-services/braces: doctors have a way to book; Load More adds others, none twice | ✅ (fails on some runs on braces) | **Bug, comes and goes:** braces Load More showed Dr. Umair Altaf (Khanewal) a second time in two runs on 28 Dec, and not in the last one. On vertigo the background request answers 404, then the next page opens and works (recorded) |
| Same two pages: every Book button leads to a booking form | ✅ (fails today on braces) | **Bug:** both Book buttons of Dr. Mishal Farrukh, the first doctor for braces, open the profile, which offers only a call |
| Same two pages: "Online" shows only video doctors; Book Video Call opens the form on video | ✅ | |
| /symptoms: common symptom, category, search, no match | ✅ | The site saves each search, so the tests answer that request themselves. The server's choice of specialty for a searched symptom is **not** tested |
| /symptoms: a visible heading about symptoms, and a correct title | ✅ (fails today) | **Bug (F13):** the only H1 is "Recent Searches" and the title says "Symtoms" |

## Doctors Near Me (near-me.spec.js, phone and desktop) — added 28 Dec 2026, 4 tests
| What | Status | Notes (28 Dec) |
|---|---|---|
| Location allowed: nearby doctors, all with a clinic in Lahore (new site: Lahore Peds; old site: Lahore Derm) | ✅ | The browser is given a fixed point in Lahore. New site: turning it off brings the full list back |
| No location permission: the page says what to do and keeps the list | ✅ | |

## Doctor sign-up (join-doctor.spec.js, phone and desktop) — added 28 Dec 2026, 4 tests
| What | Status | Notes (28 Dec) |
|---|---|---|
| Required fields, empty form, wrong phone, email and experience, documents | ✅ | The form is never sent |
| A complete sign-up reaches Marham | ❌ | Would create a real application |

## Booking badges on listing cards (badges.spec.js, phone and desktop) — added 16 Dec 2026
"Instant booking" (website code 9 Dec) and "Request · confirms in 0-60 min" (14 Dec). Read-only.
Rule seen on 16 Dec: on Gastroenterology listings (Lahore, Karachi, nationwide) every location row
(each clinic and video) shows exactly one of the two; most say "Instant booking". Pediatrics and
Urology do not have them yet (they show the older "Fast Confirm"); recorded, not judged.

| What | Status | Notes (16 Dec) |
|---|---|---|
| Gastro listings: every location shows one new badge, exact text, never two at once | ✅ | Lahore: 38 Instant booking, 1 confirms in 0-60 min; Karachi and nationwide: 35 and 2 |
| Badged cards have a visible Book button; their Book links answer 200 | ✅ | 12 links checked |
| Tapping Book on a badged card opens the booking page with the same badges | ✅ | Nothing is sent (all POSTs stopped) |
| Peds and Uro listings: badges recorded; any badge text must be a known one | ✅ | Lahore Peds: 24 Fast Confirm, 3 none; Lahore Uro: 37 Fast Confirm, 1 none |

## Surgeries (surgeries.spec.js, phone and desktop) — added 16 Dec 2026
Read-only; the question form is checked, never filled in or sent.

| What | Status | Notes (16 Dec) |
|---|---|---|
| /surgeries loads, one H1 about surgeries, links to surgery pages | ✅ | 9 surgery links |
| A surgery page (first in the list) loads with one visible H1 | ✅ | /surgeries/hijama |
| A visible way to book or ask: "Book a Free Call" form (contact number, name, city) or a video consultation link | ✅ | Both shown |
| No sideways scroll on a phone at 360, 375 and 412 px (UX-001) | ✅ | Not seen on 16 Dec on either page |

## Booking (in-clinic)
| What | Status | Where | Notes |
|---|---|---|---|
| Book button visible on the first screen (phone) | ✅ | booking.spec.js, speed.spec.js | Sticky bar counts |
| Fee on the booking step matches the profile | ✅ | booking.spec.js | |
| "Pay at clinic" shown | ✅ | booking.spec.js (booking step), booking-full.spec.js (thank-you page) | Booking step: missing (BK-004); thank-you page: shown |
| Old site: full booking to thank-you page | ✅ | booking-full.spec.js | Real booking on the Momina test profile since 16 Dec (Unaiza Nisar's moved to Pediatrics, new site only, on 15 Dec). The test now fails clearly if the profile is no longer on the old site |
| Old site: "Book Appointment" opens on a clinic option | ✅ | booking-full.spec.js | Opened on video on 30 Nov |
| Old site: OTP asked | ✅ (recorded) | booking-full.spec.js | Not asked today (code skips it) |
| New site: clinic → day → time → details → OTP screen | ✅ | booking-full.spec.js | Ehsan Bhatti test profile, new version forced by cookie. Clinics are a radio list since Dec; the new site also starts on video |
| New site: OTP verify → booked | 🟡 manual | booking-full.spec.js with MANUAL_OTP=1 | Passed 4 Dec. Needs a person; automatic once developers give a test OTP on staging |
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
| New-site video booking | ✅ (daily: up to the Book button) · 🟡 manual (after the OTP) | booking-full.spec.js | Ehsan Bhatti test profile, new version forced by cookie |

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
| Accessibility (axe) | ✅ | a11y.spec.js |

## Tracking
| What | Status | Where |
|---|---|---|
| GA4 page_view with site_version | ✅ | tracking.spec.js |
| GA4 events during booking | ✅ (recorded) | booking-full.spec.js (`ga4_events`) |
| GA4 opened_booking_otp_screen and booking_otp_sent on the new-site OTP screen | ✅ (booking-full, from 16 Dec) | booking-full.spec.js (`otp_ga4_events`); a missing event is a tracking bug with a red-framed screenshot |
| GA4 appointment_booked fires once per booking | 🟡 | Only on the manual new-site run; the QA agent checks GA4 against the database daily |

## Test machine blocked by Cloudflare
On the 12 Dec daily run, 32 checks were "not run" because Cloudflare showed its security page to GitHub's machine. Since 13 Dec a security page that appears mid-check is also reported as "not run", not as a bug. Fix (needs a developer): a Cloudflare rule that lets requests with the header `X-QA-Token: <secret>` through, and the same secret saved in GitHub as `QA_CF_TOKEN` (Settings → Secrets → Actions). The tests already send it when the secret exists.

## Not covered yet
- Hospital filters and booking from a hospital page.
- Other disease and service pages (only vertigo and braces are checked); sending the doctor sign-up form.
- Badges on the booking page itself beyond the first badged doctor; what "Instant booking" means after booking (confirmation time).
- Login; the last step of a lab or medicine order (would place a real order; the tests stop before it); hospital booking.
- Patient and doctor apps (would need Appium or Maestro).
- API-level tests (slots, OTP, booking) — faster and more stable than browser tests.
