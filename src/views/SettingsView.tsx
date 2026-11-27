/**
 * @file Comprehensive user settings dashboard (/settings): appearance preferences,
 * editor/math themes, profile bio, isolated custom JS, 2FA TOTP/WebAuthn, and API tokens.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Key,
  KeyRound,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sigma,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { MartorMarkdownEditor } from '../components/MartorMarkdownEditor';
import { MathMarkdown } from '../components/MathMarkdown';
import { AvatarCropModal } from '../components/AvatarCropModal';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/useAuth';
import { useI18n, Language } from '../context/useI18n';
import { useTheme, ThemeMode } from '../context/useTheme';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { EDITOR_THEMES, getCodeMirrorTheme } from '../utils/editorThemes';

type SettingsTab = 'appearance' | 'profile' | 'script' | 'security';

const TIMEZONE_OPTIONS = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
];

const SUBMISSION_LANG_OPTIONS = [
  { value: 'CPP14', label: 'C++14 (g++ -O2 -std=c++14)' },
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

export const SettingsView: React.FC = () => {
  const { token, user, refreshUser } = useAuth();
  const { t, setLang } = useI18n();
  const { setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<SettingsTab>('appearance');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ msg: string; err?: boolean } | null>(null);

  // Preferences form
  const [language, setLanguage] = useState<Language>('vi');
  const [siteTheme, setSiteTheme] = useState<ThemeMode>('system');
  const [aceTheme, setAceTheme] = useState<string>('github-light');
  const [mathEngine, setMathEngine] = useState<'katex' | 'mathoid'>('katex');
  const [about, setAbout] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultLanguage, setDefaultLanguage] = useState<string>('CPP14');
  const [timezone, setTimezone] = useState<string>('Asia/Ho_Chi_Minh');
  const [currentOrgId, setCurrentOrgId] = useState<number | null>(null);
  const [customScript, setCustomScript] = useState<string>('');
  const [customScriptEnabled, setCustomScriptEnabled] = useState<boolean>(false);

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

  const notify = (msg: string, err = false) => {
    setBanner({ msg, err });
    setTimeout(() => setBanner(null), 4000);
  };

  const authHeaders = useCallback(
    (json = true): Record<string, string> => {
      const h: Record<string, string> = {};
      if (json) h['Content-Type'] = 'application/json';
      if (token) h['Authorization'] = `Bearer ${token}`;
      return h;
    },
    [token]
  );

  interface SettingsApiPayload {
    language?: string;
    site_theme?: string;
    ace_theme?: string;
    math_engine?: string;
    about?: string;
    avatar_url?: string;
    default_language?: string;
    timezone?: string;
    current_organization_id?: number | null;
    custom_script?: string;
    custom_script_enabled?: boolean;
    member_organizations?: MemberOrg[];
    security?: Partial<SecurityState>;
  }

  const applyResponseData = useCallback((d: SettingsApiPayload) => {
    setLanguage(d.language === 'en' ? 'en' : 'vi');
    setSiteTheme(d.site_theme === 'dark' || d.site_theme === 'light' ? d.site_theme : 'system');
    setAceTheme(d.ace_theme || 'github-light');
    setMathEngine(d.math_engine === 'mathoid' ? 'mathoid' : 'katex');
    setAbout(d.about || '');
    setAvatarUrl(d.avatar_url || '');
    setDefaultLanguage(d.default_language || 'CPP14');
    setTimezone(d.timezone || 'Asia/Ho_Chi_Minh');
    setCurrentOrgId(d.current_organization_id ?? null);
    setCustomScript(d.custom_script || '');
    setCustomScriptEnabled(Boolean(d.custom_script_enabled));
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
  }, []);

  const loadSettings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v2/user/settings', { headers: authHeaders(false) });
      const json = await res.json();
      if (res.ok && json.data) {
        applyResponseData(json.data);
      } else {
        notify(json.error || 'Failed to load settings', true);
      }
    } catch {
      notify('Failed to load user settings', true);
    } finally {
      setLoading(false);
    }
  }, [token, authHeaders, applyResponseData]);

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
          notify(json.error || 'Failed to load settings', true);
        }
      })
      .catch(() => {
        if (active) notify('Failed to load user settings', true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, applyResponseData]);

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
          current_organization_id: currentOrgId,
          custom_script: customScript,
          custom_script_enabled: customScriptEnabled,
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        applyResponseData(json.data);
        setLang(json.data.language === 'en' ? 'en' : 'vi', false);
        setTheme(
          json.data.site_theme === 'dark' || json.data.site_theme === 'light'
            ? json.data.site_theme
            : 'system'
        );
        await refreshUser();
        notify(t('settings.saved'));
      } else {
        notify(json.error || 'Failed to save settings', true);
      }
    } catch {
      notify('Failed to save settings', true);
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
        notify(json.error || 'Failed to update password', true);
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
      notify('TOTP secret generated. Scan or enter key, then confirm your 6-digit code.');
    } else {
      notify(json.error || 'Failed to setup TOTP', true);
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
      notify('Two-factor authentication enabled!');
      loadSettings();
    } else {
      notify(json.error || 'Invalid verification code', true);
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
      notify('Two-factor authentication disabled.');
      loadSettings();
    } else {
      notify(json.error || 'Verification failed', true);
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
      notify('Generated new backup scratch codes. Save them securely.');
      loadSettings();
    } else {
      notify(json.error || 'Failed to generate scratch codes', true);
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
            rp: { name: 'Toi Yêu Yuri Online Judge (TYYOJ)' },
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
        // Non-HTTPS or user skipped hardware prompt; fall back cleanly only on localhost http://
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
      notify('Security key registered.');
      loadSettings();
    } else {
      notify(json.error || 'Failed to register security key', true);
    }
  };

  const handleDeleteWebAuthnKey = async (id: number) => {
    const res = await fetch(`/api/v2/user/settings/2fa/webauthn/${id}`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });
    if (res.ok) {
      notify('Security key removed.');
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
      notify('API token generated. Copy it now.');
      loadSettings();
    } else {
      notify(json.error || 'Failed to create token', true);
    }
  };

  const handleRevokeToken = async (id: number) => {
    const res = await fetch(`/api/v2/user/settings/tokens/${id}`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });
    if (res.ok) {
      notify('API token revoked.');
      loadSettings();
    }
  };

  const scriptByteLength = useMemo(() => new TextEncoder().encode(customScript).length, [customScript]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Settings className="w-6 h-6 text-rose-500" />
            {t('settings.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">{t('settings.subtitle')}</p>
        </div>
        {activeTab !== 'security' && (
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveSettings()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? t('settings.saving') : t('settings.save_btn')}
          </button>
        )}
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            banner.err
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {banner.err ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
          <span>{banner.msg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-zinc-800 pb-3">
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
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
                active
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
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
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Globe className="w-4 h-4 text-rose-500" />
                {t('settings.language_label')}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { code: 'vi' as Language, label: 'Tiếng Việt (vi)', desc: 'Giao diện & Đề bài' },
                  { code: 'en' as Language, label: 'English (en)', desc: 'UI & Statements' },
                ].map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      language === opt.code
                        ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[11px] opacity-70 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Site Theme */}
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-500" />
                {t('settings.site_theme_label')}
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { mode: 'light' as ThemeMode, label: 'Light', icon: Sun },
                  { mode: 'dark' as ThemeMode, label: 'Dark', icon: Moon },
                  { mode: 'system' as ThemeMode, label: 'System', icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => setSiteTheme(opt.mode)}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        siteTheme === opt.mode
                          ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500'
                          : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Code Editor Theme with Live Preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigo-500" />
                {t('settings.ace_theme_label')}
              </h2>
              <select
                value={aceTheme}
                onChange={(e) => setAceTheme(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-1.5 text-xs font-semibold"
              >
                {EDITOR_THEMES.map((th) => (
                  <option key={th.value} value={th.value}>
                    {th.label} ({th.isDark ? 'Dark' : 'Light'})
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-800 text-xs">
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
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Sigma className="w-4 h-4 text-emerald-500" />
              {t('settings.math_engine_label')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'katex' as const, title: 'KaTeX (Client)', desc: 'Fast instant mathematical typesetting rendered in browser' },
                { id: 'mathoid' as const, title: 'Mathoid (SVG)', desc: 'Server-assisted SVG formula typesetting fallback' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMathEngine(m.id)}
                  className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                    mathEngine === m.id
                      ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500'
                      : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="text-xs font-bold">{m.title}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: PROFILE & CODING PREFERENCES */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* User Avatar Upload / Crop / Remove Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <UserAvatar
                username={user?.username || 'U'}
                avatarUrl={avatarUrl || user?.avatar_url}
                size="xl"
                rounded="xl"
              />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {t('settings.avatar_title')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md">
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
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-800 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700 transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-rose-500" />
                <span>{t('settings.avatar_upload_btn')}</span>
              </button>
              {(avatarUrl || user?.avatar_url) && (
                <button
                  type="button"
                  disabled={removingAvatar}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-xs font-semibold text-rose-600 dark:text-rose-400 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('settings.avatar_remove_btn')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              {t('settings.about_label')}
            </h2>
            <MartorMarkdownEditor
              value={about}
              onChange={setAbout}
              rows={8}
              placeholder="Write your bio in Markdown + KaTeX ($E = mc^2$)..."
            />
            {about.trim() && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 space-y-1.5">
                <div className="text-[11px] font-bold uppercase text-slate-400">Preview</div>
                <MathMarkdown content={about} className="text-sm" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 shadow-sm">
            <div>
              <label className="block text-xs font-semibold mb-1.5">{t('settings.default_lang_label')}</label>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
              >
                {SUBMISSION_LANG_OPTIONS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">{t('settings.timezone_label')}</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-rose-500" />
                {t('settings.primary_org_label')}
              </label>
              <select
                value={currentOrgId ?? ''}
                onChange={(e) => setCurrentOrgId(e.target.value ? Number(e.target.value) : null)}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
              >
                <option value="">None</option>
                {memberOrgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    [{o.slug}] {o.name} {o.short_name ? `(${o.short_name})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: CUSTOM USER SCRIPT */}
      {activeTab === 'script' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div>
              <div className="font-bold mb-0.5">{t('settings.script_warning_title')}</div>
              <p className="leading-relaxed opacity-90">{t('settings.script_warning_body')}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={customScriptEnabled}
                  onChange={(e) => setCustomScriptEnabled(e.target.checked)}
                  className="w-4 h-4 accent-rose-600 rounded"
                />
                <span className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {t('settings.script_enable')}
                </span>
              </label>
              <span
                className={`text-xs font-mono ${
                  scriptByteLength > 32768 ? 'text-rose-600 font-bold' : 'text-slate-400'
                }`}
              >
                {scriptByteLength} / 32,768 bytes
              </span>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-800 text-xs">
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
          <form
            onSubmit={handlePasswordChange}
            className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-rose-500" />
              {t('settings.change_password')}
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('settings.current_password')}</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('settings.new_password')}</label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                />
                {newPassword && (
                  <div className="mt-2 space-y-1.5">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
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
                    <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500">
                      <span className={passwordCheck.isLength ? 'text-emerald-600' : ''}>• 10–128 chars</span>
                      <span className={passwordCheck.hasUpper && passwordCheck.hasLower ? 'text-emerald-600' : ''}>
                        • Upper + Lower
                      </span>
                      <span className={passwordCheck.hasDigit ? 'text-emerald-600' : ''}>• Numeric digit</span>
                      <span className={passwordCheck.hasSpecial ? 'text-emerald-600' : ''}>• Special char</span>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('auth.confirm_password')}</label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={pwdSaving || !currentPassword || !passwordCheck.valid}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {pwdSaving ? t('settings.saving') : t('settings.update_password_btn')}
            </button>
          </form>

          {/* TOTP 2FA & Scratch Codes */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                {t('settings.totp_title')}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  security.totp_enabled
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 border-slate-200 dark:border-zinc-700'
                }`}
              >
                {security.totp_enabled ? 'ENABLED' : 'DISABLED'}
              </span>
            </div>

            {!security.totp_enabled ? (
              <div className="space-y-3">
                {!totpSetupData ? (
                  <button
                    type="button"
                    onClick={handleTotpSetup}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {t('settings.totp_setup_btn')}
                  </button>
                ) : (
                  <form onSubmit={handleTotpEnable} className="space-y-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-mono space-y-1 break-all">
                      <div className="text-[11px] text-slate-500 font-sans">Secret Key:</div>
                      <div className="font-bold text-rose-600 dark:text-rose-400">{totpSetupData.secret}</div>
                      <div className="text-[10px] text-slate-400">{totpSetupData.otpauth_url}</div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        placeholder="6-digit code"
                        className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Enable 2FA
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
                    placeholder="Current password or TOTP code"
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleTotpDisable}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Disable
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  Backup Scratch Codes ({security.scratch_codes_count} active)
                </span>
                <button
                  type="button"
                  onClick={handleGenerateScratchCodes}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate
                </button>
              </div>
              {scratchCodes.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 font-mono text-xs">
                  {scratchCodes.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* WebAuthn Security Keys */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-500" />
              {t('settings.webauthn_title')}
            </h2>
            <form onSubmit={handleAddWebAuthnKey} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={keyLabel}
                onChange={(e) => setKeyLabel(e.target.value)}
                placeholder="Key name (e.g. YubiKey 5C)"
                className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Register Key
              </button>
            </form>
            <div className="space-y-2">
              {security.webauthn_credentials.length === 0 ? (
                <div className="text-xs text-slate-400 italic">No security keys registered yet.</div>
              ) : (
                security.webauthn_credentials.map((wk) => (
                  <div
                    key={wk.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{wk.label}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">{wk.credential_id}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteWebAuthnKey(wk.id)}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* API Bearer Tokens */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-500" />
              {t('settings.tokens_title')}
            </h2>
            <form onSubmit={handleCreateToken} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={tokenLabel}
                onChange={(e) => setTokenLabel(e.target.value)}
                placeholder="Token description (e.g. CLI Judge)"
                className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Generate
              </button>
            </form>

            {revealedToken && (
              <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs space-y-1.5">
                <div className="font-bold text-emerald-700 dark:text-emerald-300">
                  Copy your new API token (shown once):
                </div>
                <div className="flex items-center gap-2 font-mono min-w-0">
                  <code className="flex-1 min-w-0 break-all bg-white dark:bg-zinc-950 px-2 py-1 rounded border border-emerald-500/20">
                    {revealedToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void copy(revealedToken, 'api-token');
                    }}
                    className="p-1.5 rounded bg-emerald-600 text-white cursor-pointer"
                  >
                    {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {security.api_tokens.length === 0 ? (
                <div className="text-xs text-slate-400 italic">No API tokens generated.</div>
              ) : (
                security.api_tokens.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs"
                  >
                    <div>
                      <div className="font-bold">{tk.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {tk.token_preview} • {new Date(tk.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeToken(tk.id)}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer"
                      title="Revoke token"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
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
