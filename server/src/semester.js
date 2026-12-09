// 날짜로 학기를 정함. 2월~7월은 1학기, 8월~다음 해 1월은 2학기
export function semesterOf(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 3600 * 1000);
  const y = kst.getUTCFullYear(); const m = kst.getUTCMonth() + 1;
  if (m === 1) return `${y - 1}-2`;
  if (m >= 2 && m <= 7) return `${y}-1`;
  return `${y}-2`;
}

// "서비스디자인 (713031-01)" 에서 과목명과 분반 코드를 나눔. "[2026-2] 과목" 처럼 학기가 붙은 이름도 처리
export function parseCourseTitle(raw = '') {
  let title = String(raw).trim();
  let semester = null;
  const sm = title.match(/^\[?\s*(20\d{2})\s*[-.]\s*([12])\s*(?:학기)?\s*\]?\s*/);
  if (sm) { semester = `${sm[1]}-${sm[2]}`; title = title.slice(sm[0].length).trim(); }
  let section = '';
  const cm = title.match(/\s*\(([0-9A-Za-z]{3,}-[0-9A-Za-z]{1,3})\)\s*$/);
  if (cm) { section = cm[1]; title = title.slice(0, cm.index).trim(); }
  return { title: title || String(raw).trim() || '이름 없는 과목', section, semester };
}

export function semesterLabel(s = '') {
  const m = String(s).match(/^(\d{4})-([12])$/);
  return m ? `${m[1]}학년도 ${m[2]}학기` : s;
}

// 스마트리드 2026-2학기 1주차가 9월 1일에 시작하는 방식과 같게 기본 개강일을 정함
export function defaultStart(semester = '') {
  const m = String(semester).match(/^(\d{4})-([12])$/);
  if (!m) return null;
  return m[2] === '1' ? `${m[1]}-03-02` : `${m[1]}-09-01`;
}
export const WEEKS = 16;

// 스마트리드에서 처음 보는 강좌의 학기. 1월에 여는 강좌는 다가올 1학기, 7월에 여는 강좌는 다가올 2학기로 봄
export function semesterForNewCourse(date = new Date()) {
  const kst = new Date(date.getTime() + 9 * 3600 * 1000);
  const y = kst.getUTCFullYear(); const m = kst.getUTCMonth() + 1;
  if (m === 1) return `${y}-1`;
  if (m === 7) return `${y}-2`;
  return semesterOf(date);
}

// 과목명 비교용. 띄어쓰기와 문장부호, 대소문자 차이는 같은 과목으로 봄
export const normTitle = (s = '') => String(s).toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]/g, '');
