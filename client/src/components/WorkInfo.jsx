import { parseMembers } from '../lib/members.js';
import { nb, lines } from '../lib/lines.js';

// 작품 설명, 정보, 팀원을 구역으로 나눠 보여 준다
export default function WorkInfo({ w }) {
  const members = parseMembers(w.members);
  return (
    <div className="work-sections">
      {w.description && (
        <section className="work-section">
          <h3 className="t-label">소개</h3>
          {lines(w.description).map((p, i) => <p key={i} className="t-body long">{nb(p)}</p>)}
        </section>
      )}
      {(w.course_title || w.team_name) && (
        <section className="work-section">
          <h3 className="t-label">정보</h3>
          <dl className="work-facts">
            {w.course_title && <><dt>과목</dt><dd>{w.course_title}</dd></>}
            {w.team_name && <><dt>팀</dt><dd>{w.team_name}</dd></>}
          </dl>
        </section>
      )}
      {members.length > 0 && (
        <section className="work-section">
          <h3 className="t-label">팀원</h3>
          <ul className="work-members">
            {members.map((m, i) => (
              <li key={i}><span className="t-label">{m.name}</span>{(m.no || m.dept) && <span className="t-small muted">{[m.no, m.dept].filter(Boolean).join(' ')}</span>}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
