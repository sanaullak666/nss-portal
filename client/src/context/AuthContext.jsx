import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { clearCsrfTokenCache } from '../api/client';
import useAutoRefresh, { setAutoRefreshAuthActive } from '../hooks/useAutoRefresh';

const AuthContext = createContext(null);

export function getHomePathForRole(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'coordinator') return '/coordinator/dashboard';
  if (role === 'volunteer') return '/volunteer/dashboard';
  return '/';
}

export function getLoginPathForRole() {
  return '/login';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await api.get('/auth/me', { background: silent });
      setUser(res.data?.user || null);
      return res.data?.user || null;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const onInvalidated = () => {
      setUser(null);
    };
    window.addEventListener('auth:invalidated', onInvalidated);
    return () => window.removeEventListener('auth:invalidated', onInvalidated);
  }, []);

  useEffect(() => {
    setAutoRefreshAuthActive(Boolean(user));
  }, [user]);

  useAutoRefresh(() => refreshUser({ silent: true }), {
    enabled: Boolean(user)
  });

  const login = async (identifier, password) => {
    const res = await api.post('/auth/login', { identifier, password });
    if (res.data?.user) {
      setUser(res.data.user);
    }
    return res.data;
  };

  const verifyOtp = async (otpCode) => {
    const res = await api.post('/auth/verify-login-otp', { otp_code: otpCode });
    if (res.data?.user) {
      setUser(res.data.user);
    }
    return res.data;
  };

  const resendOtp = async () => {
    const res = await api.post('/auth/resend-login-otp');
    return res.data;
  };

  const logout = async () => {
    try {
      if (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window
      ) {
        const reg = await navigator.serviceWorker.ready.catch(() => null);
        const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
        if (sub) {
          await api.post('/notifications/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        }
      }
      await api.post('/auth/logout');
    } finally {
      clearCsrfTokenCache();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        verifyOtp,
        resendOtp,
        logout,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
