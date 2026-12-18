/**
 * @file PvP Arena hub (/pvp): Ranked 1v1 matchmaking with widening rating window,
 * Coming Soon mode previews (2v2, Blitz), personal stats, match history, and PvP leaderboard.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  Flame,
  Flag,
  History,
  Loader2,
  LogIn,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { usePageVisibility } from '../hooks/usePageVisibility';
import { UserAvatar } from '../components/UserAvatar';
import { ModalOverlay } from '../components/Portal';
import { formatCompactScore, formatDateTime } from '../utils/format';
import {
  DAILY_CHECKIN_UPDATED_EVENT,
  PVP_STATE_REFRESH_EVENT,
  dispatchPvpReadyCheckSync,
  openDailyCheckinModal,
} from '../utils/checkinSync';
import {
  computeRemainingSecs,
  formatDurationClock,
  formatSearchExpansionWindow,
  type PvpHistoryItem,
  type PvpOverview,
} from '../utils/pvp';

type HubTab = 'lobby' | 'history';

function resolveReasonKey(reason: string | null | undefined): string {
  switch (reason) {
    case 'ac':
      return 'pvp.reason_ac';
    case 'timeout_tiebreak':
      return 'pvp.reason_timeout_tiebreak';
    case 'draw_timeout':
      return 'pvp.reason_draw_timeout';
    case 'forfeit_disconnect':
      return 'pvp.reason_forfeit_disconnect';
    case 'draw_both_disconnect':
      return 'pvp.reason_draw_both_disconnect';
    case 'surrender':
      return 'pvp.reason_surrender';
    case 'admin_cancelled':
      return 'pvp.reason_admin_cancelled';
    default:
      return 'pvp.reason_ac';
  }
}

export const PvpHubView: React.FC = () => {
  const { token, user, refreshUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const activeTab: HubTab = rawTab === 'history' ? 'history' : 'lobby';

  const [overview, setOverview] = useState<PvpOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isPageVisible = usePageVisibility();
  const [surrenderOpen, setSurrenderOpen] = useState(false);

  const [history, setHistory] = useState<PvpHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(rawTab === 'history');

  const setActiveTab = (tab: HubTab) => {
    if (tab === 'history') setHistoryLoading(true);
    setSearchParams(tab === 'lobby' ? {} : { tab });
  };

  const loadOverview = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/v2/pvp/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: PvpOverview };
      if (json?.data) {
        setOverview(json.data);
        setNowMs(Date.now());
        if (json.data.pending_ready_check) {
          dispatchPvpReadyCheckSync(json.data.pending_ready_check);
        }
      }
    } catch {
      // Transient fetch error handled gracefully
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    fetch('/api/v2/pvp/overview', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        const ov = json.data as PvpOverview;
        setOverview(ov);
        setNowMs(Date.now());
        if (ov.pending_ready_check) {
          dispatchPvpReadyCheckSync(ov.pending_ready_check);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    const onRefresh = () => {
      void loadOverview();
      void refreshUser();
    };
    window.addEventListener(DAILY_CHECKIN_UPDATED_EVENT, onRefresh);
    window.addEventListener(PVP_STATE_REFRESH_EVENT, onRefresh);
    return () => {
      window.removeEventListener(DAILY_CHECKIN_UPDATED_EVENT, onRefresh);
      window.removeEventListener(PVP_STATE_REFRESH_EVENT, onRefresh);
    };
  }, [loadOverview, refreshUser]);

  useSocketRoom(
    token && user ? `pvp:user:${user.id}` : null,
    token,
    {
      pvp_match_found: (payload: unknown) => {
        const data = payload as { match_id?: string } | null;
        void refreshUser();
        if (data?.match_id) {
          navigate(`/pvp/match/${encodeURIComponent(data.match_id)}`);
        } else {
          void loadOverview();
        }
      },
      pvp_match_update: () => {
        void loadOverview();
      },
      pvp_match_finished: () => {
        void refreshUser();
        void loadOverview();
      },
    }
  );

  useEffect(() => {
    if ((!overview?.in_queue && !overview?.active_match) || !isPageVisible) return undefined;
    const poll = window.setInterval(() => {
      void loadOverview();
    }, overview?.in_queue ? 2000 : 5000);
    return () => window.clearInterval(poll);
  }, [overview?.in_queue, overview?.active_match, isPageVisible, loadOverview]);

  useEffect(() => {
    const hasBan = Boolean(overview?.queue_ban_until);
    if ((!overview?.in_queue && !overview?.active_match && !hasBan) || !isPageVisible) return undefined;
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [overview?.in_queue, overview?.active_match, overview?.queue_ban_until, isPageVisible]);

  useEffect(() => {
    if (!token || activeTab !== 'history') return undefined;
    let active = true;
    fetch('/api/v2/pvp/history?page=1&limit=30', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (Array.isArray(json?.data)) setHistory(json.data as PvpHistoryItem[]);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, activeTab]);

  const handleJoinQueue = async () => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v2/pvp/queue/join', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: '1v1' }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: { state?: string; match_id?: string; ready_check?: unknown };
        error?: string;
      } | null;
      if (!res.ok) {
        setErrorMsg(json?.error || t('auth.invalid_request'));
        await loadOverview();
        return;
      }
      if (json?.data?.state === 'matched' && json.data.match_id) {
        navigate(`/pvp/match/${encodeURIComponent(json.data.match_id)}`);
        return;
      }
      if (json?.data?.state === 'ready_check' && json.data.ready_check) {
        dispatchPvpReadyCheckSync(json.data.ready_check);
      }
      await loadOverview();
    } catch {
      setErrorMsg(t('auth.server_error'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeaveQueue = async () => {
    if (!token || actionLoading) return;
    setActionLoading(true);
    setErrorMsg(null);
    try {
      await fetch('/api/v2/pvp/queue/leave', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      await loadOverview();
    } finally {
      setActionLoading(false);
    }
  };

  const handleSurrenderActive = async () => {
    if (!token || !overview?.active_match || actionLoading) return;
    setActionLoading(true);
    try {
      const res = await fetch(
        `/api/v2/pvp/match/${encodeURIComponent(overview.active_match.match_id)}/surrender`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        }
      );
      if (res.ok) {
        setSurrenderOpen(false);
        await Promise.all([loadOverview(), refreshUser()]);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const queuedAtIso = overview?.in_queue ? overview.queue_entry?.queued_at ?? null : null;
  const queuedStartMs = queuedAtIso ? Date.parse(queuedAtIso) : Number.NaN;
  const queueElapsedSecs = Number.isFinite(queuedStartMs)
    ? Math.max(0, Math.floor((nowMs - queuedStartMs) / 1000))
    : 0;

  const expansionWindow = formatSearchExpansionWindow(queueElapsedSecs);
  const stats = overview?.user;
  const settings = overview?.settings;
  const activeMatch = overview?.active_match ?? null;
  const hasInsufficientPoints = Boolean(
    stats && settings && stats.pvp_points < settings.stake_points
  );
  const banRemainingSecs = overview?.queue_ban_until
    ? computeRemainingSecs(overview.queue_ban_until, nowMs)
    : 0;
  const isQueueBanned = banRemainingSecs > 0;

  if (!token) {
    return (
      <div className="max-w-3xl mx-auto py-8 space-y-6">
        <div className="tyyoj-glass rounded-3xl p-6 sm:p-10 space-y-5">
          <div className="flex items-start gap-4">
            <div className="p-3.5 rounded-2xl bg-pink-500/12 text-pink-600 dark:text-pink-400 border border-pink-500/25 shrink-0">
              <Swords className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display-page text-slate-900 dark:text-white">
                {t('pvp.title')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('pvp.guest_showcase_title')}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('pvp.guest_showcase_desc')}
          </p>
          <div className="pt-1">
            <Link to="/login" className="tyyoj-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm">
              <LogIn className="w-4 h-4" />
              <span>{t('pvp.guest_cta_signin')}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-4">
      {/* Header & Personal PvP Stats */}
      <div className="tyyoj-glass rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="p-3 rounded-2xl bg-pink-500/12 text-pink-600 dark:text-pink-400 border border-pink-500/25 shrink-0">
            <Swords className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display-page text-slate-900 dark:text-white">{t('pvp.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{t('pvp.subtitle')}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="rounded-xl tyyoj-glass-subtle px-4 py-2.5 text-center">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('pvp.stat_points')}
            </div>
            <div
              data-testid="pvp-user-points"
              className="text-lg font-bold text-pink-600 dark:text-pink-300 tabular-nums-meta"
            >
              {stats?.pvp_points ?? user?.pvp_points ?? 0}
            </div>
          </div>
          <div className="rounded-xl tyyoj-glass-subtle px-4 py-2.5 text-center">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('pvp.stat_record')}
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums-meta">
              {stats?.pvp_wins ?? user?.pvp_wins ?? 0}/
              {stats?.pvp_losses ?? user?.pvp_losses ?? 0}/
              {stats?.pvp_draws ?? user?.pvp_draws ?? 0}
            </div>
          </div>
          <div className="rounded-xl tyyoj-glass-subtle px-4 py-2.5 text-center">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('pvp.stat_streak')}
            </div>
            <div className="text-lg font-bold text-amber-600 dark:text-amber-300 inline-flex items-center gap-1 tabular-nums-meta">
              <Flame className="w-4 h-4" />
              <span>{stats?.checkin_streak ?? user?.checkin_streak ?? 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Match Callout */}
      {activeMatch && (
        <div
          data-testid="pvp-hub-active-banner"
          className="rounded-2xl tyyoj-glass border-t-2 border-t-rose-500/80 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t('pvp.active_banner_title')}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('pvp.vs_opponent')}{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {activeMatch.opponent_username}
              </span>{' '}
              · <span className="font-mono">{activeMatch.problem_code}</span> ·{' '}
              {t('pvp.match_time_left')}:{' '}
              <strong className="font-mono tabular-nums-meta">
                {formatDurationClock(computeRemainingSecs(activeMatch.expires_at, nowMs))}
              </strong>
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate(`/pvp/match/${encodeURIComponent(activeMatch.match_id)}`)}
              className="tyyoj-btn-primary px-4 py-2 text-xs font-bold"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('pvp.rejoin_match')}</span>
            </button>
            <button
              type="button"
              onClick={() => setSurrenderOpen(true)}
              className="tyyoj-btn-secondary px-3.5 py-2 text-xs text-rose-600 dark:text-rose-400 border-rose-500/25 hover:bg-rose-500/10"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{t('pvp.surrender')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'lobby', label: t('pvp.tab_lobby'), icon: Swords },
            { key: 'history', label: t('pvp.tab_history'), icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                active
                  ? 'bg-pink-600 text-white border-pink-500 shadow-sm'
                  : 'tyyoj-glass text-slate-700 dark:text-slate-200 border-slate-900/10 dark:border-white/10 hover:border-pink-400/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <Link
          to="/rankings?tab=pvp"
          data-testid="pvp-leaderboard-link"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border tyyoj-glass text-slate-700 dark:text-slate-200 border-slate-900/10 dark:border-white/10 hover:border-pink-400/50 transition"
        >
          <Trophy className="w-3.5 h-3.5 text-amber-500" />
          <span>{t('pvp.tab_leaderboard')}</span>
        </Link>
      </div>

      {/* TAB 1: LOBBY */}
      {activeTab === 'lobby' && (
        <div className="space-y-6">
          {loading ? (
            <div className="tyyoj-glass rounded-2xl p-10 text-center text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
              {t('common.loading')}
            </div>
          ) : (
            <>
              {settings && !settings.enabled && (
                <div className="rounded-2xl tyyoj-glass border-t-2 border-t-amber-500/70 p-4 flex items-center gap-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{t('pvp.disabled_notice')}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Ranked 1v1 Primary Card */}
                <div className="lg:col-span-2 rounded-2xl tyyoj-glass border-t-2 border-t-pink-500/80 p-6 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25">
                        <Swords className="w-3.5 h-3.5" />
                        <span>1v1</span>
                      </span>
                      {overview && (
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums-meta">
                          {t('pvp.queue_players')}:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {overview.queue_size}
                          </strong>
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {t('pvp.mode_1v1_title')}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t('pvp.mode_1v1_desc')}
                    </p>

                    {settings && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-2">
                        <div className="rounded-xl tyyoj-glass-subtle p-2.5">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t('pvp.stake_label')}
                          </div>
                          <div className="text-xs font-bold text-emerald-600 dark:text-emerald-300 tabular-nums-meta mt-0.5">
                            ±{settings.stake_points} {t('pvp.pts_unit')}
                          </div>
                        </div>
                        <div className="rounded-xl tyyoj-glass-subtle p-2.5">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t('pvp.draw_penalty_label')}
                          </div>
                          <div className="text-xs font-bold text-amber-600 dark:text-amber-300 tabular-nums-meta mt-0.5">
                            -{settings.draw_penalty_points} {t('pvp.pts_unit')}
                          </div>
                        </div>
                        <div className="rounded-xl tyyoj-glass-subtle p-2.5">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t('pvp.duration_label')}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums-meta mt-0.5">
                            {Math.round(settings.duration_secs / 60)} {t('pvp.minutes_unit')}
                          </div>
                        </div>
                        <div className="rounded-xl tyyoj-glass-subtle p-2.5">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t('pvp.grace_label')}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums-meta mt-0.5">
                            {Math.round(settings.disconnect_grace_secs / 60)} {t('pvp.minutes_unit')}
                          </div>
                        </div>
                        <div className="rounded-xl tyyoj-glass-subtle p-2.5">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {t('pvp.wrong_penalty_label')}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums-meta mt-0.5">
                            +{Math.round(settings.wrong_sub_penalty_secs / 60)}{' '}
                            {t('pvp.minutes_unit')}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Queue Search or CTA */}
                  <div className="space-y-3 pt-2 border-t border-slate-900/10 dark:border-white/10">
                    {errorMsg && (
                      <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                        {errorMsg}
                      </div>
                    )}

                    {overview?.in_queue ? (
                      <div
                        data-testid="pvp-searching-state"
                        className="rounded-xl tyyoj-glass-subtle p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-pink-500/35"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300">
                            <Search className="w-5 h-5 animate-pulse" />
                          </div>
                          <div className="space-y-0.5">
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {t('pvp.searching_title')}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3 tabular-nums-meta">
                              <span>
                                {t('pvp.search_elapsed')}:{' '}
                                <strong className="font-mono">
                                  {formatDurationClock(queueElapsedSecs)}
                                </strong>
                              </span>
                              <span>
                                {t('pvp.search_window')}:{' '}
                                <strong>
                                  {expansionWindow > 0
                                    ? `±${expansionWindow}`
                                    : t('pvp.search_window_any')}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleLeaveQueue()}
                          disabled={actionLoading}
                          data-testid="pvp-cancel-queue-btn"
                          className="tyyoj-btn-secondary px-4 py-2 text-xs text-rose-600 dark:text-rose-400 border-rose-500/25 hover:bg-rose-500/10 shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{t('pvp.cancel_queue')}</span>
                        </button>
                      </div>
                    ) : isQueueBanned ? (
                      <div
                        data-testid="pvp-queue-banned-box"
                        className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>{t('pvp.queue_banned_title')}</span>
                          </div>
                          <p className="text-xs text-rose-600 dark:text-rose-200/90 tabular-nums-meta">
                            {t('pvp.queue_banned_desc')
                              .replace('{time}', formatDurationClock(banRemainingSecs))
                              .replace('{count}', String(overview?.daily_ready_miss_count ?? 1))}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled
                          className="tyyoj-btn-primary px-5 py-2 text-xs font-bold opacity-50 cursor-not-allowed shrink-0"
                        >
                          <span>{formatDurationClock(banRemainingSecs)}</span>
                        </button>
                      </div>
                    ) : hasInsufficientPoints && stats && settings ? (
                      <div
                        data-testid="pvp-insufficient-points-box"
                        className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                            {t('pvp.insufficient_points_title')}
                          </div>
                          <p className="text-xs text-amber-700 dark:text-amber-200/90">
                            {t('pvp.insufficient_points_desc')
                              .replace('{required}', String(settings.stake_points))
                              .replace('{current}', String(stats.pvp_points))}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={openDailyCheckinModal}
                          data-testid="pvp-open-checkin-btn"
                          className="tyyoj-btn-primary px-4 py-2 text-xs font-bold shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{t('pvp.open_checkin_modal')}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => void handleJoinQueue()}
                          disabled={
                            actionLoading ||
                            Boolean(activeMatch) ||
                            Boolean(settings && !settings.enabled)
                          }
                          data-testid="pvp-find-match-btn"
                          className="tyyoj-btn-primary px-6 py-2.5 text-sm font-bold disabled:opacity-50"
                        >
                          {actionLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Swords className="w-4 h-4" />
                          )}
                          <span>
                            {actionLoading ? t('pvp.finding_btn') : t('pvp.find_match')}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Coming Soon Mode Cards */}
                <div className="space-y-4">
                  <div className="rounded-2xl tyyoj-glass p-5 space-y-2.5 opacity-80">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <Users className="w-4 h-4 text-sky-500" />
                        {t('pvp.mode_2v2_title')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/25">
                        {t('pvp.coming_soon')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {t('pvp.mode_2v2_desc')}
                    </p>
                  </div>

                  <div className="rounded-2xl tyyoj-glass p-5 space-y-2.5 opacity-80">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <Zap className="w-4 h-4 text-amber-500" />
                        {t('pvp.mode_blitz_title')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/25">
                        {t('pvp.coming_soon')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {t('pvp.mode_blitz_desc')}
                    </p>
                  </div>

                  <div className="rounded-2xl tyyoj-glass p-5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Award className="w-4 h-4 text-pink-500" />
                      <span>{t('pvp.rules_title')}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t('pvp.rules_body')}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: HISTORY */}
      {activeTab === 'history' && (
        <div className="tyyoj-glass rounded-2xl overflow-hidden">
          {historyLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
              {t('common.loading')}
            </div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('pvp.history_empty')}
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">{t('pvp.col_problem')}</th>
                    <th className="py-3 px-4">{t('pvp.opponent_label')}</th>
                    <th className="py-3 px-4">{t('pvp.col_score')}</th>
                    <th className="py-3 px-4">{t('pvp.col_outcome')}</th>
                    <th className="py-3 px-4">{t('pvp.col_delta')}</th>
                    <th className="py-3 px-4 text-right">{t('pvp.col_when')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {history.map((item) => {
                    const outcomeColor =
                      item.outcome === 'win'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                        : item.outcome === 'loss'
                          ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
                          : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25';
                    const outcomeLabel =
                      item.outcome === 'win'
                        ? t('pvp.result_victory')
                        : item.outcome === 'loss'
                          ? t('pvp.result_defeat')
                          : item.outcome === 'cancelled'
                            ? t('pvp.outcome_cancelled')
                            : t('pvp.result_draw');
                    return (
                      <tr
                        key={item.match_id}
                        className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-3 px-4">
                          <Link
                            to={`/pvp/match/${encodeURIComponent(item.match_id)}`}
                            className="font-semibold text-pink-600 dark:text-pink-300 hover:underline"
                          >
                            {item.problem_name}
                          </Link>
                          <div className="text-[11px] font-mono text-slate-500">
                            {item.problem_code}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <UserAvatar
                              username={item.opponent_username}
                              avatarUrl={item.opponent_avatar_url}
                              size="xs"
                            />
                            <Link
                              to={`/user/${encodeURIComponent(item.opponent_username)}`}
                              className="font-medium text-slate-800 dark:text-slate-200 hover:text-pink-600"
                            >
                              {item.opponent_username}
                            </Link>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums-meta">
                          {formatCompactScore(item.my_score)} –{' '}
                          {formatCompactScore(item.opponent_score)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`inline-flex w-fit px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeColor}`}
                            >
                              {outcomeLabel}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {t(resolveReasonKey(item.finish_reason))}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold tabular-nums-meta">
                          <span
                            className={
                              item.points_delta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            {item.points_delta > 0
                              ? `+${item.points_delta}`
                              : item.points_delta}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums-meta">
                          {formatDateTime(item.finished_at || item.started_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Surrender Confirmation Modal */}
      <ModalOverlay
        isOpen={surrenderOpen}
        onClose={() => !actionLoading && setSurrenderOpen(false)}
        role="alertdialog"
        ariaLabel={t('pvp.surrender_confirm_title')}
        containerClassName="max-w-md w-full"
      >
        <div className="tyyoj-glass-modal rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <Flag className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('pvp.surrender_confirm_title')}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('pvp.surrender_confirm_desc').replace(
              '{stake}',
              String(settings?.stake_points ?? 20)
            )}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSurrenderOpen(false)}
              disabled={actionLoading}
              className="tyyoj-btn-secondary px-4 py-2 text-xs"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleSurrenderActive()}
              disabled={actionLoading}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
            >
              {t('pvp.surrender_confirm_btn')}
            </button>
          </div>
        </div>
      </ModalOverlay>
    </div>
  );
};
