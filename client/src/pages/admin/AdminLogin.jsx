import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { useSession } from '../../lib/session.jsx';
import { TextInput } from '../../components/ui.jsx';
import { PageHead, PageBody, Panel } from '../../components/Page.jsx';

export default function AdminLogin() {
  const { me, refresh } = useSession(); const nav = useNavigate();
  const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  if (me.isAdmin) return <Navigate to="/admin" replace />;
  const go = async (e) => {
    e.preventDefault(); if (!pw) { setErr('비밀번호를 입력해 주세요.'); return; }
    setBusy(true); setErr('');
    try { await api.post('/auth/login', { password: pw }); await refresh(); nav('/admin'); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <div className="page-fade">
      <PageHead title="로그인" />
      <PageBody>
        <div style={{ maxWidth: 520 }}>
          <Panel>
            <ul className="stack-1 t-small soft">
              <li>스마트리드 강좌에서 접속하면 비밀번호 없이 로그인</li>
              <li>학교 밖에서 접속할 때만 비밀번호 입력</li>
            </ul>
            <form className="stack-4" onSubmit={go} noValidate>
              <TextInput label="비밀번호" type="password" autoComplete="current-password" value={pw} onChange={setPw} error={err} />
              <div><button className="btn btn-primary" disabled={busy}>{busy ? '확인 중' : '로그인'}</button></div>
            </form>
          </Panel>
        </div>
      </PageBody>
    </div>
  );
}
