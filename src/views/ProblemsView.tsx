/**
 * @file Searchable problem archive (/problems) with Scenic Twilight Glass collection tracks,
 * uniform 38px numeric rating filters, sorting, and quick creation modal.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  Code2,
  Filter,
  Lock,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import {
  DifficultyRatingBadge,
  RATING_PRESET_RANGES,
} from '../components/DifficultyRatingBadge';
import { ProblemRatingSlider } from '../components/ProblemRatingSlider';
import { ProblemProgressCell } from '../components/ProblemProgressCell';
import { PaginationBar } from '../components/PaginationBar';
import { useDebounce } from '../hooks/useDebounce';
import { OPEN_COMMAND_PALETTE_EVENT } from '../utils/commandPaletteEvent';
import { canCreateProblem } from '../utils/permissions';
import { ModalOverlay } from '../components/Portal';
import {
  matchesProblemProgressFilter,
  type ProblemProgressFilter,
} from '../utils/problemProgress';
import { markSsrDataConsumed, peekSsrData } from '../utils/ssrData';

interface ProblemsSsrPayload {
  problems_res?: {
    data?: Problem[];
    has_next?: boolean;
    track_counts?: Record<string, number>;
  };
}

const PROBLEMS_PAGE_SIZE = 30;
const PROGRESS_FILTER_OPTIONS: ReadonlyArray<{ id: ProblemProgressFilter; labelKey: string }> = [
  { id: 'all', labelKey: 'problems.filter_all' },
  { id: 'untried', labelKey: 'problems.filter_untried' },
  { id: 'partial', labelKey: 'problems.filter_partial' },
  { id: 'solved', labelKey: 'problems.filter_solved' },
];

interface Problem {
  code: string;
  name: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  is_public?: boolean;
  is_organization_private?: boolean;
  difficulty_rating?: number | null;
  difficulty_tier?: string;
  problem_group?: string;
  problem_types?: string[];
  problem_tags?: string[];
  authors?: string[];
  user_best_score?: number | null;
  user_is_solved?: boolean;
  user_has_attempted?: boolean;
  user_best_submission_id?: string | null;
}

type TableSortMode = '' | 'rating_asc' | 'rating_desc' | 'progress_asc' | 'progress_desc';

const COLLECTION_TRACKS = [
  {
    id: 'intro',
    labelKey: 'problems.collection_intro',
    min: 0,
    max: 1199,
    rangeText: '0 – 1199',
    accentBar: 'bg-emerald-400',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    barBg: 'bg-emerald-500 dark:bg-emerald-400',
    brackets: ['<1000', '1000-1199'],
  },
  {
    id: 'core',
    labelKey: 'problems.collection_mid',
    min: 1200,
    max: 1599,
    rangeText: '1200 – 1599',
    accentBar: 'bg-sky-400',
    accentText: 'text-sky-700 dark:text-sky-300',
    barBg: 'bg-sky-500 dark:bg-sky-400',
    brackets: ['1200-1399', '1400-1599'],
  },
  {
    id: 'olympiad',
    labelKey: 'problems.collection_adv',
    min: 1600,
    max: 2099,
    rangeText: '1600 – 2099',
    accentBar: 'bg-purple-400',
    accentText: 'text-purple-700 dark:text-purple-300',
    barBg: 'bg-purple-500 dark:bg-purple-400',
    brackets: ['1600-1899', '1900-2099'],
  },
  {
    id: 'peak',
    labelKey: 'problems.collection_gm',
    min: 2100,
    max: 4000,
    rangeText: '2100 – 4000',
    accentBar: 'bg-pink-400',
    accentText: 'text-pink-700 dark:text-pink-300',
    barBg: 'bg-pink-500 dark:bg-[#f472b6]',
    brackets: ['2100-2399', '2400+'],
  },
] as const;

function parseRatingBound(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(4000, Math.round(parsed)));
}

function buildProblemsQuery(
  targetLang: string,
  targetPage: number,
  searchQuery: string,
  minRating: number | null,
  maxRating: number | null,
  unratedOnly: boolean,
  sortMode: TableSortMode,
  progressStatus: ProblemProgressFilter,
): URLSearchParams {
  const qs = new URLSearchParams({
    lang: targetLang,
    page: String(targetPage),
    limit: String(PROBLEMS_PAGE_SIZE),
  });
  if (searchQuery) qs.set('search', searchQuery);
  if (unratedOnly) {
    qs.set('unrated', 'true');
  } else {
    if (minRating !== null) qs.set('min_rating', String(minRating));
    if (maxRating !== null) qs.set('max_rating', String(maxRating));
  }
  if (sortMode) qs.set('sort', sortMode);
  if (progressStatus !== 'all') qs.set('progress_status', progressStatus);
  return qs;
}

const EMPTY_SOLVED_CODES = new Set<string>();
const EMPTY_BRACKETS: Record<string, number> = {};
const EMPTY_TRACK_COUNTS: Record<string, number> = { intro: 0, core: 0, olympiad: 0, peak: 0 };

export const ProblemsView: React.FC = () => {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const { t, lang } = useI18n();
  const [params]=useSearchParams();
  const group=params.get('group');
  const [missingGroup,setMissingGroup]=useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [minRatingInput, setMinRatingInput] = useState<string>('');
  const [maxRatingInput, setMaxRatingInput] = useState<string>('');
  const debouncedMinInput = useDebounce(minRatingInput, 200);
  const debouncedMaxInput = useDebounce(maxRatingInput, 200);
  const queryMinRating = parseRatingBound(debouncedMinInput);
  const queryMaxRating = parseRatingBound(debouncedMaxInput);
  const activeMinRating = parseRatingBound(minRatingInput);
  const activeMaxRating = parseRatingBound(maxRatingInput);
  const [unratedOnly, setUnratedOnly] = useState(false);
  const [sortMode, setSortMode] = useState<TableSortMode>('');
  const [progressStatus, setProgressStatus] = useState<ProblemProgressFilter>('all');
  const [page, setPage] = useState(1);
  const [showTips, setShowTips] = useState(false);
  const isAuthenticated = Boolean(token && user);
  const effectiveSortMode: TableSortMode =
    !isAuthenticated && (sortMode === 'progress_asc' || sortMode === 'progress_desc') ? '' : sortMode;
  const effectiveProgressStatus: ProblemProgressFilter = isAuthenticated ? progressStatus : 'all';
  const requestKey = `${group}:${token ?? ''}:${lang}:${page}:${debouncedSearch}:${queryMinRating ?? ''}:${queryMaxRating ?? ''}:${unratedOnly}:${effectiveSortMode}:${effectiveProgressStatus}`;
  const isDefaultPublicQuery =
    !token &&
    !group &&
    page === 1 &&
    !debouncedSearch &&
    queryMinRating === null &&
    queryMaxRating === null &&
    !unratedOnly &&
    effectiveSortMode === '' &&
    effectiveProgressStatus === 'all';
  const initialSsr = isDefaultPublicQuery
    ? peekSsrData<ProblemsSsrPayload>('/problems', lang)?.problems_res
    : undefined;
  const [problems, setProblems] = useState<Problem[]>(() =>
    Array.isArray(initialSsr?.data) ? initialSsr.data : []
  );
  const [serverTrackCounts, setServerTrackCounts] = useState<Record<string, number>>(() =>
    initialSsr?.track_counts
      ? {
          intro: Number(initialSsr.track_counts.intro) || 0,
          core: Number(initialSsr.track_counts.core) || 0,
          olympiad: Number(initialSsr.track_counts.olympiad) || 0,
          peak: Number(initialSsr.track_counts.peak) || 0,
        }
      : EMPTY_TRACK_COUNTS
  );
  const [solvedState, setSolvedState] = useState<{
    username: string;
    codes: Set<string>;
    brackets: Record<string, number>;
  }>({ username: '', codes: EMPTY_SOLVED_CODES, brackets: EMPTY_BRACKETS });
  const solvedCodes =
    user?.username && solvedState.username === user.username ? solvedState.codes : EMPTY_SOLVED_CODES;
  const userBrackets =
    user?.username && solvedState.username === user.username ? solvedState.brackets : EMPTY_BRACKETS;
  const [hasNext, setHasNext] = useState(() => Boolean(initialSsr?.has_next));
  const [loadedKey, setLoadedKey] = useState(() => (initialSsr ? requestKey : ''));
  const loading = loadedKey !== requestKey;
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingProblem, setCreatingProblem] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDifficultyRating, setNewDifficultyRating] = useState<number | null>(null);
  const [createMsg, setCreateMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const canCreate = canCreateProblem(token, user);

  useEffect(() => {
    const uname = user?.username;
    if (!uname) return;
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    fetch(`/api/v2/user/${encodeURIComponent(uname)}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.data) return;
        const solvedList = Array.isArray(d.data.solved_problems) ? d.data.solved_problems : [];
        const nextCodes = new Set<string>(solvedList.map((s: unknown) => String(s)));
        const nextBrackets =
          d.data.rating_brackets && typeof d.data.rating_brackets === 'object'
            ? (d.data.rating_brackets as Record<string, number>)
            : {};
        setSolvedState({ username: uname, codes: nextCodes, brackets: nextBrackets });
      })
      .catch(() => {
        // optional enrichment
      });
    return () => {
      active = false;
    };
  }, [token, user?.username]);

  useEffect(() => {
    if (isDefaultPublicQuery && peekSsrData<ProblemsSsrPayload>('/problems', lang)?.problems_res) {
      markSsrDataConsumed('/problems');
      return undefined;
    }
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const qs = buildProblemsQuery(
      lang,
      page,
      debouncedSearch,
      queryMinRating,
      queryMaxRating,
      unratedOnly,
      effectiveSortMode,
      effectiveProgressStatus,
    );

    if(group)qs.set('group',group);
    fetch(`/api/v2/problems?${qs.toString()}`, { headers })
      .then((r) => {if(active)setMissingGroup(r.status===404);return r.json();})
      .then((d) => {
        if (!active) return;
        setProblems(Array.isArray(d?.data) ? d.data : []);
        setHasNext(Boolean(d?.has_next));
        if (d?.track_counts && typeof d.track_counts === 'object') {
          setServerTrackCounts({
            intro: Number(d.track_counts.intro) || 0,
            core: Number(d.track_counts.core) || 0,
            olympiad: Number(d.track_counts.olympiad) || 0,
            peak: Number(d.track_counts.peak) || 0,
          });
        }
      })
      .catch(() => {
        if (active) {
          setProblems([]);
          setHasNext(false);
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [
    token,
    lang,
    page,
    debouncedSearch,
    queryMinRating,
    queryMaxRating,
    unratedOnly,
    effectiveSortMode,
    effectiveProgressStatus,
    requestKey,
    group,
    isDefaultPublicQuery,
  ]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newCode.trim();
    const cleanName = newName.trim();
    if (!token || !cleanCode || !cleanName || creatingProblem) return;
    setCreateMsg(null);
    setCreatingProblem(true);

    try {
      const res = await fetch('/api/v2/admin/problems', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: cleanCode,
          name: cleanName,
          difficulty_rating: newDifficultyRating,
        }),
      });

      const d = await res.json();
      if (res.ok) {
        const createdCode = String(d?.code || cleanCode);
        setShowCreateModal(false);
        setCreateMsg(null);
        setNewCode('');
        setNewName('');
        setNewDifficultyRating(null);
        navigate(`/admin/problems/${encodeURIComponent(createdCode)}?created=1`);
      } else {
        setCreateMsg({ text: d.error || t('problems.create_failed'), isError: true });
      }
    } catch (err: unknown) {
      setCreateMsg({
        text: err instanceof Error ? err.message : t('problems.create_failed'),
        isError: true,
      });
    } finally {
      setCreatingProblem(false);
    }
  };

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === '' || prev === 'progress_asc' || prev === 'progress_desc'
        ? 'rating_asc'
        : prev === 'rating_asc'
          ? 'rating_desc'
          : '',
    );
    setPage(1);
  };

  const cycleProgressSortMode = () => {
    if (!isAuthenticated) return;
    setSortMode((prev) =>
      prev === 'progress_desc'
        ? 'progress_asc'
        : prev === 'progress_asc'
          ? ''
          : 'progress_desc',
    );
    setPage(1);
  };

  const trackTotals = useMemo(() => {
    const counts: Record<string, number> = { intro: 0, core: 0, olympiad: 0, peak: 0 };
    for (const p of problems) {
      if (typeof p.difficulty_rating !== 'number' || p.difficulty_rating <= 0) continue;
      const r = p.difficulty_rating;
      if (r <= 1199) counts.intro += 1;
      else if (r <= 1599) counts.core += 1;
      else if (r <= 2099) counts.olympiad += 1;
      else counts.peak += 1;
    }
    return counts;
  }, [problems]);

  const filtered = problems.filter((p) => {
    const matchesSearch =
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.problem_group || '').toLowerCase().includes(search.toLowerCase());
    const ratingVal = p.difficulty_rating ?? 800;
    const matchesRating =
      (activeMinRating === null || ratingVal >= activeMinRating) &&
      (activeMaxRating === null || ratingVal <= activeMaxRating);
    if (!isAuthenticated) {
      return matchesSearch && matchesRating;
    }
    const hasAttempted = Boolean(p.user_has_attempted);
    const isSolved = Boolean(p.user_is_solved ?? solvedCodes.has(p.code));
    return (
      matchesSearch &&
      matchesRating &&
      matchesProblemProgressFilter(hasAttempted, isSolved, effectiveProgressStatus)
    );
  });

  return (
    <div className="space-y-6 py-4 sm:py-6">
      {group && <div className="tyyoj-glass p-3 rounded-xl">{missingGroup ? (lang==='vi'?'404 · Không tìm thấy nhóm':'404 · Group not found') : group} · <Link to="/problems" className="underline">{lang==='vi'?'Tất cả':'All'}</Link></div>}
      {/* Header & Uniform 38px Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
            <Code2 className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
            <span>{t('problems.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('problems.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder={t('problems.search_placeholder')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-64 tyyoj-input pl-9 pr-3"
            />
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="tyyoj-btn-primary text-xs shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t('wpadmin.create_problem')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Topic / Difficulty Collection Glass Cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[1.35rem] sm:text-[1.5rem] font-medium tracking-[-0.015em] leading-[1.15] text-slate-900 dark:text-white">
            {t('problems.collections_title')}
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {COLLECTION_TRACKS.map((track) => {
            const selected = activeMinRating === track.min && activeMaxRating === track.max;
            const solvedRaw = track.brackets.reduce((acc, b) => acc + (userBrackets[b] || 0), 0);
            const total = serverTrackCounts[track.id] ?? trackTotals[track.id] ?? 0;
            const solved = user ? solvedRaw : 0;
            const pct = total > 0 ? Math.min(100, Math.round((solved / total) * 100)) : 0;

            return (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  if (selected) {
                    setMinRatingInput('');
                    setMaxRatingInput('');
                  } else {
                    setUnratedOnly(false);
                    setMinRatingInput(String(track.min));
                    setMaxRatingInput(String(track.max));
                  }
                  setPage(1);
                }}
                className={`relative overflow-hidden text-left rounded-xl tyyoj-glass p-4 pt-4.5 transition cursor-pointer ${
                  selected
                    ? 'ring-2 ring-pink-500/45 dark:ring-pink-400/50 bg-white/95 dark:bg-[#0f172a]/90'
                    : 'hover:border-pink-400/40'
                }`}
              >
                <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${track.accentBar}`} />
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-display text-sm font-medium tracking-[-0.015em] ${track.accentText}`}>{t(track.labelKey)}</span>
                  <span className="font-mono text-[11px] tabular-nums-meta text-slate-500 dark:text-slate-400 shrink-0">
                    {track.rangeText}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] font-mono tabular-nums-meta text-slate-600 dark:text-slate-300">
                  <span>
                    {solved} {t('problems.solved_count_label')}
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {solved} / {total}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${track.barBg}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Numeric Rating Filter Bar */}
      <div className="rounded-2xl tyyoj-glass p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
              <Filter className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
              {t('problems.rating_filter_label')}:
            </span>
            {RATING_PRESET_RANGES.map((preset) => {
              const active =
                !unratedOnly && activeMinRating === preset.min && activeMaxRating === preset.max;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setUnratedOnly(false);
                    setMinRatingInput(preset.min !== null ? String(preset.min) : '');
                    setMaxRatingInput(preset.max !== null ? String(preset.max) : '');
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14] border-pink-600 dark:border-[#f472b6] shadow-xs'
                      : 'bg-white/60 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-pink-400/50'
                  }`}
                >
                  {preset.labelKey ? t(preset.labelKey) : preset.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setUnratedOnly((prev) => !prev);
                setMinRatingInput('');
                setMaxRatingInput('');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                unratedOnly
                  ? 'bg-slate-700 dark:bg-zinc-200 text-white dark:text-slate-900 border-slate-700 dark:border-zinc-200 shadow-xs'
                  : 'bg-white/60 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-pink-400/50'
              }`}
            >
              {t('problems.filter_unrated')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              max={4000}
              step={100}
              value={minRatingInput}
              onChange={(e) => {
                setUnratedOnly(false);
                setMinRatingInput(e.target.value);
                setPage(1);
              }}
              aria-label={t('problems.min_rating')}
              placeholder={t('problems.min_rating_placeholder')}
              className="w-24 sm:w-28 tyyoj-input font-mono text-xs"
            />
            <span className="text-xs text-slate-400 dark:text-slate-500">–</span>
            <input
              type="number"
              min={0}
              max={4000}
              step={100}
              value={maxRatingInput}
              onChange={(e) => {
                setUnratedOnly(false);
                setMaxRatingInput(e.target.value);
                setPage(1);
              }}
              aria-label={t('problems.max_rating')}
              placeholder={t('problems.max_rating_placeholder')}
              className="w-24 sm:w-28 tyyoj-input font-mono text-xs"
            />
            {(unratedOnly || activeMinRating !== null || activeMaxRating !== null) && (
              <button
                type="button"
                onClick={() => {
                  setUnratedOnly(false);
                  setMinRatingInput('');
                  setMaxRatingInput('');
                  setPage(1);
                }}
                className="tyyoj-btn-secondary px-3 py-1.5 text-xs"
              >
                {t('problems.clear_rating_filter')}
              </button>
            )}
          </div>
        </div>

        {isAuthenticated && (
          <div className="pt-2.5 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
              {t('problems.progress_filter_label')}:
            </span>
            {PROGRESS_FILTER_OPTIONS.map((opt) => {
              const active = effectiveProgressStatus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`problems-progress-filter-${opt.id}`}
                  onClick={() => {
                    setProgressStatus(opt.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14] border-pink-600 dark:border-[#f472b6] shadow-xs'
                      : 'bg-white/60 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-pink-400/50'
                  }`}
                >
                  {t(opt.labelKey)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Quick Guide Strip */}
      <div className="rounded-xl tyyoj-glass-subtle px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowTips((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 cursor-pointer"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTips ? 'rotate-180' : ''}`} />
            <span>{t('problems.tips_toggle')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-pink-600 dark:text-pink-300 hover:underline cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('problems.quick_search_hint')}</span>
          </button>
        </div>
        {showTips && (
          <p className="mt-2 pt-2 border-t border-slate-900/10 dark:border-white/10 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <strong className="text-slate-800 dark:text-slate-200 mr-1.5">{t('problems.tips_title')}:</strong>
            {t('problems.tips_body')}
          </p>
        )}
      </div>

      {/* Main Problem Archive Table */}
      <div className="rounded-2xl tyyoj-glass overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
          <thead className="bg-white/50 dark:bg-black/25 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">{t('problems.code')}</th>
              <th className="px-4 sm:px-6 py-3.5">{t('problems.name')}</th>
              <th
                className="px-4 sm:px-6 py-3.5"
                aria-sort={
                  effectiveSortMode === 'rating_asc'
                    ? 'ascending'
                    : effectiveSortMode === 'rating_desc'
                      ? 'descending'
                      : 'none'
                }
              >
                <button
                  type="button"
                  onClick={cycleSortMode}
                  title={
                    effectiveSortMode === 'rating_asc'
                      ? t('problems.sort_rating_asc')
                      : effectiveSortMode === 'rating_desc'
                        ? t('problems.sort_rating_desc')
                        : t('problems.sort_rating_none')
                  }
                  className="inline-flex items-center gap-1 font-semibold uppercase hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                >
                  <span>{t('problems.rating')}</span>
                  {effectiveSortMode === 'rating_asc' ? (
                    <ArrowUp className="w-3.5 h-3.5 text-pink-500" />
                  ) : effectiveSortMode === 'rating_desc' ? (
                    <ArrowDown className="w-3.5 h-3.5 text-pink-500" />
                  ) : (
                    <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                  )}
                </button>
              </th>
              <th className="px-4 sm:px-6 py-3.5 text-center">{t('problems.points')}</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">{t('problems.limits')}</th>
              {isAuthenticated && (
                <th
                  className="px-4 sm:px-6 py-3.5 text-right whitespace-nowrap"
                  aria-sort={
                    effectiveSortMode === 'progress_asc'
                      ? 'ascending'
                      : effectiveSortMode === 'progress_desc'
                        ? 'descending'
                        : 'none'
                  }
                >
                  <button
                    type="button"
                    data-testid="problems-progress-sort-btn"
                    onClick={cycleProgressSortMode}
                    title={
                      effectiveSortMode === 'progress_asc'
                        ? t('problems.sort_progress_asc')
                        : effectiveSortMode === 'progress_desc'
                          ? t('problems.sort_progress_desc')
                          : t('problems.sort_progress_none')
                    }
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                  >
                    <span>{t('problems.progress')}</span>
                    {effectiveSortMode === 'progress_asc' ? (
                      <ArrowUp className="w-3.5 h-3.5 text-pink-500" />
                    ) : effectiveSortMode === 'progress_desc' ? (
                      <ArrowDown className="w-3.5 h-3.5 text-pink-500" />
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                    )}
                  </button>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-900/8 dark:divide-white/8 font-medium">
            {loading ? (
              [0, 1, 2, 3, 4].map((idx) => (
                <tr key={idx}>
                  <td colSpan={isAuthenticated ? 6 : 5} className="px-4 sm:px-6 py-4">
                    <div className="h-5 rounded-lg bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                  </td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={isAuthenticated ? 6 : 5} className="px-4 sm:px-6 py-10 text-center text-slate-500 dark:text-slate-400">
                  {t('problems.empty')}
                </td>
              </tr>
            ) : (
              filtered.map((prob) => {
                const isSolved = Boolean(prob.user_is_solved ?? solvedCodes.has(prob.code));
                return (
                  <tr key={prob.code} className="hover:bg-white/50 dark:hover:bg-white/5 transition">
                    <td className="px-4 sm:px-6 py-3.5 font-mono font-semibold text-pink-600 dark:text-pink-300 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {isSolved && (
                          <CheckCircle2
                            aria-label={t('problems.solved')}
                            className="w-4 h-4 text-emerald-500 shrink-0"
                          />
                        )}
                        <Link to={`/problem/${prob.code}`} className="hover:underline">
                          {prob.code}
                        </Link>
                        {(prob.is_public === false || prob.is_organization_private) && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25">
                            <Lock className="w-2.5 h-2.5" />
                            {prob.is_organization_private ? t('problems.org_badge') : t('problems.private_badge')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      <Link
                        to={`/problem/${prob.code}`}
                        className="hover:text-pink-600 dark:hover:text-pink-300 transition block"
                      >
                        {prob.name}
                      </Link>
                      {((prob.problem_types && prob.problem_types.length > 0) || prob.problem_group) && (
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {prob.problem_group && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {prob.problem_group}
                            </span>
                          )}
                          {prob.problem_types?.slice(0, 3).map((tp) => (
                            <span
                              key={tp}
                              className="px-1.5 py-0.5 rounded bg-pink-500/10 text-[10px] font-mono text-pink-700 dark:text-pink-300"
                            >
                              {tp}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 whitespace-nowrap tabular-nums-meta">
                      <DifficultyRatingBadge rating={prob.difficulty_rating ?? null} size="sm" />
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 text-center font-mono font-bold tabular-nums-meta text-amber-600 dark:text-amber-300 whitespace-nowrap">
                      {prob.points}
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 text-right text-xs font-mono tabular-nums-meta text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {prob.time_limit}s / {Math.round(prob.memory_limit / 1024)}MB
                    </td>
                    {isAuthenticated && (
                      <td className="px-4 sm:px-6 py-3.5 text-right whitespace-nowrap">
                        <ProblemProgressCell
                          problemCode={prob.code}
                          bestScore={prob.user_best_score}
                          maxScore={prob.points}
                          isSolved={isSolved}
                          hasAttempted={Boolean(prob.user_has_attempted)}
                          bestSubmissionId={prob.user_best_submission_id}
                          solvedAriaLabel={t('problems.filter_solved')}
                          untriedAriaLabel={t('problems.untried_label')}
                          linkTitle={t('problems.view_best_submission')}
                        />
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        page={page}
        hasNext={hasNext}
        onPageChange={setPage}
        prevLabel={t('pagination.prev')}
        nextLabel={t('pagination.next')}
      />

      {/* Quick Create Problem Modal */}
      <ModalOverlay
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        containerClassName="max-w-lg"
      >
          <div className="tyyoj-glass-modal rounded-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-pink-500" />
                <span>{t('wpadmin.create_problem')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label={t('common.close')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {createMsg && (
                <div
                  className={`p-3 rounded-xl text-xs ${
                    createMsg.isError
                      ? 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {createMsg.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t('wpadmin.code')}
                  </label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="sum2"
                    required
                    className="w-full tyyoj-input font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t('wpadmin.name')}
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="A + B"
                    required
                    className="w-full tyyoj-input"
                  />
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t('problems.quick_create_hint')}
              </p>

              <div className="space-y-2">
                <label
                  htmlFor="quick-create-rating"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  {t('problems.difficulty_rating_label')}
                </label>
                <ProblemRatingSlider
                  id="quick-create-rating"
                  compact
                  value={newDifficultyRating}
                  onChange={setNewDifficultyRating}
                  disabled={creatingProblem}
                />
              </div>

              <button
                type="submit"
                disabled={creatingProblem || !newCode.trim() || !newName.trim()}
                className="w-full tyyoj-btn-primary py-2.5 disabled:opacity-50"
              >
                {creatingProblem ? t('data.saving') : t('wpadmin.create_problem')}
              </button>
            </form>
          </div>
      </ModalOverlay>
    </div>
  );
};
