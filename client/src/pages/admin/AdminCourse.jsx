import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fileUrl } from '../../lib/api.js';
import { bigUpload } from '../../lib/bigUpload.js';
import { useLoad } from '../../lib/useLoad.js';
import { Loading, ErrorView, TextInput, Segmented, Select, FileDrop, useToast, useConfirm, fmtDate } from '../../components/ui.jsx';
import { extOf, subStatus, subTag } from '../../lib/labels.js';
import { weekRange, weekLabel, currentWeekIndex } from '../../lib/weeks.js';
import { firstImage } from '../../components/Works.jsx';
import { semesterOptions } from './AdminHome.jsx';
import { PageHead, PageBody, Panel, Empty } from '../../components/Page.jsx';
import { useTour } from '../../components/Tour.jsx';
import SchoolField from '../../components/SchoolField.jsx';
import Assignments, { openFolder } from '../../components/Assignments.jsx';
import { isPast } from '../../lib/due.js';

const EDIT_TOUR = [
  { target: 'weeks', title: '주차 별 학습 활동', body: '스마트리드처럼 16주차가 날짜와 함께 미리 만들어져 있습니다. 주차 날짜는 오른쪽 개강일을 기준으로 정해집니다.' },
  { target: 'week-row', title: '주차 수정', body: '수정을 누르면 그 주차의 주제와 내용을 쓰고, 강의자료 파일을 올리거나 URL링크를 넣을 수 있습니다.', note: '쓴 내용은 저장을 눌러야 반영됩니다.' },
  { target: 'loose', title: '강의자료', body: '강의계획서처럼 주차와 상관없는 자료를 올립니다. 파일은 끌어다 놓거나 눌러서 고르고, 큰 영상은 URL링크 추가로 넣습니다.', note: '파일 하나는 30MB까지 올라갑니다.' },
  { target: 'subs', title: '제출물', body: '학생이 올린 작품입니다. 공개를 누른 작품만 강좌 화면의 학생 작품에 보입니다. 지난 학기 작품은 최종본 올리기로 넣을 수 있습니다.' },
  { target: 'settings', title: '강좌 설정', body: '전체 공개는 누구나, 수강생 공개는 스마트리드로 들어온 학생만, 비공개는 교수님만 봅니다. 개강일을 바꾸면 주차 날짜가 함께 바뀝니다.' },
  { target: 'copy', title: '가져오기', body: '같은 강좌를 다시 열 때 지난 학기 주차와 강의자료를 한 번에 복사합니다.' },
  { target: 'student-view', title: '학생화면', body: '학생에게 보이는 모습을 그대로 확인합니다.' },
];

const VIS = [{ value: 'public', label: '전체 공개' }, { value: 'members', label: '수강생 공개' }, { value: 'hidden', label: '비공개' }];
const VIS_HELP = { public: '누구나 열람', members: '스마트리드 수강생만 열람', hidden: '교수님만 열람' };
const MVIS = [{ value: 'members', label: '수강생 공개' }, { value: 'public', label: '전체 공개' }];

export default function AdminCourse() {
  const { id } = useParams(); const toast = useToast();
  const c = useLoad(() => api.get(`/offerings/${id}`), [id]);
  const subs = useLoad(() => api.get(`/admin/offerings/${id}/submissions`), [id]);
  const all = useLoad(() => api.get('/courses'), [id]);
  const tour = useTour('admin-course', EDIT_TOUR, !!c.data);
  if (c.loading && !c.data) return <PageBody><Loading lines={6} /></PageBody>;
  if (c.error) return <PageBody><ErrorView error={c.error} onRetry={c.reload} /></PageBody>;
  const d = c.data;
  const siblings = (all.data || []).find((s) => s.id === d.subjectId)?.offerings.filter((o) => o.id !== d.id) || [];
  const reload = () => { c.reload(); subs.reload(); all.reload(); };
  return (
    <div className="page-fade">
      <PageHead crumb={[{ label: '관리', to: '/admin' }]} title={d.title}
        tags={<><span className="tag tag-plain">{d.semesterLabel}</span><span className="tag tag-plain">{VIS.find((v) => v.value === d.visibility)?.label}</span><span className="tag tag-plain">{d.linked ? '스마트리드 연결' : '스마트리드 미연결'}</span></>}
        actions={<><button className="btn btn-quiet" onClick={tour.start}>화면 안내</button><Link className="btn btn-quiet" to={`/courses/${d.id}`} data-tour="student-view">학생화면</Link></>} />
      <PageBody>
        <div className="layout-2">
          <div className="stack-panels">
            <Weeks d={d} onChange={c.reload} />
            <Loose d={d} onChange={c.reload} />
            <Assignments offeringId={d.id} onChange={reload} />
            <Submissions list={subs} onChange={reload} offeringId={d.id} assignments={d.assignments || []} />
          </div>
          <div className="stack-panels">
            <Basics d={d} onSaved={reload} toast={toast} />
            {siblings.length > 0 && <CopyFrom d={d} siblings={siblings} onDone={c.reload} />}
          </div>
        </div>
      </PageBody>
      {tour.node}
    </div>
  );
}

function Basics({ d, onSaved, toast }) {
  const init = () => ({ title: d.title, school: d.school || '한림대학교', semester: d.semester, visibility: d.visibility, summary: d.summary, description: d.description, starts_on: d.startsOn || '' });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF(init()); }, [d.id]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      if (f.title.trim() && f.title.trim() !== d.title) await api.put(`/admin/subjects/${d.subjectId}`, { title: f.title.trim() });
      await api.put(`/admin/offerings/${d.id}`, { semester: f.semester, school: f.school || '한림대학교', visibility: f.visibility, summary: f.summary, description: f.description, starts_on: f.starts_on.trim() });
      toast('저장되었습니다.'); onSaved();
    } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  };
  return (
    <Panel title="강좌 설정" tour="settings"><form className="stack-4" onSubmit={save}>
      <Segmented label="공개여부" value={f.visibility} onChange={set('visibility')} options={VIS} help={VIS_HELP[f.visibility]} />
      <TextInput label="강좌명" value={f.title} onChange={set('title')} help="모든 학기에 적용" />
      <SchoolField value={f.school ?? '한림대학교'} onChange={set('school')} />
      <Select label="학기" value={f.semester} onChange={set('semester')} options={semesterOptions(d.semester)} />
      <TextInput label="개강일" value={f.starts_on} onChange={set('starts_on')} placeholder="2026-09-01" help="1주차 시작일 기준으로 주차 기간 표시" inputMode="numeric" />
      <TextInput label="강좌 요약" value={f.summary} onChange={set('summary')} maxLength={300} help="이번 학기에만 적용" />
      <TextInput label="강좌 소개" multiline rows={6} value={f.description} onChange={set('description')} help="모든 학기에 적용" />
      <div><button className="btn btn-primary" disabled={busy}>{busy ? '저장 중' : '저장'}</button></div>
    </form></Panel>
  );
}

function CopyFrom({ d, siblings, onDone }) {
  const toast = useToast(); const confirm = useConfirm(); const [from, setFrom] = useState(siblings[0].id);
  const go = async () => {
    const s = siblings.find((x) => x.id === from);
    if (!(await confirm({ title: '가져오기', body: `${s.semesterLabel} 주차와 강의자료를 이 강좌 끝에 추가합니다. 학생 작품은 제외됩니다.`, ok: '가져오기' }))) return;
    try { const r = await api.post(`/admin/offerings/${d.id}/copy-from/${from}`); toast(`주차 ${r.weeks}개 강의자료 ${r.materials}개를 가져왔습니다.`); onDone(); } catch (e) { toast(e.message, true); }
  };
  return (
    <Panel title="가져오기" tour="copy">
      <p className="t-small soft">지난 학기 주차와 강의자료 복사</p>
      <Select value={from} onChange={setFrom} options={siblings.map((s) => ({ value: s.id, label: s.semesterLabel }))} />
      <div><button type="button" className="btn btn-quiet" onClick={go}>가져오기</button></div>
    </Panel>
  );
}

function Weeks({ d, onChange }) {
  const toast = useToast();
  const add = async () => { try { await api.post(`/admin/offerings/${d.id}/weeks`, { title: `${d.weeks.length + 1}주차` }); onChange(); } catch (e) { toast(e.message, true); } };
  const move = async (i, dir) => {
    const ids = d.weeks.map((w) => w.id); const j = i + dir; if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try { await api.post(`/admin/offerings/${d.id}/weeks/order`, { ids }); onChange(); } catch (e) { toast(e.message, true); }
  };
  return (
    <Panel title="주차 별 학습 활동" tour="weeks" actions={<button className="btn btn-primary btn-sm" onClick={add}>주차 추가</button>}>
      {d.weeks.length === 0 && <Empty>등록된 주차가 없습니다.</Empty>}
      <ol className="week-list">
        {d.weeks.map((w, i) => (
          <li key={w.id}><WeekEditor d={d} w={w} i={i} n={d.weeks.length} onMove={move} onChange={onChange} /></li>
        ))}
      </ol>
    </Panel>
  );
}

function WeekEditor({ d, w, i, n, onMove, onChange }) {
  const toast = useToast(); const confirm = useConfirm();
  const [open, setOpen] = useState(() => currentWeekIndex(d.startsOn, n) === i);
  const mats = d.materials.filter((m) => m.week_id === w.id);
  const [t, setT] = useState(w.title); const [b, setB] = useState(w.body); const dirty = t !== w.title || b !== w.body;
  useEffect(() => { setT(w.title); setB(w.body); }, [w.id, w.title, w.body]);
  const save = async () => { try { await api.put(`/admin/weeks/${w.id}`, { title: t, body: b }); toast('저장되었습니다.'); onChange(); } catch (e) { toast(e.message, true); } };
  const del = async () => {
    if (!(await confirm({ title: '주차 삭제', body: `${w.title || '이 주차'}를 삭제합니다. 강의자료는 남습니다.`, ok: '삭제', danger: true }))) return;
    try { await api.del(`/admin/weeks/${w.id}`); onChange(); } catch (e) { toast(e.message, true); }
  };
  if (!open) return (
    <div className="week-item row between" style={{ flexWrap: 'nowrap' }} data-tour={i === 0 ? 'week-row' : undefined}>
      <span className="stack-2" style={{ display: 'grid' }}>
        <span className="week-head">{weekLabel(i)} [{weekRange(d.startsOn, i)}]</span>
        <span className="t-small soft">{[w.title || '주제 미입력', mats.length ? `강의자료 ${mats.length}개` : ''].filter(Boolean).join(' / ')}</span>
      </span>
      <button className="btn btn-quiet btn-sm" onClick={() => setOpen(true)}>수정</button>
    </div>
  );
  return (
    <div className="week-item stack-4" style={{ display: 'block' }}>
      <div className="row between">
        <span className="week-head">{weekLabel(i)} [{weekRange(d.startsOn, i)}]</span>
        <div className="row" style={{ gap: 'var(--s-1)' }}>
          <button className="btn btn-quiet btn-sm" disabled={i === 0} onClick={() => onMove(i, -1)}>위로</button>
          <button className="btn btn-quiet btn-sm" disabled={i === n - 1} onClick={() => onMove(i, 1)}>아래로</button>
          <button className="btn btn-quiet btn-sm" onClick={del}>삭제</button>
          <button className="btn btn-quiet btn-sm" onClick={() => setOpen(false)}>접기</button>
        </div>
      </div>
      <TextInput label="주제" value={t} onChange={setT} />
      <TextInput label="내용" multiline rows={3} value={b} onChange={setB} />
      {dirty && <div><button className="btn btn-primary btn-sm" onClick={save}>저장</button></div>}
      <MaterialsEditor d={d} weekId={w.id} mats={mats} onChange={onChange} />
    </div>
  );
}

function Loose({ d, onChange }) {
  const mats = d.materials.filter((m) => !m.week_id);
  return (
    <Panel title="강의자료" tour="loose"><p className="t-small soft">주차와 상관없는 강의계획서와 참고 자료</p><MaterialsEditor d={d} weekId={null} mats={mats} onChange={onChange} /></Panel>
  );
}

function MaterialsEditor({ d, weekId, mats, onChange }) {
  const toast = useToast(); const confirm = useConfirm();
  const [vis, setVis] = useState('members'); const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false); const [lu, setLu] = useState(''); const [lt, setLt] = useState('');
  const upload = async (files) => {
    const big = files.find((x) => x.size > 30 * 1024 * 1024); if (big) { toast(`${big.name} 파일이 30MB를 넘습니다. URL링크로 추가해 주세요.`, true); return; }
    const fd = new FormData(); files.forEach((f) => fd.append('files', f)); fd.append('visibility', vis); if (weekId) fd.append('week_id', weekId);
    setBusy(true);
    try { await api.post(`/admin/offerings/${d.id}/materials`, fd); toast(`${files.length}개 업로드되었습니다.`); onChange(); } catch (e) { toast(e.message, true); } finally { setBusy(false); }
  };
  const addLink = async () => {
    const fd = new FormData(); fd.append('kind', 'link'); fd.append('url', lu); fd.append('title', lt); fd.append('visibility', vis); if (weekId) fd.append('week_id', weekId);
    try { await api.post(`/admin/offerings/${d.id}/materials`, fd); setLu(''); setLt(''); setLinkOpen(false); onChange(); } catch (e) { toast(e.message, true); }
  };
  const [editId, setEditId] = useState(null); const [editTitle, setEditTitle] = useState('');
  const rename = async (m) => { try { await api.put(`/admin/materials/${m.id}`, { title: editTitle }); setEditId(null); toast('이름이 변경되었습니다.'); onChange(); } catch (e) { toast(e.message, true); } };
  const toggle = async (m) => { try { await api.put(`/admin/materials/${m.id}`, { visibility: m.visibility === 'public' ? 'members' : 'public' }); onChange(); } catch (e) { toast(e.message, true); } };
  const del = async (m) => {
    if (!(await confirm({ title: '강의자료 삭제', body: '사이트에서만 삭제됩니다. 드라이브 원본은 남습니다.', ok: '삭제', danger: true }))) return;
    try { await api.del(`/admin/materials/${m.id}`); onChange(); } catch (e) { toast(e.message, true); }
  };
  return (
    <div className="stack-3">
      {mats.length > 0 && (
        <ul className="mats" style={{ marginTop: 0 }}>
          {mats.map((m) => (
            <li key={m.id} className="mat">
              <span className="ext">{extOf(m)}</span>
              {editId === m.id ? (
                <span className="row" style={{ flex: '1 1 16rem' }}>
                  <input className="input" style={{ flex: 1, minHeight: 34 }} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} aria-label="강의자료 이름" onKeyDown={(e) => e.key === 'Enter' && rename(m)} autoFocus />
                  <button className="btn btn-primary btn-sm" onClick={() => rename(m)}>저장</button>
                  <button className="btn btn-text btn-sm" onClick={() => setEditId(null)}>취소</button>
                </span>
              ) : (
                <>
                  <a className="mat-title" href={m.kind === 'link' ? m.url : fileUrl(m.file_id)} target="_blank" rel="noreferrer">{m.title || m.file_name}</a>
                  <button className="btn btn-text btn-sm" onClick={() => { setEditId(m.id); setEditTitle(m.title || m.file_name || ''); }}>이름 변경</button>
                  <button className="btn btn-text btn-sm" onClick={() => toggle(m)}>{m.visibility === 'public' ? '전체 공개' : '수강생 공개'}</button>
                  <button className="btn btn-text btn-sm" onClick={() => del(m)}>삭제</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Segmented label="공개여부" value={vis} onChange={setVis} options={MVIS} />
      <FileDrop onFiles={upload} label={busy ? '업로드 중' : '파일 추가'} help="끌어 놓기 가능 파일당 최대 30MB" />
      {linkOpen ? (
        <div className="stack-3">
          <TextInput label="URL" value={lu} onChange={setLu} placeholder="https://" inputMode="url" />
          <TextInput label="이름" value={lt} onChange={setLt} help="비우면 URL 그대로 표시" />
          <div className="row"><button className="btn btn-primary btn-sm" onClick={addLink}>추가</button><button className="btn btn-quiet btn-sm" onClick={() => setLinkOpen(false)}>취소</button></div>
        </div>
      ) : <div><button className="btn btn-quiet btn-sm" onClick={() => setLinkOpen(true)}>URL링크 추가</button></div>}
    </div>
  );
}

function Slot({ label, accept, offeringId, title, value, onChange }) {
  const toast = useToast(); const [pct, setPct] = useState(null); const inp = useRef(null);
  const pick = async (file) => {
    if (!file) return; setPct(0);
    try { const r = await bigUpload(offeringId, file, { title, onProgress: setPct }); onChange(r); }
    catch (e) { toast(e.message, true); } finally { setPct(null); }
  };
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="row">
        <button type="button" className="btn btn-quiet btn-sm" disabled={pct !== null} onClick={() => inp.current?.click()}>{pct !== null ? `${pct}%` : '업로드'}</button>
        {value && <span className="t-small">{value.name}</span>}
      </div>
      <input ref={inp} type="file" hidden accept={accept} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

function WorkForm({ offeringId, initial, onDone, onCancel }) {
  const toast = useToast();
  const [f, setF] = useState(initial || { title: '', team_name: '', position: '', members: '', description: '', link_url: '' });
  const [ppt, setPpt] = useState(null); const [video, setVideo] = useState(null); const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      if (initial) await api.put(`/admin/submissions/${initial.id}/info`, f);
      else { const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v)); fd.append('file_ids', [ppt, video].filter(Boolean).map((x) => x.fileId).join(',')); await api.post(`/admin/offerings/${offeringId}/works`, fd); }
      toast(initial ? '수정되었습니다.' : '등록되었습니다. 학생 작품에 공개됩니다.'); onDone();
    } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  };
  return (
    <form className="week-item stack-4" style={{ display: 'block' }} onSubmit={save}>
      <TextInput label="제목" value={f.title} onChange={set('title')} />
      <TextInput label="팀 이름" value={f.team_name || ''} onChange={set('team_name')} />
      <TextInput label="순서" value={String(f.position || '')} onChange={set('position')} inputMode="numeric" help="작은 숫자가 먼저 보입니다. 비우면 최근에 올린 작품이 먼저 보입니다." />
      <TextInput label="팀원" multiline rows={4} value={f.members} onChange={set('members')} help="한 줄에 한 명씩 학번 이름 학과 순으로 입력" />
      <TextInput label="설명" multiline rows={3} value={f.description} onChange={set('description')} />
      {!initial && <Slot label="발표 자료" accept=".ppt,.pptx,.pdf,.key" offeringId={offeringId} title={f.title} value={ppt} onChange={setPpt} />}
      {!initial && <Slot label="영상" accept="video/*,.mp4,.mov" offeringId={offeringId} title={f.title} value={video} onChange={setVideo} />}
      {!initial && <TextInput label="영상 주소(URL)" value={f.link_url} onChange={set('link_url')} placeholder="https://" inputMode="url" />}
      <div className="row"><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? '저장 중' : initial ? '저장' : '등록'}</button><button type="button" className="btn btn-text btn-sm" onClick={onCancel}>취소</button></div>
    </form>
  );
}

function Submissions({ list, onChange, offeringId, assignments }) {
  const toast = useToast(); const confirm = useConfirm();
  const [adding, setAdding] = useState(false); const [editing, setEditing] = useState(null);
  const remove = async (s) => { if (!(await confirm({ title: '제출물 삭제', body: `${s.title} 기록을 사이트에서 삭제합니다. 드라이브 원본 파일은 남습니다.`, ok: '삭제', danger: true }))) return; try { await api.del(`/admin/submissions/${s.id}`); toast('삭제되었습니다.'); onChange(); } catch (e) { toast(e.message, true); } };
  const setPf = async (s, patch, msg) => { try { await api.put(`/admin/submissions/${s.id}/portfolio`, patch); toast(msg); onChange(); } catch (e) { toast(e.message, true); } };
  const setStatus = async (s, status) => { try { await api.put(`/admin/submissions/${s.id}`, { status }); toast(status === 'published' ? '공개되었습니다.' : '비공개로 변경되었습니다.'); onChange(); } catch (e) { toast(e.message, true); } };
  const [pick, setPick] = useState('all');
  const all = list.data || [];
  const rows = pick === 'all' ? all : all.filter((s) => String(s.assignment_id || 'none') === pick);
  const asgOf = (s) => assignments.find((a) => a.id === s.assignment_id);
  const late = (s) => { const a = asgOf(s); return a?.due_at && new Date(s.created_at) > new Date(a.due_at); };
  const counts = (key) => all.filter((s) => key === 'all' || String(s.assignment_id || 'none') === key).length;
  const tabs = [{ value: 'all', label: `전체 ${counts('all')}` }, ...assignments.map((a) => ({ value: String(a.id), label: `${a.title} ${counts(String(a.id))}` }))];
  if (assignments.length && all.some((s) => !s.assignment_id)) tabs.push({ value: 'none', label: `과제 없음 ${counts('none')}` });
  return (
    <Panel title="제출물" id="subs" tour="subs" actions={<>
      <button className="btn btn-text btn-sm" onClick={() => openFolder(offeringId, 'part=submissions', toast)}>드라이브 폴더</button>
      {!adding && <button className="btn btn-quiet btn-sm" onClick={() => setAdding(true)}>최종본 올리기</button>}
    </>}>
      {adding && <WorkForm offeringId={offeringId} onDone={() => { setAdding(false); onChange(); }} onCancel={() => setAdding(false)} />}
      {assignments.length > 0 && <Segmented value={pick} onChange={setPick} options={tabs} />}
      {list.loading && !list.data ? <Loading /> : rows.length === 0 ? <Empty>제출물이 없습니다.</Empty> : (
        <ul className="week-list">
          {rows.map((s) => {
            const img = firstImage(s);
            return (
              <li key={s.id} className="week-item" style={{ display: 'grid', gridTemplateColumns: img ? 'minmax(0, 120px) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 'var(--s-4)' }}>
                {img && <img src={fileUrl(img.id, 400)} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 'var(--r)' }} />}
                <div className="stack-3">
                  <div className="row" style={{ gap: 'var(--s-2)' }}>
                    <span className="t-h3">{s.title}</span>
                    <span className={subTag[s.status]}>{subStatus[s.status]}</span>
                  </div>
                  <div className="tags">{!s.user_name && !s.student_no && <span className="tag tag-plain">교수 등록</span>}{(s.members || s.student_no || s.user_name) && <span className="tag tag-plain">{s.members || [s.student_no, s.user_name].filter(Boolean).join(' ')}</span>}<span className="tag tag-plain">{fmtDate(s.created_at)}</span>{asgOf(s) && pick === 'all' && <span className="tag tag-plain">{asgOf(s).title}</span>}{late(s) && <span className="tag tag-red">늦은 제출</span>}{s.featured && <span className="tag tag-blue">대표 작품</span>}</div>
                  {s.user_name && (
                    <p className="t-small soft">
                      {s.portfolio_ok ? '학생이 작품 모음 공개에 동의함. 공개하면 작품 메뉴에도 보입니다.' : '학생이 작품 모음 공개에 동의하지 않음. 강좌 안에서만 보입니다.'}
                      {' '}<button type="button" className="btn btn-text btn-sm" onClick={() => setPf(s, { portfolio_ok: !s.portfolio_ok }, s.portfolio_ok ? '작품 모음에서 뺐습니다.' : '동의 받은 작품으로 표시했습니다.')}>{s.portfolio_ok ? '동의 취소' : '따로 동의 받음'}</button>
                    </p>
                  )}
                  {s.files.filter((f) => /^image\//.test(f.mime)).length > 1 && (
                    <div className="row" style={{ gap: 'var(--s-2)' }}>
                      <span className="t-small soft">대표 이미지</span>
                      {s.files.filter((f) => /^image\//.test(f.mime)).map((f) => (
                        <button key={f.id} type="button" className="cover-pick" aria-pressed={(s.cover_file_id || s.files.find((x) => /^image\//.test(x.mime)).id) === f.id} onClick={() => setPf(s, { cover_file_id: f.id }, '대표 이미지를 바꿨습니다.')}>
                          <img src={fileUrl(f.id, 200)} alt={f.name} />
                        </button>
                      ))}
                    </div>
                  )}
                  {s.description && <p className="t-small soft pre">{s.description}</p>}
                  <div className="row t-small">
                    {s.link_url && <a className="link" href={s.link_url} target="_blank" rel="noreferrer">URL</a>}
                    {s.files.map((f) => <a key={f.id} className="link" href={fileUrl(f.id)} target="_blank" rel="noreferrer">{f.name}</a>)}
                  </div>
                  <div className="row">
                    {s.status !== 'published' && <button className="btn btn-primary btn-sm" onClick={() => setStatus(s, 'published')}>공개</button>}
                    {s.status !== 'hidden' && <button className="btn btn-quiet btn-sm" onClick={() => setStatus(s, 'hidden')}>비공개</button>}
                    {s.status === 'published' && (s.portfolio_ok || !s.user_name) && <button className="btn btn-text btn-sm" onClick={() => setPf(s, { featured: !s.featured }, s.featured ? '대표 작품에서 뺐습니다.' : '대표 작품으로 정했습니다. 첫 화면 작품 맨 앞에 보입니다.')}>{s.featured ? '대표 작품 해제' : '대표 작품'}</button>}
                    <button className="btn btn-text btn-sm" onClick={() => setEditing(s)}>수정</button>
                    <button className="btn btn-text btn-sm" onClick={() => remove(s)}>삭제</button>
                  </div>
                  {editing?.id === s.id && <WorkForm initial={{ id: s.id, title: s.title, members: s.members, description: s.description }} onDone={() => { setEditing(null); onChange(); }} onCancel={() => setEditing(null)} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
