const { authed } = require('./login');
const RAW = 'https://raw.githubusercontent.com/getyoursite01-lang/factflip-dashboard/main/';
async function getJson(name) {
  const r = await fetch(RAW + name + '?t=' + Date.now());
  if (!r.ok) return null;
  return r.json();
}
module.exports = async (req, res) => {
  if (!authed(req)) return res.status(401).json({ error: 'auth' });
  const data = await getJson('data.json');
  if (!data) return res.status(502).json({ error: 'no data' });
  const dec = (await getJson('decisions.json')) || { decisions: {}, requests: [] };
  for (const v of data.videos) {
    v.url = RAW + v.file;
    const d = dec.decisions && dec.decisions[v.id];
    if (d && v.status === 'ready') v.status = d.action === 'approve' ? 'approved' : 'skipped';
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json(data);
};
