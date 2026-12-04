import { useEffect, useRef, useState } from 'react';
import { TextInput, FileDrop, useToast } from './ui.jsx';
import { api } from '../lib/api.js';
import { dueText, isPast } from '../lib/due.js';

const MAX = 30 * 1024 * 1024;
const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 파일 하나를 진행률과 함께 올림. 서버가 바쁘거나(503) 연결이 끊기면 자동으로 다시 보냄
function sendOne(offeringId, file, onProgress, assignmentId) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/offerings/${offeringId}/uploads`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onload = () => {
      let data = null; try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(Object.assign(new Error(data?.error || '파일을 올리지 못했습니다.'), { status: xhr.status, retry: xhr.status >= 500 || data?.busy }));
    };
    xhr.onerror = () => reject(Object.assign(new Error('연결이 잠시 끊겼습니다.'), { status: 0, retry: true }));
    const fd = new FormData(); if (assignmentId) fd.append('assignment_id', assignmentId); fd.append('file', file); xhr.send(fd);
  });
}

const EMPTY = { title: '', members: '', description: '', link_url: '', portfolio_ok: false };

// 구글 설문지처럼 한 칸씩 위에서 아래로 쓰는 제출 화면
export default function SubmitForm({ offeringId, onDone, assignments = [] }) {
  const toast = useToast();
  const [f, setF] = useState(EMPTY);
  const [items, setItems] = useState([]); // { key, file, state: wait|up|done|retry|fail, pct, id, tries, msg }
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const open = assignments.filter((a) => !a.closed);
  const [asg, setAsg] = useState(open.length === 1 ? String(open[0].id) : '');
  const needAsg = assignments.length > 0;
  const chosen = assignments.find((a) => String(a.id) === asg);
  const running = useRef(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const patch = (key, p) => setItems((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));

  // 한 번에 하나씩 순서대로 올림
  useEffect(() => {
    if (running.current) return;
    const next = items.find((x) => x.state === 'wait');
    if (!next) return;
    running.current = true;
    (async () => {
      let tries = 0;
      for (;;) {
        patch(next.key, { state: tries ? 'retry' : 'up', pct: 0, tries });
        try {
          const r = await sendOne(offeringId, next.file, (pct) => patch(next.key, { pct }), asg);
          patch(next.key, { state: 'done', pct: 100, id: r.id, msg: '' });
          break;
        } catch (e) {
          tries++;
          if (!e.retry || tries > 40) { patch(next.key, { state: 'fail', msg: e.message }); break; }
          patch(next.key, { state: 'retry', tries, msg: e.message });
          await sleep(Math.min(30000, 2000 * tries));
        }
      }
      running.current = false;
      setItems((l) => [...l]);
    })();
  }, [items, offeringId, asg]);

  const uploading = items.some((x) => ['wait', 'up', 'retry'].includes(x.state));
  useEffect(() => {
    if (!uploading) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  const addFiles = (list) => {
    const room = 10 - items.length;
    const picked = [...list].slice(0, Math.max(0, room));
    const big = picked.filter((x) => x.size > MAX);
    if (big.length) toast(`${big[0].name} 파일이 30MB를 넘습니다. 큰 영상은 URL 칸에 주소를 넣어 주세요.`, true);
    if (list.length > room) toast('파일은 10개까지 올릴 수 있습니다.', true);
    setItems((l) => [...l, ...picked.filter((x) => x.size <= MAX).map((file) => ({ key: `${Date.now()}-${Math.random()}`, file, state: 'wait', pct: 0, tries: 0 }))]);
    setErr((e) => ({ ...e, files: undefined }));
  };

  const send = async (e) => {
    e.preventDefault();
    const er = {};
    if (needAsg && !chosen) er.asg = '어느 과제에 내는지 골라 주세요.';
    if (!f.title.trim()) er.title = '제목을 입력해 주세요.';
    const ok = items.filter((x) => x.state === 'done');
    if (!ok.length && !f.link_url.trim()) er.files = '파일을 올리거나 URL을 넣어 주세요.';
    if (items.some((x) => x.state === 'fail')) er.files = '올리지 못한 파일이 있습니다. 다시 올리기를 누르거나 지워 주세요.';
    setErr(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await api.post(`/offerings/${offeringId}/submissions`, { ...f, assignment_id: chosen?.id, file_ids: ok.map((x) => x.id) });
      setDone({ assignment: chosen?.title, title: f.title, files: ok.map((x) => x.file.name), link: f.link_url, at: r.createdAt || new Date().toISOString() });
      setF(EMPTY); setItems([]); onDone?.();
    } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="gform-done">
        <p className="t-h2">제출되었습니다</p>
        <dl className="gform-receipt">
          {done.assignment && <><dt>과제</dt><dd>{done.assignment}</dd></>}
          <dt>제목</dt><dd>{done.title}</dd>
          {done.files.length > 0 && <><dt>파일</dt><dd>{done.files.map((n) => <span key={n} className="gform-file-name">{n}</span>)}</dd></>}
          {done.link && <><dt>URL</dt><dd>{done.link}</dd></>}
          <dt>제출 시각</dt><dd>{new Date(done.at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
        </dl>
        <p className="t-small soft">파일은 교수님 구글 드라이브에 저장되었습니다. 교수님이 공개하면 학생 작품에 보입니다.</p>
        <div className="row"><button type="button" className="btn btn-quiet" onClick={() => setDone(null)}>다른 작품 제출</button></div>
      </div>
    );
  }

  const n = (k) => (needAsg ? k + 1 : k);
  const label = { wait: '기다리는 중', up: '올리는 중', done: '올림', retry: '순서대로 다시 올리는 중', fail: '올리지 못함' };
  return (
    <form className="gform" onSubmit={send} noValidate>
      <p className="t-small soft"><span className="gform-req">*</span> 표시는 꼭 써야 하는 칸입니다.</p>
      {needAsg && (
        <div className="gform-q">
          <span className="field-label">1. 과제 <span className="gform-req">*</span></span>
          <div className="gform-choices" role="radiogroup" aria-label="과제">
            {assignments.map((a) => {
              const lateOk = isPast(a.due_at) && !a.closed;
              return (
                <button key={a.id} type="button" role="radio" aria-checked={asg === String(a.id)} disabled={a.closed || (items.length > 0 && asg !== String(a.id))}
                  className="gform-choice" onClick={() => { setAsg(String(a.id)); setErr((e) => ({ ...e, asg: undefined })); }}>
                  <span className="gform-radio" aria-hidden="true" />
                  <span className="stack-1">
                    <span className="t-label">{a.title}</span>
                    <span className="t-small soft">{a.closed ? '마감되었습니다' : lateOk ? `${dueText(a.due_at)} 마감, 지금 내면 늦은 제출` : dueText(a.due_at)}</span>
                    {a.description && <span className="t-small soft">{a.description}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {items.length > 0 && <p className="field-help">파일을 올린 뒤에는 과제를 바꿀 수 없습니다. 바꾸려면 올린 파일을 지워 주세요.</p>}
          {err.asg && <p className="field-error">{err.asg}</p>}
        </div>
      )}
      <div className="gform-q">
        <TextInput label={<>{n(1)}. 작품 제목 <span className="gform-req">*</span></>} value={f.title} onChange={set('title')} error={err.title} maxLength={200} placeholder="예: 도깨비 설화 지도 앱 기획" />
      </div>
      <div className="gform-q">
        <TextInput label={`${n(2)}. 팀원`} help="혼자 냈으면 비워 두세요. 팀이면 학번 이름 순으로 씁니다." value={f.members} onChange={set('members')} maxLength={500} placeholder="20261234 홍길동, 20261235 김한림" />
      </div>
      <div className="gform-q">
        <TextInput label={`${n(3)}. 작품 설명`} multiline rows={4} value={f.description} onChange={set('description')} maxLength={4000} />
      </div>
      <div className="gform-q">
        <span className="field-label">{n(4)}. 파일 올리기</span>
        <p className="field-help">고르는 즉시 하나씩 올라갑니다. 파일 하나는 30MB까지, 10개까지 올릴 수 있습니다.</p>
        {needAsg && !chosen ? <p className="t-small soft">먼저 위에서 과제를 고르면 파일을 올릴 수 있습니다.</p> : <FileDrop onFiles={addFiles} help="눌러서 고르거나 끌어다 놓기" />}
        {items.length > 0 && (
          <ul className="gform-files">
            {items.map((x) => (
              <li key={x.key} className="gform-file">
                <div className="row between" style={{ flexWrap: 'nowrap' }}>
                  <span className="gform-file-name">{x.file.name} <span className="muted">{fmtSize(x.file.size)}</span></span>
                  <span className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className={`gform-state s-${x.state}`}>{label[x.state]}{x.state === 'up' || x.state === 'retry' ? ` ${x.pct}%` : ''}</span>
                    {x.state === 'fail' && <button type="button" className="btn btn-text btn-sm" onClick={() => patch(x.key, { state: 'wait', msg: '' })}>다시 올리기</button>}
                    {!['up', 'retry'].includes(x.state) && <button type="button" className="btn btn-text btn-sm" onClick={() => setItems((l) => l.filter((y) => y.key !== x.key))}>지우기</button>}
                  </span>
                </div>
                <div className="gform-bar"><span style={{ width: `${x.pct}%` }} /></div>
                {x.msg && x.state !== 'done' && <p className="field-help">{x.msg}</p>}
              </li>
            ))}
          </ul>
        )}
        {err.files && <p className="field-error">{err.files}</p>}
      </div>
      <div className="gform-q">
        <TextInput label={`${n(5)}. 작품 주소(URL)`} help="웹사이트, 피그마, 유튜브처럼 주소로 보는 작품은 여기에 넣습니다. 30MB가 넘는 영상도 유튜브나 드라이브 주소로 넣어 주세요." value={f.link_url} onChange={set('link_url')} inputMode="url" placeholder="https://" />
      </div>
      <div className="gform-q">
        <span className="field-label">{n(6)}. 작품 모음 공개</span>
        <label className="gform-consent">
          <input type="checkbox" checked={f.portfolio_ok} onChange={(e) => setF((x) => ({ ...x, portfolio_ok: e.target.checked }))} />
          <span className="t-small">교수님이 고른 작품이면 홈페이지 작품 메뉴에 제목, 팀원, 설명, 이미지가 공개되는 데 동의합니다. 동의하지 않아도 제출과 성적에는 아무 영향이 없습니다.</span>
        </label>
      </div>
      <div className="row">
        <button className="btn btn-primary" disabled={busy || uploading}>{uploading ? '파일 올리는 중' : busy ? '제출하는 중' : '제출'}</button>
        {uploading && <span className="t-small soft">파일이 다 올라가면 제출할 수 있습니다. 이 화면을 닫지 마세요.</span>}
      </div>
    </form>
  );
}
