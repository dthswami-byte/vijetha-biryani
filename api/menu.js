const crypto = require('crypto');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

module.exports = async (req, res) => {
  const {ADMIN_ID, ADMIN_PASSWORD, GITHUB_REPO, GITHUB_TOKEN} = process.env;
  const fail = (code, error) => res.status(code).json({error});
  if (req.method !== 'POST') return fail(405, 'Use the admin page.');
  if (!ADMIN_ID || !ADMIN_PASSWORD || !GITHUB_REPO || !GITHUB_TOKEN) return fail(500, 'Setup is not finished: add the four values in Vercel and redeploy.');
  const {id = '', password = '', action, items, sha} = req.body || {};
  if (!(same(id, ADMIN_ID) & same(password, ADMIN_PASSWORD))) {
    await new Promise(r => setTimeout(r, 1500));
    return fail(401, 'Wrong ID or password.');
  }
  const gh = (path, opt = {}, accept = 'application/vnd.github+json') => fetch(`https://api.github.com/repos/${GITHUB_REPO}/${path}`, {...opt, cache: 'no-store', headers: {Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: accept}});
  const bad = r => fail(502, r.status === 409 ? 'The menu changed elsewhere. Reload this page and try again.' : `GitHub error ${r.status}. Check the token and repository name in Vercel.`);
  if (action === 'save') {
    if (!Array.isArray(items)) return fail(400, 'No menu to save.');
    const content = Buffer.from(JSON.stringify({items})).toString('base64');
    const r = await gh('contents/menu.json', {method: 'PUT', body: JSON.stringify({message: 'Update menu', content, sha})});
    return r.ok ? res.status(200).json({sha: (await r.json()).content.sha}) : bad(r);
  }
  const info = await gh('contents/menu.json');
  if (!info.ok) return bad(info);
  const current = (await info.json()).sha;
  const file = await gh(`git/blobs/${current}`, {}, 'application/vnd.github.raw+json');
  if (!file.ok) return bad(file);
  res.status(200).json({items: (await file.json()).items, sha: current});
};
