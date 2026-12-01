import { Link } from 'react-router-dom';
import { useSession } from '../lib/session.jsx';
import { fileUrl } from '../lib/api.js';
import { lines, nb } from '../lib/lines.js';
import { Loading } from '../components/ui.jsx';
import { PageHead, PageBody } from '../components/Page.jsx';

// 교수 소개: 한 장짜리 이력서처럼 위에서 아래로 읽는 화면
const SECTIONS = [
  ['teaching', '강의'],
  ['education', '학력'],
  ['career', '경력'],
  ['books', '저서'],
  ['activities', '주요 활동'],
  ['research', '연구 분야'],
];

export default function About() {
  const { me, profile } = useSession();
  if (!profile) return <PageBody><Loading lines={6} /></PageBody>;
  const bio = lines(profile.bio);
  return (
    <div className="page-fade">
      <PageHead title="교수 소개" actions={me.isAdmin && <Link className="btn btn-quiet" to="/admin/profile">소개 수정</Link>} />
      <PageBody>
        <article className="panel about">
          <header className="about-head">
            {profile.photo_file_id && <img className="about-photo" src={fileUrl(profile.photo_file_id, 800)} alt={`${profile.name_ko} 사진`} />}
            <div className="about-id">
              {profile.headline && <p className="hero-kicker">{profile.headline}</p>}
              <h2 className="t-h1">{profile.name_ko}{profile.name_en && <span className="about-en">{profile.name_en}</span>}</h2>
              <p className="t-lead">{[profile.affiliation, profile.title].filter(Boolean).join(' ')}</p>
              {profile.email && <a className="link t-body" href={`mailto:${profile.email}`}>{profile.email}</a>}
              {profile.links?.length > 0 && <div className="row">{profile.links.map((l, i) => <a key={i} className="link t-body" href={l.url} target="_blank" rel="noreferrer">{l.label}</a>)}</div>}
            </div>
          </header>
          {bio.length > 0 && (
            <section className="about-sec">
              <h3 className="about-title">소개</h3>
              <div className="about-body">{bio.map((p, i) => <p key={i} className="t-body long">{nb(p)}</p>)}</div>
            </section>
          )}
          {SECTIONS.map(([key, label]) => {
            const items = lines(profile[key]);
            if (!items.length) return null;
            return (
              <section key={key} className="about-sec">
                <h3 className="about-title">{label}</h3>
                <ul className="about-list">{items.map((t, i) => <li key={i} className="t-body">{nb(t)}</li>)}</ul>
              </section>
            );
          })}
        </article>
      </PageBody>
    </div>
  );
}
