import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';
import { useSession } from '../lib/session.jsx';
import { visLabel, visTag, subStatus, subTag } from '../lib/labels.js';
import { weekRange, currentWeekIndex, weekLabel } from '../lib/weeks.js';
import { Loading, ErrorView, TextInput, FileDrop, useToast, useConfirm, fmtSize, fmtDate } from '../components/ui.jsx';
import { MaterialLink } from '../components/Materials.jsx';
import { WorkGrid } from '../components/Works.jsx';
import { PageHead, PageBody, Panel, Empty } from '../components/Page.jsx';
import SubmitForm from '../components/SubmitForm.jsx';
import { nb } from '../lib/lines.js';
import { useTour } from '../components/Tour.jsx';

const LEARNER_TOUR = [
  { target: 'toc', title: '목차', body: '눌러서 원하는 구역으로 바로 이동합니다.' },
  { target: 'now', title: '이번주 강의', body: '오늘 날짜에 맞는 주차가 맨 위에 보입니다.' },
  { target: 'weeks', title: '주차 별 학습 활동', body: '강의자료 이름을 누르면 파일이 열리거나 내려받아집니다.' },
  { target: 'submit', title: '작품 제출', body: '제목을 쓰고 파일을 올리거나 URL을 넣은 뒤 제출을 누릅니다. 교수님이 공개하면 학생 작품에 보입니다.', note: '파일 하나는 30MB까지, 한 번에 10개까지 올라갑니다.' },
  { target: 'mine', title: '제출 현황', body: '제출한 작품의 상태를 봅니다. 교수님이 공개하기 전에는 직접 삭제할 수 있습니다.' },
];
const PROF_TOUR = [
  { target: 'edit', title: '편집', body: '이 강좌의 주차와 강의자료, 제출물을 고치는 화면으로 이동합니다.' },
  { target: 'toc', title: '목차', body: '학생에게도 같은 목차가 보입니다. 내용이 있는 주차만 나옵니다.' },
  { target: 'weeks', title: '주차 별 학습 활동', body: '스마트리드와 같은 주차 이름과 날짜로 보입니다.' },
];

export default function Course() {
  const { id } = useParams();
  const { me } = useSession();
  const { data: c, loading, error, reload } = useLoad(() => api.get(`/offerings/${id}`), [id, me.isAdmin]);
  const learnerTour = useTour('course-learner', LEARNER_TOUR, !!c && c.role === 'learner');
  const profTour = useTour('course-prof', PROF_TOUR, !!c && me.isAdmin);
  const tour = me.isAdmin ? profTour : learnerTour;
  if (loading && !c) return <PageBody><Loading lines={5} /></PageBody>;
  if (error) {
    if (error.status === 403) return (
      <div className="page-fade">
        <PageHead crumb={[{ label: '강좌 목록', to: '/courses' }]} title={error.data?.title || '강좌'} tags={error.data?.semesterLabel && <span className="tag tag-plain">{error.data.semesterLabel}</span>} />
        <PageBody><Panel><p className="t-body">{error.message}</p></Panel></PageBody>
      </div>
    );
    return <PageBody><ErrorView error={error} onRetry={reload} /></PageBody>;
  }
  const loose = c.materials.filter((m) => !m.week_id);
  const isLearner = c.role === 'learner';
  const weeks = c.weeks.map((w, i) => ({ ...w, i, mats: c.materials.filter((m) => m.week_id === w.id) }));
  const nowIdx = currentWeekIndex(c.startsOn, weeks.length);
  const filled = weeks.filter((w) => w.title || w.body || w.mats.length);
  const nowWeek = nowIdx >= 0 && (weeks[nowIdx].title || weeks[nowIdx].body || weeks[nowIdx].mats.length) ? weeks[nowIdx] : null;
  return (
    <div className="page-fade">
      <PageHead crumb={[{ label: '강좌 목록', to: '/courses' }]} title={c.title}
        tags={<><span className="tag tag-plain">{c.semesterLabel}</span>{c.visibility !== 'public' && <span className={visTag[c.visibility]}>{visLabel[c.visibility]}</span>}</>}
        actions={<>{(me.isAdmin || c.role) && <button className="btn btn-quiet" onClick={tour.start}>화면 안내</button>}{me.isAdmin && <Link className="btn btn-primary" to={`/admin/courses/${c.id}`} data-tour="edit">편집</Link>}</>}>
        {c.summary && <p className="t-body soft pre">{c.summary}</p>}
      </PageHead>
      <PageBody>
        <div className="layout-2 side-left">
          <div className="side-nav-wrap">
            <Panel title="목차" as="nav" tour="toc">
              <div className="toc">
                <a className="toc-top" href="#overview">강의 개요</a>
                {nowWeek && <a className="toc-top" href="#now">이번주 강의</a>}
                {filled.length > 0 && (
                  <div className="toc-group">
                    <a className="toc-top" href="#weeks">주차 별 학습 활동</a>
                    <div className="toc-sub">
                      {filled.map((w) => <a key={w.id} href={`#w${w.i + 1}`}><span className="toc-week">{weekLabel(w.i)}</span><span className="toc-name" title={w.title || ''}>{nb(w.title || '주제 미입력')}</span></a>)}
                    </div>
                  </div>
                )}
                {c.works.length > 0 && <a className="toc-top" href="#works">학생 작품</a>}
                {isLearner && <a className="toc-top" href="#submit">작품 제출</a>}
              </div>
            </Panel>
          </div>
          <div className="stack-panels">
            <Panel title="강의 개요" id="overview">
              {c.description ? <p className="t-body pre long">{c.description}</p> : <Empty>등록된 강의 개요가 없습니다.</Empty>}
              {loose.length > 0 && <div className="mats">{loose.map((m) => <MaterialLink key={m.id} m={m} />)}</div>}
            </Panel>
            {nowWeek && <Panel title="이번주 강의" id="now" tour="now"><WeekBlock w={nowWeek} startsOn={c.startsOn} /></Panel>}
            <Panel title="주차 별 학습 활동" id="weeks" tour="weeks">
              {filled.length === 0 ? <Empty>등록된 학습 활동이 없습니다.</Empty> : <div className="week-list">{filled.map((w) => <WeekBlock key={w.id} w={w} startsOn={c.startsOn} id={`w${w.i + 1}`} />)}</div>}
            </Panel>
            {c.works.length > 0 && <Panel title="학생 작품" id="works"><WorkGrid works={c.works} /></Panel>}
            {isLearner && <Submit offeringId={c.id} mine={c.myWorks} onDone={reload} assignments={c.assignments || []} />}
          </div>
        </div>
      </PageBody>
      {tour.node}
    </div>
  );
}

function WeekBlock({ w, startsOn, now, id }) {
  return (
    <article className="week-item" id={id}>
      <h3 className="week-head">{weekLabel(w.i)} [{weekRange(startsOn, w.i)}]</h3>
      {w.title && <p className="t-label">{nb(w.title)}</p>}
      {w.body && <p className="t-body soft pre">{nb(w.body)}</p>}
      {w.mats.length > 0 && <div className="mats">{w.mats.map((m) => <MaterialLink key={m.id} m={m} />)}</div>}
    </article>
  );
}


function Submit({ offeringId, mine, onDone, assignments = [] }) {
  const toast = useToast(); const confirm = useConfirm();
  const [f, setF] = useState({ title: '', members: '', description: '', link_url: '' });
  const [files, setFiles] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState({});
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const send = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.title.trim()) er.title = '제목을 입력해 주세요.';
    if (!files.length && !f.link_url.trim()) er.files = '첨부파일이나 URL 중 하나는 필요합니다.';
    const big = files.find((x) => x.size > 30 * 1024 * 1024); if (big) er.files = `${big.name} 파일이 30MB를 넘습니다.`;
    setErr(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v)); files.forEach((x) => fd.append('files', x));
      await api.post(`/offerings/${offeringId}/submissions`, fd);
      setF({ title: '', members: '', description: '', link_url: '' }); setFiles([]);
      toast('제출되었습니다.'); onDone();
    } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  };
  const remove = async (w) => {
    if (!(await confirm({ title: '제출물 삭제', body: `${w.title} 제출 기록을 삭제합니다.`, ok: '삭제', danger: true }))) return;
    try { await api.del(`/submissions/${w.id}`); toast('삭제되었습니다.'); onDone(); } catch (e) { toast(e.message, true); }
  };
  return (
    <>
    <Panel title="작품 제출" id="submit" tour="submit">
      <SubmitForm offeringId={offeringId} onDone={onDone} assignments={assignments} />
    </Panel>
      {mine.length > 0 && (
        <Panel title="제출 현황" tour="mine">
          <div className="list-rows">{mine.map((w) => (
            <div key={w.id} className="list-row">
              <span className="stack-2"><span className="t-label">{w.title}</span><span className="tags"><span className={subTag[w.status]}>{subStatus[w.status]}</span><span className="tag tag-plain">{fmtDate(w.created_at)}</span>{assignments.find((a) => a.id === w.assignment_id) && <span className="tag tag-plain">{assignments.find((a) => a.id === w.assignment_id).title}</span>}</span></span>
              {w.status !== 'published' && <button className="btn btn-text btn-sm" onClick={() => remove(w)}>삭제</button>}
            </div>
          ))}</div>
        </Panel>
      )}
    </>
  );
}
