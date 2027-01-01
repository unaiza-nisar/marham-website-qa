// TEMPORARY PROBE (1 Jan 2027), not for merging. Read-only GET requests: finds "Available from <date>" labels
// whose date is already past, and prints how the page was cached.
const { test } = require('./fixtures');
const { politeGet } = require('./guard');
const { isNewStack } = require('./html');
const L = ['dermatologist', 'gynecologist', 'psychiatrist', 'orthopedic-surgeon', 'psychologist'].flatMap((s) => ['lahore', 'karachi', 'islamabad'].map((c) => `/doctors/${c}/${s}`));
const PATHS = [...L, '/doctors/lahore/dermatologist/dr-sehrish-ashraf', '/doctors/lahore/dermatologist/dr-sehrish-ashraf/callcenter', '/doctors/lahore/pediatrician', '/doctors/lahore/neuro-physician',
  '/doctors/lahore/psychiatrist/dr-momina-testing', '/doctors/lahore/dermatologist/prof-dr-ehsan-bhatti-testing-account', '/doctors/lahore/pediatrician/dr-unaiza-nisar-testing-account', '/doctors/lahore/psychiatrist/asst-prof-dr-naseem-chaudhry'];
const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
test('probe past dates', async ({ request }, info) => {
  test.skip(info.project.name !== 'mobile'); test.setTimeout(240000);
  for (const p of PATHS) {
    const r = await politeGet(request, p); const h = r.headers(); const html = await r.text(); const t = text(html);
    const from = {}; for (const m of t.matchAll(/Available from ([A-Z][a-z]{2} \d{1,2})/g)) from[m[1]] = (from[m[1]] || 0) + 1;
    console.log(`PROBE ${p} ${r.status()} ${isNewStack(html) ? 'NEW' : 'OLD'} url=${r.url()} cache=${h['cf-cache-status'] || '-'} age=${h.age || '-'} cc=${h['cache-control'] || '-'} lm=${h['last-modified'] || '-'} from=${JSON.stringify(from)} today=${(t.match(/Available Today/g) || []).length}`);
    if (/dermatologist/.test(p)) for (const m of t.matchAll(/.{110}Available from [A-Z][a-z]{2} \d{1,2}/g)) console.log(`PROBE    ${m[0]}`);
  }
});
