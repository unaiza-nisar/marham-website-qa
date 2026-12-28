// Turn Playwright's JSON report into a small, stable file the QA agent reads:
// results/qa-results.json = { run_at, sha, report_url, counts, tests: [...], screens: [...] }
// Each test: { file, project, title, status, error, annotations, bug_screenshots: [{file, note}], has_video, has_trace, duration_ms }
import fs from 'node:fs';
import path from 'node:path';

const raw = JSON.parse(fs.readFileSync('results/results.json', 'utf8'));
const strip = (s) => String(s || '').replace(/\u001b\[[0-9;]*m/g, '');
const tests = [];

function walk(suite, file) {
  for (const s of suite.suites || []) walk(s, s.file || file);
  for (const spec of suite.specs || []) {
    for (const t of spec.tests || []) {
      const last = t.results[t.results.length - 1] || {};
      let status = t.status === 'expected' ? 'pass' : t.status === 'skipped' ? 'not_run' : t.status === 'flaky' ? 'flaky' : 'fail';
      // Annotations of the last attempt only (older versions listed them twice after a retry).
      const annotations = [...((last.annotations && last.annotations.length ? last.annotations : t.annotations) || [])];
      // Cloudflare's security page appeared mid-check (tests/fixtures.js): a test problem, not a bug.
      if (status === 'fail' && annotations.some((a) => a.type === 'blocked_midtest')) {
        status = 'not_run';
        annotations.push({ type: 'skip', description: 'Cloudflare showed its security page during the check: test problem, not a site result' });
      }
      // "Flaky" that was only Cloudflare: every failed try ended on the security page (blocked_midtest) and
      // the last try was fine. Report what the last try showed, and keep a note. A try that failed on the
      // site itself stays "flaky", because it can be a real problem.
      if (status === 'flaky') {
        const failedTries = t.results.filter((r) => r.status === 'failed' || r.status === 'timedOut');
        const wasBlocked = (r) => (r.annotations || []).some((a) => a.type === 'blocked_midtest');
        if (failedTries.length && failedTries.every(wasBlocked) && ['passed', 'skipped'].includes(last.status)) {
          status = last.status === 'passed' ? 'pass' : 'not_run';
          annotations.push({ type: 'blocked_first_try', description: 'Cloudflare showed its security page on an earlier try: test problem, not a site result' });
        }
      }
      const bug_screenshots = annotations.filter((a) => a.type === 'bug_screenshot').map((a) => {
        const [file, ...note] = String(a.description).split(' :: ');
        return { file, note: note.join(' :: ') };
      });
      const att = last.attachments || [];
      tests.push({
        file: spec.file || file, project: t.projectName, title: spec.title, status,
        error: status === 'not_run' ? null : (last.error ? strip(last.error.message).slice(0, 600) : null),
        annotations: annotations.filter((a) => a.type !== 'bug_screenshot'),
        bug_screenshots,
        has_video: att.some((a) => a.name === 'video'),
        has_trace: att.some((a) => a.name === 'trace'),
        duration_ms: last.duration,
      });
    }
  }
}
for (const s of raw.suites || []) walk(s, s.file);

const counts = tests.reduce((a, t) => (a[t.status] = (a[t.status] || 0) + 1, a), {});
const screens = [];
const list = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.posix.join(dir, f);
    if (fs.statSync(p).isDirectory()) list(p);
    else screens.push(path.posix.relative('results', p));
  }
};
list('results/screens');

const out = {
  run_at: new Date().toISOString(),
  sha: process.env.GITHUB_SHA || null,
  run_url: process.env.GITHUB_RUN_URL || null,
  report_url: process.env.REPORT_URL || null,
  base_url: process.env.BASE_URL || 'https://www.marham.pk',
  counts, tests, screens,
};
fs.writeFileSync('results/qa-results.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(counts));

// A short summary on the GitHub run page (Actions → the run → Summary), so anyone can see
// what passed and failed without downloading the report. No phone numbers: tests never put
// the test phone in titles, errors or annotations.
if (process.env.GITHUB_STEP_SUMMARY) {
  const esc = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
  const firstLine = (s) => esc(String(s || '').split('\n').find((l) => l.trim()) || '').slice(0, 160);
  const groups = {};
  for (const t of tests) {
    const g = (t.file || '').split('/').pop().replace('.spec.js', '');
    groups[g] = groups[g] || { pass: 0, flaky: 0, fail: 0, not_run: 0 };
    groups[g][t.status] += 1;
  }
  const lines = [];
  lines.push(`## Marham website QA: ${process.env.SUITE || 'all'} on ${out.base_url}`);
  lines.push('');
  lines.push(`**${counts.pass || 0} passed · ${counts.fail || 0} failed · ${counts.flaky || 0} flaky · ${counts.not_run || 0} not run** (${tests.length} tests)`);
  lines.push('');
  lines.push('| Group | Passed | Failed | Flaky | Not run |');
  lines.push('|---|---|---|---|---|');
  for (const [g, c] of Object.entries(groups)) lines.push(`| ${g} | ${c.pass} | ${c.fail} | ${c.flaky} | ${c.not_run} |`);
  const failed = tests.filter((t) => t.status === 'fail');
  if (failed.length) {
    lines.push('', '### Failed', '', '| Test | Why |', '|---|---|');
    for (const t of failed) lines.push(`| ${esc(t.title)} (${t.project}) | ${firstLine(t.error)} |`);
  }
  const skipped = tests.filter((t) => t.status === 'not_run');
  if (skipped.length) {
    lines.push('', '### Not run', '');
    for (const t of skipped) {
      const why = (t.annotations.find((a) => a.type === 'skip') || {}).description || 'skipped';
      lines.push(`- ${esc(t.title)} (${t.project}): ${esc(why)}`);
    }
  }
  const bookings = tests.flatMap((t) => t.annotations.filter((a) => a.type === 'test_booking').map((a) => a.description));
  if (bookings.length) lines.push('', '### Test bookings made', '', ...bookings.map((b) => `- ${esc(b)}`));
  lines.push('', `Full report: download **qa-report-${process.env.SUITE || 'all'}** under Artifacts below${out.report_url && process.env.SUITE === 'all' ? `, or ${out.report_url}` : ''}.`);
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
