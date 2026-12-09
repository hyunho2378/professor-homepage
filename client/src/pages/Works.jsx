import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fileUrl } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';
import { useSession } from '../lib/session.jsx';
import { nb } from '../lib/lines.js';
import { Loading, ErrorView, Segmented } from '../components/ui.jsx';
import { PageHead, PageBody, Panel, Empty } from '../components/Page.jsx';

export const coverOf = (w) => (w.files || []).find((f) => f.id === w.cover_file_id) || (w.files || []).find((f) => /^image\//.test(f.mime)) || (w.files || []).find((f) => /^video\//.test(f.mime));

export function WorkTile({ w }) {
  const img = coverOf(w);
  return (
    <Link to={`/works/${w.id}`} className="tile">
      {img ? <img className="tile-img" src={fileUrl(img.id, 900)} alt="" loading="lazy" /> : <span className="tile-img tile-blank">{nb(w.course_title)}</span>}
      <span className="tile-title">{nb(w.title)}</span>
      <span className="tile-meta">{w.course_title} {w.semesterLabel}</span>
    </Link>
  );
}

// 교수님 수업에서 나온 학생 작품 모음. 학기로만 골라 봄
export default function Works() {
  const { me } = useSession();
  const { data, loading, error, reload } = useLoad(() => api.get('/works'), []);
  const [sem, setSem] = useState('all');
  const list = data || [];
  const sems = [...new Set(list.map((w) => w.semester))].sort().reverse();
  const shown = sem === 'all' ? list : list.filter((w) => w.semester === sem);
  return (
    <div className="page-fade">
      <PageHead title="작품"><p className="t-small soft">수업에서 학생들이 만든 작품</p></PageHead>
      <PageBody>
        {loading && !data ? <Loading /> : error ? <ErrorView error={error} onRetry={reload} /> : (
          <Panel>
            {sems.length > 1 && <Segmented value={sem} onChange={setSem} options={[{ value: 'all', label: `전체 ${list.length}` }, ...sems.map((s) => ({ value: s, label: list.find((w) => w.semester === s).semesterLabel }))]} />}
            {shown.length === 0 ? <Empty>{me.isAdmin ? '아직 작품 모음에 보이는 작품이 없습니다. 강좌 편집의 제출물에서 공개를 누르면 여기에 올라옵니다.' : '아직 공개된 작품이 없습니다.'}</Empty> : (
              <div className="tiles">{shown.map((w) => <WorkTile key={w.id} w={w} />)}</div>
            )}
          </Panel>
        )}
      </PageBody>
    </div>
  );
}
