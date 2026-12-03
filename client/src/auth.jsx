import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined = jeszcze sprawdzamy sesję, null = niezalogowany
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
    const onExpired = () => setUser(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (loginName, password) => {
    const d = await api('/auth/login', { method: 'POST', body: { login: loginName, password } });
    setUser(d.user);
  }, []);

  /** Pierwsze logowanie: założenie konta adresem z listy dozwolonych. */
  const register = useCallback(async (form) => {
    const d = await api('/auth/register', { method: 'POST', body: form });
    setUser(d.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, login, register, logout, isAdmin: user?.role === 'admin' }),
    [user, login, register, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
