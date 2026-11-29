/**
 * @file Searchable problem archive (/problems) with numeric rating filters, sorting, and creation modal.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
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
  QUICK_RATING_VALUES,
  RATING_PRESET_RANGES,
  getRatingTier,
} from '../components/DifficultyRatingBadge';
import { PaginationBar } from '../components/PaginationBar';
import { useDebounce } from '../hooks/useDebounce';
import { OPEN_COMMAND_PALETTE_EVENT } from '../components/CommandPalette';

const PROBLEMS_PAGE_SIZE = 30;

interface Problem {
  code: string;
  name: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  is_public?: boolean;
  is_organization_private?: boolean;
  difficulty_rating?: number;
  difficulty_tier?: string;
  problem_group?: string;
  problem_types?: string[];
  problem_tags?: string[];
  authors?: string[];
}

type RatingSortMode = '' | 'rating_asc' | 'rating_desc';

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
  sortMode: RatingSortMode,
): URLSearchParams {
  const qs = new URLSearchParams({
    lang: targetLang,
    page: String(targetPage),
    limit: String(PROBLEMS_PAGE_SIZE),
  });
  if (searchQuery) qs.set('search', searchQuery);
  if (minRating !== null) qs.set('min_rating', String(minRating));
  if (maxRating !== null) qs.set('max_rating', String(maxRating));
  if (sortMode) qs.set('sort', sortMode);
  return qs;
}

export const ProblemsView: React.FC = () => {
  const { token, hasPermission, user } = useAuth();
  const { t, lang } = useI18n();
  const [problems, setProblems] = useState<Problem[]>([]);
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
  const [sortMode, setSortMode] = useState<RatingSortMode>('');
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const requestKey = `${token ?? ''}:${lang}:${page}:${debouncedSearch}:${queryMinRating ?? ''}:${queryMaxRating ?? ''}:${sortMode}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDifficultyRating, setNewDifficultyRating] = useState<number>(800);
  const [newPublic, setNewPublic] = useState(true);
  const [createMsg, setCreateMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const canCreate = hasPermission('edit_own_problem') || hasPermission('edit_all_problem') || (user && user.is_superuser);

  const fetchProblems = useCallback(
    async (targetToken: string | null, targetLang: string, targetPage = page) => {
      const headers: Record<string, string> = {};
      if (targetToken) headers['Authorization'] = `Bearer ${targetToken}`;
      const qs = buildProblemsQuery(
        targetLang,
        targetPage,
        debouncedSearch,
        queryMinRating,
        queryMaxRating,
        sortMode,
      );

      try {
        const r = await fetch(`/api/v2/problems?${qs.toString()}`, { headers });
        const d = await r.json();
        setProblems(Array.isArray(d?.data) ? d.data : []);
        setHasNext(Boolean(d?.has_next));
      } catch {
        setProblems([]);
        setHasNext(false);
      } finally {
        setLoadedKey(
          `${targetToken ?? ''}:${targetLang}:${targetPage}:${debouncedSearch}:${queryMinRating ?? ''}:${queryMaxRating ?? ''}:${sortMode}`,
        );
      }
    },
    [page, debouncedSearch, queryMinRating, queryMaxRating, sortMode],
  );

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const qs = buildProblemsQuery(
      lang,
      page,
      debouncedSearch,
      queryMinRating,
      queryMaxRating,
      sortMode,
    );

    fetch(`/api/v2/problems?${qs.toString()}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setProblems(Array.isArray(d?.data) ? d.data : []);
        setHasNext(Boolean(d?.has_next));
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
  }, [token, lang, page, debouncedSearch, queryMinRating, queryMaxRating, sortMode, requestKey]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newCode || !newName) return;
    setCreateMsg(null);
    const clampedRating = Number.isFinite(newDifficultyRating)
      ? Math.max(0, Math.min(4000, Math.round(newDifficultyRating)))
      : 800;

    try {
      const res = await fetch('/api/v2/problems', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: newCode,
          name: newName,
          description: newDesc,
          difficulty_rating: clampedRating,
          is_public: newPublic,
        }),
      });

      const d = await res.json();
      if (res.ok) {
        setCreateMsg({ text: 'Problem created successfully!', isError: false });
        setTimeout(() => {
          setShowCreateModal(false);
          setCreateMsg(null);
          setNewCode('');
          setNewName('');
          setNewDesc('');
          setNewDifficultyRating(800);
          void fetchProblems(token, lang);
        }, 1200);
      } else {
        setCreateMsg({ text: d.error || 'Failed to create problem', isError: true });
      }
    } catch (e: unknown) {
      setCreateMsg({ text: e instanceof Error ? e.message : 'Network error', isError: true });
    }
  };

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === '' ? 'rating_asc' : prev === 'rating_asc' ? 'rating_desc' : '',
    );
    setPage(1);
  };

  const filtered = problems.filter((p) => {
    const matchesSearch =
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.problem_group || '').toLowerCase().includes(search.toLowerCase());
    const ratingVal = p.difficulty_rating ?? 800;
    const matchesRating =
      (activeMinRating === null || ratingVal >= activeMinRating) &&
      (activeMaxRating === null || ratingVal <= activeMaxRating);
    return matchesSearch && matchesRating;
  });

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Code2 className="w-6 h-6 text-rose-500 shrink-0" />
            <span>{t('problems.title')}</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">{t('problems.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder={t('problems.search_placeholder')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-64 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
            />
          </div>

          {canCreate && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition active:scale-[0.98] cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" /> {t('wpadmin.create_problem')}
            </button>
          )}
        </div>
      </div>

      {/* Numeric Rating Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-3 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-400 mr-1">
              <Filter className="w-3.5 h-3.5 text-rose-500" />
              {t('problems.rating_filter_label')}:
            </span>
            {RATING_PRESET_RANGES.map((preset) => {
              const active = activeMinRating === preset.min && activeMaxRating === preset.max;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setMinRatingInput(preset.min !== null ? String(preset.min) : '');
                    setMaxRatingInput(preset.max !== null ? String(preset.max) : '');
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-mono font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-rose-400'
                  }`}
                >
                  {preset.labelKey ? t(preset.labelKey) : preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              max={4000}
              step={100}
              value={minRatingInput}
              onChange={(e) => {
                setMinRatingInput(e.target.value);
                setPage(1);
              }}
              aria-label={t('problems.min_rating')}
              placeholder={t('problems.min_rating_placeholder')}
              className="w-24 sm:w-28 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
            <span className="text-xs text-slate-400 dark:text-zinc-500">–</span>
            <input
              type="number"
              min={0}
              max={4000}
              step={100}
              value={maxRatingInput}
              onChange={(e) => {
                setMaxRatingInput(e.target.value);
                setPage(1);
              }}
              aria-label={t('problems.max_rating')}
              placeholder={t('problems.max_rating_placeholder')}
              className="w-24 sm:w-28 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
            {(activeMinRating !== null || activeMaxRating !== null) && (
              <button
                type="button"
                onClick={() => {
                  setMinRatingInput('');
                  setMaxRatingInput('');
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                {t('problems.clear_rating_filter')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact collapsible solver tip bar */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowTips((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTips ? 'rotate-180' : ''}`} />
            <span>{t('problems.tips_toggle')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('problems.quick_search_hint')}</span>
          </button>
        </div>
        {showTips && (
          <p className="mt-2 pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
            <strong className="text-slate-800 dark:text-zinc-200 mr-1.5">{t('problems.tips_title')}:</strong>
            {t('problems.tips_body')}
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-700 dark:text-zinc-300">
          <thead className="bg-slate-50 dark:bg-zinc-900/80 text-xs uppercase text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800">
            <tr>
              <th className="px-4 sm:px-6 py-3.5">{t('problems.code')}</th>
              <th className="px-4 sm:px-6 py-3.5">{t('problems.name')}</th>
              <th
                className="px-4 sm:px-6 py-3.5"
                aria-sort={
                  sortMode === 'rating_asc'
                    ? 'ascending'
                    : sortMode === 'rating_desc'
                      ? 'descending'
                      : 'none'
                }
              >
                <button
                  type="button"
                  onClick={cycleSortMode}
                  title={
                    sortMode === 'rating_asc'
                      ? t('problems.sort_rating_asc')
                      : sortMode === 'rating_desc'
                        ? t('problems.sort_rating_desc')
                        : t('problems.sort_rating_none')
                  }
                  className="inline-flex items-center gap-1 font-semibold uppercase hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                >
                  <span>{t('problems.rating')}</span>
                  {sortMode === 'rating_asc' ? (
                    <ArrowUp className="w-3.5 h-3.5 text-rose-500" />
                  ) : sortMode === 'rating_desc' ? (
                    <ArrowDown className="w-3.5 h-3.5 text-rose-500" />
                  ) : (
                    <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                  )}
                </button>
              </th>
              <th className="px-4 sm:px-6 py-3.5 text-center">{t('problems.points')}</th>
              <th className="px-4 sm:px-6 py-3.5 text-right">Limits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-zinc-800/60 font-medium">
            {loading ? (
              [0, 1, 2, 3, 4].map((idx) => (
                <tr key={idx}>
                  <td colSpan={5} className="px-4 sm:px-6 py-4">
                    <div className="h-5 rounded bg-slate-100 dark:bg-zinc-800/70 animate-pulse" />
                  </td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 sm:px-6 py-8 text-center text-slate-400 dark:text-zinc-500">
                  {t('problems.empty')}
                </td>
              </tr>
            ) : (
              filtered.map((prob) => (
                <tr key={prob.code} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition">
                  <td className="px-4 sm:px-6 py-4 font-mono font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Link to={`/problem/${prob.code}`} className="hover:underline">
                        {prob.code}
                      </Link>
                      {(prob.is_public === false || prob.is_organization_private) && (
                        <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                          <Lock className="w-2.5 h-2.5" /> {prob.is_organization_private ? 'Org' : 'Private'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 sm:px-6 py-4 font-medium text-slate-900 dark:text-zinc-100">
                    <Link to={`/problem/${prob.code}`} className="hover:text-rose-600 dark:hover:text-rose-400 transition block">
                      {prob.name}
                    </Link>
                    {((prob.problem_types && prob.problem_types.length > 0) || prob.problem_group) && (
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        {prob.problem_group && (
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-zinc-800 text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                            {prob.problem_group}
                          </span>
                        )}
                        {prob.problem_types?.slice(0, 3).map((tp) => (
                          <span
                            key={tp}
                            className="px-1.5 py-0.2 rounded bg-rose-500/10 text-[10px] font-mono text-rose-600 dark:text-rose-400"
                          >
                            {tp}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                    <DifficultyRatingBadge rating={prob.difficulty_rating ?? 800} size="sm" />
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-center font-mono font-bold text-amber-500 dark:text-amber-400 whitespace-nowrap">
                    {prob.points}
                  </td>
                  <td className="px-4 sm:px-6 py-4 text-right text-xs font-mono text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                    {prob.time_limit}s / {Math.round(prob.memory_limit / 1024)}MB
                  </td>
                </tr>
              ))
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
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <h3 className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Plus className="w-5 h-5 text-rose-500" />
                {t('wpadmin.create_problem')}
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {createMsg && (
                <div
                  className={`p-3 rounded-xl text-xs ${
                    createMsg.isError
                      ? 'bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300'
                      : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                  }`}
                >
                  {createMsg.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">{t('wpadmin.code')}</label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="e.g. sum2"
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">{t('wpadmin.name')}</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Sum of Two"
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="quick-create-rating"
                    className="block text-xs font-medium text-slate-600 dark:text-zinc-400"
                  >
                    {t('problems.difficulty_rating_label')}
                  </label>
                  <DifficultyRatingBadge rating={newDifficultyRating} size="sm" showTier />
                </div>
                <input
                  id="quick-create-rating"
                  type="number"
                  min={0}
                  max={4000}
                  step={100}
                  value={newDifficultyRating}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setNewDifficultyRating(
                      Number.isFinite(next) ? Math.max(0, Math.min(4000, Math.round(next))) : 800,
                    );
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_RATING_VALUES.map((val) => {
                    const active = newDifficultyRating === val;
                    const tier = getRatingTier(val);
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setNewDifficultyRating(val)}
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono font-bold transition cursor-pointer ${
                          active
                            ? `${tier.badgeClass} ring-2 ring-rose-500/40`
                            : 'bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:border-rose-400'
                        }`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">Statement (Math formulas supported)</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={5}
                  placeholder="Problem statement with math: $a + b$"
                  required
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500 font-mono text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="public-check"
                  checked={newPublic}
                  onChange={(e) => setNewPublic(e.target.checked)}
                  className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
                />
                <label htmlFor="public-check" className="text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                  {t('wpadmin.is_public')}
                </label>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold py-2.5 text-sm transition shadow-lg shadow-rose-600/20 cursor-pointer"
              >
                {t('wpadmin.create_problem')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
