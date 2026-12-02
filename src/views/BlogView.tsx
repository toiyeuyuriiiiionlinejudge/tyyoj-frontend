/**
 * @file Bilingual Scenic Twilight Glass Blog & Editorial Hub view.
 */

import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Calendar,
  Globe,
  Lock,
  Megaphone,
  MessageSquare,
  PenSquare,
  Pin,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { BlogMetaCapabilities, BlogPaginationMeta, BlogPostItem } from '../types/blog';
import { MathMarkdown } from '../components/MathMarkdown';
import { UserAvatar } from '../components/UserAvatar';
import { PaginationBar } from '../components/PaginationBar';
import { formatDateTime } from '../utils/format';

const CATEGORY_CARDS = [
  {
    slug: 'problem-editorials',
    titleKey: 'blog.cat_editorials',
    descKey: 'blog.cat_editorials_desc',
    icon: BookOpen,
    accentTop: 'border-t-2 border-t-pink-400',
    accent: 'text-pink-700 dark:text-pink-300 bg-pink-500/12 border-pink-500/25',
    activeBorder: 'ring-2 ring-pink-400/50 border-pink-400/60',
  },
  {
    slug: 'contest-recaps',
    titleKey: 'blog.cat_recaps',
    descKey: 'blog.cat_recaps_desc',
    icon: Award,
    accentTop: 'border-t-2 border-t-amber-400',
    accent: 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/25',
    activeBorder: 'ring-2 ring-amber-400/50 border-amber-400/60',
  },
  {
    slug: 'olympiad-announcements',
    titleKey: 'blog.cat_announcements',
    descKey: 'blog.cat_announcements_desc',
    icon: Megaphone,
    accentTop: 'border-t-2 border-t-emerald-400',
    accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/25',
    activeBorder: 'ring-2 ring-emerald-400/50 border-emerald-400/60',
  },
] as const;

export const BlogView: React.FC = () => {
  const { token } = useAuth();
  const { t, lang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const [meta, setMeta] = useState<BlogMetaCapabilities | null>(null);
  const [selectedTag, setSelectedTag] = useState<string>(() => searchParams.get('tag') || '');
  const [selectedOrg, setSelectedOrg] = useState<string>(() => searchParams.get('org') || '');
  const [searchInput, setSearchInput] = useState<string>(() => searchParams.get('q') || '');
  const [appliedQuery, setAppliedQuery] = useState<string>(() => searchParams.get('q') || '');
  const [page, setPage] = useState(1);

  const [blogs, setBlogs] = useState<BlogPostItem[]>([]);
  const [pagination, setPagination] = useState<BlogPaginationMeta>({
    page: 1,
    per_page: 10,
    total: 0,
    total_pages: 1,
    has_next: false,
  });
  const [loading, setLoading] = useState(true);

  const updateFilters = (nextTag: string, nextOrg: string, nextQ: string) => {
    setSelectedTag(nextTag);
    setSelectedOrg(nextOrg);
    setAppliedQuery(nextQ);
    setPage(1);
    const nextParams = new URLSearchParams();
    if (nextTag) nextParams.set('tag', nextTag);
    if (nextOrg) nextParams.set('org', nextOrg);
    if (nextQ) nextParams.set('q', nextQ);
    setSearchParams(nextParams, { replace: true });
  };

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch(`/api/v2/blog/meta?lang=${lang}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.data) setMeta(d.data as BlogMetaCapabilities);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [lang, token]);

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const params = new URLSearchParams({
      page: String(page),
      per_page: '10',
      lang,
    });
    if (selectedTag) params.set('tag', selectedTag);
    if (selectedOrg) params.set('org', selectedOrg);
    if (appliedQuery) params.set('q', appliedQuery);

    fetch(`/api/v2/blog?${params.toString()}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setBlogs(Array.isArray(d?.data) ? d.data : []);
        if (d?.pagination) {
          setPagination(d.pagination as BlogPaginationMeta);
        } else {
          setPagination((prev) => ({ ...prev, page, has_next: false }));
        }
      })
      .catch(() => {
        if (active) setBlogs([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, selectedTag, selectedOrg, appliedQuery, lang, token]);

  const tags = meta?.tags || [];
  const hasFilters = Boolean(selectedTag || selectedOrg || appliedQuery);

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-6 space-y-6 overflow-x-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('blog.title')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('blog.subtitle')}</p>
        </div>
        {meta?.can_create && (
          <Link to="/posts/new" className="tyyoj-btn-primary shrink-0">
            <PenSquare className="w-4 h-4" />
            <span>{t('blog.write_post')}</span>
          </Link>
        )}
      </div>

      {/* Category Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CATEGORY_CARDS.map((cat) => {
          const Icon = cat.icon;
          const isActive = selectedTag === cat.slug;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => updateFilters(isActive ? '' : cat.slug, selectedOrg, appliedQuery)}
              aria-pressed={isActive}
              className={`text-left rounded-2xl tyyoj-glass p-4 transition cursor-pointer ${cat.accentTop} ${
                isActive ? cat.activeBorder : 'hover:border-pink-400/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${cat.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t(cat.titleKey)}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{t(cat.descKey)}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Search Bar & Filters */}
      <div className="rounded-2xl tyyoj-glass p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateFilters(selectedTag, selectedOrg, searchInput.trim());
            }}
            className="flex-1 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('blog.search_placeholder')}
                className="w-full tyyoj-input pl-9 pr-3"
              />
            </div>
            <button type="submit" className="tyyoj-btn-primary text-xs shrink-0">
              {t('common.search')}
            </button>
          </form>

          {meta && meta.admin_organizations.length > 0 && (
            <select
              value={selectedOrg}
              onChange={(e) => updateFilters(selectedTag, e.target.value, appliedQuery)}
              className="tyyoj-select"
            >
              <option value="">{t('blog.all_orgs')}</option>
              {meta.admin_organizations.map((org) => (
                <option key={org.slug} value={org.slug}>
                  {org.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {(tags.length > 0 || hasFilters) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateFilters('', selectedOrg, appliedQuery)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                !selectedTag
                  ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14] border-pink-600 dark:border-[#f472b6]'
                  : 'tyyoj-glass-subtle text-slate-700 dark:text-slate-300 hover:border-pink-400/50'
              }`}
            >
              {t('blog.all_posts')}
            </button>
            {tags.map((tg) => {
              const activeTag = selectedTag === tg.slug;
              const label = lang === 'vi' && tg.name_vi ? tg.name_vi : tg.name;
              return (
                <button
                  key={tg.slug}
                  type="button"
                  onClick={() => updateFilters(activeTag ? '' : tg.slug, selectedOrg, appliedQuery)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    activeTag
                      ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14] border-pink-600 dark:border-[#f472b6]'
                      : 'tyyoj-glass-subtle text-slate-700 dark:text-slate-300 hover:border-pink-400/50'
                  }`}
                >
                  <Tag className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateFilters('', '', '');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-pink-600 dark:text-pink-300 hover:bg-pink-500/10 transition cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>{t('blog.clear_filters')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Article Feed */}
      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl tyyoj-glass animate-pulse" />
          ))}
        </div>
      ) : blogs.length === 0 ? (
        <div className="rounded-2xl tyyoj-glass p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('blog.no_posts')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {blogs.map((post) => {
            const isScheduled = Boolean(post.publish_after && new Date(post.publish_after) > new Date());
            const previewMarkdown = post.summary?.trim()
              ? post.summary
              : post.content.slice(0, 280) + (post.content.length > 280 ? '...' : '');

            return (
              <article
                key={post.id}
                className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-4 hover:border-pink-400/40 transition overflow-x-hidden"
              >
                {(post.is_sticky || post.is_global || post.organization || !post.is_public || isScheduled) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {post.is_sticky && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 font-medium">
                        <Pin className="w-3 h-3" />
                        {t('blog.sticky_badge')}
                      </span>
                    )}
                    {post.is_global && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
                        <Globe className="w-3 h-3" />
                        {t('blog.global_badge')}
                      </span>
                    )}
                    {post.organization && (
                      <Link
                        to={`/organization/${post.organization.slug}`}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 font-medium hover:underline"
                      >
                        <Building2 className="w-3 h-3" />
                        {post.organization.name}
                      </Link>
                    )}
                    {!post.is_public && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full tyyoj-glass-subtle text-slate-600 dark:text-slate-300 font-medium">
                        <Lock className="w-3 h-3" />
                        {t('blog.private_badge')}
                      </span>
                    )}
                    {isScheduled && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium">
                        <Calendar className="w-3 h-3" />
                        {t('blog.scheduled_badge')}
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    <Link
                      to={`/blog/${post.slug}`}
                      className="hover:text-pink-600 dark:hover:text-pink-300 transition"
                    >
                      {post.title}
                    </Link>
                  </h2>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      {post.authors.map((a) => (
                        <Link
                          key={a.id}
                          to={`/user/${a.username}`}
                          className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 hover:underline"
                        >
                          <UserAvatar size="xs" username={a.username} avatarUrl={a.avatar_url} />
                          <span>{a.username}</span>
                        </Link>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 tabular-nums-meta">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateTime(post.publish_after || post.created_at)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums-meta">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t('blog.comments_count', { count: post.comment_count })}
                    </span>
                  </div>
                </div>

                {previewMarkdown && (
                  <div className="prose prose-sm dark:prose-invert max-w-none text-slate-700 dark:text-slate-300">
                    <MathMarkdown content={previewMarkdown} />
                  </div>
                )}

                <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/10 dark:border-white/10">
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tg) => (
                      <button
                        key={tg.slug}
                        type="button"
                        onClick={() => updateFilters(tg.slug, selectedOrg, appliedQuery)}
                        className="inline-flex items-center gap-1 rounded-full tyyoj-glass-subtle px-2.5 py-0.5 text-xs text-slate-700 dark:text-slate-300 hover:border-pink-400/50 cursor-pointer"
                      >
                        <Tag className="w-3 h-3" />
                        {lang === 'vi' && tg.name_vi ? tg.name_vi : tg.name}
                      </button>
                    ))}
                  </div>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 dark:text-pink-300 hover:underline shrink-0"
                  >
                    <span>{t('blog.read_more')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PaginationBar page={page} hasNext={pagination.has_next} onPageChange={setPage} />
    </div>
  );
};
