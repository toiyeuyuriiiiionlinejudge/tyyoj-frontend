/**
 * @file Dedicated Global-Admin Check-In & Streak Console (`/admin?tab=checkin`)
 * with UTC+7 KPIs, toggle & 7-day reward editor, streak adjuster, and history table.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  Flame,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';

interface AdminCheckinOverviewData {
  settings: {
    checkin_enabled: boolean;
    daily_checkin_rewards: number[];
  };
  today_vn: string;
  stats: {
    total_checkins: number;
    today_checkins: number;
    total_points_distributed: number;
    active_streaks_count: number;
    max_current_streak: number;
    max_best_streak: number;
  };
  recent_checkins: Array<{
    id: number;
    user_id: number;
    username: string;
    checkin_date: string;
    streak_day: number;
    cycle_day: number;
    points_awarded: number;
    created_at: string;
  }>;
  top_streakers: Array<{
    rank: number;
    user_id: number;
    username: string;
    checkin_streak: number;
    checkin_best_streak: number;
    pvp_points: number;
    checked_in_today?: boolean;
  }>;
}

interface AdminCheckinPanelProps {
  token: string;
  onToast: (text: string, isError?: boolean) => void;
}

export const AdminCheckinPanel: React.FC<AdminCheckinPanelProps> = ({ token, onToast }) => {
  const { t } = useI18n();
  const [data, setData] = useState<AdminCheckinOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [search, setSearch] = useState('');

  const [enabled, setEnabled] = useState(true);
  const [rewards, setRewards] = useState<number[]>([10, 15, 20, 25, 30, 40, 60]);

  const [targetUserId, setTargetUserId] = useState('');
  const [targetLabel, setTargetLabel] = useState('');
  const [adjStreak, setAdjStreak] = useState('');
  const [adjBest, setAdjBest] = useState('');
  const [resetToday, setResetToday] = useState(false);
  const [adjReason, setAdjReason] = useState('');

  const loadOverview = useCallback(
    async (query: string) => {
      if (!token) return;
      try {
        const qs = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
        const res = await fetch(`/api/v2/admin/checkin/overview${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const json = (await res.json()) as { data?: AdminCheckinOverviewData };
        if (json?.data) {
          setData(json.data);
          setEnabled(Boolean(json.data.settings.checkin_enabled));
          if (
            Array.isArray(json.data.settings.daily_checkin_rewards) &&
            json.data.settings.daily_checkin_rewards.length === 7
          ) {
            setRewards([...json.data.settings.daily_checkin_rewards]);
          }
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
    fetch(`/api/v2/admin/checkin/overview${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        const d = json.data as AdminCheckinOverviewData;
        setData(d);
        setEnabled(Boolean(d.settings.checkin_enabled));
        if (
          Array.isArray(d.settings.daily_checkin_rewards) &&
          d.settings.daily_checkin_rewards.length === 7
        ) {
          setRewards([...d.settings.daily_checkin_rewards]);
        }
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
    if (rewards.length !== 7 || rewards.some((v) => !Number.isInteger(v) || v <= 0)) {
      onToast(t('admin.pvp_err_rewards'), true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/v2/admin/checkin/settings', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          checkin_enabled: enabled,
          daily_checkin_rewards: rewards,
        }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        onToast(json?.error || t('admin.config_save_err'), true);
        return;
      }
      onToast(t('admin.checkin_saved'));
      await loadOverview(search);
    } catch {
      onToast(t('auth.server_error'), true);
    } finally {
      setSaving(false);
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
        reset_today: resetToday,
        reason: adjReason.trim() || undefined,
      };
      if (adjStreak.trim() !== '') {
        body.checkin_streak = Number.parseInt(adjStreak.trim(), 10);
      }
      if (adjBest.trim() !== '') {
        body.checkin_best_streak = Number.parseInt(adjBest.trim(), 10);
      }
      const res = await fetch(`/api/v2/admin/checkin/users/${uid}/adjust`, {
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
      onToast(t('admin.checkin_adjust_saved'));
      setResetToday(false);
      setAdjReason('');
      await loadOverview(search);
    } catch {
      onToast(t('auth.server_error'), true);
    } finally {
      setAdjusting(false);
    }
  };

  const selectUserForAdjust = (uid: number, username: string, streak?: number, best?: number) => {
    setTargetUserId(String(uid));
    setTargetLabel(username);
    if (typeof streak === 'number') setAdjStreak(String(streak));
    if (typeof best === 'number') setAdjBest(String(best));
  };

  return (
    <div data-testid="admin-checkin-panel" className="space-y-6">
      {/* Header + Search */}
      <div className="tyyoj-glass rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
            <CalendarCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('admin.checkin_tab_title')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('admin.checkin_tab_desc')}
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

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="tyyoj-glass rounded-2xl p-4 border-t-2 border-t-emerald-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.checkin_kpi_today')} ({data.today_vn})
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-slate-900 dark:text-white mt-1">
              {data.stats.today_checkins}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-4 border-t-2 border-t-pink-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.checkin_kpi_total')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-slate-900 dark:text-white mt-1">
              {data.stats.total_checkins}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-4 border-t-2 border-t-amber-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.checkin_kpi_points')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-amber-600 dark:text-amber-300 mt-1">
              +{data.stats.total_points_distributed}
            </div>
          </div>
          <div className="tyyoj-glass rounded-2xl p-4 border-t-2 border-t-rose-400">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t('admin.checkin_kpi_active_streaks')}
            </div>
            <div className="text-2xl font-black font-mono tabular-nums-meta text-rose-600 dark:text-rose-300 mt-1">
              {data.stats.active_streaks_count}
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1.5">
                (max {data.stats.max_best_streak})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Settings + Manual Adjustment Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <form onSubmit={handleSaveSettings} className="tyyoj-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>{t('admin.checkin_config_title')}</span>
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="rounded border-slate-300 text-pink-600 focus:ring-pink-500"
              />
              <span>{t('admin.checkin_enabled_label')}</span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.pvp_checkin_rewards')}
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {rewards.map((val, idx) => (
                <div key={idx} className="space-y-1">
                  <label className="block text-[10px] font-semibold text-center text-slate-500 dark:text-slate-400">
                    {t('checkin.day_n').replace('{day}', String(idx + 1))}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={val}
                    onChange={(e) => {
                      const next = [...rewards];
                      next[idx] = Number.parseInt(e.target.value, 10) || 1;
                      setRewards(next);
                    }}
                    className="tyyoj-input w-full text-center font-mono text-xs tabular-nums-meta"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            data-testid="admin-checkin-save-btn"
            className="tyyoj-btn-primary px-4 py-2 text-xs font-bold"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{t('admin.save_config')}</span>
          </button>
        </form>

        <form onSubmit={handleAdjustUser} className="tyyoj-glass rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCog className="w-4 h-4 text-pink-500" />
            <span>{t('admin.checkin_adjust_title')}</span>
            {targetLabel && (
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-pink-500/12 text-pink-700 dark:text-pink-300">
                @{targetLabel}
              </span>
            )}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                {t('checkin.streak_label')}
              </label>
              <input
                type="number"
                min={0}
                value={adjStreak}
                onChange={(e) => setAdjStreak(e.target.value)}
                placeholder="—"
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('checkin.best_streak_label')}
              </label>
              <input
                type="number"
                min={0}
                value={adjBest}
                onChange={(e) => setAdjBest(e.target.value)}
                placeholder="—"
                className="tyyoj-input w-full text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={resetToday}
                onChange={(e) => setResetToday(e.target.checked)}
                className="rounded border-slate-300 text-pink-600 focus:ring-pink-500"
              />
              <span>{t('admin.checkin_reset_today')}</span>
            </label>
            <input
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder={t('admin.adjust_reason_placeholder')}
              className="tyyoj-input text-xs flex-1"
            />
          </div>

          <button
            type="submit"
            disabled={adjusting}
            className="tyyoj-btn-primary px-4 py-2 text-xs font-bold"
          >
            {adjusting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{t('admin.apply_adjust_btn')}</span>
          </button>
        </form>
      </div>

      {/* Top Streakers + Recent History */}
      {data && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('admin.checkin_top_streakers')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4">{t('users.rank')}</th>
                    <th className="py-2.5 px-4">{t('users.user')}</th>
                    <th className="py-2.5 px-4">{t('checkin.streak_label')}</th>
                    <th className="py-2.5 px-4">{t('checkin.best_streak_label')}</th>
                    <th className="py-2.5 px-4 text-right">{t('admin.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                  {data.top_streakers.map((row) => (
                    <tr key={row.user_id} className="hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-mono font-bold">#{row.rank}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {row.username}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-rose-600 dark:text-rose-300 tabular-nums-meta">
                        {row.checkin_streak}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums-meta">
                        {row.checkin_best_streak}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            selectUserForAdjust(
                              row.user_id,
                              row.username,
                              row.checkin_streak,
                              row.checkin_best_streak
                            )
                          }
                          className="tyyoj-btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          {t('admin.select_user_btn')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex items-center gap-2">
              <CalendarCheck2 className="w-4 h-4 text-emerald-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('admin.checkin_recent_logs')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4">{t('users.user')}</th>
                    <th className="py-2.5 px-4">{t('admin.date_col')}</th>
                    <th className="py-2.5 px-4">{t('checkin.streak_label')}</th>
                    <th className="py-2.5 px-4 text-right">{t('users.points')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                  {data.recent_checkins.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {item.username}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 tabular-nums-meta">
                        {item.checkin_date} · <span className="opacity-70">{formatDateTime(item.created_at)}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums-meta">
                        {item.streak_day} (N{item.cycle_day})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-300">
                        +{item.points_awarded}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
