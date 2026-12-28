// The pages the agent watches. Paths only; baseURL comes from playwright.config.js.
const KEY_PAGES = [
  '/',
  '/doctors/pediatrician',
  '/doctors/gastroenterologist',
  '/doctors/urologist',
  '/doctors/lahore/pediatrician',
  '/doctors/karachi/gastroenterologist',
  '/doctors/lahore/urologist',
  '/doctors/dermatologist',
  '/doctors/lahore/dermatologist',
  '/doctors/gynecologist',
  '/labs',
  '/medicines',
  '/surgeries',
];

// 19 busy doctor profiles. They were in the 50/50 test until 28 Dec 2026, when it was stopped for
// listings and profiles: every visitor now gets one site, whatever the old ab_… cookie says.
const AB_PROFILES = [
  '/doctors/lahore/dermatologist/dr-umer-mushtaq',
  '/doctors/lahore/dermatologist/dr-aisha-ahmad',
  '/doctors/karachi/dermatologist/dr-anita-kazi',
  '/doctors/hyderabad/dermatologist/dr-rauf-haroon-memon',
  '/doctors/lahore/dermatologist/prof-dr-nadia-ali-azfar',
  '/doctors/lahore/gynecologist/prof-dr-shamila-ijaz-munir',
  '/doctors/lahore/gynecologist/prof-dr-shamayela-hanif',
  '/doctors/karachi/gynecologist/dr-kanwal-zehra-zaidi',
  '/doctors/lahore/immunologist/prof-dr-nadeem-afzal',
  '/doctors/lahore/internal-medicine/assoc-prof-dr-mohammad-atiq-ur-rehman',
  '/doctors/lahore/general-surgeon/prof-dr-syed-imran-hussain-andrabi',
  '/doctors/karachi/neuro-physician/asst-prof-dr-shazia-jatoi',
  '/doctors/lahore/dentist/dr-imran-zia',
  '/doctors/karachi/nephrologist/dr-anita-haroon',
  '/doctors/lahore/dermatologist/dr-muhammad-amjad',
  '/doctors/islamabad/internal-medicine/dr-muhammad-salman',
  '/doctors/lahore/psychiatrist/asst-prof-dr-naseem-chaudhry',
  '/doctors/lahore/dentist/dr-asdaq-asim',
  '/doctors/lahore/gynecologist/assoc-prof-dr-misbah-malik',
];

// Dermatology, Gynecology, Psychiatry, Orthopedic Surgery and Psychology are still on the old site
// (28 Dec 2026); the other specialties are on the new one. When one of them moves, take it out here.
const OLD_SITE_SPECIALTIES = ['dermatologist', 'gynecologist', 'psychiatrist', 'orthopedic-surgeon', 'psychologist'];
// Profiles on the new site although their specialty is not (seen on 28 Dec 2026).
const NEW_SITE_EXCEPTIONS = ['/doctors/lahore/dermatologist/dr-aisha-ahmad'];
const siteOf = (path) => (path.split('/').some((p) => OLD_SITE_SPECIALTIES.includes(p)) && !NEW_SITE_EXCEPTIONS.includes(path) ? 'legacy' : 'new');

// Only these profiles may be used for booking-flow tests. Never a real doctor.
// Where they live (checked on the live site, 28 Dec 2026):
//  - Ehsan Bhatti: Dermatology, old site only since the 50/50 test stopped on 28 Dec. His address is now
//    dr-ehsan-…; the earlier prof-dr-ehsan-… profile redirects to it, but its /callcenter page goes to
//    the Dermatology listing.
//  - Unaiza Nisar: moved to Pediatrics on 15 Dec (the old psychiatrist address redirects here with 301).
//    Pediatrics is fully on the new site, so this profile and its booking page are new-site only.
//  - Momina: Psychiatry, old site only.
const TEST_PROFILES = [
  '/doctors/lahore/dermatologist/dr-ehsan-bhatti-testing-account',
  '/doctors/lahore/pediatrician/dr-unaiza-nisar-testing-account',
  '/doctors/lahore/psychiatrist/dr-momina-testing',
];

// Pages that are fully on the new (Next.js) site; a revert to legacy is a bug.
const EXPECT_NEW_STACK = [
  '/doctors/pediatrician',
  '/doctors/gastroenterologist',
  '/doctors/urologist',
  '/doctors/lahore/pediatrician',
  '/labs',
  '/medicines',
  '/surgeries',
];

module.exports = { KEY_PAGES, AB_PROFILES, TEST_PROFILES, EXPECT_NEW_STACK, siteOf };
