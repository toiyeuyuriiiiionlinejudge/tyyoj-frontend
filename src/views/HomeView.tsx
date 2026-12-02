/**
 * @file Public landing view presenting Scenic Twilight Glass onboarding/resume shortcuts,
 * global announcements feed, featured problems, active contests, and live judge fleet status.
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
 * Bilingual Scenic Twilight Glass home hub adapting cleanly for signed-in users and guests.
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
    <div className="space-y-8 py-4 sm:py-6">
      {/* Scenic Twilight Glass Hero */}
      <section className="relative overflow-hidden rounded-3xl tyyoj-glass p-6 sm:p-11">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-pink-500/12 dark:bg-pink-400/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-amber-400/10 dark:bg-amber-400/10 blur-3xl"
        />

        <div className="relative max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/10 px-3 py-1 text-xs font-medium text-pink-700 dark:text-pink-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Toi Yêu Yuri Online Judge (TYYOJ)</span>
            </div>
            {onlineJudges !== null && (
              <Link
                to="/status"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                <Activity className="w-3.5 h-3.5" />
                <span className="tabular-nums-meta">
                  {onlineJudges} {t('home.judges_online_label')}
                </span>
              </Link>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.14]">
            {t('home.hero_title')}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            {t('home.hero_sub')}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to="/problems" className="tyyoj-btn-primary px-5 py-2.5 rounded-xl">
              <span>{t('home.explore_problems')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/contests" className="tyyoj-btn-secondary px-5 py-2.5 rounded-xl">
              <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <span>{t('home.view_contests')}</span>
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 transition"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t('nav.about')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Role-aware Quick Resume or 3-Step Guest Guide */}
      {user ? (
        <section className="rounded-2xl tyyoj-glass p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('home.resume_title')} —{' '}
              <span className="text-pink-600 dark:text-pink-300">{user.username}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.resume_subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/problems" className="tyyoj-btn-primary px-3.5 py-2 text-xs min-h-[36px]">
              <Code2 className="w-3.5 h-3.5" />
              {t('home.resume_problems')}
            </Link>
            <Link to="/liveide" className="tyyoj-btn-secondary px-3.5 py-2 text-xs min-h-[36px]">
              <Terminal className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
              {t('home.resume_liveide')}
            </Link>
            <Link to="/contests" className="tyyoj-btn-secondary px-3.5 py-2 text-xs min-h-[36px]">
              <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              {t('home.resume_contests')}
            </Link>
          </div>
        </section>
      ) : (
        <section className="space-y-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
              {t('home.welcome_title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.welcome_subtitle')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/problem/aplusb"
              className="rounded-2xl tyyoj-glass p-5 space-y-2 border-t-2 border-t-pink-400/70 hover:border-pink-400/60 transition group"
            >
              <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-pink-600 dark:group-hover:text-pink-300 transition">
                {t('home.step1_title')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.step1_desc')}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 dark:text-pink-300 pt-1">
                {t('home.step1_cta')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
            <Link
              to="/liveide"
              className="rounded-2xl tyyoj-glass p-5 space-y-2 border-t-2 border-t-sky-400/70 hover:border-sky-400/60 transition group"
            >
              <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-300 transition">
                {t('home.step2_title')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.step2_desc')}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 dark:text-pink-300 pt-1">
                {t('home.step2_cta')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
            <Link
              to="/contests"
              className="rounded-2xl tyyoj-glass p-5 space-y-2 border-t-2 border-t-amber-400/70 hover:border-amber-400/60 transition group"
            >
              <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-300 transition">
                {t('home.step3_title')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.step3_desc')}</p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 dark:text-pink-300 pt-1">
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
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-pink-500 dark:text-pink-400" />
                {t('home.announcements_title')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.announcements_sub')}</p>
            </div>
            <Link
              to="/blog"
              className="text-xs text-pink-600 dark:text-pink-300 hover:underline font-semibold"
            >
              {t('home.announcements_all')} &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {announcements.map((post) => {
              const snippet = (post.summary || post.content || '').replace(/[#*_`>$]/g, '').trim();
              return (
                <article
                  key={post.id}
                  className="flex flex-col justify-between rounded-2xl tyyoj-glass p-5 hover:border-pink-400/40 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {post.is_sticky && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 font-medium">
                          <Pin className="w-3 h-3" />
                          {t('blog.sticky_badge')}
                        </span>
                      )}
                      {post.organization && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 font-medium">
                          {post.organization.name}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
                      <Link
                        to={`/blog/${post.slug}`}
                        className="hover:text-pink-600 dark:hover:text-pink-300 transition"
                      >
                        {post.title}
                      </Link>
                    </h3>
                    {snippet && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                        {snippet}
                      </p>
                    )}
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-900/8 dark:border-white/8 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 truncate tabular-nums-meta">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {formatDate(post.publish_after || post.created_at)}
                    </span>
                    <Link
                      to={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-pink-600 dark:text-pink-300 hover:underline shrink-0"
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
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-pink-500 dark:text-pink-400" />
              {t('home.recent_problems')}
            </h3>
            <Link to="/problems" className="text-xs text-pink-600 dark:text-pink-300 hover:underline font-semibold">
              {t('home.explore_problems')} &rarr;
            </Link>
          </div>
          <div className="space-y-2.5">
            {loading ? (
              [0, 1, 2].map((i) => <div key={i} className="h-16 rounded-2xl tyyoj-glass animate-pulse" />)
            ) : featured.length === 0 ? (
              <div className="p-5 rounded-2xl tyyoj-glass text-xs text-slate-500 dark:text-slate-400 text-center">
                {t('problems.empty')}
              </div>
            ) : (
              featured.map((p) => (
                <Link
                  key={p.code}
                  to={`/problem/${p.code}`}
                  className="block p-4 rounded-2xl tyyoj-glass hover:border-pink-400/45 transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">{p.name}</h4>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{p.code}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums-meta">
                      {typeof p.difficulty_rating === 'number' && (
                        <DifficultyRatingBadge rating={p.difficulty_rating} size="sm" />
                      )}
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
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
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              {t('home.active_contests')}
            </h3>
            <Link to="/contests" className="text-xs text-pink-600 dark:text-pink-300 hover:underline font-semibold">
              {t('home.view_contests')} &rarr;
            </Link>
          </div>
          <div className="space-y-2.5">
            {loading ? (
              [0, 1, 2].map((i) => <div key={i} className="h-16 rounded-2xl tyyoj-glass animate-pulse" />)
            ) : contests.length === 0 ? (
              <div className="p-5 rounded-2xl tyyoj-glass text-xs text-slate-500 dark:text-slate-400 text-center">
                {t('home.no_contests')}
              </div>
            ) : (
              contests.map((c) => (
                <Link
                  key={c.key}
                  to={`/contest/${c.key}`}
                  className="block p-4 rounded-2xl tyyoj-glass hover:border-amber-400/45 transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">{c.name}</h4>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{c.key}</span>
                    </div>
                    <span className="text-xs font-mono tabular-nums-meta text-emerald-600 dark:text-emerald-400 shrink-0">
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
        <div className="rounded-2xl tyyoj-glass p-5 space-y-2.5">
          <div className="w-9 h-9 rounded-xl bg-pink-500/12 border border-pink-500/25 flex items-center justify-center text-pink-600 dark:text-pink-300">
            <CheckCircle className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('home.fast_judge_title')}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.fast_judge_desc')}</p>
        </div>

        <div className="rounded-2xl tyyoj-glass p-5 space-y-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-300">
            <Activity className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('home.realtime_title')}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.realtime_desc')}</p>
        </div>

        <div className="rounded-2xl tyyoj-glass p-5 space-y-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-300">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('home.latex_title')}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{t('home.latex_desc')}</p>
        </div>
      </section>
    </div>
  );
};
