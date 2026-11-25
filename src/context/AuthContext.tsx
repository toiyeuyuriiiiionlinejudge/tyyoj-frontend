import React, { createContext, useContext, useState, useEffect } from 'react';

export interface UserInfo {
  id: number;
  username: string;
  email: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  is_banned: boolean;
  is_muted: boolean;
  site_theme?: string;
  language?: 'vi' | 'en';
  ace_theme?: string;
  math_engine?: 'katex' | 'mathoid';
  timezone?: string;
  default_language?: string;
  about?: string;
  custom_script?: string;
  custom_script_enabled?: boolean;
  current_organization_id?: number | null;
  permissions: string[];
}

interface AuthContextType {
  token: string | null;
  user: UserInfo | null;
  isLoading: boolean;
  login: (token: string, user: UserInfo) => void;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  token: null,
  user: null,
  isLoading: true,
  login: () => {},
  logout: () => {},
  hasPermission: () => false,
  refreshUser: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('tyyoj_token'));
  const [user, setUser] = useState<UserInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchCurrentUser = async (authToken: string) => {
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
        // Token invalid or expired
        localStorage.removeItem('tyyoj_token');
        setToken(null);
        setUser(null);
      }
    } catch (_) {
      // Offline or network error
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchCurrentUser(token);
    } else {
      setIsLoading(false);
    }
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

    // Check superseding permissions
    if (perm === 'see_private_contest' && (user.permissions.includes('edit_all_contest') || user.permissions.includes('edit_own_contest'))) {
      return true;
    }
    if (perm === 'see_private_problem' && (user.permissions.includes('edit_all_problem') || user.permissions.includes('edit_own_problem'))) {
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

export const useAuth = () => useContext(AuthContext);
