import { Navigate } from 'react-router-dom';
import { useSession } from '../../lib/session.jsx';
import { Loading } from '../../components/ui.jsx';
export default function AdminGuard({ children }) {
  const { me } = useSession();
  if (me.loading) return <section className="wrap section"><Loading /></section>;
  if (!me.isAdmin) return <Navigate to="/admin/login" replace />;
  return children;
}
