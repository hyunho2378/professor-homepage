import { q } from './db.js';
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export class UserError extends Error { constructor(msg, status = 400, extra = null) { super(msg); this.status = status; this.extra = extra; } }
export const clean = (s, max = 5000) => String(s ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
export const intId = (v) => { const n = Number.parseInt(v, 10); if (!Number.isFinite(n) || n <= 0) throw new UserError('잘못된 번호입니다.', 404); return n; };
export const VIS_OFFERING = ['public', 'members', 'hidden'];
export const VIS_MATERIAL = ['public', 'members'];
export async function logError(where, message) {
  try { await q('INSERT INTO error_log (where_, message) VALUES ($1,$2)', [String(where).slice(0, 200), String(message).slice(0, 2000)]); await q("DELETE FROM error_log WHERE at < now() - interval '90 days'"); } catch {}
}
export function safeUrl(u) {
  const s = clean(u, 2000);
  if (!s) return '';
  try { const x = new URL(s); if (!['http:', 'https:'].includes(x.protocol)) throw 0; return x.toString(); } catch { throw new UserError('URL은 http 또는 https로 시작해야 합니다.'); }
}

// 브라우저가 파일 종류를 못 보내도 확장자로 정함(열기와 미리보기용)
const MIME = { pdf: 'application/pdf', hwp: 'application/x-hwp', hwpx: 'application/hwp+zip', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', key: 'application/vnd.apple.keynote', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', svg: 'image/svg+xml', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', txt: 'text/plain', csv: 'text/csv' };
export function mimeOf(name = '', given = '') {
  if (given && given !== 'application/octet-stream') return given;
  const ext = String(name).split('.').pop().toLowerCase();
  return MIME[ext] || given || 'application/octet-stream';
}
