# marham-website-qa — rules for any agent working here

This repo holds the read-only Playwright checks for www.marham.pk run by GitHub Actions for the
Marham Website QA agent (owner: Unaiza Nisar, SQA Lead).

## Skills are mandatory (owner's standing rule)
Before changing or reviewing anything in this repo, load and follow these skills:
- QA (github.com/petrkindlmann/qa-skills @ 5087a3461d49da76b1e794d9b0bfbd23f38dc75b):
  qa-do, playwright-automation, analytics-tracking-testing, mobile-testing, visual-testing,
  accessibility-testing, cross-browser-testing, test-reliability, selector-drift-recovery,
  ci-cd-integration, ai-qa-review, synthetic-monitoring, ai-bug-triage, bug-reproduction,
  qa-report-humanizer.
- Marketing (github.com/coreyhaines31/marketingskills @ 73573e94a06a39965978b3fa1f9c1eace8cebc7c):
  seo-audit, ai-seo, schema, cro, analytics, conversion-tracking.
If a skill isn't installed, install both libraries at those commits (see the project doc
`claude/qa-agent/skills-policy.md` for the commands). If a required skill can't be loaded,
stop and say so; don't work around it.

## Hard rules
- Only tests/booking-full.spec.js submits bookings (owner's decision, 30 Nov 2026), and only on the
  3 test profiles in tests/urls.js, with patient name "QA TEST" and the phone from the QA_PHONE secret.
  Never a real doctor. Code never types an OTP (the owner types it on a manual run), a password or
  card details, and never pays. booking-full is never retried (a retry would book twice).
- The report is public: the phone number must never appear in code, annotations, traces, videos or
  screenshots (mark.js blurs it; booking-full keeps no trace or video).
- HTTP checks go through politeGet() and browser checks call skipIfBlocked() (tests/guard.js), so a
  Cloudflare 429 or security page is reported as "not run", never as a site bug.
- GA4/pixel beacons are always intercepted (route.fulfill 204) so test visits never reach live analytics.
- Never change the live site, GTM or GA4 from here.
- Selectors for the booking pages live in tests/pages/ (page objects); fix them there, not in the tests.
- Keep docs/COVERAGE.md in step with the tests.
