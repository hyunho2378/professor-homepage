import { Link } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useLoad } from '../../lib/useLoad.js';
import { PageHead, PageBody, Panel } from '../../components/Page.jsx';

// 사이트에 있는 기능을 전부 한 화면에 모은 안내. 누가 쓰는지와 어디에 있는지, 바로가기
const groups = (firstId) => [
  { title: '교수님 기능', items: [
    { name: '스마트리드에서 바로 로그인', where: '스마트리드 강좌 외부 도구', note: '비밀번호 없이 관리 권한으로 접속' },
    { name: '강좌 자동 등록', where: '외부 도구 첫 접속', note: '학기와 강좌명을 스마트리드에서 받아 생성' },
    { name: '강좌 추가', where: '관리 화면 강좌 추가', note: '스마트리드 밖 강좌도 직접 등록', to: '/admin' },
    { name: '주차 추가와 순서 변경', where: '편집 화면 주차 별 학습 활동', to: firstId && `/admin/courses/${firstId}` },
    { name: '파일 추가', where: '편집 화면 주차 아래', note: '파일당 최대 30MB 교수님 드라이브에 저장', to: firstId && `/admin/courses/${firstId}` },
    { name: 'URL링크 추가', where: '편집 화면 주차 아래', note: '큰 영상과 외부 자료', to: firstId && `/admin/courses/${firstId}` },
    { name: '공개여부 설정', where: '편집 화면 강좌 설정', note: '전체 공개 수강생 공개 비공개', to: firstId && `/admin/courses/${firstId}` },
    { name: '가져오기', where: '편집 화면 오른쪽', note: '지난 학기 주차와 강의자료 복사', to: firstId && `/admin/courses/${firstId}` },
    { name: '제출물 공개', where: '편집 화면 제출물', note: '공개한 작품만 학생 작품에 표시', to: firstId && `/admin/courses/${firstId}#subs` },
    { name: '소개 수정', where: '관리 화면 소개', note: '소개와 연구 분야 약력 사진 링크', to: '/admin/profile' },
  ] },
  { title: '학생 기능', items: [
    { name: '회원가입 없이 접속', where: '스마트리드 강좌 외부 도구', note: '학번과 이름 자동 연결' },
    { name: '강의자료 열람', where: '강좌 화면 주차 별 학습 활동', to: firstId && `/courses/${firstId}` },
    { name: '작품 제출과 삭제', where: '강좌 화면 작품 제출', note: '교수님 공개 전까지 본인이 삭제 가능' },
    { name: '학생 작품 감상', where: '강좌 화면 학생 작품', to: firstId && `/courses/${firstId}#works` },
  ] },
  { title: '자동 기능', items: [
    { name: '드라이브 폴더 정리', where: '교수님 홈페이지 자료 폴더', note: '학기와 강좌별 폴더 자동 생성' },
    { name: '매주 백업', where: '사이트 백업 폴더', note: '사이트 내용 전체를 파일로 저장' },
    { name: '장애 알림', where: '업타임로봇', note: '홈페이지가 멈추면 메일 발송' },
    { name: '오류 기록', where: '관리 화면 최근 오류', note: '관리 도우미 확인용' },
  ] },
];

export default function AdminGuide() {
  const ov = useLoad(() => api.get('/admin/overview'), []);
  const firstId = ov.data?.offerings?.[0]?.id;
  return (
    <div className="page-fade">
      <PageHead crumb={[{ label: '관리', to: '/admin' }]} title="기능 안내"><p className="t-small soft">홈페이지 기능 전체와 위치</p></PageHead>
      <PageBody>
        <div className="stack-panels">
          {groups(firstId).map((g) => (
            <Panel key={g.title} title={g.title} actions={<span className="t-small soft">{g.items.length}개</span>}>
              <ul className="feature-group">
                {g.items.map((it) => (
                  <li key={it.name} className="feature">
                    <span className="stack-1">
                      <span className="t-label">{it.name}</span>
                      <span className="t-small feature-where">{it.where}</span>
                      {it.note && <span className="t-small soft">{it.note}</span>}
                    </span>
                    {it.to && <Link className="btn btn-quiet btn-sm" to={it.to}>바로가기</Link>}
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      </PageBody>
    </div>
  );
}
