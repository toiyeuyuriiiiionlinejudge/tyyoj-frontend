/**
 * @file Public user profile page displaying ratings, solved problems, bio, and recent submissions.
 */

import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Award, BarChart3, Calendar, Check, AlertCircle, Edit3, CheckCircle2, Clock, Code2, Settings } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import {
  DIFFICULTY_BRACKET_ORDER,
  DifficultyRatingBadge,
  getBracketForRating,
  getBracketRatingMeta,
} from '../components/DifficultyRatingBadge';
import { MathMarkdown } from '../components/MathMarkdown';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';

interface RecentSubmission {
  id: number;
  problem_code: string;
  problem_title: string;
  verdict: string;
  score: number;
  time_ms: number;
  memory_kb: number;
  language: string;
  created_at: string;
}

interface SolvedProblemItem {
  code: string;
  name?: string;
  difficulty_rating?: number;
  difficulty_tier?: string;
}

interface UserProfileData {
  id: number;
  username: string;
  display_rank: string;
  points: number;
  performance_points: number;
  rating: number;
  problem_count: number;
  about: string;
  avatar_url?: string;
  site_theme?: string;
  language?: string;
  date_joined: string;
  organizations?: { slug: string; name: string }[];
  badges?: string[];
  solved_problems?: Array<string | SolvedProblemItem>;
  rating_brackets?: Record<string, number>;
  submissions?: RecentSubmission[];
}

function normalizeSolvedProblem(item: string | SolvedProblemItem): SolvedProblemItem {
  return typeof item === 'string' ? { code: item } : item;
}

export const ProfileView: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const { user: currentUser, token, refreshUser } = useAuth();
  const { t } = useI18n();

  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aboutInput, setAboutInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const isSelf = currentUser && username && currentUser.username.toLowerCase() === username.toLowerCase();

  useEffect(() => {
    if (!username) return;
    let active = true;

    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch(`/api/v2/user/${encodeURIComponent(username)}`, { headers })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(t('profile.not_found'));
        }
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setError(null);
        if (data && data.data) {
          setProfile(data.data);
          setAboutInput(data.data.about || '');
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load user profile');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [username, token, t]);

  const handleSaveAbout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !isSelf) return;

    setSaving(true);
    setSaveSuccess(false);

    try {
      const res = await fetch('/api/v2/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ about: aboutInput }),
      });

      if (res.ok) {
        setSaveSuccess(true);
        if (profile) {
          setProfile({ ...profile, about: aboutInput });
        }
        await refreshUser();
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch {
      // ignore save error
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">{t('profile.not_found')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          {t('profile.not_found_desc')}
        </p>
        <Link
          to="/rankings"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition"
        >
          {t('nav.rankings')}
        </Link>
      </div>
    );
  }

  const solvedItems = (profile.solved_problems ?? []).map(normalizeSolvedProblem);
  const hasExplicitBrackets = Boolean(
    profile.rating_brackets && Object.keys(profile.rating_brackets).length > 0,
  );
  const bracketCounts = DIFFICULTY_BRACKET_ORDER.map((bracket) => {
    const count = hasExplicitBrackets
      ? Math.max(0, Number(profile.rating_brackets?.[bracket] ?? 0) || 0)
      : solvedItems.reduce((acc, item) => {
          if (typeof item.difficulty_rating !== 'number') return acc;
          return getBracketForRating(item.difficulty_rating) === bracket ? acc + 1 : acc;
        }, 0);
    return {
      bracket,
      count,
      ...getBracketRatingMeta(bracket),
    };
  });
  const maxBracketCount = Math.max(1, ...bracketCounts.map((b) => b.count));
  const totalBracketSolved = bracketCounts.reduce((acc, b) => acc + b.count, 0);

  return (
    <div className="space-y-6 py-6 max-w-5xl mx-auto">
      {/* Profile Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 md:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <UserAvatar
              username={profile.username}
              avatarUrl={profile.avatar_url}
              size="xl"
              rounded="xl"
            />
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {profile.username}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-mono">
                  {profile.display_rank}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {t('profile.joined')}: {new Date(profile.date_joined).toLocaleDateString()}
                </span>
                {profile.organizations && profile.organizations.length > 0 && (
                  <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                    &bull; {profile.organizations.map(o => o.name).join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isSelf && (
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 hover:text-rose-600 text-slate-700 dark:text-slate-200 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 transition"
            >
              <Settings className="w-3.5 h-3.5 text-rose-500" />
              <span>{t('nav.settings')}</span>
            </Link>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              {t('profile.rating')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {profile.rating}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-rose-500" />
              {t('profile.points')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {profile.points.toFixed(1)}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-purple-500" />
              {t('profile.perf_points')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {(profile.performance_points || profile.points).toFixed(1)}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              {t('profile.solved_count')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {profile.problem_count || (profile.solved_problems ? profile.solved_problems.length : 0)}
            </div>
          </div>
        </div>
      </div>

      {/* About / Bio Section */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-rose-500" />
          {t('profile.about')}
        </h2>

        {isSelf ? (
          <form onSubmit={handleSaveAbout} className="space-y-4">
            <div>
              <textarea
                value={aboutInput}
                onChange={(e) => setAboutInput(e.target.value)}
                placeholder="Chia sẻ một chút về bản thân, sở thích thuật toán, hay công thức toán (LaTeX: $E = mc^2$)..."
                rows={4}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition font-mono"
              />
            </div>
            <div className="flex items-center justify-between">
              {saveSuccess ? (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {t('profile.save_success')}
                </span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Hỗ trợ công thức toán học KaTeX ($...$ và $$...$$).
                </span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer active:scale-[0.97]"
              >
                {saving ? t('profile.saving') : t('profile.save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {profile.about ? (
              <MathMarkdown content={profile.about} />
            ) : (
              <span className="italic text-slate-400">{t('profile.no_about')}</span>
            )}
          </div>
        )}
      </div>

      {/* Problem Rating Distribution Bar Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{t('profile.rating_distribution')}</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {t('profile.rating_distribution_total', { count: totalBracketSolved })}
          </span>
        </div>

        <div className="relative pt-2">
          <div
            className="pointer-events-none absolute inset-x-0 top-6 bottom-9 sm:bottom-7 flex flex-col justify-between"
            aria-hidden="true"
          >
            <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800/80" />
            <div className="border-t border-dashed border-slate-200/80 dark:border-slate-800/80" />
            <div className="border-t border-slate-200 dark:border-slate-700" />
          </div>

          <div className="relative grid grid-cols-8 gap-1.5 sm:gap-3 items-end">
            {bracketCounts.map(({ bracket, count, tier }) => {
              const heightPct =
                count > 0 ? Math.max(10, Math.round((count / maxBracketCount) * 100)) : 0;
              const dashIdx = bracket.indexOf('-');
              const rangeStart = dashIdx >= 0 ? bracket.slice(0, dashIdx) : bracket;
              const rangeEnd = dashIdx >= 0 ? bracket.slice(dashIdx + 1) : '';
              return (
                <div
                  key={bracket}
                  className="flex flex-col items-center min-w-0"
                  title={`${bracket}: ${count}`}
                >
                  <span
                    className={`text-[10px] sm:text-xs font-mono font-bold tabular-nums mb-1.5 ${
                      count > 0 ? tier.textClass : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {count}
                  </span>

                  <div className="w-full h-32 sm:h-40 flex items-end justify-center px-0.5 sm:px-2">
                    <div
                      className={`w-full max-w-[44px] rounded-t-md sm:rounded-t-lg transition-all duration-300 ${
                        count > 0
                          ? `${tier.barClass} shadow-xs`
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                      style={{
                        height: count > 0 ? `${heightPct}%` : '4px',
                      }}
                    />
                  </div>

                  <div className="mt-2 h-7 sm:h-5 flex flex-col sm:flex-row items-center justify-center text-center font-mono text-[9px] sm:text-[11px] leading-tight text-slate-600 dark:text-slate-400">
                    {rangeEnd ? (
                      <>
                        <span>{rangeStart}</span>
                        <span className="hidden sm:inline">-</span>
                        <span className="sm:hidden text-[8px] opacity-80">–{rangeEnd}</span>
                        <span className="hidden sm:inline">{rangeEnd}</span>
                      </>
                    ) : (
                      <span>{rangeStart}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {totalBracketSolved === 0 && (
          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500 italic text-center">
            {t('profile.rating_distribution_empty')}
          </p>
        )}
      </div>

      {/* Solved Problems Grid */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Code2 className="w-4 h-4 text-emerald-500" />
          {t('profile.solved_problems')}
        </h2>

        {solvedItems.length === 0 ? (
          <div className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
            {t('profile.no_solved')}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {solvedItems.map((item) => (
              <Link
                key={item.code}
                to={`/problem/${item.code}`}
                title={item.name || item.code}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20 transition"
              >
                <span>{item.code}</span>
                {typeof item.difficulty_rating === 'number' && (
                  <DifficultyRatingBadge rating={item.difficulty_rating} size="sm" />
                )}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Submissions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-rose-500" />
          {t('profile.recent_submissions')}
        </h2>

        {!profile.submissions || profile.submissions.length === 0 ? (
          <div className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
            {t('profile.no_submissions')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">{t('submissions.problem')}</th>
                  <th className="py-2.5 px-3">{t('submissions.language')}</th>
                  <th className="py-2.5 px-3">{t('submissions.verdict')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.score')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.time')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.memory')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.submitted_at')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {profile.submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                    <td className="py-2.5 px-3 text-slate-400">#{sub.id}</td>
                    <td className="py-2.5 px-3">
                      <Link to={`/problem/${sub.problem_code}`} className="font-semibold text-rose-600 dark:text-rose-400 hover:underline">
                        {sub.problem_code}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{sub.language}</td>
                    <td className="py-2.5 px-3">
                      <VerdictBadge verdict={sub.verdict} variant="compact" />
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-800 dark:text-slate-200">{sub.score}</td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">{sub.time_ms.toFixed(2)}s</td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">{sub.memory_kb} KB</td>
                    <td className="py-2.5 px-3 text-right text-slate-400 dark:text-slate-500">
                      {new Date(sub.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
