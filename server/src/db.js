import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let impl = null;

export async function initDb() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pg = (await import('pg')).default;
    const pool = new pg.Pool({ connectionString: url, ssl: url.includes('localhost') ? false : { rejectUnauthorized: false }, max: 5, idleTimeoutMillis: 30000 });
    pool.on('error', (e) => console.error('[db] pool error', e.message));
    impl = {
      kind: 'postgres',
      query: (text, params = []) => withRetry(() => pool.query(text, params)),
      exec: (text) => withRetry(() => pool.query(text)),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.LOCAL_DB_DIR || path.join(here, '..', 'data', 'pglite');
    fs.mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    await db.waitReady;
    impl = { kind: 'local', query: (t, p = []) => db.query(t, p), exec: (t) => db.exec(t) };
  }
  const schema = fs.readFileSync(path.join(here, 'schema.sql'), 'utf8');
  await impl.exec(schema);
  return impl.kind;
}

// 네온은 쉬다가 깨어날 때 첫 연결이 끊길 수 있어 두 번까지 다시 시도
async function withRetry(fn) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      const transient = /ECONNRESET|terminat|timeout|ETIMEDOUT|Connection|57P01/i.test(String(e.message) + String(e.code));
      if (!transient) throw e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw last;
}

export const q = (text, params) => impl.query(text, params);
export async function one(text, params) { const r = await q(text, params); return r.rows[0] || null; }
export async function all(text, params) { const r = await q(text, params); return r.rows; }
export const dbKind = () => impl?.kind;
