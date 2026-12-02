/**
 * @file Full blog post reading view (/blog/:slug) in Scenic Twilight Glass with comments.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Edit3,
  Globe,
  Languages,
  Lock,
  MessageSquare,
  Pin,
  Send,
  Tag,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { BlogCommentItem, BlogPostItem } from '../types/blog';
import { MathMarkdown } from '../components/MathMarkdown';
import { UserAvatar } from '../components/UserAvatar';
import { TranslationModal } from '../components/TranslationModal';
import { formatDateTime } from '../utils/format';

export const BlogPostDetailView: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { user, token } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const [post, setPost] = useState<BlogPostItem | null>(null);
  const [comments, setComments] = useState<BlogCommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isTransOpen, setIsTransOpen] = useState(false);

  const loadPost = useCallback(async () => {
    if (!slug) return;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const res = await fetch(`/api/v2/blog/${encodeURIComponent(slug)}?lang=${lang}`, { headers });
      if (res.status === 404) {
        setNotFound(true);
        setPost(null);
        return;
      }
      const json = await res.json();
      if (res.ok && json?.data) {
        const item = json.data as BlogPostItem;
        setPost(item);
        setComments(Array.isArray(item.comments) ? item.comments : []);
        setNotFound(false);
      } else {
        setNotFound(true);
      }
    } catch {
      setErrorMsg(t('blog.load_failed'));
    } finally {
      setLoading(false);
    }
  }, [slug, lang, token, t]);

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (!slug) return undefined;

    fetch(`/api/v2/blog/${encodeURIComponent(slug)}?lang=${lang}`, { headers })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 404) {
          setNotFound(true);
          setPost(null);
          return;
        }
        const json = await res.json();
        if (!active) return;
        if (res.ok && json?.data) {
          const item = json.data as BlogPostItem;
          setPost(item);
          setComments(Array.isArray(item.comments) ? item.comments : []);
          setNotFound(false);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (active) setErrorMsg(t('blog.load_failed'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, lang, token, t]);

  const handleDeletePost = async () => {
    if (!post || !token || !window.confirm(t('blog.delete_confirm'))) return;
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v2/blog/${encodeURIComponent(post.slug)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        navigate('/blog', { replace: true });
      } else {
        const data = await res.json().catch(() => null);
        setErrorMsg(data?.error || t('blog.delete_failed'));
      }
    } catch {
      setErrorMsg(t('blog.delete_failed'));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || !token || !newComment.trim()) return;
    setSubmittingComment(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v2/blog/${encodeURIComponent(post.slug)}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ body: newComment.trim() }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) {
        setComments((prev) => [...prev, json.data as BlogCommentItem]);
        setNewComment('');
      } else {
        setErrorMsg(json?.error || t('blog.comment_failed'));
      }
    } catch {
      setErrorMsg(t('blog.comment_network_error'));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!post || !token || !window.confirm(t('blog.delete_confirm'))) return;
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v2/blog/${encodeURIComponent(post.slug)}/comments/${commentId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (res.ok) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
      } else {
        const json = await res.json().catch(() => null);
        setErrorMsg(json?.error || t('blog.comment_delete_failed'));
      }
    } catch {
      setErrorMsg(t('blog.comment_delete_network_error'));
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center text-sm text-slate-600 dark:text-slate-400">
        {t('blog.loading_article')}
      </div>
    );
  }

  if (notFound || !post) {
    return (
      <div className="max-w-3xl mx-auto py-12 space-y-4 text-center">
        <div className="rounded-3xl tyyoj-glass p-8 space-y-4">
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">{t('blog.no_posts')}</p>
          <Link to="/blog" className="tyyoj-btn-secondary inline-flex">
            <ArrowLeft className="w-4 h-4" />
            <span>{t('blog.back_to_blog')}</span>
          </Link>
        </div>
      </div>
    );
  }

  const isScheduled = Boolean(post.publish_after && new Date(post.publish_after) > new Date());

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-6 space-y-8 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/blog"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('blog.back_to_blog')}</span>
        </Link>

        {post.can_edit && user && (
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/posts/${post.slug}/edit`} className="tyyoj-btn-secondary text-xs min-h-[34px] py-1.5">
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t('blog.edit_post')}</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsTransOpen(true)}
              className="tyyoj-btn-secondary text-xs min-h-[34px] py-1.5"
            >
              <Languages className="w-3.5 h-3.5 text-pink-500" />
              <span>{t('blog.translate')}</span>
            </button>
            <button
              type="button"
              onClick={handleDeletePost}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/12 px-3.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('blog.delete_post')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Article Container */}
      <article className="rounded-3xl tyyoj-glass p-6 sm:p-10 space-y-6">
        {post.og_image && (
          <img
            src={post.og_image}
            alt={post.title}
            className="w-full max-h-80 object-cover rounded-2xl border border-slate-900/10 dark:border-white/10"
          />
        )}

        <header className="space-y-4 border-b border-slate-900/10 dark:border-white/10 pb-6">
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

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {post.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-2.5">
              {post.authors.map((a) => (
                <Link
                  key={a.id}
                  to={`/user/${a.username}`}
                  className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 hover:underline"
                >
                  <UserAvatar size="sm" username={a.username} avatarUrl={a.avatar_url} />
                  <span>{a.username}</span>
                </Link>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 tabular-nums-meta">
              <Calendar className="w-3.5 h-3.5" />
              {formatDateTime(post.publish_after || post.created_at)}
            </span>
          </div>

          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {post.tags.map((tg) => (
                <Link
                  key={tg.slug}
                  to={`/blog?tag=${encodeURIComponent(tg.slug)}`}
                  className="inline-flex items-center gap-1 rounded-full tyyoj-glass-subtle px-2.5 py-0.5 text-xs text-slate-700 dark:text-slate-300 hover:border-pink-400/50"
                >
                  <Tag className="w-3 h-3" />
                  {lang === 'vi' && tg.name_vi ? tg.name_vi : tg.name}
                </Link>
              ))}
            </div>
          )}
        </header>

        <div className="prose dark:prose-invert max-w-none text-slate-800 dark:text-slate-200">
          <MathMarkdown content={post.content} />
        </div>
      </article>

      {/* Comments Section */}
      <section className="rounded-3xl tyyoj-glass p-6 sm:p-8 space-y-5">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-pink-500" />
          <span>{t('blog.comments_title', { count: comments.length })}</span>
        </h2>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {comments.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('blog.comment_empty')}</p>
        ) : (
          <div className="space-y-3">
            {comments.map((c) => (
              <div key={c.id} className="rounded-2xl tyyoj-glass-subtle p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar size="xs" username={c.author} avatarUrl={c.author_avatar} />
                    <Link
                      to={`/user/${c.author}`}
                      className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:underline truncate"
                    >
                      {c.author}
                    </Link>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums-meta">
                      {formatDateTime(c.created_at)}
                    </span>
                  </div>
                  {c.can_delete && (
                    <button
                      type="button"
                      onClick={() => handleDeleteComment(c.id)}
                      className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('blog.comment_delete')}</span>
                    </button>
                  )}
                </div>
                <div className="prose prose-sm dark:prose-invert max-w-none text-slate-700 dark:text-slate-300">
                  <MathMarkdown content={c.body} />
                </div>
              </div>
            ))}
          </div>
        )}

        {user && token ? (
          <form onSubmit={handleAddComment} className="space-y-3 pt-2 border-t border-slate-900/10 dark:border-white/10">
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              rows={3}
              placeholder={t('blog.comment_placeholder')}
              className="w-full tyyoj-textarea resize-y"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingComment || !newComment.trim()}
                className="tyyoj-btn-primary text-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t('blog.comment_submit')}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/login" className="text-pink-600 dark:text-pink-300 font-semibold hover:underline">
              {t('blog.comment_signin_hint')}
            </Link>
          </div>
        )}
      </section>

      {isTransOpen && (
        <TranslationModal
          isOpen={isTransOpen}
          onClose={() => setIsTransOpen(false)}
          entityType="blog"
          entityId={post.slug}
          initialLang={lang}
          existingTranslations={post.translations}
          onSuccess={() => {
            void loadPost();
          }}
        />
      )}
    </div>
  );
};
