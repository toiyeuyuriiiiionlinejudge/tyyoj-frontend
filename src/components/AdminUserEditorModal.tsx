/**
 * @file Full Two-Tab Admin User & Profile Studio Modal (`Account & Permissions` and
 * `Profile, Moderation & Security`) with dual-pane RBAC selectors, inline group creator,
 * password reset & session revocation, 2FA/WebAuthn management, and sticky save actions.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  Code2,
  Eye,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';
import { MathMarkdown } from './MathMarkdown';
import { UserAvatar } from './UserAvatar';
import { ModalOverlay } from './Portal';

interface PickerGroup {
  id: number;
  name: string;
  permission_ids: number[];
}

interface PickerPermission {
  id: number;
  codename: string;
  name: string;
}

interface PickerOrg {
  id: number;
  slug: string;
  name: string;
}

interface PickerContest {
  id: number;
  key: string;
  name: string;
}

interface WebAuthnRow {
  id: number;
  device_name: string;
  label: string;
  credential_id: string;
  credential_id_preview: string;
  public_key: string;
  sign_counter: number;
  created_at: string;
}

interface AdminUserEditorModalProps {
  /** Authenticated bearer token. */
  token: string;
  /** Target user ID, or `null` when creating a new user (`+ Add User`). */
  userId: number | null;
  /** Signed-in admin's own user ID (prevents self-deletion). */
  currentUserId?: number;
  /** Whether the signed-in admin holds `admin_tier === 'owner'`. */
  isOwner: boolean;
  /** Close handler. */
  onClose: () => void;
  /** Switches the modal to edit a newly created ID or reset back to create mode. */
  onSwitchUser: (nextUserId: number | null) => void;
  /** Callback invoked after mutating a user so the parent directory refreshes. */
  onSaved: () => void;
  /** Toast notification callback. */
  onToast: (msg: string, isError?: boolean) => void;
}

interface DualPaneItem {
  id: number;
  label: string;
  hint?: string;
}

interface DualPaneSelectorProps {
  title: string;
  availableTitle: string;
  chosenTitle: string;
  filterPlaceholder: string;
  chooseAllLabel: string;
  removeAllLabel: string;
  items: DualPaneItem[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  headerAction?: React.ReactNode;
}

/**
 * Reusable Django-style dual-pane multi-selector (`Available` <-> `Chosen`) with live search.
 */
const DualPaneSelector: React.FC<DualPaneSelectorProps> = ({
  title,
  availableTitle,
  chosenTitle,
  filterPlaceholder,
  chooseAllLabel,
  removeAllLabel,
  items,
  selectedIds,
  onChange,
  headerAction,
}) => {
  const [filter, setFilter] = useState('');
  const [highlightedAvail, setHighlightedAvail] = useState<number[]>([]);
  const [highlightedChosen, setHighlightedChosen] = useState<number[]>([]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const needle = filter.trim().toLowerCase();

  const availableItems = useMemo(
    () =>
      items.filter(
        (it) =>
          !selectedSet.has(it.id) &&
          (!needle ||
            it.label.toLowerCase().includes(needle) ||
            (it.hint && it.hint.toLowerCase().includes(needle))),
      ),
    [items, needle, selectedSet],
  );

  const chosenItems = useMemo(
    () =>
      items.filter(
        (it) =>
          selectedSet.has(it.id) &&
          (!needle ||
            it.label.toLowerCase().includes(needle) ||
            (it.hint && it.hint.toLowerCase().includes(needle))),
      ),
    [items, needle, selectedSet],
  );

  const toggleHighlight = (list: number[], setList: (next: number[]) => void, id: number) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const addHighlighted = () => {
    if (highlightedAvail.length === 0) return;
    const next = new Set(selectedIds);
    highlightedAvail.forEach((id) => next.add(id));
    onChange(Array.from(next));
    setHighlightedAvail([]);
  };

  const removeHighlighted = () => {
    if (highlightedChosen.length === 0) return;
    const rm = new Set(highlightedChosen);
    onChange(selectedIds.filter((id) => !rm.has(id)));
    setHighlightedChosen([]);
  };

  return (
    <div className="p-3.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{title}</span>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={filterPlaceholder}
            className="w-44 max-w-full rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass px-2.5 py-1 text-[11px] text-slate-900 dark:text-white"
          />
          {headerAction}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 items-center">
        {/* Available */}
        <div className="rounded-xl tyyoj-glass overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 dark:bg-zinc-950 border-b border-slate-900/10 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span>
              {availableTitle} ({availableItems.length})
            </span>
            <button
              type="button"
              onClick={() => onChange(items.map((it) => it.id))}
              className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              {chooseAllLabel}
            </button>
          </div>
          <div className="h-40 overflow-y-auto divide-y divide-slate-900/10 dark:divide-white/10/80">
            {availableItems.map((it) => {
              const active = highlightedAvail.includes(it.id);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => toggleHighlight(highlightedAvail, setHighlightedAvail, it.id)}
                  onDoubleClick={() => onChange([...selectedIds, it.id])}
                  className={`w-full text-left px-3 py-1.5 text-[11px] flex items-center justify-between gap-2 transition cursor-pointer ${
                    active
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <span className="truncate font-mono">{it.label}</span>
                  {it.hint && (
                    <span className="text-[10px] text-slate-400 truncate max-w-[120px]">{it.hint}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Transfer Buttons */}
        <div className="flex md:flex-col items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={addHighlighted}
            disabled={highlightedAvail.length === 0}
            className="p-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass hover:bg-slate-900/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            aria-label="Add selected items"
          >
            <ArrowRight className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
          </button>
          <button
            type="button"
            onClick={removeHighlighted}
            disabled={highlightedChosen.length === 0}
            className="p-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass hover:bg-slate-900/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            aria-label="Remove selected items"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
          </button>
        </div>

        {/* Chosen */}
        <div className="rounded-xl tyyoj-glass overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-100 dark:bg-zinc-950 border-b border-slate-900/10 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span>
              {chosenTitle} ({chosenItems.length})
            </span>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:underline cursor-pointer"
            >
              {removeAllLabel}
            </button>
          </div>
          <div className="h-40 overflow-y-auto divide-y divide-slate-900/10 dark:divide-white/10/80">
            {chosenItems.map((it) => {
              const active = highlightedChosen.includes(it.id);
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => toggleHighlight(highlightedChosen, setHighlightedChosen, it.id)}
                  onDoubleClick={() => onChange(selectedIds.filter((x) => x !== it.id))}
                  className={`w-full text-left px-3 py-1.5 text-[11px] flex items-center justify-between gap-2 transition cursor-pointer ${
                    active
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <span className="truncate font-mono">{it.label}</span>
                  {it.hint && (
                    <span className="text-[10px] text-slate-400 truncate max-w-[120px]">{it.hint}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface UserEditorFormState {
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  confirm_password: string;
  is_active: boolean;
  is_banned: boolean;
  admin_tier: string;
  quota_mb: string;
  use_default_quota: boolean;
  group_ids: number[];
  permission_ids: number[];
  organization_ids: number[];
  avatar_url: string;
  display_rank: string;
  display_name_override: string;
  badges_text: string;
  display_badge: string;
  about: string;
  points: string;
  rating: string;
  timezone: string;
  language: string;
  default_language: string;
  ace_theme: string;
  math_engine: string;
  comment_mute: boolean;
  is_verified: boolean;
  is_unlisted: boolean;
  allow_tagging: boolean;
  ban_reason: string;
  internal_notes: string;
  ip_allowlist: string;
  custom_script: string;
  custom_script_enabled: boolean;
  current_contest_id: string;
  totp_enabled: boolean;
  last_login: string | null;
  date_joined: string | null;
  last_access_time: string | null;
  last_ip: string;
  password_algorithm: string;
}

const DEFAULT_FORM_STATE: UserEditorFormState = {
  username: '',
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  confirm_password: '',
  is_active: true,
  is_banned: false,
  admin_tier: 'none',
  quota_mb: '0',
  use_default_quota: true,
  group_ids: [],
  permission_ids: [],
  organization_ids: [],
  avatar_url: '',
  display_rank: 'user',
  display_name_override: '',
  badges_text: '',
  display_badge: '',
  about: '',
  points: '0',
  rating: '0',
  timezone: 'Asia/Ho_Chi_Minh',
  language: 'vi',
  default_language: 'CPP14',
  ace_theme: 'github-light',
  math_engine: 'katex',
  comment_mute: false,
  is_verified: false,
  is_unlisted: false,
  allow_tagging: true,
  ban_reason: '',
  internal_notes: '',
  ip_allowlist: '',
  custom_script: '',
  custom_script_enabled: false,
  current_contest_id: '',
  totp_enabled: false,
  last_login: null,
  date_joined: null,
  last_access_time: null,
  last_ip: '',
  password_algorithm: 'argon2id',
};

function defaultQuotaMbForTier(tier: string): string {
  switch (tier) {
    case 'super_admin':
      return '10240';
    case 'content_admin':
      return '2048';
    case 'curator':
      return '512';
    default:
      return '0';
  }
}

/**
 * Full Two-Tab User & Profile Studio Modal (`Account & Permissions` and `Profile, Moderation & Security`).
 */
export const AdminUserEditorModal: React.FC<AdminUserEditorModalProps> = ({
  token,
  userId,
  currentUserId,
  isOwner,
  onClose,
  onSwitchUser,
  onSaved,
  onToast,
}) => {
  const { t } = useI18n();
  const isCreateMode = userId === null;
  const [activeTab, setActiveTab] = useState<'account' | 'profile'>('account');
  const [loadedTargetKey, setLoadedTargetKey] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<UserEditorFormState>(DEFAULT_FORM_STATE);
  const [groups, setGroups] = useState<PickerGroup[]>([]);
  const [permissions, setPermissions] = useState<PickerPermission[]>([]);
  const [orgs, setOrgs] = useState<PickerOrg[]>([]);
  const [contests, setContests] = useState<PickerContest[]>([]);
  const [webauthn, setWebauthn] = useState<WebAuthnRow[]>([]);

  const [aboutPreview, setAboutPreview] = useState(false);
  const [orgFilter, setOrgFilter] = useState('');

  // Inline Password Reset panel (Edit mode)
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [resetPwd, setResetPwd] = useState('');
  const [resetPwdConfirm, setResetPwdConfirm] = useState('');
  const [resettingPwd, setResettingPwd] = useState(false);

  // Inline + Create Group modal
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupPermIds, setNewGroupPermIds] = useState<number[]>([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token],
  );

  const targetKey = `${userId ?? 'new'}|${token ?? ''}`;
  const loading = loadedTargetKey !== targetKey;

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        if (isCreateMode) {
          const res = await fetch('/api/v2/admin/groups', { headers: authHeaders() });
          const d = await res.json();
          if (!active) return;
          setForm(DEFAULT_FORM_STATE);
          setWebauthn([]);
          if (res.ok) {
            setGroups(Array.isArray(d?.data) ? (d.data as PickerGroup[]) : []);
            setPermissions(Array.isArray(d?.permissions) ? (d.permissions as PickerPermission[]) : []);
            setOrgs(Array.isArray(d?.organizations) ? (d.organizations as PickerOrg[]) : []);
            setContests(Array.isArray(d?.contests) ? (d.contests as PickerContest[]) : []);
          }
        } else {
          const res = await fetch(`/api/v2/admin/users/${userId}`, { headers: authHeaders() });
          const d = await res.json();
          if (!active) return;
          if (!res.ok || !d?.data?.user) {
            onToast(d?.error || t('usersMgmt.load_failed'), true);
            onClose();
            return;
          }
          const u = d.data.user;
          const p = d.data.profile || {};
          const pick = d.data.pickers || {};
          setGroups(Array.isArray(pick.groups) ? pick.groups : []);
          setPermissions(Array.isArray(pick.permissions) ? pick.permissions : []);
          setOrgs(Array.isArray(pick.organizations) ? pick.organizations : []);
          setContests(Array.isArray(pick.contests) ? pick.contests : []);
          setWebauthn(Array.isArray(d.data.webauthn_credentials) ? d.data.webauthn_credentials : []);

          const quotaBytes = typeof u.media_quota_bytes === 'number' ? u.media_quota_bytes : null;
          setForm({
            username: u.username || '',
            first_name: u.first_name || '',
            last_name: u.last_name || '',
            email: u.email || '',
            password: '',
            confirm_password: '',
            is_active: Boolean(u.is_active),
            is_banned: Boolean(u.is_banned),
            admin_tier: u.admin_tier || 'none',
            quota_mb:
              quotaBytes !== null
                ? String(Math.round(quotaBytes / (1024 * 1024)))
                : defaultQuotaMbForTier(u.admin_tier || 'none'),
            use_default_quota: quotaBytes === null && u.admin_tier !== 'owner',
            group_ids: Array.isArray(u.group_ids) ? u.group_ids : [],
            permission_ids: Array.isArray(u.permission_ids) ? u.permission_ids : [],
            organization_ids: Array.isArray(p.organization_ids) ? p.organization_ids : [],
            avatar_url: p.avatar_url || '',
            display_rank: p.display_rank || 'user',
            display_name_override: p.display_name_override || '',
            badges_text: Array.isArray(p.badges) ? p.badges.join(', ') : '',
            display_badge: p.display_badge || '',
            about: p.about || '',
            points: String(p.points ?? 0),
            rating: String(p.rating ?? 0),
            timezone: p.timezone || 'Asia/Ho_Chi_Minh',
            language: p.language || 'vi',
            default_language: p.default_language || 'CPP14',
            ace_theme: p.ace_theme || 'github-light',
            math_engine: p.math_engine || 'katex',
            comment_mute: Boolean(p.comment_mute || u.is_muted),
            is_verified: Boolean(u.is_verified),
            is_unlisted: Boolean(p.is_unlisted),
            allow_tagging: p.allow_tagging !== false,
            ban_reason: p.ban_reason || '',
            internal_notes: p.internal_notes || '',
            ip_allowlist: p.ip_allowlist || '',
            custom_script: p.custom_script || '',
            custom_script_enabled: Boolean(p.custom_script_enabled),
            current_contest_id: p.current_contest_id ? String(p.current_contest_id) : '',
            totp_enabled: Boolean(p.totp_enabled),
            last_login: u.last_login || null,
            date_joined: u.date_joined || null,
            last_access_time: p.last_access_time || null,
            last_ip: p.last_ip || '',
            password_algorithm: u.password_algorithm || 'argon2id',
          });
        }
      } catch {
        if (active) {
          onToast(t('usersMgmt.load_failed'), true);
        }
      } finally {
        if (active) {
          setLoadedTargetKey(targetKey);
        }
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [authHeaders, isCreateMode, onClose, onToast, t, targetKey, userId]);

  const targetIsOwner = !isCreateMode && form.admin_tier === 'owner';
  const filteredOrgs = useMemo(() => {
    const q = orgFilter.trim().toLowerCase();
    if (!q) return orgs;
    return orgs.filter(
      (o) => o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q),
    );
  }, [orgFilter, orgs]);

  const handleSave = async (afterAction: 'close' | 'continue' | 'add_another') => {
    if (isCreateMode && form.password !== form.confirm_password) {
      onToast(t('usersMgmt.password_mismatch'), true);
      return;
    }
    setSaving(true);
    try {
      const parsedMb = Number(form.quota_mb);
      const quotaBytes =
        form.admin_tier === 'owner' || form.use_default_quota
          ? null
          : Number.isFinite(parsedMb) && parsedMb >= 0
            ? Math.round(parsedMb * 1024 * 1024)
            : 0;
      const badges = form.badges_text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const commonPayload: Record<string, unknown> = {
        username: form.username.trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        is_active: form.is_active,
        is_banned: form.is_banned,
        admin_tier: form.admin_tier,
        media_quota_bytes: quotaBytes,
        use_default_quota: form.use_default_quota,
        group_ids: form.group_ids,
        permission_ids: form.permission_ids,
        organization_ids: form.organization_ids,
        display_rank: form.display_rank.trim() || 'user',
        display_name_override: form.display_name_override.trim(),
        badges,
        display_badge: form.display_badge.trim(),
        about: form.about,
        points: Number.isFinite(Number(form.points)) ? Number(form.points) : 0,
        rating: Number.isFinite(Number(form.rating)) ? Math.round(Number(form.rating)) : 0,
        timezone: form.timezone.trim() || 'Asia/Ho_Chi_Minh',
        language: form.language,
        default_language: form.default_language,
        ace_theme: form.ace_theme,
        math_engine: form.math_engine,
        comment_mute: form.comment_mute,
        is_verified: form.is_verified,
        is_unlisted: form.is_unlisted,
        allow_tagging: form.allow_tagging,
        ban_reason: form.ban_reason.trim(),
        internal_notes: form.internal_notes,
        ip_allowlist: form.ip_allowlist.trim(),
        custom_script_enabled: form.custom_script_enabled,
        current_contest_id: form.current_contest_id ? Number(form.current_contest_id) : null,
        clear_current_contest: !form.current_contest_id,
      };

      const url = isCreateMode ? '/api/v2/admin/users' : `/api/v2/admin/users/${userId}`;
      const method = isCreateMode ? 'POST' : 'PUT';
      if (isCreateMode) {
        commonPayload.password = form.password;
      }

      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(commonPayload),
      });
      const d = await res.json();
      if (!res.ok) {
        onToast(d?.error || t('usersMgmt.save_failed'), true);
        return;
      }
      onToast(d?.message || t('usersMgmt.saved_ok'));
      onSaved();

      const newId = d?.data?.user?.id ?? userId;
      if (afterAction === 'close') {
        onClose();
      } else if (afterAction === 'add_another') {
        onSwitchUser(null);
        setForm(DEFAULT_FORM_STATE);
        setActiveTab('account');
      } else if (newId !== null) {
        onSwitchUser(Number(newId));
      }
    } catch {
      onToast(t('usersMgmt.save_failed'), true);
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!userId) return;
    if (!resetPwd || resetPwd !== resetPwdConfirm) {
      onToast(t('usersMgmt.password_mismatch'), true);
      return;
    }
    setResettingPwd(true);
    try {
      const res = await fetch(`/api/v2/admin/users/${userId}/password`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ new_password: resetPwd }),
      });
      const d = await res.json();
      if (res.ok) {
        onToast(d?.message || t('usersMgmt.password_reset_ok'));
        setResetPwd('');
        setResetPwdConfirm('');
        setShowPasswordReset(false);
      } else {
        onToast(d?.error || t('usersMgmt.save_failed'), true);
      }
    } catch {
      onToast(t('usersMgmt.save_failed'), true);
    } finally {
      setResettingPwd(false);
    }
  };

  const handleReset2fa = async () => {
    if (!userId) return;
    const res = await fetch(`/api/v2/admin/users/${userId}/reset-2fa`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      onToast(d?.message || t('usersMgmt.totp_reset_ok'));
      setForm((prev) => ({ ...prev, totp_enabled: false }));
      onSaved();
    } else {
      onToast(d?.error || t('usersMgmt.save_failed'), true);
    }
  };

  const handleClearAvatar = async () => {
    if (!userId) return;
    const res = await fetch(`/api/v2/admin/users/${userId}/avatar`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      onToast(d?.message || t('usersMgmt.avatar_reset_ok'));
      setForm((prev) => ({ ...prev, avatar_url: '' }));
      onSaved();
    } else {
      onToast(d?.error || t('usersMgmt.save_failed'), true);
    }
  };

  const handleDeleteWebAuthn = async (credId: number) => {
    if (!userId) return;
    const res = await fetch(`/api/v2/admin/users/${userId}/webauthn/${credId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      onToast(d?.message || t('usersMgmt.webauthn_removed'));
      setWebauthn((prev) => prev.filter((row) => row.id !== credId));
    } else {
      onToast(d?.error || t('usersMgmt.save_failed'), true);
    }
  };

  const handleDeleteUser = async () => {
    if (!userId) return;
    if (!window.confirm(`${t('usersMgmt.confirm_delete')} "${form.username}"?`)) return;
    const res = await fetch(`/api/v2/admin/users/${userId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      onToast(d?.message || t('usersMgmt.deleted_ok'));
      onSaved();
      onClose();
    } else {
      onToast(d?.error || t('usersMgmt.delete_failed'), true);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setCreatingGroup(true);
    try {
      const res = await fetch('/api/v2/admin/groups', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ name: newGroupName.trim(), permission_ids: newGroupPermIds }),
      });
      const d = await res.json();
      if (res.ok && d?.data?.id) {
        const created = d.data as PickerGroup;
        setGroups((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        setForm((prev) => ({
          ...prev,
          group_ids: prev.group_ids.includes(created.id) ? prev.group_ids : [...prev.group_ids, created.id],
        }));
        setNewGroupName('');
        setNewGroupPermIds([]);
        setShowCreateGroup(false);
        onToast(t('usersMgmt.group_created'));
      } else {
        onToast(d?.error || t('usersMgmt.save_failed'), true);
      }
    } catch {
      onToast(t('usersMgmt.save_failed'), true);
    } finally {
      setCreatingGroup(false);
    }
  };

  const formatDate = (val: string | null) => formatDateTime(val);

  return (
    <>
    <ModalOverlay
      isOpen={true}
      onClose={onClose}
      containerClassName="max-w-5xl"
      backdropClass="bg-black/65 backdrop-blur-xs"
    >
      <div className="w-full max-h-[92vh] flex flex-col rounded-2xl tyyoj-glass-modal shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-900/[0.03] dark:bg-white/[0.03]">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar username={form.username || 'U'} avatarUrl={form.avatar_url} size="sm" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {isCreateMode
                  ? t('usersMgmt.create_title')
                  : `${t('usersMgmt.edit_title')}: ${form.username}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('usersMgmt.studio_subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl p-0.5 bg-slate-200/70 dark:bg-zinc-800 border border-slate-300/60 dark:border-zinc-700">
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'account'
                    ? 'tyyoj-glass text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  {t('usersMgmt.tab_account')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'profile'
                    ? 'tyyoj-glass text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <UserCog className="w-3.5 h-3.5" />
                  {t('usersMgmt.tab_profile')}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              aria-label={t('admin.cancel')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('common.loading')}
            </div>
          ) : activeTab === 'account' ? (
            <div className="space-y-5">
              {/* Identity Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('auth.username')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.email_address')} *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.first_name')}
                  </label>
                  <input
                    type="text"
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.last_name')}
                  </label>
                  <input
                    type="text"
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Password Section */}
              {isCreateMode ? (
                <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('auth.password')} *
                    </label>
                    <input
                      type="password"
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('usersMgmt.confirm_password')} *
                    </label>
                    <input
                      type="password"
                      required
                      value={form.confirm_password}
                      onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                      className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {t('auth.password')}:{' '}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        algorithm={form.password_algorithm} · ********
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPasswordReset(!showPasswordReset)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{t('usersMgmt.change_password_btn')}</span>
                    </button>
                  </div>

                  {showPasswordReset && (
                    <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            {t('usersMgmt.new_password')}
                          </label>
                          <input
                            type="password"
                            value={resetPwd}
                            onChange={(e) => setResetPwd(e.target.value)}
                            className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            {t('usersMgmt.confirm_password')}
                          </label>
                          <input
                            type="password"
                            value={resetPwdConfirm}
                            onChange={(e) => setResetPwdConfirm(e.target.value)}
                            className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={resettingPwd}
                        onClick={() => void handleResetPassword()}
                        className="px-3.5 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        {resettingPwd ? t('usersMgmt.resetting') : t('usersMgmt.reset_password_revoke')}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Active Status, Tier & Media Quota */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]">
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('usersMgmt.active_label')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_banned}
                      onChange={(e) => setForm({ ...form, is_banned: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('admin.status_banned')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_verified}
                      onChange={(e) => setForm({ ...form, is_verified: e.target.checked })}
                      className="rounded accent-sky-600"
                    />
                    <span>{t('usersMgmt.verified_toggle')}</span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('admin.admin_tier')}
                  </label>
                  <select
                    value={form.admin_tier}
                    disabled={targetIsOwner && !isOwner}
                    onChange={(e) => {
                      const nextTier = e.target.value;
                      setForm({
                        ...form,
                        admin_tier: nextTier,
                        quota_mb: defaultQuotaMbForTier(nextTier),
                        use_default_quota: nextTier === 'owner' || form.use_default_quota,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="owner" disabled={!isOwner}>
                      owner ({t('media.unlimited')})
                    </option>
                    <option value="super_admin">super_admin (10 GB)</option>
                    <option value="content_admin">content_admin (2 GB)</option>
                    <option value="curator">curator (512 MB)</option>
                    <option value="none">none (User)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t('usersMgmt.media_quota_label')}
                  </label>
                  {form.admin_tier === 'owner' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" />
                      {t('media.unlimited')}
                    </span>
                  ) : (
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.use_default_quota}
                          onChange={(e) => setForm({ ...form, use_default_quota: e.target.checked })}
                          className="rounded accent-pink-600"
                        />
                        <span>{t('admin.use_default_quota')}</span>
                      </label>
                      {!form.use_default_quota && (
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.quota_mb}
                            onChange={(e) => setForm({ ...form, quota_mb: e.target.value })}
                            className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                          />
                          <span className="text-[11px] font-mono text-slate-500">MB</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Dual-Pane Groups Selector */}
              <DualPaneSelector
                title={t('usersMgmt.groups_label')}
                availableTitle={t('usersMgmt.available_groups')}
                chosenTitle={t('usersMgmt.chosen_groups')}
                filterPlaceholder={t('usersMgmt.filter_placeholder')}
                chooseAllLabel={t('usersMgmt.choose_all')}
                removeAllLabel={t('usersMgmt.remove_all')}
                items={groups.map((g) => ({
                  id: g.id,
                  label: g.name,
                  hint: `${g.permission_ids.length} perms`,
                }))}
                selectedIds={form.group_ids}
                onChange={(next) => setForm({ ...form, group_ids: next })}
                headerAction={
                  <button
                    type="button"
                    onClick={() => setShowCreateGroup(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{t('usersMgmt.add_group_btn')}</span>
                  </button>
                }
              />

              {/* Dual-Pane Permissions Selector */}
              <DualPaneSelector
                title={t('usersMgmt.permissions_label')}
                availableTitle={t('usersMgmt.available_perms')}
                chosenTitle={t('usersMgmt.chosen_perms')}
                filterPlaceholder={t('usersMgmt.filter_placeholder')}
                chooseAllLabel={t('usersMgmt.choose_all')}
                removeAllLabel={t('usersMgmt.remove_all')}
                items={permissions.map((p) => ({
                  id: p.id,
                  label: p.codename,
                  hint: p.name,
                }))}
                selectedIds={form.permission_ids}
                onChange={(next) => setForm({ ...form, permission_ids: next })}
              />

              {/* Important Dates Card */}
              {!isCreateMode && (
                <div className="p-3.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {t('usersMgmt.col_last_login')}:{' '}
                    </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {formatDate(form.last_login)}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {t('usersMgmt.date_joined')}:{' '}
                    </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {formatDate(form.date_joined)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: PROFILE, MODERATION & SECURITY */
            <div className="space-y-5">
              {/* Avatar + Core Display Fields */}
              <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <UserAvatar username={form.username || 'U'} avatarUrl={form.avatar_url} size="lg" />
                  <div className="space-y-0.5 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {form.display_name_override || form.username}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                      {form.avatar_url || t('usersMgmt.default_avatar')}
                    </div>
                  </div>
                </div>
                {!isCreateMode && (
                  <button
                    type="button"
                    onClick={() => void handleClearAvatar()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('usersMgmt.reset_avatar')}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.display_rank')}
                  </label>
                  <input
                    type="text"
                    value={form.display_rank}
                    onChange={(e) => setForm({ ...form, display_rank: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.display_name_override')}
                  </label>
                  <input
                    type="text"
                    value={form.display_name_override}
                    onChange={(e) => setForm({ ...form, display_name_override: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.points_label')}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.points}
                    onChange={(e) => setForm({ ...form, points: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.badges_label')}
                  </label>
                  <input
                    type="text"
                    value={form.badges_text}
                    onChange={(e) => setForm({ ...form, badges_text: e.target.value })}
                    placeholder="champion, problem-setter, contributor"
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.display_badge')}
                  </label>
                  <input
                    type="text"
                    value={form.display_badge}
                    onChange={(e) => setForm({ ...form, display_badge: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Martor-style Self Description */}
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900/[0.03] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {t('usersMgmt.about_label')}
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-200/80 dark:bg-zinc-800 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setAboutPreview(false)}
                      className={`px-2.5 py-0.5 rounded-md cursor-pointer ${
                        !aboutPreview
                          ? 'tyyoj-glass text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Code2 className="w-3 h-3" />
                        {t('usersMgmt.editor_tab')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAboutPreview(true)}
                      className={`px-2.5 py-0.5 rounded-md cursor-pointer ${
                        aboutPreview
                          ? 'tyyoj-glass text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        {t('usersMgmt.preview_tab')}
                      </span>
                    </button>
                  </div>
                </div>
                {aboutPreview ? (
                  <div className="p-4 min-h-[120px] tyyoj-glass prose prose-sm dark:prose-invert max-w-none">
                    <MathMarkdown content={form.about || '*—*'} showHiddenPreview={true} />
                  </div>
                ) : (
                  <textarea
                    rows={4}
                    value={form.about}
                    onChange={(e) => setForm({ ...form, about: e.target.value })}
                    className="w-full p-3 text-xs font-mono tyyoj-glass text-slate-900 dark:text-white focus:outline-none"
                  />
                )}
              </div>

              {/* Organizations Checkbox List */}
              <div className="p-3.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {t('usersMgmt.organizations_label')} ({form.organization_ids.length})
                  </span>
                  <input
                    type="text"
                    value={orgFilter}
                    onChange={(e) => setOrgFilter(e.target.value)}
                    placeholder={t('usersMgmt.filter_placeholder')}
                    className="w-44 max-w-full rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass px-2.5 py-1 text-[11px] text-slate-900 dark:text-white"
                  />
                </div>
                <div className="max-h-32 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {filteredOrgs.map((org) => {
                    const checked = form.organization_ids.includes(org.id);
                    return (
                      <label
                        key={org.id}
                        className="flex items-center gap-2 p-2 rounded-lg tyyoj-glass-modal text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...form.organization_ids, org.id]
                              : form.organization_ids.filter((id) => id !== org.id);
                            setForm({ ...form, organization_ids: next });
                          }}
                          className="rounded accent-pink-600"
                        />
                        <span className="truncate text-slate-800 dark:text-slate-200">{org.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.timezone')}
                  </label>
                  <input
                    type="text"
                    value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.preferred_lang')}
                  </label>
                  <select
                    value={form.language}
                    onChange={(e) => setForm({ ...form, language: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="vi">Tiếng Việt (vi)</option>
                    <option value="en">English (en)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.ace_theme')}
                  </label>
                  <input
                    type="text"
                    value={form.ace_theme}
                    onChange={(e) => setForm({ ...form, ace_theme: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('usersMgmt.math_engine')}
                  </label>
                  <select
                    value={form.math_engine}
                    onChange={(e) => setForm({ ...form, math_engine: e.target.value })}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="katex">Browser — Fast (KaTeX)</option>
                    <option value="mathjax">Browser — Full LaTeX (MathJax)</option>
                    <option value="mathoid">Server — Vector SVG</option>
                  </select>
                </div>
              </div>

              {/* Moderation & Telemetry */}
              <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-3.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('usersMgmt.section_moderation')}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">{t('usersMgmt.last_access')}: </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {formatDate(form.last_access_time)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">{t('usersMgmt.last_ip')}: </span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {form.last_ip || '—'}
                    </span>
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400 mr-2">
                      {t('usersMgmt.current_contest')}:
                    </label>
                    <select
                      value={form.current_contest_id}
                      onChange={(e) => setForm({ ...form, current_contest_id: e.target.value })}
                      className="rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass px-2 py-1 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">—</option>
                      {contests.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.key} ({c.name})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.comment_mute}
                      onChange={(e) => setForm({ ...form, comment_mute: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('usersMgmt.comment_mute')}</span>
                  </label>
                  <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_unlisted}
                      onChange={(e) => setForm({ ...form, is_unlisted: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('usersMgmt.is_unlisted')}</span>
                  </label>
                  <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allow_tagging}
                      onChange={(e) => setForm({ ...form, allow_tagging: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('usersMgmt.allow_tagging')}</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('usersMgmt.ban_reason')}
                    </label>
                    <input
                      type="text"
                      value={form.ban_reason}
                      onChange={(e) => setForm({ ...form, ban_reason: e.target.value })}
                      className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('usersMgmt.internal_notes')}
                    </label>
                    <textarea
                      rows={2}
                      value={form.internal_notes}
                      onChange={(e) => setForm({ ...form, internal_notes: e.target.value })}
                      className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Security, 2FA, Custom Script & WebAuthn */}
              <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t('usersMgmt.section_security')}
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        form.totp_enabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      TOTP 2FA: {form.totp_enabled ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  {!isCreateMode && form.totp_enabled && (
                    <button
                      type="button"
                      onClick={() => void handleReset2fa()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{t('usersMgmt.reset_2fa_btn')}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('usersMgmt.ip_allowlist')}
                    </label>
                    <input
                      type="text"
                      value={form.ip_allowlist}
                      onChange={(e) => setForm({ ...form, ip_allowlist: e.target.value })}
                      placeholder="10.0.0.0/8, 203.0.113.42"
                      className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!form.custom_script_enabled}
                        onChange={(e) =>
                          setForm({ ...form, custom_script_enabled: !e.target.checked })
                        }
                        className="rounded accent-pink-600"
                      />
                      <span>{t('usersMgmt.disable_custom_script')}</span>
                    </label>
                  </div>
                </div>

                {form.custom_script && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {t('usersMgmt.custom_script_viewer')}
                    </span>
                    <pre className="p-3 rounded-xl tyyoj-glass text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto max-h-32">
                      {form.custom_script}
                    </pre>
                  </div>
                )}

                {!isCreateMode && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      {t('usersMgmt.webauthn_title')} ({webauthn.length})
                    </span>
                    <div className="w-full overflow-x-auto rounded-xl tyyoj-glass">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="py-2 px-3 whitespace-nowrap">{t('usersMgmt.wa_device')}</th>
                            <th className="py-2 px-3 whitespace-nowrap">{t('usersMgmt.wa_cred_id')}</th>
                            <th className="py-2 px-3 whitespace-nowrap">{t('usersMgmt.wa_pubkey')}</th>
                            <th className="py-2 px-3 whitespace-nowrap">{t('usersMgmt.wa_counter')}</th>
                            <th className="py-2 px-3 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                          {webauthn.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-4 text-center text-slate-400">
                                {t('usersMgmt.wa_empty')}
                              </td>
                            </tr>
                          ) : (
                            webauthn.map((w) => (
                              <tr key={w.id}>
                                <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                                  {w.device_name || w.label}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {w.credential_id_preview}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-500 max-w-[140px] truncate">
                                  {w.public_key ? `${w.public_key.slice(0, 18)}...` : '—'}
                                </td>
                                <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                                  {w.sign_counter}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteWebAuthn(w.id)}
                                    className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                                  >
                                    {t('usersMgmt.delete')}
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Action Bar */}
        <div className="px-5 py-3 border-t border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] flex flex-wrap items-center justify-between gap-2">
          <div>
            {!isCreateMode && !targetIsOwner && currentUserId !== userId && (
              <button
                type="button"
                onClick={() => void handleDeleteUser()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('usersMgmt.delete_user_btn')}</span>
              </button>
            )}
            {targetIsOwner && !isOwner && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                <Ban className="w-3.5 h-3.5" />
                {t('usersMgmt.owner_protected')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {t('admin.cancel')}
            </button>
            <button
              type="button"
              disabled={saving || (targetIsOwner && !isOwner)}
              onClick={() => void handleSave('add_another')}
              className="px-3.5 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass hover:bg-slate-900/5 dark:hover:bg-white/10 disabled:opacity-50 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              {t('usersMgmt.save_add_another')}
            </button>
            <button
              type="button"
              disabled={saving || (targetIsOwner && !isOwner)}
              onClick={() => void handleSave('continue')}
              className="px-3.5 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
            >
              {t('usersMgmt.save_continue')}
            </button>
            <button
              type="button"
              disabled={saving || (targetIsOwner && !isOwner)}
              onClick={() => void handleSave('close')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t('usersMgmt.save')}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>

      {/* Inline + Create Group Sub-Modal (portaled sequentially above main user modal) */}
      <ModalOverlay
        isOpen={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        containerClassName="max-w-md"
        backdropClass="bg-black/60 backdrop-blur-xs"
      >
          <form
            onSubmit={handleCreateGroup}
            className="w-full rounded-2xl tyyoj-glass-modal p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('usersMgmt.new_group_title')}
              </h4>
              <button
                type="button"
                onClick={() => setShowCreateGroup(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('usersMgmt.group_name_label')} *
              </label>
              <input
                type="text"
                required
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]">
              {permissions.map((p) => {
                const checked = newGroupPermIds.includes(p.id);
                return (
                  <label key={p.id} className="flex items-center gap-1.5 text-[11px] font-mono cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setNewGroupPermIds(
                          e.target.checked
                            ? [...newGroupPermIds, p.id]
                            : newGroupPermIds.filter((x) => x !== p.id),
                        );
                      }}
                      className="rounded accent-pink-600"
                    />
                    <span className="truncate text-slate-700 dark:text-slate-300">{p.codename}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateGroup(false)}
                className="px-3 py-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                {t('admin.cancel')}
              </button>
              <button
                type="submit"
                disabled={creatingGroup}
                className="px-3.5 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold cursor-pointer"
              >
                {t('usersMgmt.create_group_submit')}
              </button>
            </div>
          </form>
      </ModalOverlay>
    </>
  );
};
