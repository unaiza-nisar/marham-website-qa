// Records what the page's own background requests to marham.pk answered, so "the site has no data"
// can be told apart from "Cloudflare refused the test machine" (429 or security page), which is a
// test problem and never a site bug.
//   const calls = watchRequests(page);  ...actions...  const { blocked, seen } = await calls.summary(/slot/i);
const CHALLENGE = /performing security verification|just a moment|attention required|verify you are human/i;

function watchRequests(page) {
  const calls = [];
  const wanted = (req) => /^(xhr|fetch)$/.test(req.resourceType()) && /(^|\.)marham\.pk$/.test(new URL(req.url()).hostname);
  page.on('response', (res) => { if (wanted(res.request())) calls.push({ url: res.url(), res, at: Date.now() }); });
  page.on('requestfailed', (req) => { if (wanted(req)) calls.push({ url: req.url(), error: (req.failure() || {}).errorText, at: Date.now() }); });
  return {
    async summary(pattern = /./) {
      let blocked = false;
      const seen = [];
      for (const c of calls) {
        const path = new URL(c.url).pathname;
        if (!pattern.test(path)) continue;
        if (!c.res) { seen.push(`${path}: failed (${c.error})`); continue; }
        const status = c.res.status();
        const body = status >= 400 ? await c.res.text().catch(() => '') : '';
        if (status === 429 || c.res.headers()['cf-mitigated'] || CHALLENGE.test(body)) blocked = true;
        seen.push(`${path}: ${status}`);
      }
      return { blocked, seen };
    },
  };
}

module.exports = { watchRequests };
