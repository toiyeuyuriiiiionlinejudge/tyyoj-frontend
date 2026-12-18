/**
 * @file Comprehensive user settings dashboard (/settings): appearance preferences,
 * editor/math themes, profile bio, isolated custom JS, 2FA TOTP/WebAuthn, and API tokens.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  Code2,
  Copy,
  FileCode2,
  Globe,
  Image as ImageIcon,
  Key,
  KeyRound,
  Mail,
  MessageSquare,
  Monitor,
  Ban,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sigma,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { MartorMarkdownEditor } from '../components/MartorMarkdownEditor';
import { MathMarkdown } from '../components/MathMarkdown';
import { AvatarCropModal } from '../components/AvatarCropModal';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/useAuth';
import { useI18n, Language } from '../context/useI18n';
import { useTheme, ThemeMode } from '../context/useTheme';
import { useSiteConfig } from '../context/useSiteConfig';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { EDITOR_THEMES, getCodeMirrorTheme } from '../utils/editorThemes';
import {
  ALL_HOLIDAY_PRESETS,
  type HolidayId,
} from '../utils/holidayDetector';
import {
  normalizeMathEngine,
  writeStoredMathEngine,
  type NormalizedMathEngine,
} from '../utils/mathEngine';
import { VerifiedBadge } from '../components/VerifiedBadge';
import type { ChatBlockItem } from '../utils/chat';

type SettingsTab = 'appearance' | 'profile' | 'script' | 'security';

const FALLBACK_TIMEZONE_OPTIONS = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Taipei',
  'Asia/Kolkata',
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Australia/Sydney',
  'Pacific/Auckland',
];

function getAllIanaTimezones(): string[] {
  try {
    const intlObj = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlObj.supportedValuesOf === 'function') {
      const supported = intlObj.supportedValuesOf('timeZone');
      if (Array.isArray(supported) && supported.length > 0) {
        const merged = Array.from(new Set(['Asia/Ho_Chi_Minh', 'UTC', ...supported]));
        return merged;
      }
    }
  } catch {
    // Fallback to curated IANA list
  }
  return FALLBACK_TIMEZONE_OPTIONS;
}

const SUBMISSION_LANG_OPTIONS = [
  { value: 'CPP14', label: 'C++14 (g++ -O2 -std=c++14)' },
  { value: 'cpp_themis', label: 'C++ Themis (C++14) (g++ -std=c++14 -static -DTHEMIS -Wl,-z,stack-size=66060288)' },
  { value: 'CPP17', label: 'C++17 (g++ -O2 -std=c++17)' },
  { value: 'CPP20', label: 'C++20 (g++ -O2 -std=c++20)' },
  { value: 'C11', label: 'C11 (gcc -O2 -std=c11)' },
  { value: 'PAS', label: 'Free Pascal (fpc -O2)' },
  { value: 'PP', label: 'Pascal (fpc)' },
  { value: 'PY3', label: 'Python 3' },
  { value: 'JAVA', label: 'Java 21 (OpenJDK)' },
];

const PREVIEW_CPP_CODE = `#include <iostream>
using namespace std;

int main() {
    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << "\\n";
    }
    return 0;
}`;

interface MemberOrg {
  id: number;
  slug: string;
  name: string;
  short_name: string;
}

interface SecurityState {
  totp_enabled: boolean;
  totp_pending: boolean;
  scratch_codes_count: number;
  webauthn_credentials: Array<{
    id: number;
    credential_id: string;
    label: string;
    created_at: string;
  }>;
  api_tokens: Array<{
    id: number;
    name: string;
    token_preview: string;
    created_at: string;
  }>;
}

interface SettingsApiPayload {
  first_name?: string;
  last_name?: string;
  display_name?: string;
  display_name_override?: string;
  school?: string;
  website_url?: string;
  language?: string;
  site_theme?: string;
  ace_theme?: string;
  math_engine?: string;
  about?: string;
  avatar_url?: string;
  background_url?: string;
  background_opacity?: number;
  background_blur?: number;
  default_language?: string;
  timezone?: string;
  current_organization_id?: number | null;
  custom_script?: string;
  custom_script_enabled?: boolean;
  holiday_effects_enabled?: boolean;
  member_organizations?: MemberOrg[];
  security?: Partial<SecurityState>;
}

export const SettingsView: React.FC = () => {
  const { token, user, refreshUser, updateUserLocal, setBackgroundPreview } = useAuth();
  const { t, setLang } = useI18n();
  const { setTheme } = useTheme();
  const { siteConfig } = useSiteConfig();
  const [searchParams] = useSearchParams();

  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    initialTabParam === 'profile' || initialTabParam === 'script' || initialTabParam === 'security'
      ? initialTabParam
      : 'appearance',
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ msg: string; err?: boolean } | null>(null);

  // Preferences form
  const [language, setLanguage] = useState<Language>('vi');
  const [siteTheme, setSiteTheme] = useState<ThemeMode>('system');
  const [aceTheme, setAceTheme] = useState<string>('github-light');
  const [mathEngine, setMathEngine] = useState<NormalizedMathEngine>('katex');
  const [about, setAbout] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState<string>('');
  const [backgroundOpacity, setBackgroundOpacity] = useState<number>(78);
  const [backgroundBlur, setBackgroundBlur] = useState<number>(6);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [savingBg, setSavingBg] = useState(false);
  const [removingBg, setRemovingBg] = useState(false);
  const [bgDragActive, setBgDragActive] = useState(false);
  const [defaultLanguage, setDefaultLanguage] = useState<string>('CPP14');
  const [timezone, setTimezone] = useState<string>('Asia/Ho_Chi_Minh');
  const [timezoneSearch, setTimezoneSearch] = useState<string>('');
  const [displayNameOverride, setDisplayNameOverride] = useState<string>('');
  const [firstName, setFirstName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');
  const [school, setSchool] = useState<string>('');
  const [websiteUrl, setWebsiteUrl] = useState<string>('');
  const [currentOrgId, setCurrentOrgId] = useState<number | null>(null);
  const [customScript, setCustomScript] = useState<string>('');
  const [customScriptEnabled, setCustomScriptEnabled] = useState<boolean>(false);
  const [holidayEffectsEnabled, setHolidayEffectsEnabled] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem('tyyoj_holiday_effects_enabled');
      return cached === null ? true : cached === 'true';
    } catch {
      return true;
    }
  });
  const [holidayPreviewSelected, setHolidayPreviewSelected] = useState<HolidayId>('tet');
  const [holidayPreviewActive, setHolidayPreviewActive] = useState<boolean>(false);
  const [reducedMotionActive, setReducedMotionActive] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (ev: MediaQueryListEvent) => setReducedMotionActive(ev.matches);
      mq.addEventListener('change', onChange);
      return () => {
        mq.removeEventListener('change', onChange);
        window.dispatchEvent(new CustomEvent('tyyoj:holiday-preview', { detail: null }));
      };
    }
    return () => {
      window.dispatchEvent(new CustomEvent('tyyoj:holiday-preview', { detail: null }));
    };
  }, []);

  const [memberOrgs, setMemberOrgs] = useState<MemberOrg[]>([]);
  const [security, setSecurity] = useState<SecurityState>({
    totp_enabled: false,
    totp_pending: false,
    scratch_codes_count: 0,
    webauthn_credentials: [],
    api_tokens: [],
  });

  // Security actions state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const [totpSetupData, setTotpSetupData] = useState<{ secret: string; otpauth_url: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disableVerify, setDisableVerify] = useState('');
  const [scratchCodes, setScratchCodes] = useState<string[]>([]);

  const [keyLabel, setKeyLabel] = useState('');
  const [tokenLabel, setTokenLabel] = useState('');
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const { isCopied, copy, reset: resetCopiedToken } = useCopyToClipboard(2000);
  const copiedToken = isCopied('api-token');

  const [chatAllowDm, setChatAllowDm] = useState<'everyone' | 'org_only' | 'none'>(
    (user?.chat_allow_dm as 'everyone' | 'org_only' | 'none') || 'everyone'
  );
  const [savingChatPrivacy, setSavingChatPrivacy] = useState(false);
  const [chatBlocks, setChatBlocks] = useState<ChatBlockItem[]>([]);
  const [blockUsernameInput, setBlockUsernameInput] = useState('');
  const [smtpInfoMsg, setSmtpInfoMsg] = useState<string | null>(null);

  const notify = useCallback((msg: string, err = false) => {
    setBanner({ msg, err });
    setTimeout(() => setBanner(null), 4000);
  }, []);

  const authHeaders = useCallback(
    (json = true): Record<string, string> => {
      const h: Record<string, string> = {};
      if (json) h['Content-Type'] = 'application/json';
      if (token) h['Authorization'] = `Bearer ${token}`;
      return h;
    },
    [token]
  );

  const applyResponseData = useCallback((d: SettingsApiPayload) => {
    setLanguage(d.language === 'en' ? 'en' : 'vi');
    setSiteTheme(d.site_theme === 'dark' || d.site_theme === 'light' ? d.site_theme : 'system');
    setAceTheme(d.ace_theme || 'github-light');
    const normalizedMath = normalizeMathEngine(d.math_engine || siteConfig.default_math_engine);
    setMathEngine(normalizedMath);
    writeStoredMathEngine(normalizedMath);
    setAbout(d.about || '');
    setAvatarUrl(d.avatar_url || '');
    setBackgroundUrl(d.background_url || '');
    setBackgroundOpacity(
      typeof d.background_opacity === 'number'
        ? Math.max(20, Math.min(95, d.background_opacity))
        : 78,
    );
    setBackgroundBlur(
      typeof d.background_blur === 'number'
        ? Math.max(0, Math.min(24, d.background_blur))
        : 6,
    );
    setFirstName(d.first_name || '');
    setLastName(d.last_name || '');
    setDisplayNameOverride(d.display_name_override || d.display_name || '');
    setSchool(d.school || '');
    setWebsiteUrl(d.website_url || '');
    setDefaultLanguage(d.default_language || 'CPP14');
    setTimezone(d.timezone || 'Asia/Ho_Chi_Minh');
    setCurrentOrgId(d.current_organization_id ?? null);
    setCustomScript(d.custom_script || '');
    setCustomScriptEnabled(Boolean(d.custom_script_enabled));
    const holEnabled = d.holiday_effects_enabled !== false;
    setHolidayEffectsEnabled(holEnabled);
    try {
      localStorage.setItem('tyyoj_holiday_effects_enabled', String(holEnabled));
      window.dispatchEvent(new CustomEvent('tyyoj:holiday-toggle', { detail: holEnabled }));
    } catch {
      // Ignore storage failures
    }
    setMemberOrgs(Array.isArray(d.member_organizations) ? d.member_organizations : []);
    if (d.security) {
      setSecurity({
        totp_enabled: Boolean(d.security.totp_enabled),
        totp_pending: Boolean(d.security.totp_pending),
        scratch_codes_count: Number(d.security.scratch_codes_count || 0),
        webauthn_credentials: Array.isArray(d.security.webauthn_credentials)
          ? d.security.webauthn_credentials
          : [],
        api_tokens: Array.isArray(d.security.api_tokens) ? d.security.api_tokens : [],
      });
    }
  }, [siteConfig.default_math_engine]);

  const loadSettings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v2/user/settings', { headers: authHeaders(false) });
      const json = await res.json();
      if (res.ok && json.data) {
        applyResponseData(json.data);
      } else {
        notify(json.error || t('settings.load_error'), true);
      }
    } catch {
      notify(t('settings.load_error'), true);
    } finally {
      setLoading(false);
    }
  }, [token, authHeaders, applyResponseData, notify, t]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/v2/user/settings', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && json.data) {
          applyResponseData(json.data);
        } else {
          notify(json.error || t('settings.load_error'), true);
        }
      })
      .catch(() => {
        if (active) notify(t('settings.load_error'), true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, applyResponseData, notify, t]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const hdrs = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch('/api/v2/chat/privacy', { headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/v2/chat/blocks', { headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([privJson, blkJson]) => {
        if (!active) return;
        const allowVal = privJson?.allow_dm ?? privJson?.data?.allow_dm;
        if (allowVal === 'everyone' || allowVal === 'org_only' || allowVal === 'none') {
          setChatAllowDm(allowVal);
        }
        const blkList = blkJson?.blocks ?? blkJson?.data;
        if (Array.isArray(blkList)) {
          setChatBlocks(blkList as ChatBlockItem[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  const handleSaveChatPrivacy = async () => {
    if (!token) return;
    setSavingChatPrivacy(true);
    try {
      const res = await fetch('/api/v2/chat/privacy', {
        method: 'PUT',
        headers: authHeaders(true),
        body: JSON.stringify({ allow_dm: chatAllowDm }),
      });
      if (res.ok) {
        notify(t('chat.privacy_saved'));
        void refreshUser();
      } else {
        const d = await res.json().catch(() => ({}));
        notify(d.error || 'Failed updating chat privacy', true);
      }
    } finally {
      setSavingChatPrivacy(false);
    }
  };

  const handleBlockChatUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !blockUsernameInput.trim()) return;
    const res = await fetch('/api/v2/chat/blocks', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ username: blockUsernameInput.trim() }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setBlockUsernameInput('');
      const blkRes = await fetch('/api/v2/chat/blocks', { headers: authHeaders(false) });
      const blkJson = await blkRes.json().catch(() => ({}));
      if (Array.isArray(blkJson?.blocks ?? blkJson?.data)) {
        setChatBlocks((blkJson?.blocks ?? blkJson?.data) as ChatBlockItem[]);
      }
    } else {
      notify(d.error || 'Failed blocking user', true);
    }
  };

  const handleUnblockChatUser = async (targetUserId: number) => {
    if (!token) return;
    const res = await fetch(`/api/v2/chat/blocks/${targetUserId}`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });
    if (res.ok) {
      setChatBlocks((prev) => prev.filter((b) => b.user_id !== targetUserId));
    }
  };

  const handleRequestSmtpVerification = async () => {
    if (!token) return;
    const res = await fetch('/api/v2/auth/verification/smtp/request', {
      method: 'POST',
      headers: authHeaders(false),
    });
    const d = await res.json().catch(() => ({}));
    setSmtpInfoMsg(typeof d?.message === 'string' ? d.message : t('smtp_dev.in_dev_toast'));
  };

  useEffect(() => {
    return () => setBackgroundPreview(null);
  }, [setBackgroundPreview]);

  useEffect(() => {
    if (!loading && window.location.hash === '#custom-background-studio') {
      const el = document.getElementById('custom-background-studio');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [loading]);

  const handleUploadBackgroundFile = async (picked: File | undefined) => {
    if (!picked || !token || uploadingBg) return;
    if (picked.size > 8 * 1024 * 1024) {
      notify(t('settings.bg_invalid_file'), true);
      return;
    }
    const allowedBgMime = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedBgMime.has(picked.type.toLowerCase())) {
      notify(t('settings.bg_invalid_file'), true);
      return;
    }
    setUploadingBg(true);
    try {
      const fd = new FormData();
      fd.append('background', picked);
      const res = await fetch('/api/v2/me/background', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json();
      if (res.ok && json.background_url) {
        const nextUrl = String(json.background_url);
        const nextOp =
          typeof json.background_opacity === 'number' ? json.background_opacity : backgroundOpacity;
        const nextBl =
          typeof json.background_blur === 'number' ? json.background_blur : backgroundBlur;
        setBackgroundUrl(nextUrl);
        setBackgroundOpacity(nextOp);
        setBackgroundBlur(nextBl);
        setBackgroundPreview(null);
        await refreshUser();
        notify(t('settings.bg_uploaded_ok'));
      } else {
        notify(json.error || t('settings.bg_upload_err'), true);
      }
    } catch {
      notify(t('settings.bg_upload_err'), true);
    } finally {
      setUploadingBg(false);
    }
  };

  const handleSaveBackgroundSettings = async () => {
    if (!token || savingBg) return;
    setSavingBg(true);
    try {
      const res = await fetch('/api/v2/me/background/settings', {
        method: 'PUT',
        headers: authHeaders(true),
        body: JSON.stringify({
          background_opacity: backgroundOpacity,
          background_blur: backgroundBlur,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setBackgroundPreview(null);
        await refreshUser();
        notify(t('settings.bg_settings_saved'));
      } else {
        notify(json.error || t('settings.save_error'), true);
      }
    } catch {
      notify(t('settings.save_error'), true);
    } finally {
      setSavingBg(false);
    }
  };

  const handleResetBackground = async () => {
    if (!token || removingBg) return;
    setRemovingBg(true);
    try {
      const res = await fetch('/api/v2/me/background', {
        method: 'DELETE',
        headers: authHeaders(false),
      });
      if (res.ok) {
        setBackgroundUrl('');
        setBackgroundOpacity(78);
        setBackgroundBlur(6);
        setBackgroundPreview(null);
        await refreshUser();
        notify(t('settings.bg_reset_ok'));
      } else {
        const json = await res.json();
        notify(json.error || t('settings.bg_upload_err'), true);
      }
    } catch {
      notify(t('settings.bg_upload_err'), true);
    } finally {
      setRemovingBg(false);
    }
  };

  const handleAvatarFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    if (picked.size > 8 * 1024 * 1024) {
      notify(t('settings.avatar_size_limit'), true);
      return;
    }
    const allowedMime = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    if (!allowedMime.has(picked.type.toLowerCase())) {
      notify(t('settings.avatar_invalid_image'), true);
      return;
    }
    setCropFile(picked);
  };

  const handleRemoveAvatar = async () => {
    if (!token || removingAvatar) return;
    setRemovingAvatar(true);
    try {
      const res = await fetch('/api/v2/user/settings/avatar', {
        method: 'DELETE',
        headers: authHeaders(false),
      });
      if (res.ok) {
        setAvatarUrl('');
        await refreshUser();
        notify(t('settings.avatar_removed'));
      } else {
        const json = await res.json();
        notify(json.error || t('settings.avatar_upload_failed'), true);
      }
    } catch {
      notify(t('settings.avatar_upload_failed'), true);
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!token) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v2/user/settings', {
        method: 'PATCH',
        headers: authHeaders(true),
        body: JSON.stringify({
          language,
          site_theme: siteTheme,
          ace_theme: aceTheme,
          math_engine: mathEngine,
          about,
          default_language: defaultLanguage,
          timezone,
          display_name_override: displayNameOverride,
          first_name: firstName,
          last_name: lastName,
          school,
          website_url: websiteUrl,
          current_organization_id: currentOrgId,
          custom_script: customScript,
          custom_script_enabled: customScriptEnabled,
          holiday_effects_enabled: holidayEffectsEnabled,
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        applyResponseData(json.data);
        updateUserLocal({
          first_name: json.data.first_name,
          last_name: json.data.last_name,
          display_name: json.data.display_name,
          display_name_override: json.data.display_name_override,
          school: json.data.school,
          website_url: json.data.website_url,
          timezone: json.data.timezone,
          default_language: json.data.default_language,
          language: json.data.language === 'en' ? 'en' : 'vi',
          math_engine: normalizeMathEngine(json.data.math_engine),
          about: json.data.about,
          holiday_effects_enabled: json.data.holiday_effects_enabled !== false,
        });
        writeStoredMathEngine(json.data.math_engine);
        setLang(json.data.language === 'en' ? 'en' : 'vi', false);
        setTheme(
          json.data.site_theme === 'dark' || json.data.site_theme === 'light'
            ? json.data.site_theme
            : 'system'
        );
        await refreshUser();
        notify(t('settings.saved'));
      } else {
        notify(json.error || t('settings.save_error'), true);
      }
    } catch {
      notify(t('settings.save_error'), true);
    } finally {
      setSaving(false);
    }
  };

  // Password strength calculation matching LoginView & backend policy
  const passwordCheck = useMemo(() => {
    const uname = (user?.username || '').trim().toLowerCase();
    const emailLocal = (user?.email || '').split('@')[0].trim().toLowerCase();
    const low = newPassword.toLowerCase();
    const isLength = newPassword.length >= 10 && newPassword.length <= 128;
    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasDigit = /[0-9]/.test(newPassword);
    const hasSpecial = /[!@#$%^&*()_+\-=[\]{}|;':",./<>?~`]/.test(newPassword);
    const noUser = (!uname || !low.includes(uname)) && (!emailLocal || !low.includes(emailLocal));
    const matches = newPassword.length > 0 && newPassword === confirmPassword;
    const score =
      Number(isLength) + Number(hasUpper && hasLower) + Number(hasDigit) + Number(hasSpecial) + Number(noUser);
    return {
      isLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSpecial,
      noUser,
      matches,
      score,
      valid: isLength && hasUpper && hasLower && hasDigit && hasSpecial && noUser && matches,
    };
  }, [newPassword, confirmPassword, user]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordCheck.valid) return;
    setPwdSaving(true);
    try {
      const res = await fetch('/api/v2/user/settings/password', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        notify(t('settings.pwd_updated'));
      } else {
        notify(json.error || t('settings.pwd_error'), true);
      }
    } finally {
      setPwdSaving(false);
    }
  };

  const handleTotpSetup = async () => {
    const res = await fetch('/api/v2/user/settings/2fa/totp/setup', {
      method: 'POST',
      headers: authHeaders(false),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setTotpSetupData(json.data);
      notify(t('settings.totp_generated'));
    } else {
      notify(json.error || t('settings.totp_setup_error'), true);
    }
  };

  const handleTotpEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v2/user/settings/2fa/totp/enable', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ code: totpCode }),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setTotpSetupData(null);
      setTotpCode('');
      setScratchCodes(json.data.scratch_codes || []);
      notify(t('settings.totp_enabled_toast'));
      loadSettings();
    } else {
      notify(json.error || t('settings.totp_invalid_code'), true);
    }
  };

  const handleTotpDisable = async () => {
    const payload = /^\d{6}$/.test(disableVerify.trim())
      ? { code: disableVerify.trim() }
      : { password: disableVerify };
    const res = await fetch('/api/v2/user/settings/2fa/totp/disable', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok) {
      setDisableVerify('');
      setScratchCodes([]);
      notify(t('settings.totp_disabled_toast'));
      loadSettings();
    } else {
      notify(json.error || t('settings.verification_failed'), true);
    }
  };

  const handleGenerateScratchCodes = async () => {
    const res = await fetch('/api/v2/user/settings/2fa/scratch-codes', {
      method: 'POST',
      headers: authHeaders(false),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setScratchCodes(json.data.scratch_codes || []);
      notify(t('settings.scratch_generated'));
      loadSettings();
    } else {
      notify(json.error || t('settings.scratch_error'), true);
    }
  };

  const handleAddWebAuthnKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyLabel.trim()) return;
    let credentialId = `wk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    if (typeof window !== 'undefined' && window.isSecureContext && navigator.credentials?.create) {
      try {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const uid = new TextEncoder().encode(String(user?.id || 1));
        const cred = (await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: siteConfig.site_name || 'Toi Yêu Yuri Online Judge' },
            user: {
              id: uid,
              name: user?.username || 'user',
              displayName: user?.username || 'user',
            },
            pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
            timeout: 30000,
          },
        })) as PublicKeyCredential | null;
        if (cred?.id) {
          credentialId = cred.id;
        }
      } catch {
        // Fallback identifier when hardware prompt is bypassed in local non-HTTPS browser context
      }
    }

    const res = await fetch('/api/v2/user/settings/2fa/webauthn', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        label: keyLabel.trim(),
        credential_id: credentialId,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setKeyLabel('');
      notify(t('settings.key_registered'));
      loadSettings();
    } else {
      notify(json.error || t('settings.key_register_error'), true);
    }
  };

  const handleDeleteWebAuthnKey = async (id: number) => {
    const res = await fetch(`/api/v2/user/settings/2fa/webauthn/${id}`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });
    if (res.ok) {
      notify(t('settings.key_removed'));
      loadSettings();
    }
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenLabel.trim()) return;
    const res = await fetch('/api/v2/user/settings/tokens', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ name: tokenLabel.trim() }),
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setTokenLabel('');
      setRevealedToken(json.data.token);
      resetCopiedToken();
      notify(t('settings.token_generated'));
      loadSettings();
    } else {
      notify(json.error || t('settings.token_create_error'), true);
    }
  };

  const handleRevokeToken = async (id: number) => {
    const res = await fetch(`/api/v2/user/settings/tokens/${id}`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });
    if (res.ok) {
      notify(t('settings.token_revoked'));
      loadSettings();
    }
  };

  const allTimezones = useMemo(() => getAllIanaTimezones(), []);
  const filteredTimezones = useMemo(() => {
    const q = timezoneSearch.trim().toLowerCase();
    const matches = q ? allTimezones.filter((tz) => tz.toLowerCase().includes(q)) : allTimezones;
    if (timezone && !matches.includes(timezone)) {
      return [timezone, ...matches];
    }
    return matches;
  }, [allTimezones, timezoneSearch, timezone]);

  const scriptByteLength = useMemo(() => new TextEncoder().encode(customScript).length, [customScript]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pink-500"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-8 space-y-6">
      <div className="tyyoj-glass rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-pink-500 shrink-0" />
            <span>{t('settings.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('settings.subtitle')}</p>
        </div>
        {activeTab !== 'security' && (
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveSettings()}
            className="tyyoj-btn-primary inline-flex items-center gap-2 px-5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? t('settings.saving') : t('settings.save_btn')}</span>
          </button>
        )}
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 tyyoj-glass-subtle ${
            banner.err
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {banner.err ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
          <span>{banner.msg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 tyyoj-glass-subtle p-1.5 rounded-xl">
        {[
          { key: 'appearance' as SettingsTab, label: t('settings.tab_appearance'), icon: Palette },
          { key: 'profile' as SettingsTab, label: t('settings.tab_profile'), icon: User },
          { key: 'script' as SettingsTab, label: t('settings.tab_script'), icon: FileCode2 },
          { key: 'security' as SettingsTab, label: t('settings.tab_security'), icon: Shield },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg text-xs font-semibold transition shrink-0 cursor-pointer ${
                active
                  ? 'bg-pink-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: APPEARANCE & LANGUAGE */}
      {activeTab === 'appearance' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Interface Language */}
            <div className="tyyoj-glass rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-pink-500" />
                {t('settings.language_label')}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { code: 'vi' as Language, label: 'Tiếng Việt (vi)', desc: t('settings.lang_vi_desc') },
                  { code: 'en' as Language, label: 'English (en)', desc: t('settings.lang_en_desc') },
                ].map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      language === opt.code
                        ? 'border-pink-500 bg-pink-500/12 text-pink-600 dark:text-pink-300 ring-1 ring-pink-500/60'
                        : 'border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[11px] opacity-75 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Site Theme */}
            <div className="tyyoj-glass rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-500" />
                {t('settings.site_theme_label')}
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { mode: 'light' as ThemeMode, label: t('settings.theme_light'), icon: Sun },
                  { mode: 'dark' as ThemeMode, label: t('settings.theme_dark'), icon: Moon },
                  { mode: 'system' as ThemeMode, label: t('settings.theme_system'), icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => setSiteTheme(opt.mode)}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        siteTheme === opt.mode
                          ? 'border-pink-500 bg-pink-500/12 text-pink-600 dark:text-pink-300 ring-1 ring-pink-500/60'
                          : 'border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-center">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Custom User Background Wallpaper Studio */}
          <div id="custom-background-studio" className="tyyoj-glass rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-pink-500" />
                  {t('settings.bg_title')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
                  {t('settings.bg_desc')}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                  backgroundUrl
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                    : 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-900/10 dark:border-white/10'
                }`}
              >
                {backgroundUrl ? t('settings.bg_custom_badge') : t('settings.bg_default_badge')}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              {/* Thumbnail + Drag & Drop Uploader */}
              <div className="lg:col-span-5 space-y-3">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setBgDragActive(true);
                  }}
                  onDragLeave={() => setBgDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setBgDragActive(false);
                    void handleUploadBackgroundFile(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => bgFileInputRef.current?.click()}
                  className={`relative h-36 rounded-xl border-2 border-dashed overflow-hidden cursor-pointer transition flex items-center justify-center ${
                    bgDragActive
                      ? 'border-pink-500 bg-pink-500/10'
                      : 'border-slate-300/80 dark:border-white/20 hover:border-pink-400/70'
                  }`}
                >
                  {backgroundUrl ? (
                    <img
                      src={backgroundUrl}
                      alt={t('settings.bg_title')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-rose-100 via-pink-50 to-indigo-100 dark:from-[#070b14] dark:via-[#171226] dark:to-[#0f172a]" />
                  )}
                  <div className="absolute inset-0 bg-slate-900/35 hover:bg-slate-900/45 transition flex flex-col items-center justify-center p-3 text-center text-white">
                    <Upload className={`w-5 h-5 mb-1.5 ${uploadingBg ? 'animate-bounce' : ''}`} />
                    <span className="text-xs font-semibold">
                      {uploadingBg ? t('settings.bg_uploading') : t('settings.bg_drop_prompt')}
                    </span>
                  </div>
                  <input
                    ref={bgFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadBackgroundFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {/* Blur & Overlay Interactive Sliders + Actions */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    <span>{t('settings.bg_blur_label')}</span>
                    <span className="font-mono text-pink-600 dark:text-pink-300">{backgroundBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={backgroundBlur}
                    onChange={(e) => {
                      const nextBlur = Number(e.target.value);
                      setBackgroundBlur(nextBlur);
                      setBackgroundPreview({
                        background_url: backgroundUrl,
                        background_opacity: backgroundOpacity,
                        background_blur: nextBlur,
                      });
                    }}
                    className="w-full accent-pink-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    <span>{t('settings.bg_opacity_label')}</span>
                    <span className="font-mono text-pink-600 dark:text-pink-300">{backgroundOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={95}
                    step={1}
                    value={backgroundOpacity}
                    onChange={(e) => {
                      const nextOpacity = Number(e.target.value);
                      setBackgroundOpacity(nextOpacity);
                      setBackgroundPreview({
                        background_url: backgroundUrl,
                        background_opacity: nextOpacity,
                        background_blur: backgroundBlur,
                      });
                    }}
                    className="w-full accent-pink-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingBg}
                    onClick={() => void handleSaveBackgroundSettings()}
                    className="tyyoj-btn-primary px-4 min-h-[36px] text-xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingBg ? t('settings.saving') : t('settings.bg_save_btn')}</span>
                  </button>

                  {backgroundUrl && (
                    <button
                      type="button"
                      disabled={removingBg}
                      onClick={() => void handleResetBackground()}
                      className="tyyoj-btn-secondary px-4 min-h-[36px] text-xs text-rose-600 dark:text-rose-300"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t('settings.bg_reset_btn')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Code Editor Theme with Live Preview */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigo-500" />
                {t('settings.ace_theme_label')}
              </h2>
              <select
                value={aceTheme}
                onChange={(e) => setAceTheme(e.target.value)}
                className="tyyoj-select px-3 min-h-[38px] rounded-lg text-xs font-semibold"
              >
                {EDITOR_THEMES.map((th) => (
                  <option key={th.value} value={th.value}>
                    {th.label} ({th.isDark ? t('settings.theme_dark') : t('settings.theme_light')})
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-900/10 dark:border-white/10 text-xs">
              <CodeMirror
                value={PREVIEW_CPP_CODE}
                height="190px"
                readOnly
                theme={getCodeMirrorTheme(aceTheme)}
                extensions={[cpp()]}
              />
            </div>
          </div>

          {/* Math Rendering Engine */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sigma className="w-4 h-4 text-emerald-500" />
              {t('settings.math_engine_label')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { id: 'katex' as const, title: t('settings.math_client_title'), desc: t('settings.math_client_desc') },
                { id: 'mathjax' as const, title: t('settings.math_mathjax_title'), desc: t('settings.math_mathjax_desc') },
                { id: 'mathoid' as const, title: t('settings.math_server_title'), desc: t('settings.math_server_desc') },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`settings-math-card-${m.id}`}
                  onClick={() => {
                    setMathEngine(m.id);
                    writeStoredMathEngine(m.id);
                  }}
                  className={`flex flex-col p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    mathEngine === m.id
                      ? 'border-pink-500 bg-pink-500/12 text-pink-600 dark:text-pink-300 ring-1 ring-pink-500/60'
                      : 'border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{m.title}</span>
                    {mathEngine === m.id && (
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-pink-500/20 px-2 py-0.5 text-[10px] font-semibold text-pink-700 dark:text-pink-300">
                        <Check className="w-3 h-3" />
                        {t('settings.math_active_badge')}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] opacity-80 mt-1 leading-relaxed">{m.desc}</div>
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-slate-950/45 px-4 py-3 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('settings.math_preview_label')}
              </div>
              <MathMarkdown
                className="text-sm"
                mathEngineOverride={mathEngine}
                content={
                  mathEngine === 'katex'
                    ? '$$\\int_0^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$$'
                    : '$$\\int_0^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2},\\quad \\ce{H2O},\\quad \\dv{f}{x}$$'
                }
              />
            </div>
          </div>

          {/* Seasonal Holiday Effects & Live Preview */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>{t('settings.holiday_effects_title')}</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {t('settings.holiday_effects_desc')}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="settings-holiday-toggle"
                  checked={holidayEffectsEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setHolidayEffectsEnabled(checked);
                    try {
                      localStorage.setItem('tyyoj_holiday_effects_enabled', String(checked));
                      window.dispatchEvent(
                        new CustomEvent('tyyoj:holiday-toggle', { detail: checked }),
                      );
                    } catch {
                      // Ignore
                    }
                  }}
                  className="h-4 w-4 accent-pink-500 rounded cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {holidayEffectsEnabled
                    ? t('settings.holiday_effects_on')
                    : t('settings.holiday_effects_off')}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label
                htmlFor="holiday-preview-select"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('settings.holiday_preview_label')}
              </label>
              <select
                id="holiday-preview-select"
                data-testid="settings-holiday-preview-select"
                value={holidayPreviewSelected}
                onChange={(e) => {
                  const next = e.target.value as HolidayId;
                  setHolidayPreviewSelected(next);
                  if (holidayPreviewActive) {
                    window.dispatchEvent(
                      new CustomEvent('tyyoj:holiday-preview', { detail: next }),
                    );
                  }
                }}
                className="tyyoj-select min-h-[36px] text-xs max-w-xs"
              >
                {ALL_HOLIDAY_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {language === 'vi' ? preset.name_vi : preset.name_en}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid="settings-holiday-preview-toggle"
                onClick={() => {
                  const nextActive = !holidayPreviewActive;
                  setHolidayPreviewActive(nextActive);
                  window.dispatchEvent(
                    new CustomEvent('tyyoj:holiday-preview', {
                      detail: nextActive ? holidayPreviewSelected : null,
                    }),
                  );
                }}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer transition ${
                  holidayPreviewActive
                    ? 'bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25'
                    : 'tyyoj-btn-secondary'
                }`}
              >
                {holidayPreviewActive
                  ? t('settings.holiday_preview_stop')
                  : t('settings.holiday_preview_start')}
              </button>
            </div>
            {reducedMotionActive && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300/90">
                {t('settings.holiday_reduced_motion_note')}
              </p>
            )}
          </div>
        </form>
      )}

      {/* TAB 2: PROFILE & CODING PREFERENCES */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* User Avatar Upload / Crop / Remove Card */}
          <div className="tyyoj-glass rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <UserAvatar
                username={user?.username || 'U'}
                avatarUrl={avatarUrl || user?.avatar_url}
                size="xl"
                rounded="xl"
              />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('settings.avatar_title')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md">
                  {t('settings.avatar_desc')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleAvatarFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="tyyoj-btn-secondary inline-flex items-center gap-2 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-pink-500" />
                <span>{t('settings.avatar_upload_btn')}</span>
              </button>
              {(avatarUrl || user?.avatar_url) && (
                <button
                  type="button"
                  disabled={removingAvatar}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg border border-rose-500/35 bg-rose-500/12 hover:bg-rose-500/20 disabled:opacity-50 text-xs font-semibold text-rose-600 dark:text-rose-300 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('settings.avatar_remove_btn')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-4 h-4 text-pink-500" />
              <span>{t('settings.personal_info_title')}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('usersMgmt.display_name_override')}
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={displayNameOverride}
                  onChange={(e) => setDisplayNameOverride(e.target.value)}
                  placeholder={user?.username || ''}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.first_name_label')}
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.last_name_label')}
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.school_label')}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  placeholder={t('settings.school_ph')}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.website_label')}
                </label>
                <input
                  type="url"
                  maxLength={512}
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder={t('settings.website_ph')}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('settings.about_label')}
            </h2>
            <MartorMarkdownEditor
              value={about}
              onChange={setAbout}
              rows={8}
              placeholder={t('settings.about_placeholder')}
            />
            {about.trim() && (
              <div className="p-4 rounded-xl tyyoj-glass-subtle space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('settings.preview')}
                </div>
                <MathMarkdown content={about} className="text-sm" />
              </div>
            )}
          </div>

          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-pink-500" />
              <span>{t('settings.region_prefs_title')}</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.ui_language_label')}
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value === 'en' ? 'en' : 'vi')}
                  className="tyyoj-select w-full min-h-[38px] rounded-lg px-3 text-xs"
                >
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.default_lang_label')}
                </label>
                <select
                  value={defaultLanguage}
                  onChange={(e) => setDefaultLanguage(e.target.value)}
                  className="tyyoj-select w-full min-h-[38px] rounded-lg px-3 text-xs"
                >
                  {SUBMISSION_LANG_OPTIONS.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('settings.timezone_label')}
                </label>
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={timezoneSearch}
                      onChange={(e) => setTimezoneSearch(e.target.value)}
                      placeholder={t('settings.timezone_search_ph')}
                      className="tyyoj-input w-full pl-8 pr-2.5 py-1.5 rounded-lg text-[11px]"
                    />
                  </div>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="tyyoj-select w-full min-h-[38px] rounded-lg px-3 text-xs"
                  >
                    {filteredTimezones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-pink-500" />
                  {t('settings.primary_org_label')}
                </label>
                <select
                  value={currentOrgId ?? ''}
                  onChange={(e) => setCurrentOrgId(e.target.value ? Number(e.target.value) : null)}
                  className="tyyoj-select w-full min-h-[38px] rounded-lg px-3 text-xs"
                >
                  <option value="">{t('settings.org_none')}</option>
                  {memberOrgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      [{o.slug}] {o.name} {o.short_name ? `(${o.short_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="tyyoj-btn-primary inline-flex items-center gap-2 px-5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? t('settings.saving') : t('settings.save_btn')}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: CUSTOM USER SCRIPT */}
      {activeTab === 'script' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/12 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200 tyyoj-glass-subtle">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div>
              <div className="font-bold mb-0.5">{t('settings.script_warning_title')}</div>
              <p className="leading-relaxed opacity-90">{t('settings.script_warning_body')}</p>
            </div>
          </div>

          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={customScriptEnabled}
                  onChange={(e) => setCustomScriptEnabled(e.target.checked)}
                  className="w-4 h-4 accent-pink-600 rounded"
                />
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('settings.script_enable')}
                </span>
              </label>
              <span
                className={`text-xs font-mono tabular-nums-meta ${
                  scriptByteLength > 32768 ? 'text-rose-600 font-bold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {scriptByteLength} / 32,768 bytes
              </span>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-900/10 dark:border-white/10 text-xs">
              <CodeMirror
                value={customScript}
                height="260px"
                theme={getCodeMirrorTheme(aceTheme)}
                onChange={(v) => setCustomScript(v)}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SECURITY & API TOKENS */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Password Change */}
          <form onSubmit={handlePasswordChange} className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-pink-500" />
              {t('settings.change_password')}
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('settings.current_password')}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('settings.new_password')}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
                {newPassword && (
                  <div className="mt-2 space-y-1.5">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          passwordCheck.score >= 5
                            ? 'bg-emerald-500 w-full'
                            : passwordCheck.score >= 3
                              ? 'bg-amber-500 w-3/5'
                              : 'bg-rose-500 w-1/5'
                        }`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className={passwordCheck.isLength ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                        • {t('settings.pwd_rule_length')}
                      </span>
                      <span
                        className={
                          passwordCheck.hasUpper && passwordCheck.hasLower
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : ''
                        }
                      >
                        • {t('settings.pwd_rule_case')}
                      </span>
                      <span className={passwordCheck.hasDigit ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                        • {t('settings.pwd_rule_digit')}
                      </span>
                      <span className={passwordCheck.hasSpecial ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                        • {t('settings.pwd_rule_special')}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('auth.confirm_password')}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={pwdSaving || !currentPassword || !passwordCheck.valid}
              className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
            >
              {pwdSaving ? t('settings.saving') : t('settings.update_password_btn')}
            </button>
          </form>

          {/* TOTP 2FA & Scratch Codes */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                {t('settings.totp_title')}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  security.totp_enabled
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                    : 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-900/10 dark:border-white/10'
                }`}
              >
                {security.totp_enabled ? t('settings.status_enabled') : t('settings.status_disabled')}
              </span>
            </div>

            {!security.totp_enabled ? (
              <div className="space-y-3">
                {!totpSetupData ? (
                  <button
                    type="button"
                    onClick={handleTotpSetup}
                    className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {t('settings.totp_setup_btn')}
                  </button>
                ) : (
                  <form onSubmit={handleTotpEnable} className="space-y-3">
                    <div className="p-3 rounded-xl tyyoj-glass-subtle text-xs font-mono space-y-1 break-all">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                        {t('settings.totp_secret_label')}
                      </div>
                      <div className="font-bold text-pink-600 dark:text-pink-400">{totpSetupData.secret}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{totpSetupData.otpauth_url}</div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        placeholder={t('settings.totp_code_placeholder')}
                        className="tyyoj-input flex-1 min-w-0 min-h-[38px] rounded-lg px-3 text-xs font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition"
                      >
                        {t('settings.totp_enable_btn')}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={disableVerify}
                    onChange={(e) => setDisableVerify(e.target.value)}
                    placeholder={t('settings.totp_disable_placeholder')}
                    className="tyyoj-input flex-1 min-w-0 min-h-[38px] rounded-lg px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleTotpDisable}
                    className="px-4 min-h-[38px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer transition"
                  >
                    {t('settings.totp_disable_btn')}
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums-meta">
                  {t('settings.scratch_label')} ({security.scratch_codes_count} {t('settings.scratch_active')})
                </span>
                <button
                  type="button"
                  onClick={handleGenerateScratchCodes}
                  className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {t('settings.scratch_regen_btn')}
                </button>
              </div>
              {scratchCodes.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 p-3 rounded-xl tyyoj-glass-subtle font-mono text-xs">
                  {scratchCodes.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* WebAuthn Security Keys */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-500" />
              {t('settings.webauthn_title')}
            </h2>
            <form onSubmit={handleAddWebAuthnKey} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={keyLabel}
                onChange={(e) => setKeyLabel(e.target.value)}
                placeholder={t('settings.webauthn_placeholder')}
                className="tyyoj-input flex-1 min-w-0 min-h-[38px] rounded-lg px-3 text-xs"
              />
              <button
                type="submit"
                className="tyyoj-btn-primary inline-flex items-center justify-center gap-1.5 px-4 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t('settings.webauthn_register_btn')}
              </button>
            </form>
            <div className="space-y-2">
              {security.webauthn_credentials.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 italic">
                  {t('settings.webauthn_empty')}
                </div>
              ) : (
                security.webauthn_credentials.map((wk) => (
                  <div
                    key={wk.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl tyyoj-glass-subtle text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{wk.label}</div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {wk.credential_id}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteWebAuthnKey(wk.id)}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer shrink-0 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* API Bearer Tokens */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-500" />
              {t('settings.tokens_title')}
            </h2>
            <form onSubmit={handleCreateToken} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={tokenLabel}
                onChange={(e) => setTokenLabel(e.target.value)}
                placeholder={t('settings.tokens_placeholder')}
                className="tyyoj-input flex-1 min-w-0 min-h-[38px] rounded-lg px-3 text-xs"
              />
              <button
                type="submit"
                className="tyyoj-btn-primary inline-flex items-center justify-center gap-1.5 px-4 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t('settings.tokens_generate_btn')}
              </button>
            </form>

            {revealedToken && (
              <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/12 text-xs space-y-1.5">
                <div className="font-bold text-emerald-700 dark:text-emerald-300">
                  {t('settings.tokens_copy_once')}
                </div>
                <div className="flex items-center gap-2 font-mono min-w-0">
                  <code className="flex-1 min-w-0 break-all tyyoj-glass-subtle px-2.5 py-1.5 rounded-lg">
                    {revealedToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void copy(revealedToken, 'api-token');
                    }}
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition shrink-0"
                  >
                    {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {security.api_tokens.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 italic">
                  {t('settings.tokens_empty')}
                </div>
              ) : (
                security.api_tokens.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl tyyoj-glass-subtle text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{tk.name}</div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums-meta">
                        {tk.token_preview} • {new Date(tk.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeToken(tk.id)}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer shrink-0 p-1"
                      title={t('settings.tokens_revoke_title')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Account Verification & Email Placeholder Status */}
          <div
            data-testid="settings-verification-card"
            className="tyyoj-glass rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-sky-500" />
                <span>{t('smtp_dev.card_title')}</span>
              </h2>
              <div className="flex items-center gap-1.5">
                {user?.is_verified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                    <VerifiedBadge isVerified size="xs" />
                    <span>{t('verified.status_verified')}</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {t('smtp_dev.badge')}
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {user?.is_verified ? t('verified.unlock_desc') : t('smtp_dev.card_desc')}
            </p>

            {!user?.is_verified && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleRequestSmtpVerification()}
                  className="tyyoj-btn-secondary px-3.5 py-2 text-xs"
                >
                  <Mail className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t('smtp_dev.try_btn')}</span>
                </button>
                {smtpInfoMsg && (
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {smtpInfoMsg}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Chat Privacy & Blocked Users */}
          <div
            data-testid="settings-chat-privacy-card"
            className="tyyoj-glass rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-pink-500" />
              <span>{t('chat.privacy_title')}</span>
            </h2>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('chat.allow_dm_label')}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={chatAllowDm}
                  onChange={(e) =>
                    setChatAllowDm(e.target.value as 'everyone' | 'org_only' | 'none')
                  }
                  className="tyyoj-select flex-1 min-w-[200px] min-h-[38px] rounded-lg px-3 text-xs"
                >
                  <option value="everyone">{t('chat.allow_dm_everyone')}</option>
                  <option value="org_only">{t('chat.allow_dm_org')}</option>
                  <option value="none">{t('chat.allow_dm_none')}</option>
                </select>
                <button
                  type="button"
                  disabled={savingChatPrivacy}
                  onClick={() => void handleSaveChatPrivacy()}
                  className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t('chat.save_privacy')}</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('chat.blocked_users_list')}
              </div>
              <form onSubmit={handleBlockChatUser} className="flex gap-2">
                <input
                  type="text"
                  value={blockUsernameInput}
                  onChange={(e) => setBlockUsernameInput(e.target.value)}
                  placeholder={t('chat.new_dm_placeholder')}
                  className="tyyoj-input flex-1 min-w-0 min-h-[36px] rounded-lg px-3 text-xs"
                />
                <button
                  type="submit"
                  disabled={!blockUsernameInput.trim()}
                  className="tyyoj-btn-secondary px-3 min-h-[36px] rounded-lg text-xs text-rose-600 dark:text-rose-300"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{t('chat.block_user_btn')}</span>
                </button>
              </form>

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {chatBlocks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">{t('chat.no_blocked_users')}</p>
                ) : (
                  chatBlocks.map((b) => (
                    <div
                      key={b.user_id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl tyyoj-glass-subtle text-xs"
                    >
                      <span className="font-semibold inline-flex items-center gap-1">
                        @{b.username}
                        <VerifiedBadge isVerified={Boolean(b.is_verified)} size="xs" />
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleUnblockChatUser(b.user_id)}
                        className="tyyoj-btn-secondary px-2.5 py-1 rounded-lg text-[11px]"
                      >
                        {t('chat.unblock_user_btn')}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {token && (
        <AvatarCropModal
          isOpen={Boolean(cropFile)}
          file={cropFile}
          token={token}
          onClose={() => setCropFile(null)}
          onUploaded={(newUrl) => {
            setAvatarUrl(newUrl);
            notify(t('settings.avatar_updated'));
            void refreshUser();
          }}
        />
      )}
    </div>
  );
};
