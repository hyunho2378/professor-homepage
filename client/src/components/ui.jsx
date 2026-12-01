import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, bad = false) => {
    const id = Math.random();
    setItems((x) => [...x, { id, text, bad }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), bad ? 6000 : 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-zone" role="status" aria-live="polite">{items.map((i) => <div key={i.id} className={`toast${i.bad ? ' bad' : ''}`}>{i.text}</div>)}</div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

const DialogCtx = createContext(null);
export function DialogProvider({ children }) {
  const [d, setD] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setD({ ...opts, resolve })), []);
  const close = (v) => { d?.resolve(v); setD(null); };
  useEffect(() => {
    if (!d) return;
    const onKey = (e) => { if (e.key === 'Escape') close(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <DialogCtx.Provider value={confirm}>
      {children}
      {d && (
        <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
          <div className="dialog stack-4" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t">
            <h2 id="dlg-t" className="t-h3">{d.title}</h2>
            {d.body && <p className="t-body soft">{d.body}</p>}
            <div className="row" style={{ justifyContent: 'flex-end', paddingTop: 'var(--s-2)' }}>
              <button className="btn btn-quiet" onClick={() => close(false)} autoFocus>취소</button>
              <button className={`btn ${d.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>{d.ok || '확인'}</button>
            </div>
          </div>
        </div>
      )}
    </DialogCtx.Provider>
  );
}
export const useConfirm = () => useContext(DialogCtx);

export function Field({ label, help, error, children, id }) {
  return (
    <div className="field">
      {label && <label className="field-label" htmlFor={id}>{label}</label>}
      {children}
      {error ? <p className="field-error">{error}</p> : help ? <p className="field-help">{help}</p> : null}
    </div>
  );
}

export function TextInput({ label, help, error, value, onChange, multiline, rows, ...rest }) {
  const id = useId();
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <Field label={label} help={help} error={error} id={id}>
      <Tag id={id} className={`input${error ? ' invalid' : ''}`} value={value ?? ''} onChange={(e) => onChange(e.target.value)} rows={rows} {...rest} />
    </Field>
  );
}

export function Segmented({ label, value, onChange, options, help }) {
  return (
    <div className="field">
      {label && <span className="field-label">{label}</span>}
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => <button type="button" key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
      </div>
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

export function Select({ label, value, onChange, options, placeholder = '선택', help }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const ref = useRef(null); const id = useId();
  useEffect(() => {
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off);
  }, []);
  const cur = options.find((o) => o.value === value);
  const pick = (o) => { onChange(o.value); setOpen(false); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && active >= 0) { e.preventDefault(); pick(options[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };
  return (
    <div className="field">
      {label && <span className="field-label" id={`${id}-l`}>{label}</span>}
      <div className="select" ref={ref}>
        <button type="button" className="select-btn" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${id}-l`} onClick={() => setOpen((o) => !o)} onKeyDown={onKey}>
          <span className={cur ? '' : 'muted'}>{cur ? cur.label : placeholder}</span><ChevronDown size={20} aria-hidden="true" />
        </button>
        <div className={`select-list${open ? ' open' : ''}`} role="listbox" aria-labelledby={`${id}-l`}>
          {options.map((o, i) => (
            <button type="button" key={o.value} role="option" aria-selected={o.value === value} className={`select-opt${i === active ? ' active' : ''}`} tabIndex={open ? 0 : -1} onClick={() => pick(o)}>
              <span>{o.label}</span>
            </button>
          ))}
        </div>
      </div>
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

export function FileDrop({ onFiles, multiple = true, accept, label = '파일 선택 또는 끌어 놓기', help }) {
  const [over, setOver] = useState(false); const inp = useRef(null);
  const take = (list) => { const f = [...(list || [])]; if (f.length) onFiles(multiple ? f : f.slice(0, 1)); };
  return (
    <div className={`drop${over ? ' over' : ''}`} role="button" tabIndex={0}
      onClick={() => inp.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), inp.current?.click())}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}>
      <span className="t-label">{label}</span>
      {help && <span className="t-small muted">{help}</span>}
      <input ref={inp} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

export function CopyRow({ value }) {
  const toast = useToast();
  return (
    <div className="copy-row">
      <code>{value ? value.split(/(?<!\/)(?=\/(?!\/))/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>) : '미설정'}</code>
      <button className="btn btn-quiet btn-sm" type="button" disabled={!value} onClick={async () => { try { await navigator.clipboard.writeText(value); toast('복사되었습니다.'); } catch { toast('복사되지 않았습니다. 직접 선택해 복사해 주세요.', true); } }}>
        복사
      </button>
    </div>
  );
}

export function Loading({ lines = 3 }) {
  return <div className="stack-3" aria-busy="true" aria-label="불러오는 중">{Array.from({ length: lines }).map((_, i) => <div key={i} className="skeleton" style={{ height: i === 0 ? '2.5rem' : '1.2rem', width: i === 0 ? '60%' : `${90 - i * 12}%` }} />)}</div>;
}

export function ErrorView({ error, onRetry }) {
  return (
    <div className="panel"><div className="panel-body">
      <h2 className="t-h3">화면을 불러오지 못했습니다.</h2>
      <p className="t-body soft">{error?.message || '잠시 뒤 다시 해 주세요.'}</p>
      {onRetry && <div><button className="btn btn-quiet" onClick={onRetry}>다시 시도</button></div>}
    </div></div>
  );
}

export const fmtSize = (n) => (!n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
export const fmtDate = (s) => { try { const d = new Date(s); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; } catch { return ''; } };
