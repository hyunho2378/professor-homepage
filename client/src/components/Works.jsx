import { useEffect, useState } from 'react';
import { fileUrl } from '../lib/api.js';
import VideoPlayer, { isVideo } from './VideoPlayer.jsx';
import WorkInfo from './WorkInfo.jsx';
import { parseMembers } from '../lib/members.js';

export const firstImage = (w) => (w.files || []).find((f) => /^image\//.test(f.mime)) || (w.files || []).find(isVideo);

export function WorkGrid({ works }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <ul className="works">
        {works.map((w) => {
          const img = firstImage(w);
          return (
            <li key={w.id}>
              <button type="button" className="work" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', width: '100%' }} onClick={() => setOpen(w)}>
                {img ? <img className="work-img" src={fileUrl(img.id, 900)} alt="" loading="lazy" /> : <span className="work-text t-h3">{w.title}</span>}
                <span className="stack-2">
                  <span className="t-h3">{w.title}</span>
                  {(w.team_name || w.members) && <span className="t-small muted">{w.team_name || parseMembers(w.members).map((m) => m.name).join(", ")}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && <WorkDialog w={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function WorkDialog({ w, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const imgs = (w.files || []).filter((f) => /^image\//.test(f.mime));
  const videos = (w.files || []).filter(isVideo);
  const others = (w.files || []).filter((f) => !/^image\//.test(f.mime) && !isVideo(f));
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog stack-6" role="dialog" aria-modal="true" aria-label={w.title} style={{ width: 'min(100%, 920px)', maxHeight: '90vh', overflow: 'auto' }}>
        <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          <div className="stack-2"><h2 className="t-h2">{w.title}</h2></div>
          <button className="btn btn-quiet btn-sm" onClick={onClose}>닫기</button>
        </div>
        {videos.map((f) => <VideoPlayer key={f.id} f={f} />)}
        {imgs.map((f) => <img key={f.id} src={fileUrl(f.id, 1800)} alt={f.name} style={{ width: '100%', borderRadius: 'var(--r)', boxShadow: 'var(--e1)' }} />)}
        <WorkInfo w={w} />
        <div className="row">
          {w.link_url && <a className="btn btn-primary" href={w.link_url} target="_blank" rel="noreferrer">URL 열기</a>}
          {others.map((f) => <a key={f.id} className="btn btn-quiet" href={fileUrl(f.id)} target="_blank" rel="noreferrer">{f.name}</a>)}
        </div>
      </div>
    </div>
  );
}
