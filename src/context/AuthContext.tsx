/**
 * @file Authentication state provider syncing bearer session tokens with `/api/v2/auth/me`.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { AuthContext, BackgroundPreviewConfig, UserInfo } from './useAuth';
import { setActiveUserTimezone } from '../utils/format';
import { MATH_ENGINE_STORAGE_KEY, writeStoredMathEngine } from '../utils/mathEngine';
import { hasEffectivePermission } from '../utils/permissions';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('tyyoj_token'));
  const [user, setUser] = useState<UserInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(localStorage.getItem('tyyoj_token')));
  const [backgroundPreview, setBackgroundPreview] = useState<BackgroundPreviewConfig | null>(null);

  useEffect(() => {
    setActiveUserTimezone(user?.timezone);
    if (user?.math_engine) {
      writeStoredMathEngine(user.math_engine);
    }
  }, [user?.timezone, user?.math_engine]);

  const fetchCurrentUser = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/v2/auth/me', {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.ok) {
        const json = await res.json();
        setUser(json.data);
      } else if (res.status === 401) {
        localStorage.removeItem('tyyoj_token');
        setToken(null);
        setUser(null);
      }
    } catch {
      // Offline or network error
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/v2/auth/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const json = await res.json();
          if (active) setUser(json.data);
        } else if (res.status === 401) {
          localStorage.removeItem('tyyoj_token');
          if (active) {
            setToken(null);
            setUser(null);
          }
        }
      })
      .catch(() => {
        // Offline or network error
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const login = useCallback((newToken: string, newUser: UserInfo) => {
    localStorage.setItem('tyyoj_token', newToken);
    setToken(newToken);
    setUser(newUser);
    setIsLoading(false);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('tyyoj_token');
    localStorage.removeItem(MATH_ENGINE_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setBackgroundPreview(null);
    setIsLoading(false);
  }, []);

  const updateUserLocal = useCallback((patch: Partial<UserInfo>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const hasPermission = (perm: string): boolean => hasEffectivePermission(user, perm);

  const refreshUser = useCallback(async () => {
    if (token) {
      await fetchCurrentUser(token);
    }
  }, [token, fetchCurrentUser]);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isLoading,
        backgroundPreview,
        setBackgroundPreview,
        updateUserLocal,
        login,
        logout,
        hasPermission,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
