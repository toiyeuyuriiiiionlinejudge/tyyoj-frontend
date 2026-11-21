import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Newspaper, Calendar, User, Globe } from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { TranslationModal } from '../components/TranslationModal';
import { useAuth } from '../context/AuthContext';
import { useI18n, Language } from '../context/I18nContext';

interface BlogPost {
  id: number;
  title: string;
  slug?: string;
  content: string;
  author?: string;
  author_id?: number;
  published_at?: string;
  created_at?: string;
}

export const BlogView: React.FC = () => {
  const { token, user, hasPermission } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [itemLang, setItemLang] = useState<Language>(globalLang);
  const [editingBlogSlug, setEditingBlogSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchBlogs = useCallback((targetLang: Language) => {
    setLoading(true);
    fetch(`/api/v2/blogs?lang=${targetLang}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setBlogs(d.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchBlogs(itemLang);
  }, [fetchBlogs, itemLang]);

  return (
    <div className="space-y-6 py-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Newspaper className="w-6 h-6 text-rose-500" />
            {t('blog.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            {t('blog.subtitle')}
          </p>
        </div>

        {/* Language Switcher Pills */}
        <div className="flex items-center p-1 bg-slate-100 dark:bg-zinc-800/80 rounded-xl border border-slate-200 dark:border-zinc-700/60">
          <button
            onClick={() => setItemLang('vi')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              itemLang === 'vi'
                ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            🇻🇳 Tiếng Việt
          </button>
          <button
            onClick={() => setItemLang('en')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              itemLang === 'en'
                ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            🇬🇧 English
          </button>
        </div>
      </div>

      {/* Blog & Editorial Purpose Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-rose-600 dark:text-rose-400 font-semibold block">Problem Editorials</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Walkthroughs written by problem setters explaining time and space complexity, mathematical derivations, and reference solutions.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-amber-600 dark:text-amber-400 font-semibold block">Contest Recaps</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Official post-contest summaries highlighting winners, first solvers, interesting problem statistics, and rating shift distributions.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-emerald-600 dark:text-emerald-400 font-semibold block">Olympiad Announcements</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            News and schedules for national and regional informatics olympiads, training camps, selection contests, and rule updates.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        {loading ? (
          <div className="py-12 text-center text-slate-400 dark:text-zinc-500 text-sm">Loading articles...</div>
        ) : blogs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-8 text-center space-y-2 shadow-sm">
            <h3 className="font-bold text-slate-800 dark:text-zinc-200">Welcome to the TYYOJ Community Blog</h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              Contest editorials, problem analyses, and community announcements will be published here following each official rated round.
            </p>
          </div>
        ) : (
          blogs.map((b) => {
            const canEditThisBlog = user && (user.is_superuser || user.is_staff || hasPermission('edit_all_post') || hasPermission('change_blogpost') || (b.author_id && b.author_id === user.id));
            const blogIdentifier = b.slug || String(b.id);
            return (
              <article key={b.id} className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 space-y-4 shadow-sm">
                <div className="border-b border-slate-200 dark:border-zinc-800/80 pb-3 flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100">{b.title}</h2>
                    <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-zinc-400 mt-1 font-mono">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(b.created_at || Date.now()).toLocaleDateString()}
                      </span>
                      {b.author && (
                        <span className="flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-rose-500" />
                          <span>{t('blog.by')}</span>
                          <Link to={`/user/${b.author}`} className="hover:underline font-semibold text-rose-600 dark:text-rose-400">
                            @{b.author}
                          </Link>
                        </span>
                      )}
                    </div>
                  </div>

                  {canEditThisBlog && (
                    <button
                      onClick={() => setEditingBlogSlug(blogIdentifier)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-700/60 transition shadow-xs cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-rose-500" />
                      {t('translations.manage')}
                    </button>
                  )}
                </div>
                <div className="text-sm text-slate-700 dark:text-zinc-300">
                  <MathMarkdown content={b.content} />
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Translation Modal */}
      {editingBlogSlug && (
        <TranslationModal
          isOpen={!!editingBlogSlug}
          onClose={() => setEditingBlogSlug(null)}
          entityType="blog"
          entityId={editingBlogSlug}
          initialLang={itemLang}
          onSuccess={() => fetchBlogs(itemLang)}
        />
      )}
    </div>
  );
};
