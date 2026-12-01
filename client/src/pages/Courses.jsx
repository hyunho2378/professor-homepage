import { api } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';
import { useSession } from '../lib/session.jsx';
import { visLabel } from '../lib/labels.js';
import { Loading, ErrorView } from '../components/ui.jsx';
import { PageHead, PageBody, Panel, Empty } from '../components/Page.jsx';
import CourseRow from '../components/CourseCard.jsx';

export { visLabel };

// 스마트리드처럼 학기별로 묶어 보여 줌(가장 최근 학기가 위)
export default function Courses() {
  const { me } = useSession();
  const { data, loading, error, reload } = useLoad(() => api.get('/courses'), [me.isAdmin, Object.keys(me.roles || {}).length]);
  const bySem = new Map();
  for (const s of data || []) for (const o of s.offerings) {
    if (!bySem.has(o.semester)) bySem.set(o.semester, { label: o.semesterLabel, rows: [] });
    bySem.get(o.semester).rows.push({ title: s.title, o });
  }
  const groups = [...bySem.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  return (
    <div className="page-fade">
      <PageHead title="강좌"><p className="t-small soft">학기별 강의자료와 학생 작품</p></PageHead>
      <PageBody>
        {loading ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : (
          <div className="stack-panels">
            {groups.length === 0 && <Panel><Empty>{me.isAdmin ? '등록된 강좌가 없습니다. 스마트리드 외부 도구를 한 번 누르면 자동으로 등록됩니다.' : '등록된 강좌가 없습니다. 수강생은 스마트리드 강좌에서 접속해 주세요.'}</Empty></Panel>}
            {groups.map(([sem, g]) => (
              <Panel key={sem} title={g.label}>
                <div className="list-rows">{g.rows.map(({ title, o }) => <CourseRow key={o.id} title={title} o={o} showSchool />)}</div>
              </Panel>
            ))}
          </div>
        )}
      </PageBody>
    </div>
  );
}
