/**
 * @file Auth context contract and typed {@link useAuth} consumer hook.
 */

import { createContext, useContext } from 'react';

export interface UserInfo {
  id: number;
  userid?: string;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  display_name?: string;
  display_name_override?: string;
  school?: string;
  website_url?: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  is_banned: boolean;
  is_muted: boolean;
  is_verified?: boolean;
  verified_at?: string | null;
  verified_method?: string;
  smtp_verification_status?: string;
  admin_tier?: 'owner' | 'super_admin' | 'content_admin' | 'curator' | 'none' | string;
  rating?: number;
  media_quota_bytes?: number | null;
  storage_quota_bytes?: number | null;
  media_used_bytes?: number;
  chat_allow_dm?: 'everyone' | 'org_only' | 'none';
  chat_muted_until?: string | null;
  chat_mute_reason?: string;
  site_theme?: string;
  language?: 'vi' | 'en';
  ace_theme?: string;
  math_engine?: 'katex' | 'mathjax' | 'mathoid' | 'svg';
  timezone?: string;
  default_language?: string;
  about?: string;
  avatar_url?: string;
  background_url?: string;
  background_opacity?: number;
  background_blur?: number;
  custom_script?: string;
  custom_script_enabled?: boolean;
  holiday_effects_enabled?: boolean;
  priority_contest_id?: number | null;
  current_organization_id?: number | null;
  pvp_points?: number;
  pvp_wins?: number;
  pvp_losses?: number;
  pvp_draws?: number;
  checkin_streak?: number;
  checkin_best_streak?: number;
  checked_in_today?: boolean;
  checkin_enabled?: boolean;
  pvp_queue_ban_until?: string | null;
  permissions: string[];
}

export interface BackgroundPreviewConfig {
  background_url?: string;
  background_opacity?: number;
  background_blur?: number;
}

export interface AuthContextType {
  token: string | null;
  user: UserInfo | null;
  isLoading: boolean;
  backgroundPreview: BackgroundPreviewConfig | null;
  setBackgroundPreview: (preview: BackgroundPreviewConfig | null) => void;
  updateUserLocal: (patch: Partial<UserInfo>) => void;
  login: (token: string, user: UserInfo) => void;
  logout: () => void;
  hasPermission: (perm: string) => boolean;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  token: null,
  user: null,
  isLoading: true,
  backgroundPreview: null,
  setBackgroundPreview: () => {},
  updateUserLocal: () => {},
  login: () => {},
  logout: () => {},
  hasPermission: () => false,
  refreshUser: async () => {},
});

export const useAuth = () => useContext(AuthContext);
