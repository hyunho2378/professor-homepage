import { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useSession } from '../lib/session.jsx';

export default function Layout({ children }) {
  const { me, profile } = useSession();
  const name = profile?.name_ko || '교수 홈페이지';
  // 브라우저 탭 제목도 교수님 이름으로 바뀜(다른 교수님이 설치해도 그대로 씀)
  useEffect(() => { if (profile?.name_ko) document.title = `${profile.name_ko} 교수`; }, [profile?.name_ko]);
  return (
    <div className="app">
      <a href="#main" className="sr-only">본문 바로가기</a>
      <header className="header">
        <div className="wrap header-in">
          <Link to="/" className="brand" aria-label={`${name} 홈`}>
            <img className="brand-logo" src="/brand/hallym.svg" alt="" width="36" height="36" />
            <span className="brand-name">{name}</span>
            {profile?.affiliation && <span className="brand-sub t-small muted">{profile.affiliation}</span>}
          </Link>
          <nav className="nav" aria-label="주 메뉴">
            <NavLink to="/" end>홈</NavLink>
            <NavLink to="/about">교수 소개</NavLink>
            <NavLink to="/works">작품</NavLink>
            <NavLink to="/courses">강좌</NavLink>
            {me.isAdmin && <NavLink to="/admin" end>관리</NavLink>}
            {me.isAdmin && <NavLink to="/admin/guide">기능 안내</NavLink>}
          </nav>
        </div>
      </header>
      <main id="main" className="main">{children}</main>
      <footer className="footer">
        <div className="wrap footer-in">
          <div className="footer-main">
            <img className="footer-logo" src="/brand/hallym_wordmark1.svg" alt="한림대학교" width="106" height="30" />
            <div className="footer-id">
              <p className="footer-name">{[profile?.title, name].filter(Boolean).join(' ')}</p>
              {profile?.email && <a className="footer-mail" href={`mailto:${profile.email}`}>{profile.email}</a>}
            </div>
          </div>
          {!me.isAdmin && <div className="footer-sub"><Link to="/admin/login">관리자 로그인</Link></div>}
        </div>
      </footer>
    </div>
  );
}
