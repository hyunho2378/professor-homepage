import { Link } from 'react-router-dom';
import { visLabel, visTag } from '../lib/labels.js';
import { nb } from '../lib/lines.js';

// 스마트리드 나의강좌 목록과 같은 한 줄 구성: 강좌명과 학기, 공개여부
export default function CourseRow({ title, o, showSemester = false, showSchool = false }) {
  return (
    <Link to={`/courses/${o.id}`} className="list-row">
      <span className="stack-2">
        <span className="t-h3">{nb(title)}</span>
        {o.summary && <span className="t-small soft">{nb(o.summary)}</span>}
        {(showSemester || showSchool || o.visibility !== 'public') && (
          <span className="tags">
            {showSchool && o.school && <span className="tag tag-plain">{o.school}</span>}
            {showSemester && <span className="tag tag-plain">{o.semesterLabel}</span>}
            {o.visibility !== 'public' && <span className={visTag[o.visibility]}>{visLabel[o.visibility]}</span>}
          </span>
        )}
      </span>
    </Link>
  );
}
