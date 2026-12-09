import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useLoad } from '../../lib/useLoad.js';
import { useSession } from '../../lib/session.jsx';
import { visLabel, visTag } from '../../lib/labels.js';
import { Loading, ErrorView, CopyRow, TextInput, Select, useToast, fmtDate } from '../../components/ui.jsx';
import { PageHead, PageBody, Panel, Empty } from '../../components/Page.jsx';
import Checklist from '../../components/Checklist.jsx';
import SchoolField from '../../components/SchoolField.jsx';
import SmartleadArchive from '../../components/SmartleadArchive.jsx';
import { useTour } from '../../components/Tour.jsx';

const HOME_TOUR = [
  { target: 'check', title: '시작 점검', body: '홈페이지를 쓰기 위해 할 일 7가지입니다. 빨간 미완료 줄의 오른쪽 단추를 눌러 하나씩 마치면 됩니다.' },
  { target: 'now', title: '진행 강좌', body: '이번 학기 강좌입니다. 스마트리드 강좌에서 외부 도구를 한 번 누르면 여기에 자동으로 생깁니다. 강좌를 누르면 편집 화면으로 이동합니다.', note: '학생이 새로 제출하면 빨간 새 제출 표시가 붙습니다.' },
  { target: 'add', title: '강좌 추가', body: '스마트리드와 연결하지 않는 강좌나 지난 학기 기록은 여기서 직접 만듭니다.' },
  { target: 'profile', title: '소개', body: '첫 화면에 나오는 소개와 연구 분야, 약력, 사진을 고칩니다.' },
  { target: 'lti', title: '외부 도구 설정값', body: '새 학기 스마트리드 강좌에 붙여 넣을 값입니다. 복사를 누른 뒤 스마트리드 외부 도구 설정 칸에 붙여 넣습니다.', note: '자세한 순서는 사용 안내 4쪽에 그림으로 있습니다.' },
  { target: 'storage', title: '저장소와 백업', body: '올린 파일은 교수님 구글 드라이브에 저장됩니다. 사이트 내용은 매주 1회 드라이브에 자동으로 백업됩니다.' },
  { target: 'guide', title: '기능 안내와 화면 안내', body: '기능 안내에서 모든 기능의 위치를 볼 수 있습니다. 이 안내는 화면 안내 단추로 언제든 다시 볼 수 있습니다.' },
];

export function semesterOptions(center) {
  const y = Number(String(center).slice(0, 4)) || new Date().getFullYear();
  const out = [];
  for (let yy = y + 1; yy >= y - 6; yy--) for (const t of [2, 1]) out.push({ value: `${yy}-${t}`, label: `${yy}학년도 ${t}학기` });
  return out;
}

export default function AdminHome() {
  const { data, loading, error, reload } = useLoad(() => api.get('/admin/overview'), []);
  const { refresh } = useSession(); const nav = useNavigate(); const toast = useToast();
  const [nt, setNt] = useState(''); const [ns, setNs] = useState(null); const [school, setSchool] = useState('한림대학교'); const [busy, setBusy] = useState(false);
  const tour = useTour('admin-home', HOME_TOUR, !!data);
  if (loading && !data) return <PageBody><Loading lines={6} /></PageBody>;
  if (error) return <PageBody><ErrorView error={error} onRetry={reload} /></PageBody>;
  const d = data; const sem = ns || d.semester;
  const now = d.offerings.filter((o) => o.semester === d.semester); const past = d.offerings.filter((o) => o.semester !== d.semester);
  const create = async (e) => {
    e.preventDefault(); if (!nt.trim()) { toast('강좌명을 입력해 주세요.', true); return; }
    setBusy(true);
    try { const r = await api.post('/admin/offerings', { title: nt.trim(), semester: sem, school }); nav(`/admin/courses/${r.id}`); } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  };
  const logout = async () => { await api.post('/auth/logout'); await refresh(); nav('/'); };
  const backup = async () => { try { await api.post('/admin/backup/drive'); toast('백업되었습니다.'); reload(); } catch (e) { toast(e.message, true); } };
  return (
    <div className="page-fade">
      <PageHead title="관리" actions={<><button className="btn btn-quiet" onClick={tour.start}>화면 안내</button><Link className="btn btn-quiet" to="/admin/guide" data-tour="guide">기능 안내</Link><button className="btn btn-quiet" onClick={logout}>로그아웃</button></>}>
        <p className="t-small soft">{d.semesterLabel}</p>
      </PageHead>
      <PageBody>
        <div className="layout-2">
          <div className="stack-panels">
            <Checklist d={d} />
            <SmartleadArchive />
            <Panel title="진행 강좌" tour="now">{now.length === 0 ? <Empty>진행 강좌가 없습니다. 스마트리드 외부 도구를 한 번 누르면 자동으로 등록됩니다.</Empty> : <OfferingRows rows={now} />}</Panel>
            {past.length > 0 && <Panel title="과거 강좌"><OfferingRows rows={past} /></Panel>}
            <Panel title="강좌 추가" tour="add">
              <form className="stack-4" onSubmit={create}>
                <TextInput label="강좌명" value={nt} onChange={setNt} help="한림대 강좌는 스마트리드 강좌명과 같게 입력" />
                <SchoolField value={school} onChange={setSchool} />
                <Select label="학기" value={sem} onChange={setNs} options={semesterOptions(d.semester)} />
                <div><button className="btn btn-primary" disabled={busy}>추가</button></div>
              </form>
            </Panel>
          </div>
          <div className="stack-panels">
            <Panel title="소개" tour="profile"><div><Link className="btn btn-quiet" to="/admin/profile">소개 수정</Link></div></Panel>
            <Panel title="외부 도구 설정값" id="lti" tour="lti">
              <ol className="steps t-small">
                <li><span>강좌 편집에서 학습활동 더보기</span></li>
                <li><span>외부 도구 추가 후 더 보기</span></li>
                <li><span>아래 세 값 붙여넣기</span></li>
                <li><span>기동 컨테이너 새 창 선택</span></li>
                <li><span>저장 후 확인</span></li>
              </ol>
              <div className="kv"><span className="t-caption muted">기동 URL</span><CopyRow value={d.lti.launchUrl} /></div>
              <div className="kv"><span className="t-caption muted">소비자 키</span><CopyRow value={d.lti.consumerKey} /></div>
              <div className="kv"><span className="t-caption muted">공유 암호</span><p className="t-small soft">{d.lti.secretSet ? '교수님 보관용 메모의 값' : '미설정'}</p></div>
            </Panel>
            <Panel title="저장소와 백업" id="storage" tour="storage">
              <dl className="kv-list">
                <div><dt>저장 위치</dt><dd>{d.storage.connected ? '구글 드라이브' : d.storage.error ? '드라이브 연결 오류' : '서버 폴더 (시험용)'}</dd></div>
                <div><dt>마지막 백업</dt><dd>{d.lastBackup ? fmtDate(d.lastBackup) : '없음'}</dd></div>
                <div><dt>자동 백업</dt><dd>매주 1회</dd></div>
              </dl>
              <div className="row">
                {d.storage.folderUrl && <a className="btn btn-quiet btn-sm" href={d.storage.folderUrl} target="_blank" rel="noreferrer">드라이브 폴더</a>}
                <a className="btn btn-quiet btn-sm" href="/api/admin/backup">백업 파일 받기</a>
                {d.storage.connected && <button className="btn btn-quiet btn-sm" onClick={backup}>지금 백업</button>}
              </div>
            </Panel>
            {d.errors.length > 0 && <Panel title="최근 오류"><ul className="stack-1 t-small soft">{d.errors.map((e, i) => <li key={i}>{fmtDate(e.at)} {e.where_}</li>)}</ul></Panel>}
          </div>
        </div>
      </PageBody>
      {tour.node}
    </div>
  );
}

function OfferingRows({ rows }) {
  return (
    <div className="list-rows">
      {rows.map((o) => (
        <Link key={o.id} to={`/admin/courses/${o.id}`} className="list-row">
          <span className="stack-2">
            <span className="t-h3">{o.title}</span>
            <span className="tags">
              {o.pending > 0 && <span className="tag tag-red">새 제출 {o.pending}</span>}
              <span className={visTag[o.visibility]}>{visLabel[o.visibility]}</span>
              <span className="tag tag-plain">{o.semesterLabel}</span>
              <span className="tag tag-plain">{o.linked ? `수강생 ${o.learners}명` : '스마트리드 미연결'}</span>
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
