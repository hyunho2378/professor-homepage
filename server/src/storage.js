import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { q, one } from './db.js';
import { mimeOf } from './util.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const localDir = process.env.LOCAL_UPLOAD_DIR || path.join(here, '..', 'data', 'uploads');

export const driveEnabled = () => !!process.env.APPS_SCRIPT_URL;

async function callScript(payload, timeoutMs = 90000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // 앱스스크립트는 결과를 302로 다른 주소에 넘겨준다. 자동 따라가기는 본문 길이 머리글이 남아 멈출 수 있어 직접 따라간다
    let r = await fetch(process.env.APPS_SCRIPT_URL, {
      method: 'POST', redirect: 'manual', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, secret: process.env.APPS_SCRIPT_SECRET || '' }),
    });
    for (let hop = 0; hop < 3 && r.status >= 300 && r.status < 400; hop++) {
      const loc = r.headers.get('location');
      if (!loc) break;
      await r.arrayBuffer().catch(() => {});
      r = await fetch(loc, { method: 'GET', redirect: 'manual', signal: ctrl.signal });
    }
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { throw new Error('드라이브 연결 응답을 읽지 못했습니다. 앱스스크립트 배포 상태를 확인해 주세요.'); }
    if (!data.ok) throw new Error(data.error || '드라이브 저장에 실패했습니다.');
    return data;
  } finally { clearTimeout(t); }
}

// folderPath 예: ['2026-2 문화원형과 고전 콘텐츠', '강의 자료']
export async function saveFile({ buffer, name, mime, folderPath = [], uploadedBy = null }) {
  const id = crypto.randomUUID();
  const safeName = String(name || 'file').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180);
  mime = mimeOf(safeName, mime);
  if (driveEnabled()) {
    let last;
    for (let i = 0; i < 2; i++) {
      try {
        const d = await callScript({ action: 'upload', folderPath, name: safeName, mimeType: mime, data: buffer.toString('base64') }, 90000 + Math.ceil(buffer.length / 1048576) * 6000);
        await q('INSERT INTO files (id, storage, drive_id, name, mime, size, view_url, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [id, 'drive', d.id, safeName, mime, buffer.length, d.url || null, uploadedBy]);
        return id;
      } catch (e) { last = e; }
    }
    throw last;
  }
  fs.mkdirSync(localDir, { recursive: true });
  const p = path.join(localDir, id);
  fs.writeFileSync(p, buffer);
  await q('INSERT INTO files (id, storage, local_path, name, mime, size, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [id, 'local', id, safeName, mime, buffer.length, uploadedBy]);
  return id;
}

// 큰 파일을 조각으로 올림. 드라이브가 연결되면 드라이브 이어올리기 주소로, 아니면 서버 폴더(시험용)에 이어 씀
export const MAX_BIG = 1024 * 1024 * 1024;
export async function startBigUpload({ name, mime, size, folderPath }) {
  const safeName = String(name || 'file').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180);
  mime = mimeOf(safeName, mime);
  if (driveEnabled()) {
    const d = await callScript({ action: 'resumable', folderPath, name: safeName, mimeType: mime, size }, 30000);
    return { kind: 'drive', sessionUrl: d.sessionUrl, name: safeName, mime, size };
  }
  fs.mkdirSync(localDir, { recursive: true });
  const id = crypto.randomUUID();
  fs.writeFileSync(path.join(localDir, id), Buffer.alloc(0));
  return { kind: 'local', localId: id, name: safeName, mime, size };
}
// 조각 하나를 보냄. 마지막 조각이면 { done: true, fileId } 를 돌려줌
export async function appendBigUpload(sess, offset, buf, uploadedBy = null) {
  const end = offset + buf.length - 1;
  if (sess.kind === 'drive') {
    const r = await fetch(sess.sessionUrl, { method: 'PUT', headers: { 'Content-Range': `bytes ${offset}-${end}/${sess.size}` }, body: buf });
    if (r.status === 308) { await r.arrayBuffer().catch(() => {}); return { done: false }; }
    if (r.status === 200 || r.status === 201) {
      const j = await r.json().catch(() => null);
      if (!j?.id) throw new Error('드라이브 저장 결과를 읽지 못했습니다.');
      const d = await callScript({ action: 'share', id: j.id }, 30000);
      const id = crypto.randomUUID();
      await q('INSERT INTO files (id, storage, drive_id, name, mime, size, view_url, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, 'drive', j.id, sess.name, sess.mime, sess.size, d.url || null, uploadedBy]);
      return { done: true, fileId: id };
    }
    throw new Error('드라이브에 올리지 못했습니다. 다시 해 주세요.');
  }
  fs.appendFileSync(path.join(localDir, sess.localId), buf);
  if (end + 1 < sess.size) return { done: false };
  await q('INSERT INTO files (id, storage, local_path, name, mime, size, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7)', [sess.localId, 'local', sess.localId, sess.name, sess.mime, sess.size, uploadedBy]);
  return { done: true, fileId: sess.localId };
}

export async function sendFile(res, file, { download = false, width = 0 } = {}) {
  if (file.storage === 'drive') {
    if (width && /^(image|video)\//.test(file.mime)) return res.redirect(302, `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.drive_id)}&sz=w${width}`);
    if (download) return res.redirect(302, `https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.drive_id)}`);
    return res.redirect(302, file.view_url || `https://drive.google.com/file/d/${encodeURIComponent(file.drive_id)}/view`);
  }
  const p = path.join(localDir, path.basename(file.local_path));
  if (!fs.existsSync(p)) return res.status(404).json({ error: '파일을 찾지 못했습니다.' });
  // 학생이 올린 html, svg 같은 파일이 사이트 안에서 실행되지 않게 안전한 종류만 화면에서 열고 나머지는 내려받게 함
  const safeInline = /^(application\/pdf|image\/(png|jpeg|gif|webp)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|wav)|text\/plain)$/.test(file.mime || '');
  res.setHeader('Content-Type', safeInline ? file.mime : (file.mime === 'text/html' || /svg|xml|javascript/.test(file.mime || '') ? 'application/octet-stream' : file.mime));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!safeInline) res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('Content-Disposition', `${download || !safeInline ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  fs.createReadStream(p).pipe(res);
}

export async function backupToDrive(json) {
  if (!driveEnabled()) return false;
  const stamp = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  await callScript({ action: 'upload', folderPath: ['사이트 백업'], name: `백업 ${stamp}.json`, mimeType: 'application/json', data: Buffer.from(json).toString('base64'), keepPrivate: true });
  return true;
}

// 드라이브 폴더 주소(없으면 만듦). 시험용 서버 폴더 모드에서는 null
export async function driveFolderUrl(folderPath) {
  if (!driveEnabled()) return null;
  const d = await callScript({ action: 'folder', folderPath }, 30000);
  return d.folderUrl || null;
}

export async function driveStatus() {
  if (!driveEnabled()) return { connected: false, mode: '서버 폴더(시험용)' };
  try { const d = await callScript({ action: 'ping' }, 20000); return { connected: true, mode: '구글 드라이브', folderUrl: d.folderUrl, owner: d.owner }; }
  catch (e) { return { connected: false, mode: '구글 드라이브', error: e.message }; }
}

export async function fileById(id) { return one('SELECT * FROM files WHERE id = $1', [id]); }
