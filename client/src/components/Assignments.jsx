import { useState } from 'react';
import { api } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';
import { dueText, isPast, dueParts } from '../lib/due.js';
import { TextInput, Segmented, Loading, useToast, useConfirm } from './ui.jsx';
import { Panel, Empty } from './Page.jsx';

const EMPTY = { title: '', description: '', due_date: '', due_time: '23:59', accept_late: true };

function AssignmentForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState(initial || EMPTY); const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => { e.preventDefault(); setBusy(true); try { await onSave(f); } finally { setBusy(false); } };
  return (
    <form className="week-item stack-4" style={{ display: 'block' }} onSubmit={save}>
      <TextInput label="과제 이름" value={f.title} onChange={set('title')} placeholder="예: 기말 팀 프로젝트" maxLength={120} />
      <TextInput label="설명" multiline rows={3} value={f.description} onChange={set('description')} help="학생 제출 화면에 함께 보임" />
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 10rem' }}><TextInput label="마감일" value={f.due_date} onChange={set('due_date')} placeholder="2026-12-10" inputMode="numeric" help="비워 두면 마감 없음" /></div>
        <div style={{ flex: '1 1 6rem' }}><TextInput label="마감 시각" value={f.due_time} onChange={set('due_time')} placeholder="23:59" inputMode="numeric" /></div>
      </div>
      <Segmented label="마감 뒤 제출" value={f.accept_late ? 'yes' : 'no'} onChange={(v) => set('accept_late')(v === 'yes')}
        options={[{ value: 'yes', label: '받기' }, { value: 'no', label: '받지 않기' }]} help="받기를 고르면 마감 뒤 제출에 늦은 제출 표시가 붙습니다." />
      <div className="row"><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? '저장 중' : '저장'}</button><button type="button" className="btn btn-text btn-sm" onClick={onCancel}>취소</button></div>
    </form>
  );
}

export async function openFolder(offeringId, query, toast) {
  try {
    const r = await api.get(`/admin/offerings/${offeringId}/folder${query ? `?${query}` : ''}`);
    if (r.url) window.open(r.url, '_blank', 'noopener');
    else toast(`드라이브가 아직 연결되지 않았습니다. 연결 뒤 이 위치에 쌓입니다: ${r.path}`, true);
  } catch (e) { toast(e.message, true); }
}

// 과제: 이름과 마감을 정하면 학생 제출 화면에 고를 수 있게 뜨고, 드라이브 폴더도 과제별로 나뉨
export default function Assignments({ offeringId, onChange }) {
  const toast = useToast(); const confirm = useConfirm();
  const list = useLoad(() => api.get(`/admin/offerings/${offeringId}/assignments`), [offeringId]);
  const [adding, setAdding] = useState(false); const [editing, setEditing] = useState(null);
  const reload = () => { list.reload(); onChange?.(); };
  const create = async (f) => { try { await api.post(`/admin/offerings/${offeringId}/assignments`, f); toast('과제가 추가되었습니다.'); setAdding(false); reload(); } catch (e) { toast(e.message, true); } };
  const update = async (a, f) => { try { await api.put(`/admin/assignments/${a.id}`, f); toast('저장되었습니다.'); setEditing(null); reload(); } catch (e) { toast(e.message, true); } };
  const remove = async (a) => { if (!(await confirm({ title: '과제 삭제', body: `${a.title} 과제를 지웁니다.`, ok: '삭제', danger: true }))) return; try { await api.del(`/admin/assignments/${a.id}`); toast('삭제되었습니다.'); reload(); } catch (e) { toast(e.message, true); } };
  const rows = list.data || [];
  return (
    <Panel title="과제" id="assignments" tour="assignments" actions={!adding && <button className="btn btn-quiet btn-sm" onClick={() => setAdding(true)}>과제 추가</button>}>
      <p className="t-small soft">과제를 만들면 학생이 제출할 때 과제를 고르고, 드라이브에도 과제 이름 폴더로 나뉘어 쌓입니다. 과제가 없으면 모든 제출이 작품 폴더에 쌓입니다.</p>
      {adding && <AssignmentForm onSave={create} onCancel={() => setAdding(false)} />}
      {list.loading && !list.data ? <Loading /> : rows.length === 0 ? (!adding && <Empty>아직 과제가 없습니다.</Empty>) : (
        <ul className="week-list">
          {rows.map((a) => (
            <li key={a.id} className="week-item">
              <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <div className="stack-2" style={{ minWidth: 0 }}>
                  <span className="t-h3">{a.title}</span>
                  <span className="tags">
                    <span className={`tag ${isPast(a.due_at) ? 'tag-plain' : 'tag-blue'}`}>{isPast(a.due_at) ? '마감' : '진행 중'}</span>
                    <span className="tag tag-plain">{dueText(a.due_at)}</span>
                    <span className="tag tag-plain">제출 {a.count}건</span>
                    {!a.accept_late && <span className="tag tag-plain">마감 뒤 받지 않음</span>}
                  </span>
                </div>
                <span className="row" style={{ flexWrap: 'nowrap' }}>
                  <button className="btn btn-text btn-sm" onClick={() => openFolder(offeringId, `assignment=${a.id}`, toast)}>드라이브 폴더</button>
                  <button className="btn btn-text btn-sm" onClick={() => setEditing(a.id)}>수정</button>
                  <button className="btn btn-text btn-sm" onClick={() => remove(a)}>삭제</button>
                </span>
              </div>
              {editing === a.id && <AssignmentForm initial={{ title: a.title, description: a.description, ...dueParts(a.due_at), accept_late: a.accept_late }} onSave={(f) => update(a, f)} onCancel={() => setEditing(null)} />}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
