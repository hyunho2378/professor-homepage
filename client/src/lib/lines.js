// 관리 화면에서 한 줄에 하나씩 적은 글을 목록으로 바꿈
export const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
// K-콘텐츠처럼 붙임표로 이은 낱말이 줄 끝에서 갈라지지 않게 줄바꿈 없는 붙임표로 바꿈
export const nb = (s) => String(s || '').replace(/([A-Za-z0-9])-(?=[가-힣A-Za-z0-9])/g, '$1\u2011');
