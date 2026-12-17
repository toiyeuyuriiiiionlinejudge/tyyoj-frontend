/**
 * @file Unified Global Leaderboard (/rankings, /ranking, /leaderboard, /users)
 * featuring URL-synced Overall, PvP Arena, and Daily Check-In Streak tabs.
 */

import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, CheckCircle2, Flame, Search, Swords, Trophy, Users } from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { PaginationBar } from '../components/PaginationBar';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { getAccountRatingStyle } from '../components/DifficultyRatingBadge';
import { useI18n } from '../context/useI18n';
import { useDebounce } from '../hooks/useDebounce';
import {
  calcWinRatePct,
  type PvpLeaderboardItem,
  type StreakLeaderboardItem,
} from '../utils/pvp';
import { markSsrDataConsumed, peekSsrData } from '../utils/ssrData';

interface RankingsSsrPayload {
  rankings_res?: {
    data?: OverallUserItem[];
    has_next?: boolean;
  };
}

interface OverallUserItem {
  id: number;
  username: string;
  avatar_url?: string;
  display_rank: string;
  points: number;
  rating: number;
  is_staff?: boolean;
  is_verified?: boolean;
}

type LeaderboardTab = 'overall' | 'pvp' | 'streak';

const PAGE_SIZE = 25;

export const UsersView: React.FC = () => {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = (searchParams.get('tab') || '').toLowerCase();
  const activeTab: LeaderboardTab =
    rawTab === 'pvp' ? 'pvp' : rawTab === 'streak' ? 'streak' : 'overall';

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [sortOrder, setSortOrder] = useState<'points_desc' | 'rating_desc' | 'username_asc'>(
    'points_desc'
  );
  const [page, setPage] = useState(1);

  const requestKey = `${activeTab}:${page}:${activeTab === 'overall' ? sortOrder : 'tab'}:${debouncedSearch}`;
  const isDefaultOverall =
    activeTab === 'overall' &&
    page === 1 &&
    sortOrder === 'points_desc' &&
    !debouncedSearch;
  const initialSsr = isDefaultOverall
    ? peekSsrData<RankingsSsrPayload>('/ranking')?.rankings_res
    : undefined;
  const [overallRows, setOverallRows] = useState<OverallUserItem[]>(() =>
    Array.isArray(initialSsr?.data) ? initialSsr.data : []
  );
  const [pvpRows, setPvpRows] = useState<PvpLeaderboardItem[]>([]);
  const [streakRows, setStreakRows] = useState<StreakLeaderboardItem[]>([]);
  const [hasNext, setHasNext] = useState(() => Boolean(initialSsr?.has_next));
  const [loadedKey, setLoadedKey] = useState(() => (initialSsr ? requestKey : ''));
  const loading = loadedKey !== requestKey;

  const switchTab = (tab: LeaderboardTab) => {
    setPage(1);
    setSearchParams(tab === 'overall' ? {} : { tab });
  };

  useEffect(() => {
    if (isDefaultOverall && peekSsrData<RankingsSsrPayload>('/ranking')?.rankings_res) {
      markSsrDataConsumed('/ranking');
      return undefined;
    }
    let active = true;
    const qs = new URLSearchParams({
      tab: activeTab,
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (activeTab === 'overall') {
      qs.set('order_by', sortOrder);
    }
    if (debouncedSearch) {
      qs.set('search', debouncedSearch);
    }

    fetch(`/api/v2/rankings?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const rows = Array.isArray(d?.data) ? d.data : [];
        if (activeTab === 'pvp') {
          setPvpRows(rows as PvpLeaderboardItem[]);
        } else if (activeTab === 'streak') {
          setStreakRows(rows as StreakLeaderboardItem[]);
        } else {
          setOverallRows(rows as OverallUserItem[]);
        }
        setHasNext(Boolean(d?.has_next));
      })
      .catch(() => {
        if (!active) return;
        setOverallRows([]);
        setPvpRows([]);
        setStreakRows([]);
        setHasNext(false);
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [activeTab, page, sortOrder, debouncedSearch, requestKey, isDefaultOverall]);

  const tabMeta: Array<{ key: LeaderboardTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'overall', label: t('users.tab_overall'), icon: Trophy },
    { key: 'pvp', label: t('users.tab_pvp'), icon: Swords },
    { key: 'streak', label: t('users.tab_streak'), icon: Flame },
  ];

  return (
    <div className="space-y-6 py-4 sm:py-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
            <Users className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
            <span>{t('users.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('users.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('users.search_placeholder')}
              className="tyyoj-input pl-9 pr-3 w-56 max-w-full text-xs"
            />
          </div>
          {activeTab === 'overall' && (
            <select
              aria-label={t('users.sort_points')}
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as 'points_desc' | 'rating_desc' | 'username_asc');
                setPage(1);
              }}
              className="tyyoj-select text-xs font-medium"
            >
              <option value="points_desc">{t('users.sort_points')}</option>
              <option value="rating_desc">{t('users.sort_rating')}</option>
              <option value="username_asc">{t('users.sort_username')}</option>
            </select>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {tabMeta.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              data-testid={`rankings-tab-${tab.key}`}
              onClick={() => switchTab(tab.key)}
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
      </div>

      <div className="rounded-2xl tyyoj-glass overflow-hidden">
        <div className="w-full overflow-x-auto">
          {activeTab === 'pvp' ? (
            <table data-testid="rankings-table-pvp" className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
              <thead className="bg-white/50 dark:bg-black/25 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10">
                <tr>
                  <th className="px-5 py-3.5 w-16 text-center whitespace-nowrap">{t('pvp.col_rank')}</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">{t('pvp.col_player')}</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">{t('pvp.stat_points')}</th>
                  <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('pvp.stat_record')}</th>
                  <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('pvp.col_win_rate')}</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">{t('pvp.col_streak')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8 font-medium">
                {loading ? (
                  [0, 1, 2, 3, 4].map((idx) => (
                    <tr key={idx}>
                      <td colSpan={6} className="px-5 py-3.5">
                        <div className="h-5 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : pvpRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      {t('users.empty')}
                    </td>
                  </tr>
                ) : (
                  pvpRows.map((row) => {
                    const winRate =
                      typeof row.win_rate === 'number'
                        ? row.win_rate
                        : calcWinRatePct(row.pvp_wins, row.pvp_losses, row.pvp_draws);
                    return (
                      <tr key={row.user_id} className="hover:bg-white/50 dark:hover:bg-white/5 transition">
                        <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta text-slate-500 dark:text-slate-400">
                          #{row.rank}
                        </td>
                        <td className="px-5 py-3.5 font-semibold whitespace-nowrap">
                          <Link
                            to={`/user/${encodeURIComponent(row.username)}`}
                            className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition"
                          >
                            <UserAvatar username={row.username} avatarUrl={row.avatar_url || undefined} size="sm" />
                            <span>{row.username}</span>
                            <VerifiedBadge isVerified={Boolean(row.is_verified)} size="xs" />
                          </Link>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono font-bold text-pink-600 dark:text-pink-300 tabular-nums-meta">
                          {row.pvp_points}
                        </td>
                        <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta">
                          {row.pvp_wins}/{row.pvp_losses}/{row.pvp_draws}
                        </td>
                        <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta">
                          {winRate}%
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums-meta">
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                            <Flame className="w-3.5 h-3.5" />
                            {row.checkin_streak}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : activeTab === 'streak' ? (
            <table data-testid="rankings-table-streak" className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
              <thead className="bg-white/50 dark:bg-black/25 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10">
                <tr>
                  <th className="px-5 py-3.5 w-16 text-center whitespace-nowrap">{t('users.rank')}</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">{t('users.user')}</th>
                  <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('checkin.streak_label')}</th>
                  <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('checkin.best_streak_label')}</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">{t('pvp.stat_points')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8 font-medium">
                {loading ? (
                  [0, 1, 2, 3, 4].map((idx) => (
                    <tr key={idx}>
                      <td colSpan={5} className="px-5 py-3.5">
                        <div className="h-5 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : streakRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      {t('users.empty')}
                    </td>
                  </tr>
                ) : (
                  streakRows.map((row) => (
                    <tr key={row.user_id} className="hover:bg-white/50 dark:hover:bg-white/5 transition">
                      <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta text-slate-500 dark:text-slate-400">
                        #{row.rank}
                      </td>
                      <td className="px-5 py-3.5 font-semibold whitespace-nowrap">
                        <Link
                          to={`/user/${encodeURIComponent(row.username)}`}
                          className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition"
                        >
                          <UserAvatar username={row.username} avatarUrl={row.avatar_url || undefined} size="sm" />
                          <span>{row.username}</span>
                          <VerifiedBadge isVerified={Boolean(row.is_verified)} size="xs" />
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-center font-mono font-bold tabular-nums-meta">
                        <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-300">
                          <Flame className="w-4 h-4" />
                          <span>
                            {row.checkin_streak} {t('checkin.days_unit')}
                          </span>
                          {row.checked_in_today && (
                            <span title={t('checkin.claimed_today_badge')}>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta text-amber-600 dark:text-amber-300">
                        {row.checkin_best_streak} {t('checkin.days_unit')}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-bold text-pink-600 dark:text-pink-300 tabular-nums-meta">
                        {row.pvp_points}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table data-testid="rankings-table-overall" className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
              <thead className="bg-white/50 dark:bg-black/25 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10">
                <tr>
                  <th className="px-5 py-3.5 w-16 text-center whitespace-nowrap">{t('users.rank')}</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">{t('users.user')}</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">{t('users.role')}</th>
                  <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('users.rating')}</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">{t('users.points')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8 font-medium">
                {loading ? (
                  [0, 1, 2, 3, 4].map((idx) => (
                    <tr key={idx}>
                      <td colSpan={5} className="px-5 py-3.5">
                        <div className="h-5 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : overallRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      {t('users.empty')}
                    </td>
                  </tr>
                ) : (
                  overallRows.map((u, idx) => {
                    const ratingStyle = getAccountRatingStyle(u.rating);
                    return (
                      <tr key={u.id} className="hover:bg-white/50 dark:hover:bg-white/5 transition">
                        <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="px-5 py-3.5 font-semibold whitespace-nowrap">
                          <Link
                            to={`/user/${u.username}`}
                            className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition"
                          >
                            <UserAvatar username={u.username} avatarUrl={u.avatar_url} size="sm" />
                            <span>{u.username}</span>
                            <VerifiedBadge isVerified={Boolean(u.is_verified)} size="xs" />
                          </Link>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg tyyoj-glass-subtle text-slate-700 dark:text-slate-300">
                            {u.is_staff ? t('users.staff_badge') : t('users.member_badge')}
                          </span>
                        </td>
                        <td className={`px-5 py-3.5 text-center font-mono font-bold tabular-nums-meta whitespace-nowrap ${ratingStyle.textClass}`}>
                          <span
                            title={t(ratingStyle.i18nKey)}
                            className="inline-flex items-center justify-center gap-1"
                          >
                            <Award className={`w-4 h-4 ${ratingStyle.iconClass}`} />
                            {ratingStyle.rating}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums-meta text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {u.points}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <PaginationBar
        page={page}
        hasNext={hasNext}
        onPageChange={setPage}
        prevLabel={t('pagination.prev')}
        nextLabel={t('pagination.next')}
      />
    </div>
  );
};
