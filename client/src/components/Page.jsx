import { Link } from 'react-router-dom';

// 모든 화면이 같은 틀을 쓴다: 흰 머리 띠(위치, 제목, 태그, 단추) 아래 바탕 면 위에 판을 쌓는다
export function PageHead({ crumb, title, tags, actions, children, display }) {
  return (
    <div className="page-head">
      <div className="wrap page-head-in">
        {crumb && <nav className="crumb" aria-label="위치">{crumb.map((c) => (c.to ? <Link key={c.label} to={c.to}>{c.label}</Link> : <span key={c.label}>{c.label}</span>))}</nav>}
        {tags && <div className="tags">{tags}</div>}
        <div className="page-head-row">
          <h1 className={display ? 't-display' : 't-h1'}>{title}</h1>
          {actions && <div className="row">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageBody({ children, className = '' }) {
  return <div className={`wrap page-body ${className}`}>{children}</div>;
}

export function Panel({ title, actions, id, children, as: Tag = 'section', className = '', tour }) {
  return (
    <Tag className={`panel ${className}`} id={id} data-tour={tour}>
      {(title || actions) && (
        <header className="panel-head">
          {title && <h2 className="t-h2">{title}</h2>}
          {actions && <div className="row">{actions}</div>}
        </header>
      )}
      <div className="panel-body">{children}</div>
    </Tag>
  );
}

export function Empty({ children }) {
  return <p className="t-small soft">{children}</p>;
}
