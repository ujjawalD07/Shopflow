import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api/client';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string, fullName: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('shopflow_user');
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('shopflow_token'));
  const [loading, setLoading] = useState<boolean>(Boolean(token));

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    apiClient
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('shopflow_user', JSON.stringify(res.data.user));
      })
      .catch(() => {
        setToken(null);
        setUser(null);
        localStorage.removeItem('shopflow_token');
        localStorage.removeItem('shopflow_user');
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await apiClient.post('/auth/login', { email, password });
    const { token: jwt, user: loggedInUser } = res.data;
    localStorage.setItem('shopflow_token', jwt);
    localStorage.setItem('shopflow_user', JSON.stringify(loggedInUser));
    setToken(jwt);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const register = useCallback(
    async (email: string, password: string, fullName: string): Promise<User> => {
      const res = await apiClient.post('/auth/register', { email, password, fullName });
      const { token: jwt, user: newUser } = res.data;
      localStorage.setItem('shopflow_token', jwt);
      localStorage.setItem('shopflow_user', JSON.stringify(newUser));
      setToken(jwt);
      setUser(newUser);
      return newUser;
    },
    []
  );

  const logout = useCallback(() => {
    apiClient.post('/auth/logout').catch(() => {});
    localStorage.removeItem('shopflow_token');
    localStorage.removeItem('shopflow_user');
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
