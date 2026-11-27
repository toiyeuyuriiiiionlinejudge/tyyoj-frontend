/**
 * @file Auth context contract and typed {@link useAuth} consumer hook.
 */

import { createContext, useContext } from 'react';

export interface UserInfo {
  id: number;
  username: string;
  email: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  is_banned: boolean;
  is_muted: boolean;
  admin_tier?: 'owner' | 'super_admin' | 'content_admin' | 'curator' | 'none' | string;
  media_quota_bytes?: number | null;
  media_used_bytes?: number;
  site_theme?: string;
  language?: 'vi' | 'en';
  ace_theme?: string;
  math_engine?: 'katex' | 'mathoid';
  timezone?: string;
  default_language?: string;
  about?: string;
  avatar_url?: string;
  custom_script?: string;
  custom_script_enabled?: boolean;
  current_organization_id?: number | null;
  permissions: string[];
}

export interface AuthContextType {
  token: string | null;
  user: UserInfo | null;
  isLoading: boolean;
  login: (token: string, user: UserInfo) => void;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  token: null,
  user: null,
  isLoading: true,
  login: () => {},
  logout: () => {},
  hasPermission: () => false,
  refreshUser: async () => {},
});

export const useAuth = () => useContext(AuthContext);
