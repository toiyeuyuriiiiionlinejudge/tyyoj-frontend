/**
 * @file Contest hub (/contests) displaying live/upcoming/past contests, virtual join, and cloning.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Trophy,
  Clock,
  Shield,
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
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { TranslationModal } from '../components/TranslationModal';
import { useSocketRoom } from '../utils/realtime';
import { canManageContestsSitewide, canRateContestsSitewide } from '../utils/permissions';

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
  is_rated: boolean;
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
  const { user, token } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [contests, setContests] = useState<Contest[]>([]);
  const [hasAdminOrg, setHasAdminOrg] = useState(false);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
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

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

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
    loadContests();
  }, [loadContests]);

  useQuery({
    queryKey: ['contests-list', globalLang, category, searchQuery],
    queryFn: async () => {
      loadContests();
      return Date.now();
    },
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
    'contests_feed',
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
    [['contests-list', globalLang]]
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
      setRegMsg({ text: d.message || 'Registered!', isError: false });
      loadContests();
    } else {
      setRegMsg({ text: d.error || 'Registration failed', isError: true });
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
      setRatingMsg(d.message || `Successfully rated ${key}!`);
    } else {
      setRatingMsg(d.error || 'Failed to rate contest.');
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
            Boolean(o?.is_org_admin || o?.can_create_contest)
          )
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
        className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 hover:border-rose-500/40 transition shadow-sm flex flex-col justify-between gap-4"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/contest/${c.key}`}
                  className="text-lg font-extrabold text-slate-900 dark:text-zinc-100 hover:text-rose-600 dark:hover:text-rose-400 transition"
                >
                  {c.name}
                </Link>
                {c.org_short_name && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-[10px] font-mono font-bold">
                    [{c.org_short_name}]
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-slate-400 mt-0.5">{c.key}</p>
            </div>
            <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
          </div>

          <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2">
            {c.summary || c.description}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 uppercase font-semibold">
              {c.format_name || c.format}
            </span>
            <span
              className={`px-2 py-0.5 rounded font-semibold ${
                c.is_rated
                  ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-500'
              }`}
            >
              {c.is_rated ? t('contests.rated_badge') : t('contests.unrated_badge')}
            </span>
            {(c.is_frozen || isNowFrozen) && (
              <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold">
                FROZEN
              </span>
            )}
            {c.pinned && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 font-semibold">
                <Pin className="w-3 h-3" />
                {t('contests.pinned_badge')}
              </span>
            )}
            {c.access_code_required && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                <Lock className="w-3 h-3" />
                Code
              </span>
            )}
            {c.is_registered && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                {t('contests.registered')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 pt-1">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              {state === 'upcoming'
                ? `${t('contests.starts_in')}: ${formatCountdown(startMs - nowMs)}`
                : state === 'active'
                  ? `${t('contests.ends_in')}: ${formatCountdown(endMs - nowMs)}`
                  : `${t('contests.ended')} • ${new Date(c.end_time).toLocaleDateString()}`}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              {c.participant_count ?? 0}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800/70">
          <Link
            to={`/contest/${c.key}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition"
          >
            <span>{t('contests.enter_contest')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={() => {
              setSelectedContest(c.key);
              setActiveEngine('');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-semibold transition cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-amber-500" />
            {t('contests.scoreboard')}
          </button>
          {token && !c.is_registered && (
            <button
              onClick={() => {
                setRegisteringKey(c.key);
                setRegMsg(null);
                setIsVirtual(state === 'past' && !c.disallow_virtual);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
            >
              {t('contests.register')}
            </button>
          )}
          {Boolean(token && user && (c.can_manage_translations ?? c.can_edit ?? canManageContestsGlobal)) && (
            <button
              onClick={() => setTranslatingKey(c.key)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              title={t('translations.manage')}
            >
              <Globe className="w-3.5 h-3.5 text-blue-500" />
            </button>
          )}
          {Boolean(token && user && (c.can_rate ?? canRateContestGlobal) && c.is_rated) && (
            <button
              onClick={() => handleRateContest(c.key)}
              className="px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs font-semibold cursor-pointer"
            >
              {t('contest.btn_rate')}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-500" />
            {t('contests.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('contests.subtitle')}</p>
        </div>

        {canShowCreateButton && (
          <Link
            to="/contests/create"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t('contests.create_btn')}</span>
          </Link>
        )}
      </div>

      {ratingMsg && (
        <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-sm flex items-center justify-between">
          <span>{ratingMsg}</span>
          <button onClick={() => setRatingMsg(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Bilingual Feature Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-1.5 shadow-xs">
          <div className="flex items-center gap-2 text-rose-500 dark:text-rose-400 font-semibold text-sm">
            <Award className="w-4 h-4" />
            {t('contests.feat_formats_title')}
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{t('contests.feat_formats_desc')}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-1.5 shadow-xs">
          <div className="flex items-center gap-2 text-amber-500 dark:text-amber-400 font-semibold text-sm">
            <Clock className="w-4 h-4" />
            {t('contests.feat_frozen_title')}
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{t('contests.feat_frozen_desc')}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-1.5 shadow-xs">
          <div className="flex items-center gap-2 text-blue-500 dark:text-blue-400 font-semibold text-sm">
            <Shield className="w-4 h-4" />
            {t('contests.feat_elo_title')}
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{t('contests.feat_elo_desc')}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 space-y-1.5 shadow-xs">
          <div className="flex items-center gap-2 text-emerald-500 dark:text-emerald-400 font-semibold text-sm">
            <Users className="w-4 h-4" />
            {t('contests.feat_virtual_title')}
          </div>
          <p className="text-xs text-slate-600 dark:text-zinc-400">{t('contests.feat_virtual_desc')}</p>
        </div>
      </div>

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
              onClick={() => setCategory(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                category === tab.id
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('contests.search_placeholder')}
            className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-xs"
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
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                {t('contests.tab_past')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {categorized.past.map(renderContestCard)}
              </div>
            </div>
          )}
          {contests.length === 0 && (
            <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-500">
              {t('contests.empty')}
            </div>
          )}
        </div>
      ) : contests.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-500">
          {t('contests.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">{contests.map(renderContestCard)}</div>
      )}

      {/* Quick Scoreboard Modal */}
      {selectedContest && scoreboardData && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-4xl max-w-[calc(100vw-2rem)] max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  {t('contests.scoreboard')}: {selectedContest}
                </h3>
              </div>
              <button
                onClick={() => setSelectedContest(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {scoreboardData.is_currently_frozen && (
              <div className="px-6 py-2.5 bg-blue-500/10 border-b border-blue-500/20 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {t('contests.freeze_notice')}
              </div>
            )}

            <div className="px-6 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex items-center gap-2 overflow-x-auto text-xs">
              {['tyyoj', 'icpc', 'ioi', 'legacy_ioi', 'atcoder', 'ecoo'].map((eng) => (
                <button
                  key={eng}
                  onClick={() => setActiveEngine(eng)}
                  className={`px-3 py-1 rounded-lg font-mono font-medium uppercase cursor-pointer ${
                    (activeEngine || scoreboardData.format) === eng
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  {eng}
                </button>
              ))}
            </div>

            <div className="p-6 flex-1 min-h-0 overflow-y-auto">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-50 dark:bg-zinc-950/60 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-3 py-2.5">#</th>
                      <th className="px-4 py-2.5">{t('rankings.user')}</th>
                      <th className="px-4 py-2.5 text-right">{t('rankings.points')}</th>
                      <th className="px-4 py-2.5 text-right">Penalty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800/60">
                    {scoreboardData.standings.map((s, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2.5 text-slate-400">{s.rank ?? idx + 1}</td>
                        <td className="px-4 py-2.5 font-sans font-semibold">
                          <Link to={`/user/${s.username || s.user}`} className="hover:text-rose-500">
                            {s.username || s.user}
                          </Link>
                          {s.org_short_name && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 text-[10px] font-mono">
                              [{s.org_short_name}]
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">{s.total_points ?? s.points ?? 0}</td>
                        <td className="px-4 py-2.5 text-right text-slate-400">{s.penalty ?? 0}m</td>
                      </tr>
                    ))}
                    {scoreboardData.standings.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
                          No participants yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Registration Modal */}
      {registeringKey && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-md max-w-[calc(100vw-2rem)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <h3 className="font-bold text-slate-900 dark:text-zinc-100">{registeringKey}</h3>
              <button onClick={() => setRegisteringKey(null)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
              {regMsg && (
                <div
                  className={`p-3 rounded-xl text-xs ${
                    regMsg.isError
                      ? 'bg-rose-500/10 text-rose-600'
                      : 'bg-emerald-500/10 text-emerald-600'
                  }`}
                >
                  {regMsg.text}
                </div>
              )}
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-zinc-800 text-xs">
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
                <label className="block text-xs font-semibold mb-1">Access Code</label>
                <input
                  type="text"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Optional unless required"
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                {t('contests.register')}
              </button>
            </form>
          </div>
        </div>
      )}

      {translatingKey && (
        <TranslationModal
          isOpen={true}
          entityType="contest"
          entityId={translatingKey}
          onClose={() => {
            setTranslatingKey(null);
            loadContests();
          }}
        />
      )}
    </div>
  );
};
