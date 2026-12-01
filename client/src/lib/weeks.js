// 스마트리드 표기와 같은 "9월01일 - 9월07일" 주차 기간
const pad = (n) => String(n).padStart(2, '0');
const parse = (s) => { const [y, m, d] = String(s || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : null; };
export function weekRange(startsOn, index) {
  const s = parse(startsOn); if (!s) return '';
  const a = new Date(s); a.setDate(a.getDate() + index * 7);
  const b = new Date(a); b.setDate(b.getDate() + 6);
  return `${a.getMonth() + 1}월${pad(a.getDate())}일 - ${b.getMonth() + 1}월${pad(b.getDate())}일`;
}
export function currentWeekIndex(startsOn, count, today = new Date()) {
  const s = parse(startsOn); if (!s) return -1;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const i = Math.floor((t - s) / (7 * 86400000));
  return i >= 0 && i < count ? i : -1;
}
export const weekLabel = (i) => `${i + 1}주차`;
