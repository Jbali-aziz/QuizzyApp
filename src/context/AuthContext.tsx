import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, loadStoredTokens, setSessionExpiredHandler } from '@/api/client';
import type { User } from '@/api/types';

interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  /** Re-reads the profile (after a quiz, XP and level change). */
  refreshUser: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Splash: check the stored token (design screen 1).
  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
    (async () => {
      try {
        if (await loadStoredTokens()) setUser(await api.users.me());
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setUser(await api.auth.login(email, password));
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    setUser(await api.auth.register(username, email, password));
  }, []);

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    await api.users.deleteMe();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      setUser(await api.users.me());
    } catch {
      // A 401 is already handled by the session-expired handler.
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, deleteAccount, refreshUser, setUser }),
    [user, loading, login, register, logout, deleteAccount, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
