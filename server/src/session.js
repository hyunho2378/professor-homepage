import crypto from 'node:crypto';
import { q, one } from './db.js';

const COOKIE = 'ph_sid';
const DAYS = 14;

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function signId(id) {
  const secret = process.env.SESSION_SECRET || 'local-dev-secret-change-me';
  return id + '.' + crypto.createHmac('sha256', secret).update(id).digest('base64url');
}
function unsignId(v = '') {
  const i = v.lastIndexOf('.');
  if (i < 0) return null;
  const id = v.slice(0, i);
  const good = signId(id);
  const a = Buffer.from(good); const b = Buffer.from(v);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : null;
}

export async function createSession(res, { userId = null, isAdmin = false }) {
  const id = crypto.randomBytes(24).toString('base64url');
  const expires = new Date(Date.now() + DAYS * 86400000);
  await q('INSERT INTO sessions (id, user_id, is_admin, expires_at) VALUES ($1,$2,$3,$4)', [id, userId, isAdmin, expires.toISOString()]);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(signId(id))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure}`);
}

export async function destroySession(req, res) {
  const id = unsignId(parseCookies(req.headers.cookie)[COOKIE]);
  if (id) await q('DELETE FROM sessions WHERE id = $1', [id]);
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export async function loadSession(req, _res, next) {
  try {
    req.session = null;
    const id = unsignId(parseCookies(req.headers.cookie)[COOKIE]);
    if (id) {
      const s = await one('SELECT id, user_id, is_admin FROM sessions WHERE id = $1 AND expires_at > now()', [id]);
      if (s) req.session = { id: s.id, userId: s.user_id, isAdmin: !!s.is_admin };
    }
    next();
  } catch (e) { next(e); }
}

export function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) return next();
  res.status(401).json({ error: '교수님 로그인이 필요합니다.' });
}

export async function memberRole(req, offeringId) {
  if (req.session?.isAdmin) return 'instructor';
  if (!req.session?.userId) return null;
  const e = await one('SELECT role FROM enrollments WHERE user_id = $1 AND offering_id = $2', [req.session.userId, offeringId]);
  return e?.role || null;
}
