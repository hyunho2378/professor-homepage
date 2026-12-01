import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { q } from './db.js';
import { UserError } from './util.js';

// 전시회 접수 서버(무료 서버, 메모리 512MB)가 업로드 몰림으로 꺼졌던 일을 막는 장치
// 1. 받은 파일은 메모리 대신 임시 디스크에 둠
// 2. 드라이브로 보내는 작업은 동시에 2개까지만, 나머지는 순서대로 기다림
// 3. 서버 메모리가 높으면 내려갈 때까지 기다림
// 4. 오래 기다리면 503과 "순서대로 기다리는 중" 안내를 보내 화면이 자동으로 다시 보냄
const TMP = path.join(os.tmpdir(), 'ph-uploads');
fs.mkdirSync(TMP, { recursive: true });
export const MAX_FILE = 30 * 1024 * 1024;
export const upload = multer({ dest: TMP, limits: { fileSize: MAX_FILE, files: 10 } });

const MAX_ACTIVE = Number(process.env.UPLOAD_SLOTS || 2);
// 지금 쓰고 있는 메모리(자바스크립트 힙과 파일 버퍼)가 250MB를 넘으면 기다림. 프로세스 전체 크기는 정리 뒤에도 잘 줄지 않아 기준으로 쓰지 않음
const MEM_LIMIT = Number(process.env.UPLOAD_MEM_MB || 250) * 1024 * 1024;
const liveMem = () => { const m = process.memoryUsage(); return m.heapUsed + m.external; };
const WAIT_MS = 45000;
let active = 0;
const waiting = [];

function canRun() { return active < MAX_ACTIVE && (active === 0 || liveMem() < MEM_LIMIT); }
function pump() { while (waiting.length && canRun()) { active++; waiting.shift().go(); } }
setInterval(pump, 500).unref();

export async function withSlot(fn) {
  if (!canRun() || waiting.length) {
    await new Promise((resolve, reject) => {
      const item = { go: () => { clearTimeout(item.t); resolve(); } };
      item.t = setTimeout(() => { const i = waiting.indexOf(item); if (i >= 0) waiting.splice(i, 1); reject(new UserError('올리는 사람이 많아 순서대로 기다리는 중입니다. 화면을 닫지 말고 그대로 두면 자동으로 이어서 올립니다.', 503, { busy: true })); }, WAIT_MS);
      waiting.push(item);
      pump();
    });
  } else active++;
  try { return await fn(); } finally { active--; pump(); }
}

export function queueState() { return { active, waiting: waiting.length, liveMB: Math.round(liveMem() / 1048576), rssMB: Math.round(process.memoryUsage().rss / 1048576) }; }

// 임시 파일을 읽어서 넘기고 바로 지움
export async function takeBuffer(f) {
  if (f.buffer) return f.buffer;
  try { return await fs.promises.readFile(f.path); } finally { fs.promises.unlink(f.path).catch(() => {}); }
}
export function dropTemp(files = []) { for (const f of [].concat(files)) if (f?.path) fs.promises.unlink(f.path).catch(() => {}); }

export async function logAttempt({ userId = null, offeringId = null, name = '', size = 0, status, reason = '' }) {
  try { await q('INSERT INTO upload_attempts (user_id, offering_id, name, size, status, reason) VALUES ($1,$2,$3,$4,$5,$6)', [userId, offeringId, String(name).slice(0, 200), size, status, String(reason).slice(0, 300)]); } catch {}
}
