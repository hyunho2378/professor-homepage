import { Link } from 'react-router-dom';
import { useSession } from '../lib/session.jsx';
import { api, fileUrl } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';
import { lines, nb } from '../lib/lines.js';
import { Loading } from '../components/ui.jsx';
import { PageBody, Panel, Empty } from '../components/Page.jsx';
import CourseRow from '../components/CourseCard.jsx';
import { WorkTile } from './Works.jsx';

// 첫 화면: 누구인지 한눈에, 그리고 이번 학기 강좌로 바로 이동
export default function Home() {
  const { me, profile } = useSession();
  const courses = useLoad(() => api.get('/courses'), [me.isAdmin, Object.keys(me.roles || {}).length]);
  const works = useLoad(() => api.get('/works'), []);
  if (!profile) return <PageBody><Loading lines={4} /></PageBody>;
  const all = (courses.data || []).flatMap((s) => s.offerings.map((o) => ({ ...o, title: s.title })));
  const sems = [...new Set(all.map((o) => o.semester))].sort().reverse();
  const current = all.filter((o) => o.semester === sems[0]);
  const prev = all.filter((o) => o.semester === sems[1]);
  const bySchool = (list) => { const m = new Map(); for (const o of list) { const k = o.school || '한림대학교'; if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return [...m.entries()]; };
  const intro = lines(profile.bio)[0];
  return (
    <div className="page-fade">
      <section className="hero">
        <div className="wrap hero-in">
          <div className="hero-text">
            {profile.headline && <p className="hero-kicker">{profile.headline}</p>}
            <h1 className="t-display">{profile.name_ko || '이름'}</h1>
            <p className="t-lead">{[profile.affiliation, profile.title].filter(Boolean).join(' ')}</p>
            {intro && <p className="t-body soft hero-intro">{nb(intro)}</p>}
            <div className="row">
              <Link className="btn btn-primary" to="/about">교수 소개</Link>
              <Link className="btn btn-quiet" to="/works">작품 보기</Link>
            </div>
          </div>
          {profile.photo_file_id && <img className="hero-photo" src={fileUrl(profile.photo_file_id, 800)} alt={`${profile.name_ko} 사진`} />}
        </div>
      </section>
      <PageBody>
        <div className="stack-panels home-courses">
          {me.isAdmin && !profile.bio && (
            <div className="panel"><div className="panel-body note-row"><p className="t-label">소개가 아직 입력되지 않았습니다.</p><Link className="btn btn-primary btn-sm" to="/admin/profile">소개 수정</Link></div></div>
          )}
          {(works.data || []).length > 0 && (
            <Panel title="작품" actions={<Link className="btn btn-text" to="/works">작품 모두 보기</Link>}>
              <div className="tiles">{[...works.data].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0)).slice(0, 6).map((w) => <WorkTile key={w.id} w={w} />)}</div>
            </Panel>
          )}
          <Panel title={current.length ? `${current[0].semesterLabel} 강좌` : '강좌'} actions={all.length > 0 && <Link className="btn btn-text" to="/courses">전체 강좌</Link>}>
            {courses.loading && !courses.data ? <Loading /> : current.length === 0 ? <Empty>공개된 강좌가 없습니다.</Empty> : bySchool(current).map(([school, list]) => (
              <div key={school} className="school-group">
                <h3 className="school-name">{school}</h3>
                <div className="list-rows">{list.map((o) => <CourseRow key={o.id} title={o.title} o={o} />)}</div>
              </div>
            ))}
          </Panel>
          {prev.length > 0 && (
            <Panel title={`${prev[0].semesterLabel} 강좌`}>
              {bySchool(prev).map(([school, list]) => (
                <div key={school} className="school-group">
                  <h3 className="school-name">{school}</h3>
                  <div className="list-rows">{list.map((o) => <CourseRow key={o.id} title={o.title} o={o} />)}</div>
                </div>
              ))}
            </Panel>
          )}
        </div>
      </PageBody>
    </div>
  );
}
