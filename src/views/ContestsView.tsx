/**
 * @file Contest hub (/contests) in Scenic Twilight Glass displaying live/upcoming/past rounds.
 */

import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Trophy,
  Clock,
  Users,
  Award,
  X,
  CheckCircle2,
  AlertCircle,
  Globe,
  Search,
  Plus,
  Lock,
  Pin,
  ShieldAlert,
  Star,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { ModalOverlay } from '../components/Portal';
import { useSocketRoom } from '../utils/realtime';
import { canManageContestsSitewide, canRateContestsSitewide } from '../utils/permissions';
import { markSsrDataConsumed, peekSsrData } from '../utils/ssrData';

const LazyTranslationModal = lazy(() =>
  import('../components/TranslationModal').then((m) => ({ default: m.TranslationModal }))
);

interface Contest {
  id: number;
  key: string;
  name: string;
  description: string;
  summary?: string;
  tags?: string[];
  start_time: string;
  end_time: string;
  format: string;
  format_name?: string;
  is_frozen: boolean;
  frozen_last_minutes?: number;
  enable_pretests?: boolean;
  system_test_status?: string;
  is_rated: boolean;
  is_official?: boolean;
  is_public?: boolean;
  is_private: boolean;
  pinned?: boolean;
  disallow_virtual?: boolean;
  access_code_required?: boolean;
  org_short_name?: string | null;
  org_name?: string | null;
  participant_count?: number;
  is_registered?: boolean;
  spectate?: boolean;
  status?: 'active' | 'upcoming' | 'past';
  can_edit?: boolean;
  can_manage_translations?: boolean;
  can_rate?: boolean;
}

interface ScoreboardStanding {
  rank?: number;
  user?: string;
  username?: string;
  org_short_name?: string | null;
  total_points?: number;
  penalty?: number;
  problem?: string;
  verdict?: string;
  points?: number;
  submitted_at?: string | null;
}

interface ScoreboardData {
  contest_key: string;
  format: string;
  is_currently_frozen: boolean;
  standings: ScoreboardStanding[];
}

type CategoryFilter = 'all' | 'active' | 'upcoming' | 'past';

const formatCountdown = (ms: number): string => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
};

export const ContestsView: React.FC = () => {
  const { user, token, updateUserLocal } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const initialSsr =
    !token && category === 'all' && !searchQuery.trim()
      ? peekSsrData<{ contests?: Contest[] }>('/contests', globalLang)
      : null;
  const ssrReadyOnMount = useRef(Boolean(initialSsr?.contests));
  const [contests, setContests] = useState<Contest[]>(() =>
    Array.isArray(initialSsr?.contests) ? initialSsr.contests : []
  );
  const [hasAdminOrg, setHasAdminOrg] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [selectedContest, setSelectedContest] = useState<string | null>(null);
  const [scoreboardData, setScoreboardData] = useState<ScoreboardData | null>(null);
  const [activeEngine, setActiveEngine] = useState<string>('');
  const [translatingKey, setTranslatingKey] = useState<string | null>(null);

  const [registeringKey, setRegisteringKey] = useState<string | null>(null);
  const [accessCode, setAccessCode] = useState('');
  const [isVirtual, setIsVirtual] = useState(false);
  const [regMsg, setRegMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [ratingMsg, setRatingMsg] = useState<string | null>(null);

  const hasLiveContests = contests.some((c) => new Date(c.end_time).getTime() >= nowMs);
  const [ssrMountMs] = useState<number | undefined>(() =>
    initialSsr?.contests ? Date.now() : undefined
  );

  useEffect(() => {
    if (!hasLiveContests) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasLiveContests]);

  const loadContests = useCallback(() => {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const qs = new URLSearchParams({ lang: globalLang });
    if (category !== 'all') qs.set('category', category);
    if (searchQuery.trim()) qs.set('search', searchQuery.trim());
    fetch(`/api/v2/contests?${qs.toString()}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) setContests(d.data);
      })
      .catch(() => {});
  }, [globalLang, token, category, searchQuery]);

  useEffect(() => {
    if (ssrReadyOnMount.current && !token && category === 'all' && !searchQuery.trim()) {
      ssrReadyOnMount.current = false;
      markSsrDataConsumed('/contests');
      return;
    }
    loadContests();
  }, [loadContests, token, category, searchQuery]);

  useQuery({
    queryKey: ['contests-list', globalLang, category, searchQuery],
    queryFn: async () => {
      loadContests();
      return Date.now();
    },
    initialData: ssrMountMs,
    initialDataUpdatedAt: ssrMountMs,
    staleTime: 20_000,
    refetchInterval: 20_000,
    refetchOnMount: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!selectedContest) return;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const qs = activeEngine ? `?format=${encodeURIComponent(activeEngine)}` : '';
    fetch(`/api/v2/contest/${selectedContest}/scoreboard${qs}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setScoreboardData(d.data);
      })
      .catch(() => {});
  }, [selectedContest, token, activeEngine]);

  useSocketRoom(
    token ? 'contests_feed' : null,
    token,
    {
      contest_update: () => {
        loadContests();
      },
      scoreboard_update: (payload: unknown) => {
        const data = payload as { contest_key?: string } | null;
        if (selectedContest && (!data?.contest_key || data.contest_key === selectedContest)) {
          const headers: Record<string, string> = {};
          if (token) headers['Authorization'] = `Bearer ${token}`;
          fetch(`/api/v2/contest/${selectedContest}/scoreboard`, { headers })
            .then((r) => r.json())
            .then((d) => {
              if (d.data) setScoreboardData(d.data);
            })
            .catch(() => {});
        }
      },
    },
    [['contests-list', globalLang]],
  );

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !registeringKey) return;
    setRegMsg(null);
    const res = await fetch(`/api/v2/contest/${registeringKey}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ is_virtual: isVirtual, access_code: accessCode.trim() || undefined }),
    });
    const d = await res.json();
    if (res.ok) {
      setRegMsg({ text: d.message || t('contests.reg_success'), isError: false });
      loadContests();
    } else {
      setRegMsg({ text: d.error || t('contests.reg_failed'), isError: true });
    }
  };

  const handleRateContest = async (key: string) => {
    if (!token) return;
    setRatingMsg(null);
    const res = await fetch(`/api/v2/contest/${key}/rate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const d = await res.json();
    if (res.ok) {
      setRatingMsg(d.message || t('contests.rate_success'));
    } else {
      setRatingMsg(d.error || t('contests.rate_failed'));
    }
  };

  const handleTogglePriority = async (contestId: number) => {
    if (!token) return;
    const isCurrentlyPinned = user?.priority_contest_id === contestId;
    const nextId = isCurrentlyPinned ? null : contestId;
    const res = await fetch('/api/v2/user/priority-contest', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ contest_id: nextId }),
    });
    if (res.ok) {
      updateUserLocal({ priority_contest_id: nextId });
      window.dispatchEvent(new CustomEvent('tyyoj:tracker-refresh'));
    }
  };

  const canManageContestsGlobal = canManageContestsSitewide(token, user);
  const canRateContestGlobal = canRateContestsSitewide(token, user);
  const canShowCreateButton = Boolean(token && user && (canManageContestsGlobal || hasAdminOrg));

  useEffect(() => {
    if (!token || !user || canManageContestsGlobal) {
      return;
    }
    let active = true;
    fetch('/api/v2/organizations', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !Array.isArray(d?.data)) return;
        setHasAdminOrg(
          d.data.some((o: { is_org_admin?: boolean; can_create_contest?: boolean }) =>
            Boolean(o?.is_org_admin || o?.can_create_contest),
          ),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user, canManageContestsGlobal]);

  const categorized = {
    active: contests.filter((c) => {
      const s = new Date(c.start_time).getTime();
      const e = new Date(c.end_time).getTime();
      return nowMs >= s && nowMs <= e;
    }),
    upcoming: contests.filter((c) => nowMs < new Date(c.start_time).getTime()),
    past: contests.filter((c) => nowMs > new Date(c.end_time).getTime()),
  };

  const renderContestCard = (c: Contest) => {
    const startMs = new Date(c.start_time).getTime();
    const endMs = new Date(c.end_time).getTime();
    const state = nowMs < startMs ? 'upcoming' : nowMs <= endMs ? 'active' : 'past';
    const isNowFrozen =
      Boolean(c.frozen_last_minutes && c.frozen_last_minutes > 0) &&
      state === 'active' &&
      nowMs >= endMs - (c.frozen_last_minutes || 0) * 60000;

    return (
      <div
        key={c.key}
        className="relative overflow-hidden rounded-xl tyyoj-glass p-5 sm:p-6 pt-6 hover:border-pink-400/45 transition flex flex-col justify-between gap-4"
      >
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-[3px] ${
            state === 'active'
              ? 'bg-emerald-400'
              : state === 'upcoming'
                ? 'bg-amber-400'
                : 'bg-slate-400/60'
          }`}
        />
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/contest/${c.key}`}
                  className="font-display text-xl font-medium tracking-[-0.015em] leading-[1.2] text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition"
                >
                  {c.name}
                </Link>
                {c.org_short_name && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-[10px] font-mono font-bold">
                    [{c.org_short_name}]
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">{c.key}</p>
            </div>
            <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
            {c.summary || c.description}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded tyyoj-glass-subtle text-slate-700 dark:text-slate-200 uppercase font-semibold">
              {c.format_name || c.format}
            </span>
            <span
              className={`px-2 py-0.5 rounded font-semibold ${
                c.is_rated
                  ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                  : 'tyyoj-glass-subtle text-slate-500 dark:text-slate-400'
              }`}
            >
              {c.is_rated ? t('contests.rated_badge') : t('contests.unrated_badge')}
            </span>
            {(c.is_frozen || isNowFrozen) && (
              <span className="px-2 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 font-semibold">
                {t('contests.frozen_badge')}
              </span>
            )}
            {c.enable_pretests && (
              <span className="px-2 py-0.5 rounded bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 font-semibold">
                {t('contests.pretest_badge')}
              </span>
            )}
            {c.is_official && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/14 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-bold">
                <ShieldAlert className="w-3 h-3" />
                {t('contests.official_badge')}
              </span>
            )}
            {c.pinned && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 font-semibold">
                <Pin className="w-3 h-3" />
                {t('contests.pinned_badge')}
              </span>
            )}
            {c.access_code_required && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded tyyoj-glass-subtle text-slate-700 dark:text-slate-200">
                <Lock className="w-3 h-3" />
                {t('contests.code_badge')}
              </span>
            )}
            {c.is_registered && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                {t('contests.registered')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 pt-1 tabular-nums-meta">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              {state === 'upcoming'
                ? `${t('contests.starts_in')}: ${formatCountdown(startMs - nowMs)}`
                : state === 'active'
                  ? `${t('contests.ends_in')}: ${formatCountdown(endMs - nowMs)}`
                  : `${t('contests.ended')} • ${new Date(c.end_time).toLocaleDateString()}`}
            </span>
            <span className="inline-flex items-center gap-1 font-mono">
              <Users className="w-3.5 h-3.5" />
              {c.participant_count ?? 0}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
          <Link to={`/contest/${c.key}`} className="tyyoj-btn-primary px-3.5 py-1.5 min-h-[32px] text-xs">
            <span>{t('contests.enter_contest')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => {
              setSelectedContest(c.key);
              setActiveEngine('');
            }}
            className="tyyoj-btn-secondary px-3 py-1.5 min-h-[32px] text-xs font-semibold"
          >
            <Award className="w-3.5 h-3.5 text-amber-500" />
            <span>{t('contests.scoreboard')}</span>
          </button>
          {token && !c.is_registered && (
            <button
              type="button"
              onClick={() => {
                setRegisteringKey(c.key);
                setRegMsg(null);
                setIsVirtual(state === 'past' && !c.disallow_virtual);
              }}
              className="tyyoj-btn-secondary px-3 py-1.5 min-h-[32px] text-xs font-semibold"
            >
              {t('contests.register')}
            </button>
          )}
          {token && state !== 'past' && (
            <button
              type="button"
              data-testid={`contest-pin-priority-${c.key}`}
              onClick={() => void handleTogglePriority(c.id)}
              className={`tyyoj-btn-secondary px-2.5 py-1.5 min-h-[32px] text-xs font-semibold ${
                user?.priority_contest_id === c.id
                  ? 'border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                  : ''
              }`}
              title={
                user?.priority_contest_id === c.id
                  ? t('tracker.unpin_priority')
                  : t('tracker.pin_priority')
              }
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  user?.priority_contest_id === c.id ? 'fill-amber-500 text-amber-500' : ''
                }`}
              />
              <span>
                {user?.priority_contest_id === c.id
                  ? t('tracker.priority_badge')
                  : t('tracker.pin_btn')}
              </span>
            </button>
          )}
          {Boolean(token && user && (c.can_manage_translations ?? c.can_edit ?? canManageContestsGlobal)) && (
            <button
              type="button"
              onClick={() => setTranslatingKey(c.key)}
              className="p-1.5 rounded-lg tyyoj-glass-subtle text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 cursor-pointer"
              title={t('translations.manage')}
            >
              <Globe className="w-3.5 h-3.5 text-sky-500" />
            </button>
          )}
          {Boolean(token && user && (c.can_rate ?? canRateContestGlobal) && c.is_rated) && (
            <button
              type="button"
              onClick={() => handleRateContest(c.key)}
              className="px-3 py-1.5 rounded-lg bg-sky-500/12 border border-sky-500/25 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer"
            >
              {t('contest.btn_rate')}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 py-4 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
            <Trophy className="w-7 h-7 text-amber-500 shrink-0" />
            <span>{t('contests.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('contests.subtitle')}</p>
        </div>

        {canShowCreateButton && (
          <Link to="/contests/create" className="tyyoj-btn-primary text-xs whitespace-nowrap">
            <Plus className="w-4 h-4" />
            <span>{t('contests.create_btn')}</span>
          </Link>
        )}
      </div>

      {ratingMsg && (
        <div className="p-4 rounded-xl bg-sky-500/12 border border-sky-500/30 text-sky-800 dark:text-sky-200 text-sm flex items-center justify-between">
          <span>{ratingMsg}</span>
          <button type="button" onClick={() => setRatingMsg(null)} className="text-xs underline cursor-pointer">
            {t('contests.dismiss')}
          </button>
        </div>
      )}

      {/* Category Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: t('contests.tab_all') },
              { id: 'active', label: `${t('contests.tab_active')} (${categorized.active.length})` },
              { id: 'upcoming', label: `${t('contests.tab_upcoming')} (${categorized.upcoming.length})` },
              { id: 'past', label: `${t('contests.tab_past')} (${categorized.past.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition border ${
                category === tab.id
                  ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14] border-pink-600 dark:border-[#f472b6]'
                  : 'tyyoj-glass-subtle text-slate-700 dark:text-slate-300 hover:border-pink-400/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('contests.search_placeholder')}
            className="w-full tyyoj-input pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      {/* Grouped Contest Lists */}
      {category === 'all' ? (
        <div className="space-y-8">
          {categorized.active.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {t('contests.tab_active')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {categorized.active.map(renderContestCard)}
              </div>
            </div>
          )}
          {categorized.upcoming.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                {t('contests.tab_upcoming')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {categorized.upcoming.map(renderContestCard)}
              </div>
            </div>
          )}
          {categorized.past.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('contests.tab_past')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {categorized.past.map(renderContestCard)}
              </div>
            </div>
          )}
          {contests.length === 0 && (
            <div className="p-12 text-center rounded-2xl tyyoj-glass text-slate-500 dark:text-slate-400">
              {t('contests.empty')}
            </div>
          )}
        </div>
      ) : contests.length === 0 ? (
        <div className="p-12 text-center rounded-2xl tyyoj-glass text-slate-500 dark:text-slate-400">
          {t('contests.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">{contests.map(renderContestCard)}</div>
      )}

      {/* Quick Scoreboard Modal */}
      <ModalOverlay
        isOpen={Boolean(selectedContest && scoreboardData)}
        onClose={() => setSelectedContest(null)}
        containerClassName="max-w-4xl"
      >
        {selectedContest && scoreboardData && (
          <div className="tyyoj-glass-modal rounded-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>
                  {t('contests.scoreboard')}: {selectedContest}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedContest(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {scoreboardData.is_currently_frozen && (
              <div className="px-6 py-2.5 bg-sky-500/12 border-b border-sky-500/20 text-xs text-sky-800 dark:text-sky-300 flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{t('contests.freeze_notice')}</span>
              </div>
            )}

            <div className="px-6 py-3 border-b border-slate-900/10 dark:border-white/10 flex items-center gap-2 overflow-x-auto text-xs">
              {['tyyoj', 'icpc', 'ioi', 'legacy_ioi', 'atcoder', 'ecoo'].map((eng) => (
                <button
                  key={eng}
                  type="button"
                  onClick={() => setActiveEngine(eng)}
                  className={`px-3 py-1 rounded-lg font-mono font-medium uppercase cursor-pointer ${
                    (activeEngine || scoreboardData.format) === eng
                      ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                  }`}
                >
                  {eng}
                </button>
              ))}
            </div>

            <div className="p-6 flex-1 min-h-0 overflow-y-auto">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums-meta">
                  <thead className="border-b border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-4 py-2.5">{t('rankings.user')}</th>
                      <th className="px-4 py-2.5 text-right">{t('rankings.points')}</th>
                      <th className="px-4 py-2.5 text-right">{t('contests.penalty_col')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                    {scoreboardData.standings.map((s, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2.5 text-slate-400">{s.rank ?? idx + 1}</td>
                        <td className="px-4 py-2.5 font-sans font-semibold">
                          <Link
                            to={`/user/${s.username || s.user}`}
                            className="hover:text-pink-500 dark:hover:text-pink-300"
                          >
                            {s.username || s.user}
                          </Link>
                          {s.org_short_name && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono">
                              [{s.org_short_name}]
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">{s.total_points ?? s.points ?? 0}</td>
                        <td className="px-4 py-2.5 text-right text-slate-500 dark:text-slate-400">
                          {s.penalty ?? 0}m
                        </td>
                      </tr>
                    ))}
                    {scoreboardData.standings.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          {t('contests.no_participants')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </ModalOverlay>

      {/* Registration Modal */}
      <ModalOverlay
        isOpen={Boolean(registeringKey)}
        onClose={() => setRegisteringKey(null)}
        containerClassName="max-w-md"
      >
          <div className="tyyoj-glass-modal rounded-2xl w-full overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
              <h3 className="font-bold text-slate-900 dark:text-white">{registeringKey}</h3>
              <button
                type="button"
                onClick={() => setRegisteringKey(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
              {regMsg && (
                <div
                  className={`p-3 rounded-xl text-xs ${
                    regMsg.isError ? 'bg-rose-500/10 text-rose-600' : 'bg-emerald-500/10 text-emerald-600'
                  }`}
                >
                  {regMsg.text}
                </div>
              )}
              <div className="flex items-center justify-between p-3 rounded-xl tyyoj-glass-subtle text-xs">
                <label htmlFor="virtual-mode" className="font-semibold">
                  {t('contests.virtual')}
                </label>
                <input
                  id="virtual-mode"
                  type="checkbox"
                  checked={isVirtual}
                  onChange={(e) => setIsVirtual(e.target.checked)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  {t('contests.access_code_label')}
                </label>
                <input
                  type="text"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder={t('contests.access_code_optional')}
                  className="w-full tyyoj-input font-mono text-xs"
                />
              </div>
              <button type="submit" className="w-full tyyoj-btn-primary text-xs">
                {t('contests.register')}
              </button>
            </form>
          </div>
      </ModalOverlay>

      {translatingKey && (
        <Suspense fallback={null}>
          <LazyTranslationModal
            isOpen={true}
            entityType="contest"
            entityId={translatingKey}
            onClose={() => {
              setTranslatingKey(null);
              loadContests();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
