import { q, one, all } from './db.js';
import { normTitle } from './semester.js';

// 스마트리드에서 교수 권한으로 들어온 사람 가운데 사이트 관리자가 될 수 있는 사람 목록
const getList = async (key) => { const r = await one('SELECT value FROM settings WHERE key = $1', [key]); try { return JSON.parse(r?.value || '[]'); } catch { return []; } };
const setList = (key, list) => q('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, JSON.stringify([...new Set(list)])]);

export const admins = () => getList('lti_admins');
export const pending = () => getList('lti_pending');

// 교수님 본인(스마트리드 이름이 교수 소개 이름과 같음)은 처음 들어올 때 바로 등록. 그 밖의 사람은 교수님 승인 뒤
export async function canBeAdmin(userId, name) {
  const list = await admins();
  if (list.includes(userId)) return true;
  const p = await one('SELECT name_ko FROM profile WHERE id = 1');
  if (p?.name_ko && name && normTitle(p.name_ko) === normTitle(name)) { await setList('lti_admins', [...list, userId]); return true; }
  return false;
}
export async function addPending(userId) { const p = await pending(); if (!p.includes(userId)) await setList('lti_pending', [...p, userId]); }
export async function approve(userId) { await setList('lti_admins', [...await admins(), userId]); await setList('lti_pending', (await pending()).filter((x) => x !== userId)); await q('UPDATE sessions SET is_admin = TRUE WHERE user_id = $1', [userId]); }
export async function revoke(userId) { await setList('lti_admins', (await admins()).filter((x) => x !== userId)); await setList('lti_pending', (await pending()).filter((x) => x !== userId)); await q('UPDATE sessions SET is_admin = FALSE WHERE user_id = $1', [userId]); }
export async function people(ids) { return ids.length ? all('SELECT id, name, student_no, last_seen FROM users WHERE id = ANY($1::int[]) ORDER BY last_seen DESC', [ids]) : []; }
