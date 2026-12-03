const crypto = require('crypto');
function token() {
  return crypto.createHash('sha256').update('factflip:' + (process.env.DASH_PASSWORD || '')).digest('hex');
}
function authed(req) {
  const c = req.headers.cookie || '';
  return c.split(';').some(p => p.trim() === 'ffauth=' + token());
}
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  if (!process.env.DASH_PASSWORD) return res.status(500).json({ error: 'password not set' });
  if ((body && body.password) === process.env.DASH_PASSWORD) {
    res.setHeader('Set-Cookie', 'ffauth=' + token() + '; HttpOnly; Path=/; Max-Age=2592000; SameSite=Lax');
    return res.status(200).json({ ok: true });
  }
  return res.status(401).json({ error: 'wrong password' });
};
module.exports.authed = authed;
