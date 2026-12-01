// 화면 용어는 스마트리드(무들) 한국어 화면과 같은 말을 쓴다
export const visLabel = { public: '전체 공개', members: '수강생 공개', hidden: '비공개' };
export const visTag = { public: 'tag tag-plain', members: 'tag tag-plain', hidden: 'tag tag-plain' };
export const matVisLabel = { public: '전체 공개', members: '수강생 공개' };
export const subStatus = { submitted: '미확인', published: '공개', hidden: '비공개' };
export const subTag = { submitted: 'tag tag-red tag-status', published: 'tag tag-blue tag-status', hidden: 'tag tag-status' };
export function extOf(m) {
  if (m.kind === 'link') return 'URL';
  const n = (m.file_name || m.name || '').split('.');
  const e = n.length > 1 ? n.pop().toUpperCase() : '';
  return e && e.length <= 5 ? e : '파일';
}
