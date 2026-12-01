import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fileUrl } from '../../lib/api.js';
import { useSession } from '../../lib/session.jsx';
import { TextInput, FileDrop, useToast, Loading } from '../../components/ui.jsx';
import { PageHead, PageBody, Panel } from '../../components/Page.jsx';

export default function AdminProfile() {
  const { profile, refresh } = useSession(); const toast = useToast();
  const [f, setF] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile && !f) setF({ ...profile, links: profile.links || [] }); }, [profile, f]);
  if (!f) return <PageBody><Loading /></PageBody>;
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e?.preventDefault(); setBusy(true);
    try { await api.put('/admin/profile', f); await refresh(); toast('저장되었습니다.'); } catch (e2) { toast(e2.message, true); } finally { setBusy(false); }
  };
  const photo = async (files) => {
    const fd = new FormData(); fd.append('file', files[0]); setBusy(true);
    try { const r = await api.post('/admin/profile/photo', fd); setF((x) => ({ ...x, photo_file_id: r.fileId })); await refresh(); toast('사진이 변경되었습니다.'); } catch (e) { toast(e.message, true); } finally { setBusy(false); }
  };
  const setLink = (i, k, v) => setF((x) => ({ ...x, links: x.links.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));
  return (
    <div className="page-fade">
      <PageHead crumb={[{ label: '관리', to: '/admin' }]} title="소개 수정" actions={<button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? '저장 중' : '저장'}</button>} />
      <PageBody><form className="layout-2" onSubmit={save}>
        <div className="stack-panels">
        <Panel title="기본 정보">
          <TextInput label="이름" value={f.name_ko} onChange={set('name_ko')} />
          <TextInput label="영문 이름" value={f.name_en} onChange={set('name_en')} />
          <TextInput label="한 줄 소개" value={f.headline} onChange={set('headline')} placeholder="예: 국내 1호 문화캐스터" help="이름 위에 파란 글씨로 보임" />
          <TextInput label="소속" value={f.affiliation} onChange={set('affiliation')} />
          <TextInput label="직위" value={f.title} onChange={set('title')} />
          <TextInput label="이메일" type="email" value={f.email} onChange={set('email')} />
        </Panel>
        <Panel title="소개 글">
          <TextInput label="소개" multiline rows={6} value={f.bio} onChange={set('bio')} help="첫 문단은 첫 화면에도 보임. 줄을 바꾸면 문단이 나뉨" />
        </Panel>
        <Panel title="이력">
          <p className="t-small soft">모든 칸은 한 줄에 하나씩 씁니다. 비워 둔 칸은 교수 소개 화면에 나오지 않습니다.</p>
          <TextInput label="강의" multiline rows={4} value={f.teaching} onChange={set('teaching')} placeholder={'한림대학교 디지털인문예술전공 겸임교수\n동덕여자대학교 방송연예과 겸임교수'} />
          <TextInput label="학력" multiline rows={4} value={f.education} onChange={set('education')} placeholder="고려대학교 대학원 문화유산학 박사" />
          <TextInput label="경력" multiline rows={6} value={f.career} onChange={set('career')} placeholder="KBS 문화캐스터" />
          <TextInput label="저서" multiline rows={4} value={f.books} onChange={set('books')} placeholder="『장인44』, 한국방송출판, 2013" />
          <TextInput label="주요 활동" multiline rows={5} value={f.activities} onChange={set('activities')} placeholder="2025 초청 강연 제목" />
          <TextInput label="연구 분야" multiline rows={4} value={f.research} onChange={set('research')} placeholder="한국문화콘텐츠 기획" />
        </Panel>
        <Panel title="관련 링크">
          <div className="stack-3">
            {f.links.map((l, i) => (
              <div key={i} className="row" style={{ alignItems: 'flex-end', flexWrap: 'nowrap' }}>
                <div style={{ flex: '1 1 30%' }}><TextInput label="이름" value={l.label} onChange={(v) => setLink(i, 'label', v)} /></div>
                <div style={{ flex: '1 1 60%' }}><TextInput label="URL" value={l.url} onChange={(v) => setLink(i, 'url', v)} placeholder="https://" /></div>
                <button type="button" className="btn btn-quiet" onClick={() => setF((x) => ({ ...x, links: x.links.filter((_, j) => j !== i) }))}>삭제</button>
              </div>
            ))}
            <div><button type="button" className="btn btn-quiet btn-sm" onClick={() => setF((x) => ({ ...x, links: [...x.links, { label: '', url: '' }] }))}>링크 추가</button></div>
          </div>
          <div><button className="btn btn-primary" disabled={busy}>{busy ? '저장 중' : '저장'}</button></div>
        </Panel>
        </div>
        <Panel title="사진">
          {f.photo_file_id && <img src={fileUrl(f.photo_file_id, 800)} alt="현재 사진" style={{ aspectRatio: '4 / 5', width: '100%', objectFit: 'cover', objectPosition: '50% 15%', borderRadius: 'var(--r)' }} />}
          <FileDrop multiple={false} accept="image/*" onFiles={photo} label={f.photo_file_id ? '사진 변경' : '사진 선택'} help="얼굴이 위쪽에 있는 사진 권장" />
          {f.photo_file_id && <button type="button" className="btn btn-text btn-sm" onClick={async () => { await api.del('/admin/profile/photo'); setF((x) => ({ ...x, photo_file_id: null })); refresh(); }}>사진 삭제</button>}
        </Panel>
      </form></PageBody>
    </div>
  );
}
