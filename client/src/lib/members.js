// 팀원 칸을 한 줄에 한 명으로 나눈다. 한 줄 형식은 "학번 이름 학과". 쉼표로 이은 예전 입력도 나눠 읽는다
export function parseMembers(text = '') {
  return String(text).split(/\n|,(?=\s*\d{6,})/).map((s) => s.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(\d{6,10})\s+(\S+)\s*(.*)$/);
    return m ? { no: m[1], name: m[2], dept: m[3] } : { no: '', name: line, dept: '' };
  });
}
