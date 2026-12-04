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
module.exports = async (req, res) => {
  if (!authed(req)) return res.status(401).json({ error: 'auth' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!process.env.GITHUB_TOKEN) return res.status(500).json({ error: 'Ключ GitHub ещё не подключён. Скажи Muse подключить ключ.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const cur = await gh('/repos/' + REPO + '/contents/' + FILE);
  let sha = null, doc = { decisions: {}, requests: [] };
  if (cur.ok) {
    const j = await cur.json();
    sha = j.sha;
    try { doc = JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')); } catch (e) {}
  }
  const now = new Date().toISOString();
  if (body.action === 'request_video' || body.action === 'request_movie') {
    doc.requests = Array.isArray(doc.requests) ? doc.requests : [];
    const isMovie = body.action === 'request_movie';
    doc.requests.push({ type: isMovie ? 'new_movie' : 'new_video', channel: isMovie ? 'movie' : 'ai_videos', at: now });
  } else if (body.id && (body.action === 'approve' || body.action === 'skip')) {
    doc.decisions = doc.decisions || {};
    doc.decisions[body.id] = { action: body.action, at: now };
  } else {
    return res.status(400).json({ error: 'bad request' });
  }
  const put = await gh('/repos/' + REPO + '/contents/' + FILE, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'Dashboard decision: ' + (body.action || '') + ' ' + (body.id || ''),
      content: Buffer.from(JSON.stringify(doc, null, 2)).toString('base64'),
      sha: sha || undefined
    })
  });
  if (!put.ok) {
    const hint = put.status === 404
      ? 'GitHub не видит репозиторий панели: у ключа панели нет доступа к нему. Скажи Muse починить доступ ключа.'
      : 'GitHub не принял запись (' + put.status + ')';
    return res.status(502).json({ error: hint });
  }
  return res.status(200).json({ ok: true });
};
