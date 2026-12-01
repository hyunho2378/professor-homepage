import { fileUrl } from '../lib/api.js';
import { extOf } from '../lib/labels.js';
import { fmtSize } from './ui.jsx';

export function MaterialLink({ m }) {
  const href = m.kind === 'link' ? m.url : fileUrl(m.file_id);
  return (
    <a className="mat" href={href} target="_blank" rel="noreferrer">
      <span className="ext">{extOf(m)}</span>
      <span className="mat-title t-small">{m.title || m.file_name}</span>
      {m.kind === 'file' && m.size ? <span className="t-caption muted">{fmtSize(m.size)}</span> : null}
    </a>
  );
}
