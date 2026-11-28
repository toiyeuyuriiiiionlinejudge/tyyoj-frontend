/**
 * @file Bilingual Blog & Editorial Hub view with category cards, search, tag/org filters, and pagination.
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
    accent: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
    activeBorder: 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-500/5',
  },
  {
    slug: 'contest-recaps',
    titleKey: 'blog.cat_recaps',
    descKey: 'blog.cat_recaps_desc',
    icon: Award,
    accent: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
    activeBorder: 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-500/5',
  },
  {
    slug: 'olympiad-announcements',
    titleKey: 'blog.cat_announcements',
    descKey: 'blog.cat_announcements_desc',
    icon: Megaphone,
    accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    activeBorder: 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/5',
  },
] as const;

/**
 * Interactive community blog feed supporting bilingual localization, sticky pinning,
 * tag/organization filtering, and permission-aware post creation links.
 */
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

  // Sync URL query params when tag or search updates cleanly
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
    <div className="max-w-5xl mx-auto py-6 space-y-6 overflow-x-hidden">
      {/* Header & Write Post CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-zinc-100">
            {t('blog.title')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400">{t('blog.subtitle')}</p>
        </div>
        {meta?.can_create && (
          <Link
            to="/posts/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-500 transition shrink-0"
          >
            <PenSquare className="w-4 h-4" />
            <span>{t('blog.write_post')}</span>
          </Link>
        )}
      </div>

      {/* Category Cards acting as one-click tag filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {CATEGORY_CARDS.map((cat) => {
          const Icon = cat.icon;
          const isActive = selectedTag === cat.slug;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => updateFilters(isActive ? '' : cat.slug, selectedOrg, appliedQuery)}
              aria-pressed={isActive}
              className={`text-left rounded-2xl border p-4 transition shadow-sm cursor-pointer ${
                isActive
                  ? cat.activeBorder
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${cat.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t(cat.titleKey)}</h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 line-clamp-2">{t(cat.descKey)}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Search Bar & Tag/Org Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4 space-y-3 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateFilters(selectedTag, selectedOrg, searchInput.trim());
            }}
            className="flex-1 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t('blog.search_placeholder')}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 transition cursor-pointer shrink-0"
            >
              {t('common.search')}
            </button>
          </form>

          {meta && meta.admin_organizations.length > 0 && (
            <select
              value={selectedOrg}
              onChange={(e) => updateFilters(selectedTag, e.target.value, appliedQuery)}
              className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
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

        {/* Tag filter pills */}
        {(tags.length > 0 || hasFilters) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateFilters('', selectedOrg, appliedQuery)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                !selectedTag
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-300 border-slate-300 dark:border-zinc-700 hover:border-rose-500/50'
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    activeTag
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-300 border-slate-300 dark:border-zinc-700 hover:border-rose-500/50'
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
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
            <div
              key={i}
              className="h-36 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900/50 animate-pulse"
            />
          ))}
        </div>
      ) : blogs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-10 text-center space-y-2 shadow-sm">
          <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">{t('blog.no_posts')}</p>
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
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-5 sm:p-6 space-y-4 shadow-sm hover:border-rose-500/30 transition overflow-x-hidden"
              >
                {/* Status Badges */}
                {(post.is_sticky || post.is_global || post.organization || !post.is_public || isScheduled) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {post.is_sticky && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 font-medium">
                        <Pin className="w-3 h-3" />
                        {t('blog.sticky_badge')}
                      </span>
                    )}
                    {post.is_global && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 font-medium">
                        <Globe className="w-3 h-3" />
                        {t('blog.global_badge')}
                      </span>
                    )}
                    {post.organization && (
                      <Link
                        to={`/organization/${post.organization.slug}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25 font-medium hover:underline"
                      >
                        <Building2 className="w-3 h-3" />
                        {post.organization.name}
                      </Link>
                    )}
                    {!post.is_public && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-zinc-400 border border-slate-500/25 font-medium">
                        <Lock className="w-3 h-3" />
                        {t('blog.private_badge')}
                      </span>
                    )}
                    {isScheduled && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 font-medium">
                        <Calendar className="w-3 h-3" />
                        {t('blog.scheduled_badge')}
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                    <Link
                      to={`/blog/${post.slug}`}
                      className="hover:text-rose-600 dark:hover:text-rose-400 transition"
                    >
                      {post.title}
                    </Link>
                  </h2>

                  {/* Authors, publish timestamp & comment count */}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-zinc-400">
                    <div className="flex flex-wrap items-center gap-2">
                      {post.authors.map((a) => (
                        <Link
                          key={a.id}
                          to={`/user/${a.username}`}
                          className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-zinc-300 hover:underline"
                        >
                          <UserAvatar size="xs" username={a.username} avatarUrl={a.avatar_url} />
                          <span>{a.username}</span>
                        </Link>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateTime(post.publish_after || post.created_at)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t('blog.comments_count', { count: post.comment_count })}
                    </span>
                  </div>
                </div>

                {/* Summary preview */}
                {previewMarkdown && (
                  <div className="prose prose-sm dark:prose-invert max-w-none text-slate-700 dark:text-zinc-300">
                    <MathMarkdown content={previewMarkdown} />
                  </div>
                )}

                {/* Tags & Read more footer */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-zinc-800/80">
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tg) => (
                      <button
                        key={tg.slug}
                        type="button"
                        onClick={() => updateFilters(tg.slug, selectedOrg, appliedQuery)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-2.5 py-0.5 text-xs text-slate-600 dark:text-zinc-300 hover:border-rose-500/50 cursor-pointer"
                      >
                        <Tag className="w-3 h-3" />
                        {lang === 'vi' && tg.name_vi ? tg.name_vi : tg.name}
                      </button>
                    ))}
                  </div>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline shrink-0"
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
