import { queueState } from './uploadQueue.js';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, q, one } from './db.js';
import { loadSession } from './session.js';
import publicRoutes from './routes/public.js';
import adminRoutes, { exportAll } from './routes/admin.js';
import { backupToDrive, driveEnabled } from './storage.js';
import { logError } from './util.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); next(); });

let backupRunning = false;
let lastBackupCheck = 0;
async function maybeBackup() {
  // 네온 무료 컴퓨트(월 100시간)를 아끼려고 DB 확인은 6시간에 한 번만 함
  if (!driveEnabled() || backupRunning || Date.now() - lastBackupCheck < 6 * 3600000) return;
  lastBackupCheck = Date.now();
  const last = await one("SELECT value FROM settings WHERE key = 'last_backup'");
  if (last && Date.now() - Date.parse(last.value) < 7 * 86400000) return;
  backupRunning = true;
  try {
    await backupToDrive(await exportAll());
    await q("INSERT INTO settings (key, value) VALUES ('last_backup', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [new Date().toISOString()]);
  } catch (e) { await logError('자동 백업', e.message); } finally { backupRunning = false; }
}

// 업타임로봇이 5분마다 부르는 주소. 서버만 깨워 두고 DB는 건드리지 않아 네온은 쉬게 둠
app.get(['/api/health', '/health'], (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString(), upload: queueState() });
  maybeBackup().catch(() => {});
});
// 사람이 직접 DB까지 확인할 때 쓰는 주소
app.get('/api/health/db', async (_req, res) => {
  try { await q('SELECT 1'); res.json({ ok: true }); } catch (e) { res.status(503).json({ ok: false, error: e.message }); }
});

app.use('/api', loadSession);
app.use('/api/admin', adminRoutes);
app.use('/api', publicRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: '없는 주소입니다.' }));

const dist = path.join(here, '..', '..', 'client', 'dist');
if (process.env.SERVE_CLIENT !== '0' && fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, p) => { if (p.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.get('*', (_req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'index.html')); });
}

app.use(async (err, req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  const busy = !!err.extra?.busy;
  const msg = err.code === 'LIMIT_FILE_SIZE' ? '파일 하나는 30MB까지 올릴 수 있습니다.' : err.code === 'LIMIT_FILE_COUNT' ? '한 번에 10개까지 올릴 수 있습니다.' : (status < 500 || busy) ? err.message : '잠시 문제가 생겼습니다. 다시 해 보시고 계속되면 관리자에게 알려 주세요.';
  if (status >= 500 && !busy) { console.error(err); await logError(`${req.method} ${req.path}`, err.stack || err.message); }
  res.status(status).json({ error: msg, busy });
});

const port = Number(process.env.PORT) || 4000;
const kind = await initDb();
// 첫 실행 때만 기본 소개 정보를 넣음(이미 적힌 내용은 덮어쓰지 않음)
await q(`UPDATE profile SET name_ko = $1, name_en = $2, title = $3, affiliation = $4, email = $5 WHERE id = 1 AND name_ko = ''`, [
  process.env.SEED_NAME_KO || '', process.env.SEED_NAME_EN || '', process.env.SEED_TITLE || '', process.env.SEED_AFFILIATION || '', process.env.SEED_EMAIL || '']);
app.listen(port, () => console.log(`[server] http://localhost:${port} (db: ${kind}, drive: ${driveEnabled() ? 'on' : 'local'})`));
