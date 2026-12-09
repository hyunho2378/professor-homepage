// 색과 글자, 간격, 그림자, 움직임은 모두 여기서만 정한다. 화면 코드는 CSS 변수로만 쓴다.
export const tokens = {
  color: {
    ink: '#111318', ink2: '#2A2E37', ink3: '#4A4F5A',
    paper: '#FFFFFF', bg: '#F4F5F7', surface: '#F4F5F7', surface2: '#E9EBEF',
    blue: '#005BAC', blueStrong: '#002870', navy: '#002870', blueOn: '#FFFFFF',
    red: '#E5132A', redOn: '#FFFFFF',
    focus: '#005BAC', scrim: 'rgba(20,24,36,0.48)',
  },
  font: { sans: "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif" },
  // 스마트리드(본문 14px, 행간 21px, 제목 30px)와 구글 캘린더(본문 14px, 제목 28px) 실측을 기준으로 정한 크기
  type: {
    display: { size: '2.25rem', line: '1.25', track: '-0.025em', weight: 800 },
    h1: { size: '1.75rem', line: '1.3', track: '-0.02em', weight: 750 },
    h2: { size: '1.25rem', line: '1.35', track: '-0.012em', weight: 700 },
    h3: { size: '1rem', line: '1.45', track: '-0.006em', weight: 650 },
    lead: { size: '1rem', line: '1.6', track: '-0.008em', weight: 450 },
    body: { size: '0.9375rem', line: '1.6', track: '-0.006em', weight: 400 },
    small: { size: '0.875rem', line: '1.5', track: '0.006em', weight: 450 },
    caption: { size: '0.75rem', line: '1.4', track: '0.01em', weight: 600 },
    label: { size: '0.875rem', line: '1.4', track: '-0.006em', weight: 650 },
    button: { size: '0.875rem', line: '1.2', track: '0.006em', weight: 650 },
    mono: { size: '0.8125rem', line: '1.5', track: '0.01em', weight: 450 },
  },
  space: { 1: '0.25rem', 2: '0.5rem', 3: '0.75rem', 4: '1rem', 5: '1.25rem', 6: '1.5rem', 8: '2rem', 10: '2.5rem', 12: '3rem', 16: '4rem' },
  // 스마트리드 구역 안쪽 여백(35px 28px)에 맞춘 판 여백
  layout: { max: '1280px', gutter: 'clamp(1rem, 0.5rem + 2.4vw, 2rem)', header: '3.75rem', panelX: 'clamp(1.25rem, 0.9rem + 1vw, 1.75rem)', panelY: 'clamp(1.25rem, 1rem + 0.8vw, 1.75rem)', gap: '1.25rem' },
  radius: '8px',
  shadow: {
    0: 'none',
    1: '0 1px 2px rgba(17,19,24,0.06), 0 1px 3px rgba(17,19,24,0.05)',
    2: '0 2px 6px rgba(17,19,24,0.08), 0 8px 20px rgba(17,19,24,0.08)',
    3: '0 4px 10px rgba(17,19,24,0.10), 0 16px 40px rgba(17,19,24,0.14)',
  },
  motion: { fast: '140ms', base: '220ms', slow: '360ms', ease: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
  z: { header: 20, toast: 60, dialog: 50 },
};

export function applyTokens(root = document.documentElement) {
  const t = tokens; const set = (k, v) => root.style.setProperty(k, v);
  for (const [k, v] of Object.entries(t.color)) set(`--c-${k}`, v);
  set('--font', t.font.sans);
  for (const [k, v] of Object.entries(t.type)) { set(`--t-${k}-size`, v.size); set(`--t-${k}-line`, v.line); set(`--t-${k}-track`, v.track); set(`--t-${k}-weight`, String(v.weight)); }
  for (const [k, v] of Object.entries(t.space)) set(`--s-${k}`, v);
  for (const [k, v] of Object.entries(t.layout)) set(`--l-${k}`, v);
  set('--r', t.radius);
  for (const [k, v] of Object.entries(t.shadow)) set(`--e${k}`, v);
  for (const [k, v] of Object.entries(t.motion)) set(`--m-${k}`, v);
  for (const [k, v] of Object.entries(t.z)) set(`--z-${k}`, String(v));
}
