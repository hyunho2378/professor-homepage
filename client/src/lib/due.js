// 마감 시각 표시: "12월 10일(목) 23:59까지"
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export function dueText(due) {
  if (!due) return '마감 없음';
  const d = new Date(due);
  const k = new Date(d.getTime() + 9 * 3600 * 1000); // 한국 시각
  const hh = String(k.getUTCHours()).padStart(2, '0'); const mm = String(k.getUTCMinutes()).padStart(2, '0');
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${DAYS[k.getUTCDay()]}) ${hh}:${mm}까지`;
}
export const isPast = (due) => !!due && new Date(due) < new Date();
export function dueParts(due) {
  if (!due) return { due_date: '', due_time: '23:59' };
  const k = new Date(new Date(due).getTime() + 9 * 3600 * 1000).toISOString();
  return { due_date: k.slice(0, 10), due_time: k.slice(11, 16) };
}
