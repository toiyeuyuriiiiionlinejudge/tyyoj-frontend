/**
 * @file Public landing view presenting role-aware onboarding/resume shortcuts, global
 * announcements feed, featured problems, active contests, and live judge fleet status.
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle,
  Code2,
  Flame,
  Megaphone,
  Pin,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { BlogPostItem } from '../types/blog';
import { formatDate } from '../utils/format';

interface ProblemPreview {
  code: string;
  name: string;
  points: number;
  time_limit: number;
  difficulty_rating?: number;
  difficulty_tier?: string;
}

interface ContestPreview {
  key: string;
  name: string;
  start_time: string;
  end_time: string;
  is_rated?: boolean;
}

interface HealthPreview {
  status?: string;
  online_judges?: number;
}

/**
 * Bilingual home hub adapting cleanly for signed-in contestants and first-time guests.
 */
export const HomeView: React.FC = () => {
  const { user, token } = useAuth();
  const { t, lang } = useI18n();
  const [featured, setFeatured] = useState<ProblemPreview[]>([]);
  const [contests, setContests] = useState<ContestPreview[]>([]);
  const [announcements, setAnnouncements] = useState<BlogPostItem[]>([]);
  const [onlineJudges, setOnlineJudges] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    Promise.all([
      fetch(`/api/v2/problems?limit=4&lang=${lang}`, { headers }).then((r) => r.json()).catch(() => null),
      fetch(`/api/v2/contests?limit=3&lang=${lang}`, { headers }).then((r) => r.json()).catch(() => null),
      fetch(`/api/v2/blog?global_only=true&limit=3&lang=${lang}`, { headers }).then((r) => r.json()).catch(() => null),
      fetch('/api/v2/health').then((r) => r.json()).catch(() => null),
    ])
      .then(([pRes, cRes, bRes, hRes]) => {
        if (!active) return;
        if (Array.isArray(pRes?.data)) setFeatured(pRes.data.slice(0, 4));
        if (Array.isArray(cRes?.data)) setContests(cRes.data.slice(0, 3));
        if (Array.isArray(bRes?.data)) setAnnouncements(bRes.data.slice(0, 3));
        const h = hRes as HealthPreview | null;
        if (typeof h?.online_judges === 'number') {
          setOnlineJudges(h.online_judges);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [lang, token]);

  return (
    <div className="space-y-10 py-6">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-slate-100 via-white to-slate-50 dark:from-slate-800/40 dark:via-slate-900/60 dark:to-slate-950 p-6 sm:p-12 shadow-sm">
        <div className="max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-600 dark:text-rose-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Toi Yêu Yuri Online Judge (TYYOJ)</span>
            </div>
            {onlineJudges !== null && (
              <Link
                to="/status"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>
                  {onlineJudges} {t('home.judges_online_label')}
                </span>
              </Link>
            )}
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            {t('home.hero_title')}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('home.hero_sub')}
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/problems"
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-600/25 hover:bg-rose-500 transition active:scale-[0.97]"
            >
              <span>{t('home.explore_problems')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/contests"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 shadow-sm transition active:scale-[0.97]"
            >
              <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <span>{t('home.view_contests')}</span>
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t('nav.about')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Role-aware Strip: Personalized Quick-Resume for Signed-in Users vs 3-Step Onboarding for Guests */}
      {user ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('home.resume_title')} — <span className="text-rose-600 dark:text-rose-400">{user.username}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.resume_subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/problems"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3.5 py-2 text-xs font-semibold transition active:scale-[0.97]"
            >
              <Code2 className="w-3.5 h-3.5" />
              {t('home.resume_problems')}
            </Link>
            <Link
              to="/liveide"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition active:scale-[0.97]"
            >
              <Terminal className="w-3.5 h-3.5 text-rose-500" />
              {t('home.resume_liveide')}
            </Link>
            <Link
              to="/contests"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition active:scale-[0.97]"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              {t('home.resume_contests')}
            </Link>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t('home.welcome_title')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.welcome_subtitle')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/problem/aplusb"
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-2 hover:border-rose-500/40 transition shadow-sm"
            >
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">{t('home.step1_title')}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.step1_desc')}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 pt-1">
                {t('home.step1_cta')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
            <Link
              to="/liveide"
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-2 hover:border-rose-500/40 transition shadow-sm"
            >
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">{t('home.step2_title')}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.step2_desc')}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 pt-1">
                {t('home.step2_cta')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
            <Link
              to="/contests"
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-2 hover:border-rose-500/40 transition shadow-sm"
            >
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">{t('home.step3_title')}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.step3_desc')}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 pt-1">
                {t('home.step3_cta')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>
        </section>
      )}

      {/* Global Announcements & News Feed */}
      {announcements.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-rose-500" />
                {t('home.announcements_title')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.announcements_sub')}</p>
            </div>
            <Link to="/blog" className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium">
              {t('home.announcements_all')} &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {announcements.map((post) => {
              const snippet = (post.summary || post.content || '').replace(/[#*_`>$]/g, '').trim();
              return (
                <article
                  key={post.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 shadow-sm hover:border-rose-500/40 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {post.is_sticky && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-medium">
                          <Pin className="w-3 h-3" />
                          {t('blog.sticky_badge')}
                        </span>
                      )}
                      {post.organization && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-medium">
                          {post.organization.name}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                      <Link to={`/blog/${post.slug}`} className="hover:text-rose-600 dark:hover:text-rose-400 transition">
                        {post.title}
                      </Link>
                    </h3>
                    {snippet && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                        {snippet}
                      </p>
                    )}
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 truncate">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {formatDate(post.publish_after || post.created_at)}
                    </span>
                    <Link
                      to={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400 hover:underline shrink-0"
                    >
                      {t('home.read_more')}
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Featured Problems & Active Contests */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-rose-500" />
              {t('home.recent_problems')}
            </h3>
            <Link to="/problems" className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium">
              {t('home.explore_problems')} &rarr;
            </Link>
          </div>
          <div className="space-y-2.5">
            {loading ? (
              [0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 animate-pulse"
                />
              ))
            ) : featured.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 text-xs text-slate-500 dark:text-slate-400 text-center">
                {t('problems.empty')}
              </div>
            ) : (
              featured.map((p) => (
                <Link
                  key={p.code}
                  to={`/problem/${p.code}`}
                  className="block p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-rose-500/40 transition shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-slate-200 text-sm truncate">{p.name}</h4>
                      <span className="font-mono text-xs text-slate-500">{p.code}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {typeof p.difficulty_rating === 'number' && (
                        <DifficultyRatingBadge rating={p.difficulty_rating} size="sm" />
                      )}
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        {p.points} pts
                      </span>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              {t('home.active_contests')}
            </h3>
            <Link to="/contests" className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium">
              {t('home.view_contests')} &rarr;
            </Link>
          </div>
          <div className="space-y-2.5">
            {loading ? (
              [0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 animate-pulse"
                />
              ))
            ) : contests.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 text-xs text-slate-500 dark:text-slate-400 text-center">
                {t('home.no_contests')}
              </div>
            ) : (
              contests.map((c) => (
                <Link
                  key={c.key}
                  to={`/contest/${c.key}`}
                  className="block p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-amber-500/40 transition shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-slate-200 text-sm truncate">{c.name}</h4>
                      <span className="font-mono text-xs text-slate-500">{c.key}</span>
                    </div>
                    <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                      {new Date(c.start_time).toLocaleDateString()}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Bilingual Core Platform Capabilities */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 space-y-2.5 shadow-sm">
          <div className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <CheckCircle className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('home.fast_judge_title')}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.fast_judge_desc')}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 space-y-2.5 shadow-sm">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Activity className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('home.realtime_title')}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.realtime_desc')}</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 space-y-2.5 shadow-sm">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('home.latex_title')}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.latex_desc')}</p>
        </div>
      </section>
    </div>
  );
};
