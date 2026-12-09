import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { q, one, all } from '../db.js';
import { wrap, UserError, clean, intId, safeUrl, logError } from '../util.js';
import { createSession, destroySession, memberRole } from '../session.js';
import { verifyLaunch, isInstructor } from '../lti.js';
import { semesterOf, parseCourseTitle, semesterLabel, defaultStart, WEEKS, semesterForNewCourse, normTitle } from '../semester.js';
import { canBeAdmin, addPending } from '../owners.js';
import { saveFile, sendFile, fileById } from '../storage.js';

const r = express.Router();
export { upload } from '../uploadQueue.js';
import { upload, withSlot, takeBuffer, dropTemp, logAttempt } from '../uploadQueue.js';

r.get('/me', wrap(async (req, res) => {
  if (!req.session) return res.json({ isAdmin: false, user: null, roles: {}, tours: [] });
  let user = null; const roles = {};
  if (req.session.userId) {
    user = await one('SELECT id, name, student_no FROM users WHERE id = $1', [req.session.userId]);
    for (const e of await all('SELECT offering_id, role FROM enrollments WHERE user_id = $1', [req.session.userId])) roles[e.offering_id] = e.role;
  }
  const who = req.session.isAdmin ? 'admin' : `u${req.session.userId}`;
  const tours = (await all("SELECT key FROM settings WHERE key LIKE $1", [`tour:%:${who}`])).map((t) => t.key.split(':')[1]);
  res.json({ isAdmin: req.session.isAdmin, user, roles, tours });
}));

// 화면 안내(코치마크)를 끝까지 봤는지 기록. 다음에 들어올 때 자동으로 다시 뜨지 않게 함
r.post('/tours/:key', wrap(async (req, res) => {
  if (!req.session) throw new UserError('로그인이 필요합니다.', 401);
  const key = String(req.params.key).replace(/[^a-z0-9-]/gi, '').slice(0, 40);
  const who = req.session.isAdmin ? 'admin' : `u${req.session.userId}`;
  await q("INSERT INTO settings (key, value) VALUES ($1, 'done') ON CONFLICT (key) DO NOTHING", [`tour:${key}:${who}`]);
  res.json({ ok: true });
}));

r.get('/profile', wrap(async (_req, res) => {
  const p = await one('SELECT name_ko, name_en, title, affiliation, headline, bio, research, career, education, books, activities, teaching, email, links, photo_file_id, updated_at FROM profile WHERE id = 1');
  res.json(p);
}));

async function visibleOfferingIds(req) {
  if (req.session?.isAdmin) return null; // 전부
  const ids = [];
  if (req.session?.userId) for (const e of await all('SELECT offering_id FROM enrollments WHERE user_id = $1', [req.session.userId])) ids.push(e.offering_id);
  return ids;
}

r.get('/courses', wrap(async (req, res) => {
  const mine = await visibleOfferingIds(req);
  const rows = await all(`SELECT o.id, o.semester, o.school, o.visibility, o.summary, o.section_code, s.id AS subject_id, s.title, s.description,
      (SELECT count(*)::int FROM weeks w WHERE w.offering_id = o.id) AS week_count,
      (SELECT count(*)::int FROM submissions x WHERE x.offering_id = o.id AND x.status = 'published') AS work_count,
      (SELECT count(*)::int FROM materials m WHERE m.offering_id = o.id) AS material_count,
      (SELECT f.id FROM submissions x JOIN submission_files sf ON sf.submission_id = x.id JOIN files f ON f.id = sf.file_id
         WHERE x.offering_id = o.id AND x.status = 'published' AND (f.mime LIKE 'image/%' OR f.mime LIKE 'video/%') ORDER BY (f.mime LIKE 'image/%') DESC, x.created_at DESC, sf.position LIMIT 1) AS cover_file_id
    FROM offerings o JOIN subjects s ON s.id = o.subject_id ORDER BY o.semester DESC, s.title`);
  const visible = rows.filter((o) => mine === null || o.visibility === 'public' || (o.visibility === 'members' && mine.includes(o.id)));
  const bySubject = new Map();
  for (const o of visible) {
    if (!bySubject.has(o.subject_id)) bySubject.set(o.subject_id, { id: o.subject_id, title: o.title, description: o.description, offerings: [] });
    bySubject.get(o.subject_id).offerings.push({ id: o.id, school: o.school, semester: o.semester, semesterLabel: semesterLabel(o.semester), visibility: o.visibility, summary: o.summary, weekCount: o.week_count, workCount: o.work_count, materialCount: o.material_count, coverFileId: o.visibility === 'public' || mine === null ? o.cover_file_id : (mine.includes(o.id) ? o.cover_file_id : null) });
  }
  res.json([...bySubject.values()]);
}));

r.get('/offerings/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const o = await one(`SELECT o.*, s.title, s.description FROM offerings o JOIN subjects s ON s.id = o.subject_id WHERE o.id = $1`, [id]);
  if (!o) throw new UserError('강좌를 찾지 못했습니다.', 404);
  const role = await memberRole(req, id);
  const canSee = o.visibility === 'public' || (o.visibility === 'members' && role) || req.session?.isAdmin;
  if (!canSee) return res.status(403).json({ locked: true, title: o.title, semesterLabel: semesterLabel(o.semester), error: o.visibility === 'hidden' ? '비공개 강좌입니다.' : '수강생 공개 강좌입니다. 스마트리드 강좌에서 접속해 주세요.' });
  const member = !!role;
  const weeks = await all('SELECT id, position, title, body FROM weeks WHERE offering_id = $1 ORDER BY position, id', [id]);
  const mats = await all(`SELECT m.id, m.week_id, m.kind, m.title, m.url, m.file_id, m.visibility, m.position, f.name AS file_name, f.mime, f.size
    FROM materials m LEFT JOIN files f ON f.id = m.file_id WHERE m.offering_id = $1 ORDER BY m.position, m.id`, [id]);
  const materials = mats.filter((m) => m.visibility === 'public' || member);
  const assignments = (await all('SELECT id, title, description, due_at, accept_late FROM assignments WHERE offering_id = $1 ORDER BY position, id', [id]))
    .map((a) => ({ ...a, closed: !!(a.due_at && !a.accept_late && new Date(a.due_at) < new Date()) }));
  const works = await all(`SELECT x.id, x.title, x.team_name, x.members, x.description, x.link_url, x.status, x.created_at, x.user_id, x.assignment_id,
      COALESCE((SELECT json_agg(json_build_object('id', f.id, 'name', f.name, 'mime', f.mime, 'drive_id', CASE WHEN f.storage = 'drive' THEN f.drive_id END) ORDER BY sf.position) FROM submission_files sf JOIN files f ON f.id = sf.file_id WHERE sf.submission_id = x.id), '[]') AS files
    FROM submissions x WHERE x.offering_id = $1 ORDER BY (x.position = 0), x.position, x.created_at DESC`, [id]);
  const uid = req.session?.userId;
  const published = works.filter((w) => w.status === 'published').map(({ user_id, ...w }) => w);
  const mine = uid ? works.filter((w) => w.user_id === uid).map(({ user_id, ...w }) => w) : [];
  res.json({
    id: o.id, subjectId: o.subject_id, title: o.title, description: o.description, summary: o.summary, semester: o.semester,
    semesterLabel: semesterLabel(o.semester), school: o.school, visibility: o.visibility, sectionCode: o.section_code, role: role || null, startsOn: o.starts_on ? new Date(o.starts_on).toISOString().slice(0, 10) : defaultStart(o.semester),
    weeks, materials, works: published, myWorks: mine, linked: !!o.lti_context_id, assignments,
  });
}));

// 파일 하나씩 먼저 올림(구글 설문지처럼 고르는 즉시 올라가고 진행률이 보임). 제출 단추는 글과 파일 번호만 보냄
// 작품 모음(교수님 포트폴리오): 공개한 작품 가운데 학생이 공개에 동의했거나 교수님이 직접 등록한 작품만, 전체 공개 강좌에서만 보임
const WORK_SQL = `SELECT x.id, x.title, x.team_name, x.members, x.description, x.link_url, x.featured, x.cover_file_id, x.created_at, x.offering_id,
    o.semester, o.school, s.title AS course_title,
    COALESCE((SELECT json_agg(json_build_object('id', f.id, 'name', f.name, 'mime', f.mime, 'drive_id', CASE WHEN f.storage = 'drive' THEN f.drive_id END) ORDER BY sf.position) FROM submission_files sf JOIN files f ON f.id = sf.file_id WHERE sf.submission_id = x.id), '[]') AS files
  FROM submissions x JOIN offerings o ON o.id = x.offering_id JOIN subjects s ON s.id = o.subject_id
  WHERE x.status = 'published' AND o.visibility = 'public' AND (x.portfolio_ok OR x.user_id IS NULL)`;
const shapeWork = (w) => ({ ...w, semesterLabel: semesterLabel(w.semester) });
r.get('/works', wrap(async (req, res) => {
  const rows = await all(`${WORK_SQL} ORDER BY x.featured DESC, o.semester DESC, (x.position = 0), x.position, x.created_at DESC`);
  res.json(rows.map(shapeWork));
}));
r.get('/works/:id', wrap(async (req, res) => {
  const w = await one(`${WORK_SQL} AND x.id = $1`, [intId(req.params.id)]);
  if (!w) throw new UserError('작품을 찾지 못했습니다.', 404);
  res.json(shapeWork(w));
}));

r.post('/offerings/:id/uploads', upload.single('file'), wrap(async (req, res) => {
  const id = intId(req.params.id);
  const f = req.file;
  try {
    const role = await memberRole(req, id);
    if (!role && !req.session?.isAdmin) throw new UserError('스마트리드 강좌에서 접속한 수강생만 올릴 수 있습니다.', 401);
    if (!f) throw new UserError('파일을 선택해 주세요.');
    const o = await one('SELECT o.semester, s.title FROM offerings o JOIN subjects s ON s.id = o.subject_id WHERE o.id = $1', [id]);
    const u = req.session.userId ? await one('SELECT name, student_no FROM users WHERE id = $1', [req.session.userId]) : null;
    const who = [u?.student_no, u?.name].filter(Boolean).join(' ') || '교수 등록';
    const name = fixName(f.originalname);
    const asg = req.body.assignment_id ? await one('SELECT title FROM assignments WHERE id = $1 AND offering_id = $2', [Number(req.body.assignment_id) || 0, id]) : null;
    const fid = await withSlot(async () => saveFile({ buffer: await takeBuffer(f), name, mime: f.mimetype, folderPath: [`${o.semester} ${o.title}`, '학생 제출', asg?.title || '작품', who], uploadedBy: req.session.userId || null }));
    await logAttempt({ userId: req.session.userId, offeringId: id, name, size: f.size, status: 'ok' });
    res.json({ ok: true, id: fid, name, size: f.size });
  } catch (e) {
    dropTemp(f);
    await logAttempt({ userId: req.session?.userId, offeringId: id, name: f?.originalname || '', size: f?.size || 0, status: 'fail', reason: e.message });
    throw e;
  }
}));

r.post('/offerings/:id/submissions', express.json({ limit: '200kb' }), upload.array('files', 10), wrap(async (req, res) => {
  const id = intId(req.params.id);
  const role = await memberRole(req, id);
  if (!role) { dropTemp(req.files); throw new UserError('스마트리드 강좌에서 접속한 수강생만 제출할 수 있습니다.', 401); }
  const title = clean(req.body.title, 200);
  if (!title) { dropTemp(req.files); throw new UserError('제목을 입력해 주세요.'); }
  const files = req.files || [];
  let fileIds = req.body.file_ids;
  if (typeof fileIds === 'string') { try { fileIds = JSON.parse(fileIds); } catch { fileIds = []; } }
  fileIds = Array.isArray(fileIds) ? fileIds.slice(0, 10).map(String) : [];
  for (const fid of fileIds) {
    const ok = await one('SELECT 1 FROM files f WHERE f.id = $1 AND f.uploaded_by = $2 AND NOT EXISTS (SELECT 1 FROM submission_files sf WHERE sf.file_id = f.id)', [fid, req.session.userId]);
    if (!ok) { dropTemp(files); throw new UserError('올린 파일을 찾지 못했습니다. 파일을 다시 올려 주세요.'); }
  }
  const link = safeUrl(req.body.link_url);
  if (!files.length && !fileIds.length && !link) throw new UserError('첨부파일이나 URL 중 하나는 필요합니다.');
  const asgCount = (await one('SELECT count(*)::int AS n FROM assignments WHERE offering_id = $1', [id])).n;
  let asg = null;
  if (asgCount) {
    asg = await one('SELECT id, title, due_at, accept_late FROM assignments WHERE id = $1 AND offering_id = $2', [Number(req.body.assignment_id) || 0, id]);
    if (!asg) { dropTemp(files); throw new UserError('어느 과제에 내는지 골라 주세요.'); }
    // 마감 뒤 받지 않는 과제라도, 파일을 마감 전에 올리기 시작했다면 받음(전시회 때 정한 규칙)
    if (asg.due_at && !asg.accept_late && new Date(asg.due_at) < new Date()) {
      const early = fileIds.length ? await one('SELECT min(created_at) AS t FROM files WHERE id = ANY($1)', [fileIds]) : null;
      if (!early?.t || new Date(early.t) > new Date(asg.due_at)) { dropTemp(files); throw new UserError('마감된 과제입니다. 교수님께 문의해 주세요.'); }
    }
  }
  const o = await one('SELECT o.semester, s.title FROM offerings o JOIN subjects s ON s.id = o.subject_id WHERE o.id = $1', [id]);
  const u = req.session.userId ? await one('SELECT name, student_no FROM users WHERE id = $1', [req.session.userId]) : null;
  const who = [u?.student_no, u?.name].filter(Boolean).join(' ') || '제출자';
  const ids = [...fileIds];
  for (const f of files) ids.push(await withSlot(async () => saveFile({ buffer: await takeBuffer(f), name: fixName(f.originalname), mime: f.mimetype, folderPath: [`${o.semester} ${o.title}`, '학생 제출', asg?.title || '작품', who], uploadedBy: req.session.userId })));
  const s = await one(`INSERT INTO submissions (offering_id, user_id, title, members, description, link_url, assignment_id, portfolio_ok) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, created_at`,
    [id, req.session.userId, title, clean(req.body.members, 500), clean(req.body.description, 4000), link, asg?.id || null, req.body.portfolio_ok === true || req.body.portfolio_ok === 'true']);
  for (let i = 0; i < ids.length; i++) await q('INSERT INTO submission_files (submission_id, file_id, position) VALUES ($1,$2,$3)', [s.id, ids[i], i]);
  res.json({ ok: true, id: s.id, createdAt: s.created_at });
}));

r.delete('/submissions/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const s = await one('SELECT user_id, status FROM submissions WHERE id = $1', [id]);
  if (!s) throw new UserError('제출물을 찾지 못했습니다.', 404);
  if (!req.session?.isAdmin && (s.user_id !== req.session?.userId)) throw new UserError('본인 제출물만 삭제할 수 있습니다.', 403);
  if (!req.session?.isAdmin && s.status === 'published') throw new UserError('공개된 작품은 교수님께 요청해 주세요.', 403);
  await q('DELETE FROM submission_files WHERE submission_id = $1', [id]);
  await q('DELETE FROM submissions WHERE id = $1', [id]);
  res.json({ ok: true });
}));

r.get('/files/:id', wrap(async (req, res) => {
  const f = await fileById(String(req.params.id));
  if (!f) throw new UserError('파일을 찾지 못했습니다.', 404);
  const allowed = await canReadFile(req, f.id);
  if (!allowed) throw new UserError('이 파일을 볼 권한이 없습니다.', 403);
  const width = Math.min(Number(req.query.w) || 0, 2400);
  await sendFile(res, f, { download: req.query.download === '1', width });
}));

async function canReadFile(req, fileId) {
  if (req.session?.isAdmin) return true;
  const p = await one('SELECT 1 FROM profile WHERE photo_file_id = $1', [fileId]);
  if (p) return true;
  const ms = await all(`SELECT m.visibility, m.offering_id, o.visibility AS ov FROM materials m JOIN offerings o ON o.id = m.offering_id WHERE m.file_id = $1`, [fileId]);
  for (const m of ms) {
    if (m.visibility === 'public' && m.ov === 'public') return true;
    if (await memberRole(req, m.offering_id) && m.ov !== 'hidden') return true;
  }
  const ss = await all(`SELECT x.status, x.offering_id, x.user_id, o.visibility AS ov FROM submission_files sf JOIN submissions x ON x.id = sf.submission_id JOIN offerings o ON o.id = x.offering_id WHERE sf.file_id = $1`, [fileId]);
  for (const s of ss) {
    if (s.user_id && s.user_id === req.session?.userId) return true;
    if (s.status === 'published' && s.ov === 'public') return true; // 작품 모음 포함
    if (s.status === 'published' && await memberRole(req, s.offering_id)) return true;
  }
  return false;
}

// multer가 한글 파일명을 latin1로 읽는 문제 보정
export function fixName(n = '') { try { const d = Buffer.from(n, 'latin1').toString('utf8'); return /\uFFFD/.test(d) ? n : d; } catch { return n; } }

// ---- 로그인
const attempts = new Map();
r.post('/auth/login', express.json(), wrap(async (req, res) => {
  const ip = req.ip || 'x'; const now = Date.now();
  const a = (attempts.get(ip) || []).filter((t) => now - t < 10 * 60000);
  if (a.length >= 8) throw new UserError('비밀번호를 여러 번 틀렸습니다. 10분 뒤에 다시 해 주세요.', 429);
  const pw = String(req.body?.password || '');
  const want = process.env.ADMIN_PASSWORD || '';
  const ok = want && pw.length === want.length && crypto.timingSafeEqual(Buffer.from(pw), Buffer.from(want));
  if (!ok) { a.push(now); attempts.set(ip, a); throw new UserError(want ? '비밀번호가 맞지 않습니다.' : '관리자 비밀번호가 아직 설정되지 않았습니다.', 401); }
  attempts.delete(ip);
  await createSession(res, { isAdmin: true });
  res.json({ ok: true });
}));
r.post('/auth/logout', wrap(async (req, res) => { await destroySession(req, res); res.json({ ok: true }); }));

// ---- 스마트리드(LTI 1.1) 접속
r.post('/lti/launch', express.urlencoded({ extended: false, limit: '200kb' }), wrap(async (req, res) => {
  const b = req.body || {};
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0];
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0];
  const computed = `${proto}://${host}${req.originalUrl.split('?')[0]}`;
  const err = await verifyLaunch(b, [process.env.LTI_LAUNCH_URL, computed], { key: process.env.LTI_CONSUMER_KEY, secret: process.env.LTI_SHARED_SECRET });
  if (err) { await logError('스마트리드 접속', `${err} (강좌: ${clean(b.context_title, 120) || '알 수 없음'})`); return res.status(401).type('html').send(launchError(err)); }
  if (b.lti_message_type !== 'basic-lti-launch-request') return res.status(400).type('html').send(launchError('지원하지 않는 접속 종류입니다.'));
  const key = b.oauth_consumer_key; const ltiUser = String(b.user_id || '');
  if (!ltiUser) return res.status(400).type('html').send(launchError('사용자 정보가 오지 않았습니다.'));
  const name = clean(b.lis_person_name_full || [b.lis_person_name_family, b.lis_person_name_given].filter(Boolean).join(''), 100);
  const user = await one(`INSERT INTO users (lti_key, lti_user_id, student_no, name, email) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (lti_key, lti_user_id) DO UPDATE SET student_no = COALESCE(NULLIF(EXCLUDED.student_no,''), users.student_no), name = COALESCE(NULLIF(EXCLUDED.name,''), users.name), email = COALESCE(NULLIF(EXCLUDED.email,''), users.email), last_seen = now()
     RETURNING id`, [key, ltiUser, clean(b.lis_person_sourcedid, 40), name, clean(b.lis_person_contact_email_primary, 200)]);
  const instructor = isInstructor(b.roles);
  const ctx = String(b.context_id || '');
  let offeringId = null;
  if (ctx) {
    const ctxKey = `${key}:${ctx}`;
    let o = await one('SELECT id FROM offerings WHERE lti_context_id = $1', [ctxKey]);
    if (!o) {
      const parsed = parseCourseTitle(b.context_title || b.context_label || '');
      const semester = parsed.semester || semesterForNewCourse();
      const subjects = await all('SELECT id, title FROM subjects ORDER BY id');
      const subj = subjects.find((x) => normTitle(x.title) === normTitle(parsed.title))
        || await one(`INSERT INTO subjects (title) VALUES ($1) ON CONFLICT (title) DO UPDATE SET title = EXCLUDED.title RETURNING id`, [parsed.title]);
      const free = await one('SELECT id FROM offerings WHERE subject_id = $1 AND semester = $2 AND lti_context_id IS NULL ORDER BY id LIMIT 1', [subj.id, semester]);
      if (free) { await q('UPDATE offerings SET lti_context_id = $1, title_raw = $2, section_code = $3 WHERE id = $4', [ctxKey, clean(b.context_title, 300), parsed.section, free.id]); o = free; }
      else {
        o = await one(`INSERT INTO offerings (subject_id, semester, title_raw, section_code, lti_context_id, visibility, starts_on) VALUES ($1,$2,$3,$4,$5,'members',$6) RETURNING id`, [subj.id, semester, clean(b.context_title, 300), parsed.section, ctxKey, defaultStart(semester)]);
        for (let i = 1; i <= WEEKS; i++) await q('INSERT INTO weeks (offering_id, position) VALUES ($1,$2)', [o.id, i]);
      }
    }
    offeringId = o.id;
    await q('UPDATE offerings SET last_launch_at = now() WHERE id = $1', [offeringId]);
    await q(`INSERT INTO enrollments (user_id, offering_id, role) VALUES ($1,$2,$3) ON CONFLICT (user_id, offering_id) DO UPDATE SET role = EXCLUDED.role`, [user.id, offeringId, instructor ? 'instructor' : 'learner']);
  }
  // 교수 권한으로 들어와도 관리자가 되는 사람은 교수님 본인과 교수님이 승인한 사람뿐(공동 교수나 조교가 사이트 전체를 바꾸지 못하게)
  const admin = instructor && await canBeAdmin(user.id, name);
  if (instructor && !admin) await addPending(user.id);
  await createSession(res, { userId: user.id, isAdmin: admin });
  res.redirect(303, offeringId ? `/courses/${offeringId}${admin ? '?from=smartlead' : instructor ? '?pending=admin' : ''}` : '/');
}));

function launchError(msg) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>연결 안내</title>
  <body style="margin:0;font-family:Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif;background:#F6F7FB;color:#141824;display:grid;place-items:center;min-height:100vh">
  <main style="max-width:520px;padding:40px 28px;background:#fff;border-radius:12px;box-shadow:0 1px 2px rgba(20,24,36,.08),0 8px 24px rgba(20,24,36,.08)">
  <h1 style="font-size:22px;line-height:1.3;letter-spacing:-0.01em;margin:0 0 12px">접속 오류</h1>
  <p style="font-size:16px;line-height:1.7;margin:0">${esc(msg)}</p></main></body></html>`;
}

export default r;
