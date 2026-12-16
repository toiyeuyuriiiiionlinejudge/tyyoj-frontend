/**
 * @file Dedicated Global-Admin PvP System Console (`/admin?tab=pvp_system`)
 * covering 1v1 & Ready-Check settings, live queue/matches, safe match cancel, and dodge-ban management.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Swords,
  UserCog,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';
import {
  formatDurationClock,
  validateAdminPvpSettings,
  type PvpSettings,
} from '../utils/pvp';

interface AdminPvpOverviewData {
  settings: PvpSettings;
  stats: {
    active_matches_count: number;
    queue_size: number;
    pending_ready_checks_count: number;
    active_bans_count: number;
    total_finished_matches: number;
    matches_today_vn: number;
  };
  queue: Array<{
    user_id: number;
    username: string;
    effective_rating: number;
    priority_boost: number;
    queued_at: string;
  }>;
  pending_ready_checks: Array<{
    id: string;
    user1_username: string;
    user1_status: string;
    user2_username: string;
    user2_status: string;
    expires_at: string;
  }>;
  active_matches: Array<AdminPvpMatchItem>;
  recent_matches: Array<AdminPvpMatchItem>;
  penalized_users: Array<{
    user_id: number;
    username: string;
    pvp_points: number;
    pvp_ready_miss_count: number;
    pvp_queue_ban_until: string | null;
    remaining_secs: number;
  }>;
}

interface AdminPvpMatchItem {
  match_id: string;
  mode: string;
  status: string;
  started_at: string;
  expires_at: string;
  finished_at: string | null;
  winner_user_id: number | null;
  finish_reason: string | null;
  stake_points: number;
  problem_code: string;
  problem_name: string;
  p1: { user_id: number; username: string; best_score: number; points_delta: number };
  p2: { user_id: number; username: string; best_score: number; points_delta: number };
}

interface AdminPvpPanelProps {
  token: string;
  onToast: (text: string, isError?: boolean) => void;
}

const DEFAULT_CFG: PvpSettings = {
  enabled: true,
  checkin_enabled: true,
  stake_points: 20,
  draw_penalty_points: 5,
  duration_secs: 3600,
  disconnect_grace_secs: 300,
  wrong_sub_penalty_secs: 300,
  ready_check_secs: 15,
  ready_penalty_base_secs: 15,
  ready_penalty_max_secs: 86400,
  daily_checkin_rewards: [10, 15, 20, 25, 30, 40, 60],
};

export const AdminPvpPanel: React.FC<AdminPvpPanelProps> = ({ token, onToast }) => {
  const { t } = useI18n();
  const [data, setData] = useState<AdminPvpOverviewData | null>(null);
  const [cfg, setCfg] = useState<PvpSettings>(DEFAULT_CFG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [search, setSearch] = useState('');

  const [targetUserId, setTargetUserId] = useState('');
  const [targetLabel, setTargetLabel] = useState('');
  const [deltaPoints, setDeltaPoints] = useState('');
  const [clearQueueBan, setClearQueueBan] = useState(false);
  const [resetReadyMisses, setResetReadyMisses] = useState(false);
  const [adjustReason, setAdjustReason] = useState('');

  const loadOverview = useCallback(
    async (query: string) => {
      if (!token) return;
      try {
        const qs = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
        const res = await fetch(`/api/v2/admin/pvp/overview${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const json = (await res.json()) as { data?: AdminPvpOverviewData };
        if (json?.data) {
          setData(json.data);
          setCfg({ ...DEFAULT_CFG, ...json.data.settings });
        }
      } catch {
        // Ignored transient failure
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    fetch(`/api/v2/admin/pvp/overview${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        const d = json.data as AdminPvpOverviewData;
        setData(d);
        setCfg({ ...DEFAULT_CFG, ...d.settings });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, search]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationKey = validateAdminPvpSettings(cfg);
    if (validationKey) {
      onToast(t(validationKey), true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/v2/admin/pvp/settings', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cfg),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: PvpSettings;
        error?: string;
      } | null;
      if (!res.ok) {
        onToast(json?.error || t('admin.config_save_err'), true);
        return;
      }
      if (json?.data) setCfg({ ...DEFAULT_CFG, ...json.data });
      onToast(t('admin.pvp_saved'));
      await loadOverview(search);
    } catch {
      onToast(t('auth.server_error'), true);
    } finally {
      setSaving(false);
    }
  };

  const handleCancelMatch = async (matchId: string) => {
    setCancellingId(matchId);
    try {
      const res = await fetch(`/api/v2/admin/pvp/matches/${encodeURIComponent(matchId)}/cancel`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason: 'Admin moderation cancel' }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        onToast(json?.error || t('admin.config_save_err'), true);
        return;
      }
      onToast(t('admin.pvp_match_cancelled_toast'));
      await loadOverview(search);
    } catch {
      onToast(t('auth.server_error'), true);
    } finally {
      setCancellingId(null);
    }
  };

  const handleQuickClearBan = async (uid: number) => {
    setAdjusting(true);
    try {
      const res = await fetch(`/api/v2/admin/pvp/users/${uid}/adjust`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clear_queue_ban: true,
          reset_ready_misses: true,
          reason: 'Quick clear ban by Admin',
        }),
      });
      if (!res.ok) {
        onToast(t('admin.config_save_err'), true);
        return;
      }
      onToast(t('admin.pvp_adjust_saved'));
      await loadOverview(search);
    } finally {
      setAdjusting(false);
    }
  };

  const handleAdjustUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = Number.parseInt(targetUserId.trim(), 10);
    if (!Number.isInteger(uid) || uid <= 0) {
      onToast(t('admin.invalid_user_id'), true);
      return;
    }
    setAdjusting(true);
    try {
      const body: Record<string, unknown> = {
        clear_queue_ban: clearQueueBan,
        reset_ready_misses: resetReadyMisses,
        reason: adjustReason.trim() || undefined,
      };
      if (deltaPoints.trim() !== '') {
        body.delta_points = Number.parseInt(deltaPoints.trim(), 10);
      }
      const res = await fetch(`/api/v2/admin/pvp/users/${uid}/adjust`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        onToast(json?.error || t('admin.config_save_err'), true);
        return;
      }
      onToast(t('admin.pvp_adjust_saved'));
      setDeltaPoints('');
      setClearQueueBan(false);
      setResetReadyMisses(false);
      setAdjustReason('');
      await loadOverview(search);
    } catch {
      onToast(t('auth.server_error'), true);
    } finally {
      setAdjusting(false);
    }
  };

  const drawInvalid = cfg.draw_penalty_points < 0 || cfg.draw_penalty_points >= cfg.stake_points;

  return (
    <div data-testid="admin-pvp-panel" className="space-y-6">
      {/* Header + Search */}
      <div className="tyyoj-glass rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300 border border-pink-500/30">
            <Swords className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('admin.pvp_tab_title')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('admin.pvp_tab_desc')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('users.search_placeholder')}
              className="tyyoj-input pl-9 pr-3 text-xs w-52"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadOverview(search)}
            className="tyyoj-btn-secondary px-3 min-h-[36px] text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="tyyoj-glass rounded-2xl p-3.5 border-t-2 border-t-emerald-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.pvp_kpi_active')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-slate-900 dark:text-white mt-1">
              {data.stats.active_matches_count}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-3.5 border-t-2 border-t-sky-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.pvp_kpi_queue')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-slate-900 dark:text-white mt-1">
              {data.stats.queue_size}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-3.5 border-t-2 border-t-pink-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.pvp_kpi_ready_checks')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-pink-600 dark:text-pink-300 mt-1">
              {data.stats.pending_ready_checks_count}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-3.5 border-t-2 border-t-rose-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.pvp_kpi_bans')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-rose-600 dark:text-rose-300 mt-1">
              {data.stats.active_bans_count}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-3.5 border-t-2 border-t-purple-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.pvp_kpi_today')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-slate-900 dark:text-white mt-1">
              {data.stats.matches_today_vn}
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">
                / {data.stats.total_finished_matches}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Config + Moderation Adjustment */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <form onSubmit={handleSaveSettings} className="xl:col-span-2 tyyoj-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Swords className="w-4 h-4 text-pink-500" />
              <span>{t('admin.pvp_section_title')}</span>
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.enabled}
                onChange={(e) => setCfg((p) => ({ ...p, enabled: e.target.checked }))}
                className="rounded border-slate-300 text-pink-600 focus:ring-pink-500"
              />
              <span>{t('admin.pvp_enabled_label')}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_stake_points')}
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                value={cfg.stake_points}
                onChange={(e) =>
                  setCfg((p) => ({ ...p, stake_points: Number.parseInt(e.target.value, 10) || 1 }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_draw_penalty')}
              </label>
              <input
                type="number"
                min={0}
                max={9999}
                value={cfg.draw_penalty_points}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    draw_penalty_points: Number.parseInt(e.target.value, 10) || 0,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_duration_secs')}
              </label>
              <input
                type="number"
                min={60}
                max={86400}
                value={cfg.duration_secs}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    duration_secs: Number.parseInt(e.target.value, 10) || 60,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_grace_secs')}
              </label>
              <input
                type="number"
                min={10}
                max={3600}
                value={cfg.disconnect_grace_secs}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    disconnect_grace_secs: Number.parseInt(e.target.value, 10) || 10,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_wrong_penalty_secs')}
              </label>
              <input
                type="number"
                min={0}
                max={3600}
                value={cfg.wrong_sub_penalty_secs}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    wrong_sub_penalty_secs: Number.parseInt(e.target.value, 10) || 0,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_ready_check_secs')}
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={cfg.ready_check_secs ?? 15}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    ready_check_secs: Number.parseInt(e.target.value, 10) || 15,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_ready_base_secs')}
              </label>
              <input
                type="number"
                min={5}
                max={86400}
                value={cfg.ready_penalty_base_secs ?? 15}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    ready_penalty_base_secs: Number.parseInt(e.target.value, 10) || 15,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_ready_max_secs')}
              </label>
              <input
                type="number"
                min={15}
                max={86400}
                value={cfg.ready_penalty_max_secs ?? 86400}
                onChange={(e) =>
                  setCfg((p) => ({
                    ...p,
                    ready_penalty_max_secs: Number.parseInt(e.target.value, 10) || 86400,
                  }))
                }
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
          </div>

          {drawInvalid && (
            <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t('admin.pvp_err_draw_lt_stake')}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || drawInvalid}
            data-testid="admin-pvp-save-btn"
            className="tyyoj-btn-primary px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{t('admin.pvp_save_btn')}</span>
          </button>
        </form>

        <form onSubmit={handleAdjustUser} className="tyyoj-glass rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCog className="w-4 h-4 text-sky-500" />
            <span>{t('admin.pvp_adjust_title')}</span>
            {targetLabel && (
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-pink-500/12 text-pink-700 dark:text-pink-300">
                @{targetLabel}
              </span>
            )}
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.user_id_label')}
              </label>
              <input
                type="number"
                min={1}
                required
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                placeholder="ID"
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.pvp_delta_points_label')}
              </label>
              <input
                type="number"
                value={deltaPoints}
                onChange={(e) => setDeltaPoints(e.target.value)}
                placeholder="+/- pts"
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={clearQueueBan}
                onChange={(e) => setClearQueueBan(e.target.checked)}
                className="rounded border-slate-300 text-pink-600 focus:ring-pink-500"
              />
              <span>{t('admin.pvp_clear_ban_label')}</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={resetReadyMisses}
                onChange={(e) => setResetReadyMisses(e.target.checked)}
                className="rounded border-slate-300 text-pink-600 focus:ring-pink-500"
              />
              <span>{t('admin.pvp_reset_misses_label')}</span>
            </label>
          </div>
          <input
            type="text"
            value={adjustReason}
            onChange={(e) => setAdjustReason(e.target.value)}
            placeholder={t('admin.adjust_reason_placeholder')}
            className="tyyoj-input w-full text-xs"
          />
          <button
            type="submit"
            disabled={adjusting}
            className="tyyoj-btn-primary w-full px-4 py-2 text-xs font-bold"
          >
            {adjusting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{t('admin.apply_adjust_btn')}</span>
          </button>
        </form>
      </div>

      {/* Active Matches & Penalized Users */}
      {data && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-emerald-500" />
                <span>{t('admin.pvp_active_matches_title')}</span>
              </h3>
              <span className="text-xs font-mono text-slate-500">{data.active_matches.length}</span>
            </div>
            {data.active_matches.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('admin.pvp_no_active_matches')}
              </div>
            ) : (
              <div className="divide-y divide-slate-900/8 dark:divide-white/8">
                {data.active_matches.map((m) => (
                  <div key={m.match_id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {m.p1.username} ({m.p1.best_score}) vs {m.p2.username} ({m.p2.best_score})
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 font-mono">
                        {m.problem_code} · ±{m.stake_points} {t('pvp.pts_unit')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={cancellingId === m.match_id}
                      onClick={() => void handleCancelMatch(m.match_id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-bold hover:bg-rose-500/20 transition cursor-pointer shrink-0"
                    >
                      {cancellingId === m.match_id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      <span>{t('admin.pvp_cancel_match_btn')}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-500" />
                <span>{t('admin.pvp_penalties_title')}</span>
              </h3>
              <span className="text-xs font-mono text-slate-500">{data.penalized_users.length}</span>
            </div>
            {data.penalized_users.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('admin.pvp_no_penalties')}
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-4">{t('users.user')}</th>
                      <th className="py-2.5 px-4">{t('admin.pvp_misses_col')}</th>
                      <th className="py-2.5 px-4">{t('admin.pvp_ban_left_col')}</th>
                      <th className="py-2.5 px-4 text-right">{t('admin.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                    {data.penalized_users.map((u) => (
                      <tr key={u.user_id}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetUserId(String(u.user_id));
                              setTargetLabel(u.username);
                              setClearQueueBan(true);
                              setResetReadyMisses(true);
                            }}
                            className="hover:text-pink-500 cursor-pointer"
                          >
                            {u.username}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums-meta">
                          {u.pvp_ready_miss_count}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums-meta text-rose-600 dark:text-rose-300">
                          {u.remaining_secs > 0 ? formatDurationClock(u.remaining_secs) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={adjusting}
                            onClick={() => void handleQuickClearBan(u.user_id)}
                            className="tyyoj-btn-secondary px-2.5 py-1 text-[11px]"
                          >
                            {t('admin.pvp_quick_unban_btn')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent Matches Log */}
      {data && (
        <div className="tyyoj-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('admin.pvp_recent_matches_title')}
            </h3>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-4">{t('pvp.col_problem')}</th>
                  <th className="py-2.5 px-4">{t('pvp.col_player')} 1</th>
                  <th className="py-2.5 px-4">{t('pvp.col_player')} 2</th>
                  <th className="py-2.5 px-4">{t('pvp.col_result')}</th>
                  <th className="py-2.5 px-4 text-right">{t('pvp.col_time')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {data.recent_matches.map((m) => (
                  <tr key={m.match_id}>
                    <td className="py-2.5 px-4 font-mono font-bold">{m.problem_code}</td>
                    <td className="py-2.5 px-4">
                      {m.p1.username}{' '}
                      <span className="font-mono text-slate-500">
                        ({m.p1.best_score}, {m.p1.points_delta >= 0 ? `+${m.p1.points_delta}` : m.p1.points_delta})
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      {m.p2.username}{' '}
                      <span className="font-mono text-slate-500">
                        ({m.p2.best_score}, {m.p2.points_delta >= 0 ? `+${m.p2.points_delta}` : m.p2.points_delta})
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-semibold">
                      {m.status === 'cancelled'
                        ? t('pvp.outcome_cancelled')
                        : m.winner_user_id === m.p1.user_id
                          ? `${m.p1.username} 🏆`
                          : m.winner_user_id === m.p2.user_id
                            ? `${m.p2.username} 🏆`
                            : t('pvp.outcome_draw')}
                      {m.finish_reason && (
                        <span className="text-[10px] text-slate-500 ml-1.5">({m.finish_reason})</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-500 tabular-nums-meta">
                      {formatDateTime(m.finished_at || m.started_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
