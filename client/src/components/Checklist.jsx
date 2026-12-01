import { Link } from 'react-router-dom';
import { Panel } from './Page.jsx';

// 관리 화면 시작 점검. 사이트 기능 전체를 순서대로 보여 주고 각 줄에서 바로 이동
export default function Checklist({ d }) {
  const c = d.counts || {}; const firstId = d.offerings[0]?.id;
  const items = [
    { name: '소개 입력', done: !!d.profile?.bio, desc: '소개와 연구 분야 약력', to: '/admin/profile', go: '소개 수정' },
    { name: '스마트리드 연결', done: c.linked > 0, desc: '강좌에 외부 도구 추가', href: '#lti', go: '설정값 보기' },
    { name: '드라이브 연결', done: !!d.storage?.connected, desc: '첨부파일 저장 위치', href: '#storage', go: '상태 보기' },
    { name: '주차 등록', done: c.weeks > 0, desc: '주차 별 학습 활동 작성', to: firstId ? `/admin/courses/${firstId}` : null, go: '편집' },
    { name: '강의자료 등록', done: c.materials > 0, desc: '파일 추가와 URL링크 추가', to: firstId ? `/admin/courses/${firstId}` : null, go: '편집' },
    { name: '학생 작품 공개', done: c.published > 0, desc: `제출물 ${c.submissions || 0}건 중 공개 ${c.published || 0}건`, to: firstId ? `/admin/courses/${firstId}#subs` : null, go: '제출물' },
    { name: '백업', done: !!d.lastBackup, desc: '매주 1회 드라이브 자동 백업', href: '#storage', go: '백업 보기' },
  ];
  const doneN = items.filter((i) => i.done).length;
  return (
    <Panel title="시작 점검" tour="check" actions={<span className="t-small soft">{items.length}개 중 {doneN}개 완료</span>}>
      <ul className="checks">
        {items.map((it) => (
          <li key={it.name} className="check">
            <span className={it.done ? 'tag tag-blue tag-status' : 'tag tag-red tag-status'}>{it.done ? '완료' : '미완료'}</span>
            <span className="stack-1"><span className="t-label">{it.name}</span><span className="t-small soft">{it.desc}</span></span>
            {it.to ? <Link className="btn btn-quiet btn-sm" to={it.to}>{it.go}</Link> : it.href ? <a className="btn btn-quiet btn-sm" href={it.href}>{it.go}</a> : <span className="t-small muted">강좌 등록 후</span>}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
