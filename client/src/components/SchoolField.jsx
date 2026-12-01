import { Segmented, TextInput } from './ui.jsx';

// 강의하는 학교. 자주 쓰는 세 곳은 눌러서 고르고, 그 밖의 학교는 직접 입력
export const SCHOOLS = ['한림대학교', '동덕여자대학교', '고려대학교 대학원'];

export default function SchoolField({ value, onChange }) {
  const preset = SCHOOLS.includes(value);
  const seg = preset ? value : '__other';
  return (
    <div className="field">
      <span className="field-label">학교</span>
      <Segmented value={seg} onChange={(v) => onChange(v === '__other' ? '' : v)}
        options={[...SCHOOLS.map((s) => ({ value: s, label: s })), { value: '__other', label: '기타' }]} />
      {!preset && <TextInput label="학교 이름" value={value} onChange={onChange} placeholder="예: 한국예술종합학교" />}
    </div>
  );
}
