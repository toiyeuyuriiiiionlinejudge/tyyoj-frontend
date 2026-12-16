/**
 * @file Admin Users & Accounts directory table with search, tier/status filters,
 * pagination, quick moderation badges, and launch controls for the Two-Tab User Studio.
 */

import React, { useEffect, useState } from 'react';
import {
  Ban,
  BadgeCheck,
  CheckCircle2,
  Edit,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  Trash2,
  UserCheck,
  VolumeX,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';
import { formatBytes, getTierBadgeClass } from '../utils/mediaHelpers';
import { PaginationBar } from './PaginationBar';
import { UserAvatar } from './UserAvatar';
import { AdminUserEditorModal } from './AdminUserEditorModal';
import { VerifiedBadge } from './VerifiedBadge';

export interface AdminUsersDirectoryItem {
  id: number;
  username: string;
  first_name?: string;
  last_name?: string;
  display_name_override?: string;
  email: string;
  avatar_url?: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  is_banned: boolean;
  is_muted: boolean;
  is_verified?: boolean;
  comment_mute?: boolean;
  is_unlisted?: boolean;
  totp_enabled?: boolean;
  admin_tier: string;
  media_quota_bytes?: number | null;
  media_used_bytes?: number;
  last_login?: string | null;
  date_joined?: string;
  permissions?: string[];
  group_names?: string[];
}

interface AdminUsersPanelProps {
  /** Bearer token for authenticated admin API requests. */
  token: string;
  /** Currently signed-in administrator ID (prevents self-deletion). */
  currentUserId?: number;
  /** Whether the signed-in administrator holds `admin_tier === 'owner'`. */
  isOwner: boolean;
  /** Toast notification callback surfaced by `AdminView`. */
  onToast: (msg: string, isError?: boolean) => void;
}

type StatusFilter = 'all' | 'owners_admins' | 'active' | 'banned' | 'muted' | 'unlisted' | '2fa';

function formatShortDate(iso?: string | null): string {
  return formatDateTime(iso);
}

/**
 * Searchable, filterable User & Account Management Panel rendered inside `/admin` -> Users.
 */
export const AdminUsersPanel: React.FC<AdminUsersPanelProps> = ({
  token,
  currentUserId,
  isOwner,
  onToast,
}) => {
  const { t } = useI18n();
  const [users, setUsers] = useState<AdminUsersDirectoryItem[]>([]);
  const [reloadTick, setReloadTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [editorState, setEditorState] = useState<{
    open: boolean;
    userId: number | null;
  }>({ open: false, userId: null });

  const requestKey = `${page}|${debouncedSearch}|${statusFilter}|${tierFilter}|${token}|${reloadTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      page: String(page),
      per_page: '20',
    });
    if (debouncedSearch) qs.set('q', debouncedSearch);
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    if (tierFilter !== 'all') qs.set('tier', tierFilter);

    fetch(`/api/v2/admin/users?${qs.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (res) => ({ ok: res.ok, d: await res.json() }))
      .then(({ ok, d }) => {
        if (!active) return;
        if (ok && Array.isArray(d?.data)) {
          setUsers(d.data as AdminUsersDirectoryItem[]);
          setTotalPages(Math.max(1, Number(d.total_pages) || 1));
          setTotalCount(Number(d.total) || d.data.length);
        } else {
          onToast(d?.error || t('usersMgmt.load_failed'), true);
        }
      })
      .catch(() => {
        if (active) {
          onToast(t('usersMgmt.load_failed'), true);
        }
      })
      .finally(() => {
        if (active) {
          setLoadedKey(requestKey);
        }
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, onToast, page, reloadTick, requestKey, statusFilter, t, tierFilter, token]);

  const handleToggleVerified = async (target: AdminUsersDirectoryItem) => {
    const nextVal = !target.is_verified;
    try {
      const res = await fetch(`/api/v2/admin/users/${target.id}/verified`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ is_verified: nextVal }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        onToast(t('usersMgmt.verify_updated'));
        setUsers((prev) =>
          prev.map((row) => (row.id === target.id ? { ...row, is_verified: nextVal } : row))
        );
        setReloadTick((prev) => prev + 1);
      } else {
        onToast(d?.error || t('usersMgmt.save_failed'), true);
      }
    } catch {
      onToast(t('usersMgmt.save_failed'), true);
    }
  };

  const handleDeleteUser = async (target: AdminUsersDirectoryItem) => {
    const confirmMsg = `${t('usersMgmt.confirm_delete')} "${target.username}"?`;
    if (!window.confirm(confirmMsg)) return;
    try {
      const res = await fetch(`/api/v2/admin/users/${target.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const d = await res.json();
      if (res.ok) {
        onToast(d?.message || t('usersMgmt.deleted_ok'));
        setReloadTick((prev) => prev + 1);
      } else {
        onToast(d?.error || t('usersMgmt.delete_failed'), true);
      }
    } catch {
      onToast(t('usersMgmt.delete_failed'), true);
    }
  };

  const statusPills: Array<{ key: StatusFilter; label: string }> = [
    { key: 'all', label: t('usersMgmt.filter_all') },
    { key: 'owners_admins', label: t('usersMgmt.filter_admins') },
    { key: 'active', label: t('usersMgmt.filter_active') },
    { key: 'banned', label: t('usersMgmt.filter_banned') },
    { key: 'muted', label: t('usersMgmt.filter_muted') },
    { key: 'unlisted', label: t('usersMgmt.filter_unlisted') },
    { key: '2fa', label: t('usersMgmt.filter_2fa') },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-medium text-slate-900 dark:text-white">
            {t('usersMgmt.title')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums-meta">
            {t('usersMgmt.subtitle')} ({totalCount})
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditorState({ open: true, userId: null })}
          className="tyyoj-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t('usersMgmt.add_user')}</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="tyyoj-glass p-4 rounded-2xl space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('usersMgmt.search_placeholder')}
              className="tyyoj-input w-full pl-9 pr-3 min-h-[38px] rounded-lg text-xs"
            />
          </div>
          <select
            value={tierFilter}
            onChange={(e) => {
              setTierFilter(e.target.value);
              setPage(1);
            }}
            aria-label={t('admin.admin_tier')}
            className="tyyoj-select min-h-[38px] rounded-lg px-3 text-xs"
          >
            <option value="all">{t('usersMgmt.tier_all')}</option>
            <option value="owner">owner</option>
            <option value="super_admin">super_admin</option>
            <option value="content_admin">content_admin</option>
            <option value="curator">curator</option>
            <option value="none">user (none)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {statusPills.map((pill) => {
            const active = statusFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => {
                  setStatusFilter(pill.key);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-pink-600 text-white border-pink-600'
                    : 'tyyoj-glass-subtle text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Directory Table */}
      <div className="tyyoj-glass rounded-2xl overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_user')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_email')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_role_tier')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('usersMgmt.verified_col')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_media_quota')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_status')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('usersMgmt.col_last_login')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {t('common.loading')}
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {t('usersMgmt.empty')}
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const targetTier =
                    u.admin_tier || (u.is_superuser ? 'owner' : u.is_staff ? 'content_admin' : 'none');
                  const targetIsOwner = targetTier === 'owner';
                  const canModifyTarget = isOwner || !targetIsOwner;
                  const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
                  const displayName = u.display_name_override || fullName;
                  const muted = Boolean(u.is_muted || u.comment_mute);
                  const bannedOrInactive = Boolean(u.is_banned || !u.is_active);

                  return (
                    <tr key={u.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar username={u.username} avatarUrl={u.avatar_url} size="sm" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                              <span>{u.username}</span>
                              <VerifiedBadge isVerified={Boolean(u.is_verified)} size="xs" />
                            </div>
                            {displayName && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                {displayName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {u.email}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getTierBadgeClass(targetTier)}`}
                          >
                            {targetTier}
                          </span>
                          {(u.group_names?.length ?? 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                              +{u.group_names?.length}g
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={!canModifyTarget}
                          onClick={() => void handleToggleVerified(u)}
                          data-testid={`admin-toggle-verified-${u.id}`}
                          title={
                            u.is_verified
                              ? t('usersMgmt.revoke_verify_action')
                              : t('usersMgmt.verify_action')
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer disabled:opacity-40 ${
                            u.is_verified
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35 hover:bg-sky-500/25'
                              : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/25 hover:border-sky-500/40 hover:text-sky-600'
                          }`}
                        >
                          <BadgeCheck className="w-3 h-3" />
                          <span>
                            {u.is_verified ? t('verified.status_verified') : t('usersMgmt.verify_action')}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {targetIsOwner ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            {formatBytes(u.media_used_bytes || 0)} / {t('media.unlimited')}
                          </span>
                        ) : (
                          <span>
                            {formatBytes(u.media_used_bytes || 0)} / {formatBytes(u.media_quota_bytes ?? 0)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1">
                          {bannedOrInactive ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">
                              <Ban className="w-3 h-3" />
                              {!u.is_active ? t('usersMgmt.status_inactive') : t('admin.status_banned')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              {t('admin.status_active')}
                            </span>
                          )}
                          {muted && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                              <VolumeX className="w-3 h-3" />
                              {t('admin.status_muted')}
                            </span>
                          )}
                          {u.is_unlisted && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-slate-500/15 text-slate-600 dark:text-slate-300 font-bold">
                              <EyeOff className="w-3 h-3" />
                              {t('usersMgmt.status_unlisted')}
                            </span>
                          )}
                          {u.totp_enabled && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
                              <KeyRound className="w-3 h-3" />
                              2FA
                            </span>
                          )}
                          {u.is_staff && !targetIsOwner && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold">
                              <UserCheck className="w-3 h-3" />
                              {t('admin.staff')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(u.last_login)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!canModifyTarget}
                            onClick={() => setEditorState({ open: true, userId: u.id })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-semibold text-slate-800 dark:text-slate-200 transition cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Edit className="w-3 h-3" />
                            <span>{t('usersMgmt.edit')}</span>
                          </button>
                          {!targetIsOwner && currentUserId !== u.id && canModifyTarget && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-600 dark:text-rose-400 transition cursor-pointer"
                              aria-label={`${t('usersMgmt.delete')} ${u.username}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationBar
        page={page}
        hasNext={page < totalPages}
        onPageChange={setPage}
      />

      {editorState.open && (
        <AdminUserEditorModal
          token={token}
          userId={editorState.userId}
          currentUserId={currentUserId}
          isOwner={isOwner}
          onClose={() => setEditorState({ open: false, userId: null })}
          onSwitchUser={(nextId) => setEditorState({ open: true, userId: nextId })}
          onSaved={() => {
            setReloadTick((prev) => prev + 1);
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
};
