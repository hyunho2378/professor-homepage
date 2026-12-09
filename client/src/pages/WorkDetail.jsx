import { Link, useParams } from 'react-router-dom';
import { api, fileUrl } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';
import { nb, lines } from '../lib/lines.js';
import { Loading, ErrorView } from '../components/ui.jsx';
import { PageHead, PageBody } from '../components/Page.jsx';
import { coverOf } from './Works.jsx';
import VideoPlayer, { isVideo } from '../components/VideoPlayer.jsx';

export default function WorkDetail() {
  const { id } = useParams();
  const { data: w, loading, error, reload } = useLoad(() => api.get(`/works/${id}`), [id]);
  if (loading && !w) return <PageBody><Loading lines={6} /></PageBody>;
  if (error) return <PageBody><ErrorView error={error} onRetry={reload} /></PageBody>;
  const cover = coverOf(w);
  const imgs = (w.files || []).filter((f) => /^image\//.test(f.mime));
  const ordered = cover && /^image\//.test(cover.mime) ? [cover, ...imgs.filter((f) => f.id !== cover.id)] : imgs;
  const videos = (w.files || []).filter(isVideo);
  const others = (w.files || []).filter((f) => !/^image\//.test(f.mime) && !isVideo(f));
  return (
    <div className="page-fade">
      <PageHead crumb={[{ label: '작품', to: '/works' }]} title={nb(w.title)}>
        <p className="t-small soft">{[w.school, w.course_title, w.semesterLabel].filter(Boolean).join(' ')}</p>
      </PageHead>
      <PageBody>
        <article className="panel work-page">
          <div className="work-info">
            {w.members && <p className="t-label">{w.members}</p>}
            {lines(w.description).map((p, i) => <p key={i} className="t-body long">{nb(p)}</p>)}
            <div className="row">
              {w.link_url && <a className="btn btn-primary" href={w.link_url} target="_blank" rel="noreferrer">작품 보러 가기</a>}
              {others.map((f) => <a key={f.id} className="btn btn-quiet" href={fileUrl(f.id)} target="_blank" rel="noreferrer">{f.name}</a>)}
              <Link className="btn btn-text" to={`/courses/${w.offering_id}`}>강좌 보기</Link>
            </div>
          </div>
          {videos.map((f) => <VideoPlayer key={f.id} f={f} />)}
          {ordered.map((f) => <img key={f.id} className="work-shot" src={fileUrl(f.id, 1800)} alt={f.name} />)}
        </article>
      </PageBody>
    </div>
  );
}
