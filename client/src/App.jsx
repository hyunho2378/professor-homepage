import { useEffect } from 'react';
import { Routes, Route, useLocation, useNavigationType } from 'react-router-dom';
import { SessionProvider } from './lib/session.jsx';
import { ToastProvider, DialogProvider } from './components/ui.jsx';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Works from './pages/Works.jsx';
import WorkDetail from './pages/WorkDetail.jsx';
import Courses from './pages/Courses.jsx';
import Course from './pages/Course.jsx';
import NotFound from './pages/NotFound.jsx';
import AdminLogin from './pages/admin/AdminLogin.jsx';
import AdminHome from './pages/admin/AdminHome.jsx';
import AdminProfile from './pages/admin/AdminProfile.jsx';
import AdminCourse from './pages/admin/AdminCourse.jsx';
import AdminGuard from './pages/admin/AdminGuard.jsx';
import AdminGuide from './pages/admin/AdminGuide.jsx';

function ScrollTop() {
  const { pathname, hash } = useLocation(); const type = useNavigationType();
  useEffect(() => {
    if (hash) {
      // 내용이 늦게 불러와지는 화면도 해당 위치로 가도록 2초까지 다시 찾음
      let tries = 0; const id = decodeURIComponent(hash.slice(1));
      const t = setInterval(() => { const el = document.getElementById(id); if (el || ++tries > 20) { clearInterval(t); el?.scrollIntoView(); } }, 100);
      return () => clearInterval(t);
    }
    if (type !== 'POP') window.scrollTo(0, 0);
  }, [pathname, hash, type]);
  return null;
}

export default function App() {
  return (
    <SessionProvider><ToastProvider><DialogProvider>
      <ScrollTop />
      <Layout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/works" element={<Works />} />
          <Route path="/works/:id" element={<WorkDetail />} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/courses/:id" element={<Course />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminGuard><AdminHome /></AdminGuard>} />
          <Route path="/admin/guide" element={<AdminGuard><AdminGuide /></AdminGuard>} />
          <Route path="/admin/profile" element={<AdminGuard><AdminProfile /></AdminGuard>} />
          <Route path="/admin/courses/:id" element={<AdminGuard><AdminCourse /></AdminGuard>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </DialogProvider></ToastProvider></SessionProvider>
  );
}
