import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export function SessionProvider({ children }) {
  const [me, setMe] = useState({ loading: true, isAdmin: false, user: null, roles: {} });
  const [profile, setProfile] = useState(null);
  const refresh = useCallback(async () => {
    try { const [m, p] = await Promise.all([api.get('/me'), api.get('/profile')]); setMe({ loading: false, ...m }); setProfile(p); }
    catch { setMe((x) => ({ ...x, loading: false })); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return <Ctx.Provider value={{ me, profile, refresh, setProfile }}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
