import { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { api, errorMessage } from '../services/api';

type AuthResult = { success: boolean; message?: string };
interface AuthContextValue {
  user: User | null;
  login: (email: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  registerOrganizer: (payload: { name: string; email: string; password: string }) => Promise<AuthResult>;
  isAuthenticated: boolean;
  isRole: (roles: UserRole | UserRole[]) => boolean;
}
const AuthContext = createContext<AuthContextValue | undefined>(undefined);
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  async function restore() {
    setLoading(true); setError('');
    try {
      const response = await fetch(`${(import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '')}/auth/me`, { credentials: 'include' });
      if (response.status === 401) setUser(null);
      else if (response.ok) setUser((await response.json()).user);
      else throw new Error('Não foi possível verificar a sessão.');
    } catch { setError('Não foi possível conectar à API. Inicie o servidor e tente novamente.'); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    void restore();
    const expired = () => setUser(null);
    window.addEventListener('agenda-session-expired', expired);
    return () => window.removeEventListener('agenda-session-expired', expired);
  }, []);
  const authenticate = async (path: string, payload: unknown): Promise<AuthResult> => {
    try { const data = await api<{ user: User }>(path, { method: 'POST', body: JSON.stringify(payload) }); setUser(data.user); return { success: true }; }
    catch (error) { return { success: false, message: errorMessage(error) }; }
  };
  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); setUser(null); }
    catch (error) { setError(errorMessage(error)); }
  };
  if (loading) return <div role="status" className="p-10 text-center">Verificando sessão...</div>;
  if (error) return <div role="alert" className="p-10 text-center"><p>{error}</p><button className="mt-4 text-brand-primary" onClick={() => void restore()}>Tentar novamente</button></div>;
  return <AuthContext.Provider value={{ user, login: (email, password) => authenticate('/auth/login', { email, password }), registerOrganizer: payload => authenticate('/auth/register', payload), logout, isAuthenticated: !!user, isRole: roles => !!user && (Array.isArray(roles) ? roles : [roles]).includes(user.role) }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
