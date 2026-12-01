import crypto from 'node:crypto';
import { q, one } from './db.js';

// RFC 3986 인코딩 (OAuth 1.0)
export const enc = (s) => encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

export function normalizeUrl(u) {
  const url = new URL(u);
  const port = url.port && !((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) ? ':' + url.port : '';
  return `${url.protocol}//${url.hostname.toLowerCase()}${port}${url.pathname}`;
}

export function signatureBase(method, url, params) {
  const u = new URL(url);
  const pairs = [];
  for (const [k, v] of Object.entries(params)) {
    if (k === 'oauth_signature') continue;
    for (const val of Array.isArray(v) ? v : [v]) pairs.push([enc(k), enc(val)]);
  }
  for (const [k, v] of u.searchParams) pairs.push([enc(k), enc(v)]);
  pairs.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1));
  const paramStr = pairs.map(([k, v]) => `${k}=${v}`).join('&');
  return [method.toUpperCase(), enc(normalizeUrl(url)), enc(paramStr)].join('&');
}

export function sign(method, url, params, secret) {
  const base = signatureBase(method, url, params);
  return crypto.createHmac('sha1', `${enc(secret)}&`).update(base).digest('base64');
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// 성공하면 null, 실패하면 이유 문자열
export async function verifyLaunch(body, candidateUrls, { key, secret, now = Date.now() }) {
  if (!key || !secret) return '사이트에 소비자 키가 설정되지 않았습니다.';
  if (body.oauth_consumer_key !== key) return '소비자 키가 사이트 설정과 다릅니다.';
  if (body.oauth_signature_method !== 'HMAC-SHA1') return '지원하지 않는 서명 방식입니다.';
  const ts = Number(body.oauth_timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > 600) return '접속 시간이 너무 오래되었습니다. 스마트리드에서 다시 눌러 주세요.';
  const ok = candidateUrls.filter(Boolean).some((u) => safeEqual(sign('POST', u, body, secret), body.oauth_signature || ''));
  if (!ok) return '공유 암호나 기동 URL이 사이트 설정과 다릅니다.';
  const nonce = String(body.oauth_nonce || '');
  if (!nonce) return '일회용 값이 없습니다.';
  const seen = await one('SELECT nonce FROM lti_nonces WHERE nonce = $1', [nonce]);
  if (seen) return '이미 사용된 접속입니다. 스마트리드에서 다시 눌러 주세요.';
  await q('INSERT INTO lti_nonces (nonce) VALUES ($1) ON CONFLICT DO NOTHING', [nonce]);
  await q("DELETE FROM lti_nonces WHERE seen_at < now() - interval '1 day'");
  return null;
}

export function isInstructor(roles = '') {
  return String(roles).split(',').some((r) => /(^|[#/:])(Instructor|Administrator)$/i.test(r.trim()) || /^(Instructor|Administrator)$/i.test(r.trim()));
}
