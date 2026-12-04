const { authed } = require('./login');
const REPO = 'getyoursite01-lang/factflip-dashboard';
const FILE = 'decisions.json';
async function gh(path, opts) {
  return fetch('https://api.github.com' + path, Object.assign({}, opts, {
    headers: Object.assign({
      'Authorization': 'Bearer ' + process.env.GITHUB_TOKEN,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'factflip-dashboard'
    }, (opts && opts.headers) || {})
  }));
}
async function readDoc() {
  const cur = await gh('/repos/' + REPO + '/contents/' + FILE);
  if (cur.status === 404) return { sha: null, doc: { decisions: {}, requests: [] } };
  if (!cur.ok) return null;
  const j = await cur.json();
  let doc = { decisions: {}, requests: [] };
  try { doc = JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')); } catch (e) {}
  if (!doc.decisions) doc.decisions = {};
  if (!Array.isArray(doc.requests)) doc.requests = [];
  return { sha: j.sha, doc };
}
module.exports = async (req, res) => {
  if (!authed(req)) return res.status(401).json({ error: 'auth' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!process.env.GITHUB_TOKEN) return res.status(500).json({ error: 'Ключ GitHub ещё не подключён. Скажи Muse подключить ключ.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const isRequest = body.action === 'request_video' || body.action === 'request_movie';
  const isDecision = body.id && (body.action === 'approve' || body.action === 'skip');
  if (!isRequest && !isDecision) return res.status(400).json({ error: 'bad request' });
  const now = new Date().toISOString();
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = await readDoc();
    if (!state) return res.status(502).json({ error: 'GitHub временно недоступен. Попробуй ещё раз через минуту.' });
    const doc = state.doc;
    if (isRequest) {
      const isMovie = body.action === 'request_movie';
      doc.requests.push({ type: isMovie ? 'new_movie' : 'new_video', channel: isMovie ? 'movie' : 'ai_videos', at: now });
    } else {
      doc.decisions[body.id] = { action: body.action, at: now };
    }
    const put = await gh('/repos/' + REPO + '/contents/' + FILE, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'Dashboard decision: ' + (body.action || '') + ' ' + (body.id || ''),
        content: Buffer.from(JSON.stringify(doc, null, 2)).toString('base64'),
        sha: state.sha || undefined
      })
    });
    if (put.ok) return res.status(200).json({ ok: true });
    lastStatus = put.status;
    if (![404, 409, 422].includes(put.status)) break;
    await new Promise(r => setTimeout(r, 600));
  }
  const hint = lastStatus === 404
    ? 'GitHub не принял запись (404). Попробуй ещё раз; если повторится, скажи Muse.'
    : 'GitHub не принял запись (' + lastStatus + ')';
  return res.status(502).json({ error: hint });
};
