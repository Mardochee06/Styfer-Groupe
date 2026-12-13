import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export type User = { id: number; email: string; nom: string; role: 'DRH' | 'DAF' | 'SECRETARIAT' | 'INFORMATIQUE' | 'EMPLOYE'; titre: string; photo?: string | null; doitChanger?: boolean };
type Ctx = { user: User | null; loading: boolean; login: (email: string, password: string) => Promise<void>; logout: () => void; setPhoto: (photo: string | null) => void; motDePasseChange: () => void };
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!localStorage.getItem('styfer_token')) return setLoading(false);
    api<User>('/auth/me').then(setUser).catch(() => localStorage.removeItem('styfer_token')).finally(() => setLoading(false));
  }, []);
  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/auth/login', { method: 'POST', body: { email, password } });
    localStorage.setItem('styfer_token', r.token);
    setUser(r.user);
  };
  const logout = () => {
    localStorage.removeItem('styfer_token');
    setUser(null);
  };
  const setPhoto = (photo: string | null) => setUser((u) => (u ? { ...u, photo } : u));
  const motDePasseChange = () => setUser((u) => (u ? { ...u, doitChanger: false } : u));
  return <AuthCtx.Provider value={{ user, loading, login, logout, setPhoto, motDePasseChange }}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
