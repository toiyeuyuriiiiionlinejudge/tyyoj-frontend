/**
 * @file Public Scenic Twilight Glass user profile page displaying KPI metrics, badges,
 * editable Markdown bio, 52-week pure SVG activity heatmap, rating distribution chart, and submissions.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  Calendar,
  Check,
  AlertCircle,
  Edit3,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Flame,
  Globe,
  Settings,
  Swords,
  Trophy,
  Mail,
  FolderOpen,
} from 'lucide-react';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { formatCompactScore, formatDate } from '../utils/format';
import type { ProfileCheckinStats, ProfilePvpStats } from '../utils/pvp';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import {
  DIFFICULTY_BRACKET_ORDER,
  DifficultyRatingBadge,
  getAccountRatingStyle,
  getBracketForRating,
  getBracketRatingMeta,
} from '../components/DifficultyRatingBadge';
import { SubmissionHashBadge } from '../components/SubmissionHashBadge';
import { getSubmissionPath } from '../utils/submissionUrl';
import { MathMarkdown } from '../components/MathMarkdown';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';

interface RecentSubmission {
  id: number;
  public_id?: string;
  short_id?: string;
  problem_code: string;
  problem_title: string;
  verdict: string;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  score: number;
  time_ms: number;
  memory_kb: number;
  language: string;
  created_at: string;
}

interface SolvedProblemItem {
  code: string;
  name?: string;
  difficulty_rating?: number | null;
  difficulty_tier?: string;
}

interface UserProfileData {
  id: number;
  username: string;
  first_name?: string;
  last_name?: string;
  display_name_override?: string | null;
  school?: string;
  website_url?: string;
  timezone?: string;
  is_verified?: boolean;
  verified_at?: string | null;
  verified_method?: string;
  smtp_verification_status?: string;
  display_rank: string;
  display_badge?: string | null;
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
  pvp_stats?: ProfilePvpStats;
  checkin_stats?: ProfileCheckinStats;
}

function normalizeSolvedProblem(item: string | SolvedProblemItem): SolvedProblemItem {
  return typeof item === 'string' ? { code: item } : item;
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const ProfileView: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const { user: currentUser, token, refreshUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aboutInput, setAboutInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const isSelf = Boolean(
    currentUser && username && currentUser.username.toLowerCase() === username.toLowerCase(),
  );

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
          setError(err instanceof Error ? err.message : t('profile.not_found'));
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
      // ignore transient error
    } finally {
      setSaving(false);
    }
  };

  // Pure offline SVG 52-week heatmap computed from profile.submissions timestamps
  const heatmapData = useMemo(() => {
    const counts = new Map<string, number>();
    const subs = profile?.submissions ?? [];
    for (const s of subs) {
      const dt = new Date(s.created_at);
      if (!Number.isNaN(dt.getTime())) {
        const key = toDayKey(dt);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }

    const weeks: Array<Array<{ key: string; count: number }>> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totalDays = 52 * 7;
    const start = new Date(today);
    start.setDate(start.getDate() - (totalDays - 1));

    for (let w = 0; w < 52; w++) {
      const col: Array<{ key: string; count: number }> = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const k = toDayKey(cur);
        col.push({ key: k, count: counts.get(k) || 0 });
      }
      weeks.push(col);
    }

    return { weeks, totalRecent: subs.length };
  }, [profile?.submissions]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pink-500" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="rounded-3xl tyyoj-glass p-8 space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-rose-500/12 text-pink-600 dark:text-pink-400">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="font-display-section text-slate-900 dark:text-white">
            {t('profile.not_found')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('profile.not_found_desc')}</p>
          <div className="pt-2">
            <Link to="/rankings" className="tyyoj-btn-primary">
              {t('nav.rankings')}
            </Link>
          </div>
        </div>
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
  const ratingStyle = getAccountRatingStyle(profile.rating);

  return (
    <div className="space-y-6 py-4 sm:py-6 max-w-5xl mx-auto">
      {/* Scenic Twilight Glass Profile Hero Card */}
      <div className="rounded-3xl tyyoj-glass p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar username={profile.username} avatarUrl={profile.avatar_url} size="xl" rounded="xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display-page text-slate-900 dark:text-white truncate">
                  {profile.display_name_override || profile.username}
                </h1>
                <VerifiedBadge isVerified={Boolean(profile.is_verified)} size="md" />
                {profile.display_name_override && (
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    @{profile.username}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 font-mono">
                  {profile.display_rank}
                </span>
                {profile.display_badge && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                    {profile.display_badge}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 mt-2">
                <span className="inline-flex items-center gap-1 tabular-nums-meta">
                  <Calendar className="w-3.5 h-3.5" />
                  {t('profile.joined')}: {formatDate(profile.date_joined, profile.timezone || currentUser?.timezone)}
                </span>
                {profile.school && (
                  <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium">
                    <Building2 className="w-3.5 h-3.5 text-pink-500" />
                    {profile.school}
                  </span>
                )}
                {profile.website_url && (profile.website_url.startsWith('https://') || profile.website_url.startsWith('http://')) && (
                  <a
                    href={profile.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-pink-600 dark:text-pink-400 hover:underline font-medium"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[200px]">{profile.website_url}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {profile.timezone && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {profile.timezone}
                  </span>
                )}
                {profile.organizations && profile.organizations.length > 0 && (
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    &bull; {profile.organizations.map((o) => o.name).join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isSelf && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link to="/media" className="tyyoj-btn-secondary text-xs">
                <FolderOpen className="w-3.5 h-3.5 text-sky-500" />
                <span>{t('nav.media_vault')}</span>
              </Link>
              <Link to="/settings" className="tyyoj-btn-secondary text-xs">
                <Settings className="w-3.5 h-3.5 text-pink-500" />
                <span>{t('nav.settings')}</span>
              </Link>
            </div>
          )}
        </div>

        {/* Own-profile Verification & Email Placeholder Notice */}
        {isSelf && (
          <div className="p-3.5 rounded-2xl tyyoj-glass-subtle flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Mail className="w-4 h-4 text-sky-500 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-slate-900 dark:text-white mr-2">
                  {profile.is_verified ? t('verified.status_verified') : t('smtp_dev.card_title')}
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {profile.is_verified ? t('verified.unlock_desc') : t('smtp_dev.card_desc')}
                </span>
              </div>
            </div>
            {!profile.is_verified && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                {t('smtp_dev.badge')}
              </span>
            )}
          </div>
        )}

        {/* 4 Glass Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-2">
          <div className={`p-4 rounded-2xl tyyoj-glass-subtle border-t-2 ${ratingStyle.cardBorderClass}`}>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className={`w-3.5 h-3.5 ${ratingStyle.iconClass}`} />
              {t('profile.rating')}
            </div>
            <div
              title={t(ratingStyle.i18nKey)}
              className={`text-2xl font-black font-mono tabular-nums-meta ${
                ratingStyle.isUnrated
                  ? 'text-slate-500 dark:text-zinc-400'
                  : ratingStyle.textClass
              }`}
            >
              {ratingStyle.rating}
            </div>
          </div>

          <div className="p-4 rounded-2xl tyyoj-glass-subtle border-t-2 border-t-pink-400">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-pink-500" />
              {t('profile.points')}
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums-meta">
              {profile.points.toFixed(1)}
            </div>
          </div>

          <div className="p-4 rounded-2xl tyyoj-glass-subtle border-t-2 border-t-purple-400">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-purple-500" />
              {t('profile.perf_points')}
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums-meta">
              {(profile.performance_points || profile.points).toFixed(1)}
            </div>
          </div>

          <div className="p-4 rounded-2xl tyyoj-glass-subtle border-t-2 border-t-emerald-400">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              {t('profile.solved_count')}
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums-meta">
              {profile.problem_count || (profile.solved_problems ? profile.solved_problems.length : 0)}
            </div>
          </div>
        </div>
      </div>

      {/* PvP Arena & Daily Check-In Summary Card */}
      <div
        data-testid="profile-pvp-checkin-card"
        className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-slate-900 dark:text-white flex items-center gap-2">
            <Swords className="w-4 h-4 text-pink-500 shrink-0" />
            <span>{t('profile.pvp_checkin_title')}</span>
          </h2>
          <div className="flex items-center gap-2">
            <Link to="/rankings?tab=pvp" className="tyyoj-btn-secondary px-3 py-1.5 text-xs">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('users.tab_pvp')}</span>
            </Link>
            <Link to="/rankings?tab=streak" className="tyyoj-btn-secondary px-3 py-1.5 text-xs">
              <Flame className="w-3.5 h-3.5 text-rose-500" />
              <span>{t('users.tab_streak')}</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('pvp.stat_points')}
            </div>
            <div className="text-xl font-black font-mono tabular-nums-meta text-pink-600 dark:text-pink-300 mt-0.5">
              {profile.pvp_stats?.pvp_points ?? 0}
            </div>
          </div>
          <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('pvp.stat_record')} ({profile.pvp_stats?.win_rate ?? 0}%)
            </div>
            <div className="text-xl font-black font-mono tabular-nums-meta text-slate-900 dark:text-white mt-0.5">
              {profile.pvp_stats?.pvp_wins ?? 0}/{profile.pvp_stats?.pvp_losses ?? 0}/
              {profile.pvp_stats?.pvp_draws ?? 0}
            </div>
          </div>
          <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('checkin.streak_label')}
            </div>
            <div className="text-xl font-black font-mono tabular-nums-meta text-rose-600 dark:text-rose-300 mt-0.5 flex items-center gap-1.5">
              <Flame className="w-4 h-4 shrink-0" />
              <span>
                {profile.checkin_stats?.current_streak ?? 0} {t('checkin.days_unit')}
              </span>
              {profile.checkin_stats?.checked_in_today && (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
            </div>
          </div>
          <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('checkin.best_streak_label')}
            </div>
            <div className="text-xl font-black font-mono tabular-nums-meta text-amber-600 dark:text-amber-300 mt-0.5">
              {profile.checkin_stats?.best_streak ?? 0} {t('checkin.days_unit')}
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 ml-1.5">
                ({profile.checkin_stats?.total_checkins ?? 0})
              </span>
            </div>
          </div>
        </div>

        {(profile.pvp_stats?.recent_matches?.length ?? 0) > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {t('profile.pvp_recent_matches')}
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                  {profile.pvp_stats?.recent_matches.map((m) => (
                    <tr key={m.match_id}>
                      <td className="py-2 pr-3 font-semibold">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            m.outcome === 'win'
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : m.outcome === 'loss'
                                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                : 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/30'
                          }`}
                        >
                          {m.outcome === 'win'
                            ? t('pvp.outcome_win_short')
                            : m.outcome === 'loss'
                              ? t('pvp.outcome_loss_short')
                              : m.outcome === 'cancelled'
                                ? t('pvp.outcome_cancelled')
                                : t('pvp.outcome_draw_short')}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <Link
                          to={`/problem/${encodeURIComponent(m.problem_code)}`}
                          className="font-mono font-bold text-pink-600 dark:text-pink-300 hover:underline"
                        >
                          {m.problem_code}
                        </Link>
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                        {t('pvp.vs_opponent')}{' '}
                        <Link
                          to={`/user/${encodeURIComponent(m.opponent_username)}`}
                          className="font-semibold text-slate-900 dark:text-white hover:text-pink-500"
                        >
                          {m.opponent_username}
                        </Link>
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums-meta">
                        {formatCompactScore(m.my_score)} – {formatCompactScore(m.opponent_score)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono font-bold tabular-nums-meta">
                        <span
                          className={
                            m.points_delta > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : m.points_delta < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500'
                          }
                        >
                          {m.points_delta > 0 ? `+${m.points_delta}` : m.points_delta}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* About / Bio Section */}
      <div className="rounded-2xl tyyoj-glass p-6">
        <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-pink-500" />
          <span>{t('profile.about')}</span>
        </h2>

        {isSelf ? (
          <form onSubmit={handleSaveAbout} className="space-y-4">
            <div>
              <textarea
                value={aboutInput}
                onChange={(e) => setAboutInput(e.target.value)}
                placeholder={t('profile.bio_placeholder')}
                rows={4}
                className="w-full tyyoj-textarea font-mono text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {saveSuccess ? (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {t('profile.save_success')}
                </span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t('profile.bio_hint')}
                </span>
              )}
              <button type="submit" disabled={saving} className="tyyoj-btn-primary text-xs">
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

      {/* 52-Week Pure SVG Activity Heatmap */}
      <div className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t('profile.heatmap_title')}</span>
          </h2>
          <span className="font-mono text-xs tabular-nums-meta text-slate-500 dark:text-slate-400">
            {heatmapData.totalRecent} {t('profile.heatmap_total')}
          </span>
        </div>

        <div className="w-full overflow-x-auto pb-1">
          <svg
            viewBox={`0 0 ${52 * 14 + 4} ${7 * 14 + 4}`}
            className="w-full min-w-[540px] h-auto max-h-36 block"
            role="img"
            aria-label={t('profile.heatmap_title')}
          >
            {heatmapData.weeks.map((week, wIdx) =>
              week.map((day, dIdx) => {
                const c = day.count;
                const fillClass =
                  c === 0
                    ? 'fill-slate-200/80 dark:fill-white/8'
                    : c === 1
                      ? 'fill-emerald-300 dark:fill-emerald-700/75'
                      : c <= 3
                        ? 'fill-emerald-500 dark:fill-emerald-500/85'
                        : 'fill-pink-500 dark:fill-[#f472b6]';
                return (
                  <rect
                    key={day.key}
                    x={wIdx * 14 + 2}
                    y={dIdx * 14 + 2}
                    width="10"
                    height="10"
                    rx="2.5"
                    className={fillClass}
                  >
                    <title>{`${day.key}: ${c}`}</title>
                  </rect>
                );
              }),
            )}
          </svg>
        </div>

        <div className="flex items-center justify-end gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span>{t('profile.heatmap_less')}</span>
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 dark:bg-white/10" />
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-300 dark:bg-emerald-700/75" />
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
          <span className="w-2.5 h-2.5 rounded-xs bg-pink-500 dark:bg-[#f472b6]" />
          <span>{t('profile.heatmap_more')}</span>
        </div>
      </div>

      {/* Problem Rating Distribution Bar Chart */}
      <div className="rounded-2xl tyyoj-glass p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-pink-500 shrink-0" />
            <span>{t('profile.rating_distribution')}</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold tyyoj-glass-subtle text-slate-600 dark:text-slate-300 tabular-nums-meta">
            {t('profile.rating_distribution_total', { count: totalBracketSolved })}
          </span>
        </div>

        <div className="relative pt-2">
          <div
            className="pointer-events-none absolute inset-x-0 top-6 bottom-9 sm:bottom-7 flex flex-col justify-between"
            aria-hidden="true"
          >
            <div className="border-t border-dashed border-slate-300/70 dark:border-white/10" />
            <div className="border-t border-dashed border-slate-300/70 dark:border-white/10" />
            <div className="border-t border-slate-300 dark:border-white/15" />
          </div>

          <div className="relative grid grid-cols-8 gap-1.5 sm:gap-3 items-end">
            {bracketCounts.map(({ bracket, count, tier }) => {
              const heightPct =
                count > 0 ? Math.max(10, Math.round((count / maxBracketCount) * 100)) : 0;
              const dashIdx = bracket.indexOf('-');
              const rangeStart = dashIdx >= 0 ? bracket.slice(0, dashIdx) : bracket;
              const rangeEnd = dashIdx >= 0 ? bracket.slice(dashIdx + 1) : '';
              return (
                <div key={bracket} className="flex flex-col items-center min-w-0" title={`${bracket}: ${count}`}>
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
                        count > 0 ? `${tier.barClass} shadow-xs` : 'bg-slate-200/80 dark:bg-white/10'
                      }`}
                      style={{ height: count > 0 ? `${heightPct}%` : '4px' }}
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
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 italic text-center">
            {t('profile.rating_distribution_empty')}
          </p>
        )}
      </div>

      {/* Solved Problems Grid */}
      <div className="rounded-2xl tyyoj-glass p-6">
        <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Code2 className="w-4 h-4 text-emerald-500" />
          <span>{t('profile.solved_problems')}</span>
        </h2>

        {solvedItems.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
            {t('profile.no_solved')}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {solvedItems.map((item) => (
              <Link
                key={item.code}
                to={`/problem/${item.code}`}
                title={item.name || item.code}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 transition"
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
      <div className="rounded-2xl tyyoj-glass p-6">
        <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-pink-500" />
          <span>{t('profile.recent_submissions')}</span>
        </h2>

        {!profile.submissions || profile.submissions.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
            {t('profile.no_submissions')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums-meta">
              <thead className="border-b border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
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
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {profile.submissions.map((sub) => (
                  <tr
                    key={sub.id}
                    data-submission-row-id={sub.public_id || sub.id}
                    onClick={() => navigate(getSubmissionPath(sub, sub.problem_code))}
                    className="hover:bg-white/50 dark:hover:bg-white/5 cursor-pointer transition"
                  >
                    <td
                      className="py-2.5 px-3 text-slate-500 dark:text-slate-400"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <SubmissionHashBadge submission={sub} problemCode={sub.problem_code} showCopy />
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        to={`/problem/${sub.problem_code}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-semibold text-pink-600 dark:text-pink-300 hover:underline"
                      >
                        {sub.problem_code}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{sub.language}</td>
                    <td className="py-2.5 px-3">
                      <VerdictBadge
                        verdict={sub.verdict}
                        gradingPhase={sub.grading_phase}
                        pretestPassed={sub.pretest_passed}
                        includePretestPoints={sub.include_pretest_points}
                        variant="compact"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-slate-100">
                      {sub.score}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                      {sub.time_ms.toFixed(2)}s
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
                      {sub.memory_kb} KB
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">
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
