import { withSlot, takeBuffer } from '../uploadQueue.js';
import express from 'express';
import { q, one, all, dbKind } from '../db.js';
import { wrap, UserError, clean, intId, safeUrl, VIS_OFFERING, VIS_MATERIAL } from '../util.js';
import { requireAdmin } from '../session.js';
import { saveFile, driveStatus, backupToDrive, driveFolderUrl, startBigUpload, appendBigUpload, MAX_BIG } from '../storage.js';
import crypto from 'node:crypto';
import { semesterOf, semesterLabel, defaultStart, WEEKS } from '../semester.js';
import { admins, pending, approve, revoke, people } from '../owners.js';
import { upload, fixName } from './public.js';

const r = express.Router();
r.use(requireAdmin);
const json = express.json({ limit: '1mb' });

async function offeringFolder(id) {
  const o = await one('SELECT o.semester, s.title FROM offerings o JOIN subjects s ON s.id = o.subject_id WHERE o.id = $1', [id]);
  if (!o) throw new UserError('강좌를 찾지 못했습니다.', 404);
  return `${o.semester} ${o.title}`;
}

r.get('/overview', wrap(async (req, res) => {
  const base = process.env.PUBLIC_URL || `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const pending = await all(`SELECT x.offering_id, count(*)::int AS n FROM submissions x WHERE x.status = 'submitted' GROUP BY x.offering_id`);
  const offerings = await all(`SELECT o.id, o.semester, o.visibility, o.lti_context_id IS NOT NULL AS linked, s.title,
     (SELECT count(*)::int FROM enrollments e WHERE e.offering_id = o.id AND e.role = 'learner') AS learners
     FROM offerings o JOIN subjects s ON s.id = o.subject_id ORDER BY o.semester DESC, s.title`);
  const lastBackup = await one("SELECT value FROM settings WHERE key = 'last_backup'");
  const prof = await one("SELECT (bio <> '') AS bio, (photo_file_id IS NOT NULL) AS photo FROM profile WHERE id = 1");
  const cnt = await one(`SELECT
      (SELECT count(*)::int FROM offerings WHERE lti_context_id IS NOT NULL) AS linked,
      (SELECT count(*)::int FROM weeks) AS weeks,
      (SELECT count(*)::int FROM materials) AS materials,
      (SELECT count(*)::int FROM submissions) AS submissions,
      (SELECT count(*)::int FROM submissions WHERE status = 'published') AS published,
      (SELECT count(*)::int FROM enrollments WHERE role = 'learner') AS learners`);
  const errors = await all('SELECT at, where_, message FROM error_log ORDER BY at DESC LIMIT 5');
  res.json({
    semester: semesterOf(), semesterLabel: semesterLabel(semesterOf()),
    offerings: offerings.map((o) => ({ ...o, semesterLabel: semesterLabel(o.semester), pending: pending.find((p) => p.offering_id === o.id)?.n || 0 })),
    lti: { launchUrl: process.env.LTI_LAUNCH_URL || `${base}/api/lti/launch`, consumerKey: process.env.LTI_CONSUMER_KEY || '', secretSet: !!process.env.LTI_SHARED_SECRET },
    storage: await driveStatus(), db: dbKind(), lastBackup: lastBackup?.value || null, errors, profile: prof, counts: cnt,
  });
}));

r.put('/profile', json, wrap(async (req, res) => {
  const b = req.body || {};
  const links = Array.isArray(b.links) ? b.links.slice(0, 10).map((l) => ({ label: clean(l.label, 60), url: safeUrl(l.url) })).filter((l) => l.label && l.url) : [];
  await q(`UPDATE profile SET name_ko=$1, name_en=$2, title=$3, affiliation=$4, bio=$5, research=$6, career=$7, email=$8, links=$9,
      headline=$10, education=$11, books=$12, activities=$13, teaching=$14, updated_at=now() WHERE id=1`,
    [clean(b.name_ko, 60), clean(b.name_en, 80), clean(b.title, 120), clean(b.affiliation, 120), clean(b.bio, 6000), clean(b.research, 3000), clean(b.career, 6000), clean(b.email, 200), JSON.stringify(links),
      clean(b.headline, 200), clean(b.education, 3000), clean(b.books, 3000), clean(b.activities, 6000), clean(b.teaching, 3000)]);
  res.json({ ok: true });
}));

r.post('/profile/photo', upload.single('file'), wrap(async (req, res) => {
  if (!req.file || !/^image\//.test(req.file.mimetype)) throw new UserError('사진 파일을 선택해 주세요.');
  const id = await withSlot(async () => saveFile({ buffer: await takeBuffer(req.file), name: fixName(req.file.originalname), mime: req.file.mimetype, folderPath: ['프로필'] }));
  await q('UPDATE profile SET photo_file_id = $1, updated_at = now() WHERE id = 1', [id]);
  res.json({ ok: true, fileId: id });
}));
r.delete('/profile/photo', wrap(async (_req, res) => { await q('UPDATE profile SET photo_file_id = NULL WHERE id = 1'); res.json({ ok: true }); }));

r.post('/offerings', json, wrap(async (req, res) => {
  const title = clean(req.body?.title, 200);
  if (!title) throw new UserError('강좌명을 입력해 주세요.');
  const semester = /^\d{4}-[12]$/.test(req.body?.semester || '') ? req.body.semester : semesterOf();
  const s = await one('INSERT INTO subjects (title) VALUES ($1) ON CONFLICT (title) DO UPDATE SET title = EXCLUDED.title RETURNING id', [title]);
  const school = clean(req.body?.school, 80) || '한림대학교';
  const o = await one(`INSERT INTO offerings (subject_id, semester, visibility, starts_on, school) VALUES ($1,$2,'members',$3,$4) RETURNING id`, [s.id, semester, defaultStart(semester), school]);
  for (let i = 1; i <= WEEKS; i++) await q('INSERT INTO weeks (offering_id, position) VALUES ($1,$2)', [o.id, i]);
  res.json({ ok: true, id: o.id });
}));

r.put('/offerings/:id', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const b = req.body || {};
  const o = await one('SELECT * FROM offerings WHERE id = $1', [id]);
  if (!o) throw new UserError('강좌를 찾지 못했습니다.', 404);
  const vis = VIS_OFFERING.includes(b.visibility) ? b.visibility : o.visibility;
  const sem = /^\d{4}-[12]$/.test(b.semester || '') ? b.semester : o.semester;
  let start = o.starts_on;
  if (b.starts_on !== undefined) {
    if (b.starts_on && !/^\d{4}-\d{2}-\d{2}$/.test(b.starts_on)) throw new UserError('개강일은 2026-09-01 형식으로 입력해 주세요.');
    start = b.starts_on || defaultStart(sem);
  }
  const school = b.school !== undefined ? (clean(b.school, 80) || '한림대학교') : o.school;
  await q('UPDATE offerings SET visibility=$1, semester=$2, summary=$3, starts_on=$4, school=$5 WHERE id=$6', [vis, sem, b.summary !== undefined ? clean(b.summary, 6000) : o.summary, start, school, id]);
  if (b.description !== undefined) await q('UPDATE subjects SET description = $1 WHERE id = $2', [clean(b.description, 6000), o.subject_id]);
  res.json({ ok: true });
}));

r.put('/subjects/:id', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const title = clean(req.body?.title, 200);
  if (!title) throw new UserError('강좌명을 입력해 주세요.');
  const dup = await one('SELECT id FROM subjects WHERE title = $1 AND id <> $2', [title, id]);
  if (dup) {
    // 같은 이름 과목이 이미 있으면 학기 기록을 그쪽으로 합침
    await q('UPDATE offerings SET subject_id = $1 WHERE subject_id = $2', [dup.id, id]);
    return res.json({ ok: true, mergedInto: dup.id });
  }
  await q('UPDATE subjects SET title = $1 WHERE id = $2', [title, id]);
  res.json({ ok: true });
}));

r.post('/offerings/:id/weeks', json, wrap(async (req, res) => {
  const id = intId(req.params.id);
  const max = await one('SELECT COALESCE(max(position), 0)::int AS m FROM weeks WHERE offering_id = $1', [id]);
  const w = await one('INSERT INTO weeks (offering_id, position, title, body) VALUES ($1,$2,$3,$4) RETURNING id', [id, max.m + 1, clean(req.body?.title, 200), clean(req.body?.body, 6000)]);
  res.json({ ok: true, id: w.id });
}));
r.put('/weeks/:id', json, wrap(async (req, res) => {
  const id = intId(req.params.id);
  await q('UPDATE weeks SET title = $1, body = $2 WHERE id = $3', [clean(req.body?.title, 200), clean(req.body?.body, 6000), id]);
  res.json({ ok: true });
}));
r.delete('/weeks/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  await q('UPDATE materials SET week_id = NULL WHERE week_id = $1', [id]);
  await q('DELETE FROM weeks WHERE id = $1', [id]);
  res.json({ ok: true });
}));
r.post('/offerings/:id/weeks/order', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const ids = (req.body?.ids || []).map(Number);
  for (let i = 0; i < ids.length; i++) await q('UPDATE weeks SET position = $1 WHERE id = $2 AND offering_id = $3', [i + 1, ids[i], id]);
  res.json({ ok: true });
}));

// 지난 학기 구성(주차와 링크, 파일 자료, 과제)을 이번 학기로 복사. 과제 마감일은 개강일 차이만큼 옮김
async function copyOffering(id, from) {
  if (id === from) throw new UserError('같은 학기에서는 가져올 수 없습니다.');
  const [to, src0] = [await one('SELECT * FROM offerings WHERE id = $1', [id]), await one('SELECT * FROM offerings WHERE id = $1', [from])];
  if (!to || !src0) throw new UserError('강좌를 찾지 못했습니다.', 404);
  await q(`DELETE FROM weeks w WHERE w.offering_id = $1 AND w.title = '' AND w.body = '' AND NOT EXISTS (SELECT 1 FROM materials m WHERE m.week_id = w.id)`, [id]);
  const existing = await one('SELECT count(*)::int AS n FROM weeks WHERE offering_id = $1', [id]);
  const src = await all('SELECT * FROM weeks WHERE offering_id = $1 ORDER BY position, id', [from]);
  const map = new Map(); let pos = existing.n;
  for (const w of src) { const n = await one('INSERT INTO weeks (offering_id, position, title, body) VALUES ($1,$2,$3,$4) RETURNING id', [id, ++pos, w.title, w.body]); map.set(w.id, n.id); }
  const mats = await all('SELECT * FROM materials WHERE offering_id = $1 ORDER BY position, id', [from]);
  for (const m of mats) await q('INSERT INTO materials (offering_id, week_id, kind, title, url, file_id, visibility, position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [id, m.week_id ? map.get(m.week_id) || null : null, m.kind, m.title, m.url, m.file_id, m.visibility, m.position]);
  const day = (d, sem) => new Date(`${(d ? new Date(d).toISOString().slice(0, 10) : defaultStart(sem))}T00:00:00Z`).getTime();
  const shift = day(to.starts_on, to.semester) - day(src0.starts_on, src0.semester);
  const have = new Set((await all('SELECT title FROM assignments WHERE offering_id = $1', [id])).map((a) => a.title));
  const asg = (await all('SELECT * FROM assignments WHERE offering_id = $1 ORDER BY position, id', [from])).filter((a) => !have.has(a.title));
  let apos = (await one('SELECT COALESCE(max(position), 0)::int AS p FROM assignments WHERE offering_id = $1', [id])).p;
  for (const a of asg) await q('INSERT INTO assignments (offering_id, title, description, due_at, accept_late, position) VALUES ($1,$2,$3,$4,$5,$6)', [id, a.title, a.description, a.due_at && Number.isFinite(shift) ? new Date(new Date(a.due_at).getTime() + shift).toISOString() : null, a.accept_late, ++apos]);
  await q("UPDATE offerings SET summary = CASE WHEN summary = '' THEN $1 ELSE summary END, copied_from = $2 WHERE id = $3", [src0.summary || '', from, id]);
  return { weeks: src.length, materials: mats.length, assignments: asg.length };
}

// 같은 과목의 바로 전 학기 가운데 내용이 있는 강좌
export async function lastOffering(id) {
  const o = await one('SELECT subject_id, semester, copied_from FROM offerings WHERE id = $1', [id]);
  if (!o) return null;
  return one(`SELECT o.id, o.semester, o.school,
      (SELECT count(*)::int FROM weeks w WHERE w.offering_id = o.id AND (w.title <> '' OR w.body <> '')) AS weeks,
      (SELECT count(*)::int FROM materials m WHERE m.offering_id = o.id) AS materials,
      (SELECT count(*)::int FROM assignments a WHERE a.offering_id = o.id) AS assignments
    FROM offerings o WHERE o.subject_id = $1 AND o.id <> $2 AND o.semester <= $3
      AND (EXISTS (SELECT 1 FROM materials m WHERE m.offering_id = o.id) OR EXISTS (SELECT 1 FROM weeks w WHERE w.offering_id = o.id AND (w.title <> '' OR w.body <> '')))
    ORDER BY o.semester DESC, o.id DESC LIMIT 1`, [o.subject_id, id, o.semester]);
}

r.post('/offerings/:id/copy-from/:from', wrap(async (req, res) => {
  res.json({ ok: true, ...await copyOffering(intId(req.params.id), intId(req.params.from)) });
}));

// 원클릭: 바로 전 학기 내용을 그대로 불러옴. 두 번 누르면 겹치지 않게 막음
r.get('/offerings/:id/copy-last', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const o = await one('SELECT copied_from FROM offerings WHERE id = $1', [id]);
  const last = await lastOffering(id);
  res.json({ done: !!o?.copied_from, from: last ? { ...last, semesterLabel: semesterLabel(last.semester) } : null });
}));
r.post('/offerings/:id/copy-last', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const o = await one('SELECT copied_from FROM offerings WHERE id = $1', [id]);
  if (o?.copied_from) throw new UserError('이미 지난 학기 내용을 불러왔습니다.');
  const last = await lastOffering(id);
  if (!last) throw new UserError('불러올 지난 학기 강좌가 없습니다.');
  res.json({ ok: true, from: { id: last.id, semesterLabel: semesterLabel(last.semester) }, ...await copyOffering(id, last.id) });
}));

// 스마트리드 연결에 필요한 값 한곳에서 보기와 복사. 연결 상태와 실패 기록, 관리자 승인
r.get('/lti', wrap(async (req, res) => {
  const base = process.env.PUBLIC_URL || `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const courses = await all(`SELECT o.id, o.semester, s.title, o.lti_context_id IS NOT NULL AS linked, o.last_launch_at,
      (SELECT count(*)::int FROM enrollments e WHERE e.offering_id = o.id AND e.role = 'learner') AS learners
    FROM offerings o JOIN subjects s ON s.id = o.subject_id WHERE o.visibility <> 'hidden' OR o.lti_context_id IS NOT NULL ORDER BY o.semester DESC, s.title`);
  res.json({
    values: { toolName: '서주희 교수 홈페이지', launchUrl: process.env.LTI_LAUNCH_URL || `${base}/api/lti/launch`, consumerKey: process.env.LTI_CONSUMER_KEY || '', secret: process.env.LTI_SHARED_SECRET || '' },
    settings: [
      { label: '기동 컨테이너', value: '새 창' },
      { label: '이름 보내기', value: '항상' },
      { label: '이메일 보내기', value: '안 함' },
      { label: '성적 받기', value: '안 함' },
    ],
    courses: courses.map((c) => ({ ...c, semesterLabel: semesterLabel(c.semester) })),
    failures: await all("SELECT at, message FROM error_log WHERE where_ = '스마트리드 접속' ORDER BY at DESC LIMIT 5"),
    admins: await people(await admins()), pending: await people(await pending()),
  });
}));
r.post('/lti/approve/:uid', wrap(async (req, res) => { await approve(intId(req.params.uid)); res.json({ ok: true }); }));
r.post('/lti/revoke/:uid', wrap(async (req, res) => { await revoke(intId(req.params.uid)); res.json({ ok: true }); }));

r.post('/offerings/:id/materials', upload.array('files', 10), wrap(async (req, res) => {
  const id = intId(req.params.id);
  const weekId = req.body.week_id ? intId(req.body.week_id) : null;
  if (weekId) { const w = await one('SELECT id FROM weeks WHERE id = $1 AND offering_id = $2', [weekId, id]); if (!w) throw new UserError('주차를 찾지 못했습니다.'); }
  const vis = VIS_MATERIAL.includes(req.body.visibility) ? req.body.visibility : 'members';
  const max = await one('SELECT COALESCE(max(position), 0)::int AS m FROM materials WHERE offering_id = $1', [id]);
  let pos = max.m; const created = [];
  if (req.body.kind === 'link') {
    const url = safeUrl(req.body.url); if (!url) throw new UserError('URL을 입력해 주세요.');
    const m = await one('INSERT INTO materials (offering_id, week_id, kind, title, url, visibility, position) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [id, weekId, 'link', clean(req.body.title, 200) || url, url, vis, ++pos]);
    created.push(m.id);
  } else {
    const files = req.files || []; if (!files.length) throw new UserError('파일을 선택해 주세요.');
    const folder = await offeringFolder(id);
    for (const f of files) {
      const name = fixName(f.originalname);
      const fid = await withSlot(async () => saveFile({ buffer: await takeBuffer(f), name, mime: f.mimetype, folderPath: [folder, '강의 자료'] }));
      const m = await one('INSERT INTO materials (offering_id, week_id, kind, title, file_id, visibility, position) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [id, weekId, 'file', name.replace(/\.[^.]+$/, ''), fid, vis, ++pos]);
      created.push(m.id);
    }
  }
  res.json({ ok: true, ids: created });
}));
r.put('/materials/:id', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const b = req.body || {};
  const m = await one('SELECT * FROM materials WHERE id = $1', [id]); if (!m) throw new UserError('자료를 찾지 못했습니다.', 404);
  const weekId = b.week_id === null || b.week_id === '' ? null : b.week_id !== undefined ? intId(b.week_id) : m.week_id;
  await q('UPDATE materials SET title=$1, visibility=$2, week_id=$3 WHERE id=$4', [clean(b.title ?? m.title, 200), VIS_MATERIAL.includes(b.visibility) ? b.visibility : m.visibility, weekId, id]);
  res.json({ ok: true });
}));
r.delete('/materials/:id', wrap(async (req, res) => { await q('DELETE FROM materials WHERE id = $1', [intId(req.params.id)]); res.json({ ok: true }); }));

// 과제: 이름, 설명, 마감 시각, 마감 뒤 제출 허용 여부
function parseDue(b) {
  if (!b.due_date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.due_date)) throw new UserError('마감일은 2026-12-15 형식으로 입력해 주세요.');
  const t = b.due_time || '23:59';
  if (!/^\d{2}:\d{2}$/.test(t)) throw new UserError('마감 시각은 23:59 형식으로 입력해 주세요.');
  return `${b.due_date}T${t}:00+09:00`;
}
r.get('/offerings/:id/assignments', wrap(async (req, res) => {
  res.json(await all(`SELECT a.*, (SELECT count(*)::int FROM submissions x WHERE x.assignment_id = a.id) AS count FROM assignments a WHERE a.offering_id = $1 ORDER BY a.position, a.id`, [intId(req.params.id)]));
}));
r.post('/offerings/:id/assignments', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const b = req.body || {};
  const title = clean(b.title, 120); if (!title) throw new UserError('과제 이름을 입력해 주세요.');
  const pos = (await one('SELECT COALESCE(max(position), 0) + 1 AS p FROM assignments WHERE offering_id = $1', [id])).p;
  const a = await one('INSERT INTO assignments (offering_id, title, description, due_at, accept_late, position) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [id, title, clean(b.description, 3000), parseDue(b), b.accept_late !== false, pos]);
  res.json({ ok: true, id: a.id });
}));
r.put('/assignments/:id', json, wrap(async (req, res) => {
  const b = req.body || {};
  const title = clean(b.title, 120); if (!title) throw new UserError('과제 이름을 입력해 주세요.');
  await q('UPDATE assignments SET title=$1, description=$2, due_at=$3, accept_late=$4 WHERE id=$5', [title, clean(b.description, 3000), parseDue(b), b.accept_late !== false, intId(req.params.id)]);
  res.json({ ok: true });
}));
r.delete('/assignments/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const n = await one('SELECT count(*)::int AS n FROM submissions WHERE assignment_id = $1', [id]);
  if (n.n > 0) throw new UserError(`이 과제에 제출물이 ${n.n}건 있어 지울 수 없습니다. 이름이나 마감일만 고쳐 주세요.`);
  await q('DELETE FROM assignments WHERE id = $1', [id]);
  res.json({ ok: true });
}));
// 드라이브 폴더 바로 열기: 강좌 전체 또는 과제 제출 폴더
r.get('/offerings/:id/folder', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const course = await offeringFolder(id);
  let p = [course];
  if (req.query.assignment) {
    const a = await one('SELECT title FROM assignments WHERE id = $1 AND offering_id = $2', [intId(req.query.assignment), id]);
    if (a) p = [course, '학생 제출', a.title];
  } else if (req.query.part === 'submissions') p = [course, '학생 제출'];
  const url = await driveFolderUrl(p);
  res.json({ url, path: ['교수님 홈페이지 자료', ...p].join(' / ') });
}));

r.get('/offerings/:id/submissions', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const rows = await all(`SELECT x.id, x.title, x.team_name, x.position, x.members, x.description, x.link_url, x.status, x.created_at, x.assignment_id, x.portfolio_ok, x.featured, x.cover_file_id, u.name AS user_name, u.student_no,
     COALESCE((SELECT json_agg(json_build_object('id', f.id, 'name', f.name, 'mime', f.mime) ORDER BY sf.position) FROM submission_files sf JOIN files f ON f.id = sf.file_id WHERE sf.submission_id = x.id), '[]') AS files
     FROM submissions x LEFT JOIN users u ON u.id = x.user_id WHERE x.offering_id = $1 ORDER BY (x.position = 0), x.position, x.created_at DESC`, [id]);
  res.json(rows);
}));
r.put('/submissions/:id', json, wrap(async (req, res) => {
  const st = ['submitted', 'published', 'hidden'];
  if (!st.includes(req.body?.status)) throw new UserError('상태 값이 올바르지 않습니다.');
  await q('UPDATE submissions SET status = $1, updated_at = now() WHERE id = $2', [req.body.status, intId(req.params.id)]);
  res.json({ ok: true });
}));

// 작품 모음 설정: 대표 작품, 공개 동의(학생에게 따로 받았을 때), 대표 이미지
r.put('/submissions/:id/portfolio', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const b = req.body || {};
  const cur = await one('SELECT featured, portfolio_ok, cover_file_id FROM submissions WHERE id = $1', [id]);
  if (!cur) throw new UserError('제출물을 찾지 못했습니다.', 404);
  await q('UPDATE submissions SET featured=$1, portfolio_ok=$2, cover_file_id=$3, updated_at=now() WHERE id=$4', [
    b.featured !== undefined ? !!b.featured : cur.featured, b.portfolio_ok !== undefined ? !!b.portfolio_ok : cur.portfolio_ok,
    b.cover_file_id !== undefined ? (b.cover_file_id ? String(b.cover_file_id) : null) : cur.cover_file_id, id]);
  res.json({ ok: true });
}));

// 큰 파일 조각 올리기: 시작, 조각 보내기. 조각은 8MB 단위
const bigSessions = new Map();
r.post('/offerings/:id/uploads', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const b = req.body || {};
  const size = Number(b.size);
  if (!b.name || !Number.isFinite(size) || size <= 0) throw new UserError('파일 정보를 읽지 못했습니다.');
  if (size > MAX_BIG) throw new UserError('파일은 1GB까지 올릴 수 있습니다.');
  const folder = await offeringFolder(id);
  const title = clean(b.title, 100) || '최종본';
  const sess = await startBigUpload({ name: b.name, mime: b.mime, size, folderPath: [folder, '학생 제출', `교수 등록 ${title}`.slice(0, 120)] });
  const uid = crypto.randomUUID();
  sess.received = 0; sess.at = Date.now(); bigSessions.set(uid, sess);
  for (const [k, v] of bigSessions) if (Date.now() - v.at > 6 * 3600000) bigSessions.delete(k);
  res.json({ ok: true, uploadId: uid, chunk: 8 * 1024 * 1024 });
}));
r.put('/uploads/:uid', express.raw({ type: '*/*', limit: '9mb' }), wrap(async (req, res) => {
  const sess = bigSessions.get(req.params.uid);
  if (!sess) throw new UserError('올리던 기록이 사라졌습니다. 처음부터 다시 올려 주세요.', 410);
  const offset = Number(req.query.offset);
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) throw new UserError('보낸 내용이 비어 있습니다.');
  if (offset !== sess.received) return res.status(409).json({ error: '순서가 맞지 않습니다.', received: sess.received });
  if (offset + buf.length > sess.size) throw new UserError('파일 크기가 맞지 않습니다.');
  const out = await appendBigUpload(sess, offset, buf);
  sess.received += buf.length; sess.at = Date.now();
  if (out.done) bigSessions.delete(req.params.uid);
  res.json({ ok: true, received: sess.received, done: !!out.done, fileId: out.fileId || null, name: sess.name });
}));

// 교수님이 작품을 직접 등록(지난 학기 기록, 스마트리드 밖 제출물). 바로 공개 상태로 저장
r.post('/offerings/:id/works', upload.array('files', 10), wrap(async (req, res) => {
  const id = intId(req.params.id);
  const title = clean(req.body.title, 200);
  if (!title) throw new UserError('제목을 입력해 주세요.');
  const files = req.files || []; const link = safeUrl(req.body.link_url);
  const bigIds = String(req.body.file_ids || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 10);
  for (const fid of bigIds) if (!(await one('SELECT 1 AS ok FROM files WHERE id = $1', [fid]))) throw new UserError('올린 파일을 찾지 못했습니다. 다시 올려 주세요.');
  if (!files.length && !link && !bigIds.length) throw new UserError('첨부파일이나 URL 중 하나는 필요합니다.');
  const folder = await offeringFolder(id);
  const ids = [];
  for (const f of files) ids.push(await withSlot(async () => saveFile({ buffer: await takeBuffer(f), name: fixName(f.originalname), mime: f.mimetype, folderPath: [folder, '학생 제출', `교수 등록 ${title}`.slice(0, 120)] })));
  const status = req.body.status === 'hidden' ? 'hidden' : 'published';
  const s2 = await one('INSERT INTO submissions (offering_id, user_id, title, members, description, link_url, status, team_name, position) VALUES ($1,NULL,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [id, title, clean(req.body.members, 1000), clean(req.body.description, 4000), link, status, clean(req.body.team_name, 100), Math.max(0, Math.min(999, Number.parseInt(req.body.position, 10) || 0))]);
  ids.push(...bigIds);
  for (let i = 0; i < ids.length; i++) await q('INSERT INTO submission_files (submission_id, file_id, position) VALUES ($1,$2,$3)', [s2.id, ids[i], i]);
  res.json({ ok: true, id: s2.id });
}));
r.put('/submissions/:id/info', json, wrap(async (req, res) => {
  const id = intId(req.params.id); const b = req.body || {};
  const title = clean(b.title, 200); if (!title) throw new UserError('제목을 입력해 주세요.');
  await q('UPDATE submissions SET title=$1, members=$2, description=$3, team_name=$4, position=$5, updated_at=now() WHERE id=$6', [title, clean(b.members, 1000), clean(b.description, 4000), clean(b.team_name, 100), Math.max(0, Math.min(999, Number.parseInt(b.position, 10) || 0)), id]);
  res.json({ ok: true });
}));
r.delete('/submissions/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  await q('DELETE FROM submission_files WHERE submission_id = $1', [id]);
  await q('DELETE FROM submissions WHERE id = $1', [id]);
  res.json({ ok: true });
}));

export async function exportAll() {
  const tables = ['profile', 'subjects', 'offerings', 'weeks', 'materials', 'files', 'users', 'enrollments', 'submissions', 'submission_files', 'settings'];
  const out = { exportedAt: new Date().toISOString() };
  for (const t of tables) out[t] = await all(`SELECT * FROM ${t}`);
  return JSON.stringify(out, null, 1);
}
r.get('/backup', wrap(async (_req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="homepage-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(await exportAll());
}));
r.post('/backup/drive', wrap(async (_req, res) => {
  const ok = await backupToDrive(await exportAll());
  if (!ok) throw new UserError('드라이브가 연결되어 있지 않습니다.');
  await q("INSERT INTO settings (key, value) VALUES ('last_backup', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [new Date().toISOString()]);
  res.json({ ok: true });
}));

export default r;
