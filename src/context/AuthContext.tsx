/**
 * @file Authentication state provider syncing bearer session tokens with `/api/v2/auth/me`.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { AuthContext, UserInfo } from './useAuth';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('tyyoj_token'));
  const [user, setUser] = useState<UserInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(() => localStorage.getItem('tyyoj_token')));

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
      } else {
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
        } else {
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

  const login = (newToken: string, newUser: UserInfo) => {
    localStorage.setItem('tyyoj_token', newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const logout = () => {
    localStorage.removeItem('tyyoj_token');
    setToken(null);
    setUser(null);
  };

  const hasPermission = (perm: string): boolean => {
    if (!user) return false;
    if (user.is_superuser) return true;

    if (
      perm === 'see_private_contest' &&
      (user.permissions.includes('edit_all_contest') || user.permissions.includes('edit_own_contest'))
    ) {
      return true;
    }
    if (
      perm === 'see_private_problem' &&
      (user.permissions.includes('edit_all_problem') || user.permissions.includes('edit_own_problem'))
    ) {
      return true;
    }
    if (perm === 'view_judge' && user.permissions.includes('change_judge')) {
      return true;
    }

    return user.permissions.includes(perm);
  };

  const refreshUser = async () => {
    if (token) {
      await fetchCurrentUser(token);
    }
  };

  return (
    <AuthContext.Provider value={{ token, user, isLoading, login, logout, hasPermission, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};
