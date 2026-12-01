import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useSession } from '../lib/session.jsx';

// 코치마크 화면 안내. 처음 들어온 화면에서 자동으로 한 번 뜨고, "화면 안내" 단추로 다시 볼 수 있음
// steps: [{ target: 'data-tour 값', title, body, note }]
export function useTour(key, steps, ready) {
  const { me, refresh } = useSession();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready || me.loading || !me.tours || !(me.isAdmin || me.user)) return;
    if (!me.tours.includes(key)) { const t = setTimeout(() => setOpen(true), 400); return () => clearTimeout(t); }
  }, [ready, key, me.loading, me.tours, me.isAdmin, me.user]);
  const finish = useCallback(async () => { setOpen(false); try { await api.post(`/tours/${key}`); refresh(); } catch {} }, [key, refresh]);
  return { open, start: () => setOpen(true), node: open ? <Tour steps={steps} onClose={finish} /> : null };
}

function Tour({ steps, onClose }) {
  const avail = steps.filter((s) => document.querySelector(`[data-tour="${s.target}"]`));
  const [i, setI] = useState(0);
  const [box, setBox] = useState(null);
  const step = avail[i];
  const measure = useCallback(() => {
    if (!step) return;
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setBox({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);
  useLayoutEffect(() => {
    if (!step) return;
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'instant' });
    measure();
    const on = () => measure();
    window.addEventListener('resize', on); window.addEventListener('scroll', on, true);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('scroll', on, true); };
  }, [step, measure]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  if (!step || !box) return null;
  const last = i === avail.length - 1;
  const next = () => (last ? onClose() : setI(i + 1));
  const prev = () => setI(Math.max(0, i - 1));
  const pad = 8; const vw = window.innerWidth; const vh = window.innerHeight;
  const cardW = Math.min(360, vw - 32);
  const H = 230;
  const below = box.top + box.height + pad + H < vh;
  const above = box.top - pad - H > 0;
  let left = Math.min(Math.max(16, box.left), vw - cardW - 16);
  let top = below ? box.top + box.height + pad + 12 : Math.max(16, box.top - pad - 12 - H);
  // 위아래에 자리가 없으면 대상 옆에 둠
  if (!below && !above) {
    const right = box.left + box.width + pad + 16; const leftSide = box.left - pad - 16 - cardW;
    if (right + cardW < vw - 8) left = right; else if (leftSide > 8) left = leftSide;
    top = Math.min(Math.max(16, box.top), vh - H - 16);
  }
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="화면 안내">
      <div className="tour-hole" style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />
      <div className="tour-card" style={{ top, left, width: cardW }}>
        <div className="row between"><span className="t-caption tour-count">{i + 1} / {avail.length}</span><button className="btn btn-text btn-sm" onClick={onClose}>건너뛰기</button></div>
        <h2 className="t-h3">{step.title}</h2>
        <p className="t-small soft">{step.body}</p>
        {step.note && <p className="t-small tour-note">{step.note}</p>}
        <div className="row between">
          <button className="btn btn-quiet btn-sm" onClick={prev} disabled={i === 0}>이전</button>
          <button className="btn btn-primary btn-sm" onClick={next} autoFocus>{last ? '안내 마치기' : '다음'}</button>
        </div>
      </div>
    </div>
  );
}
