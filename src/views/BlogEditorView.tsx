import {confirmRename, conflictMessage} from '../utils/shortnames';
import { Shortname } from '../components/Shortname';
/**
 * @file User-facing blog composer (/posts/new and /posts/:slug/edit) in Scenic Twilight Glass.
 */

import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Save, ShieldAlert, Tag, X } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { BlogMetaCapabilities, BlogPostItem } from '../types/blog';
import { MartorMarkdownEditor } from '../components/MartorMarkdownEditor';
import { LookupUser, SearchableUserMultiSelect } from '../components/SearchableUserMultiSelect';
import { compressedFetch } from '../utils/compressedFetch';

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const BlogEditorView: React.FC = () => {
  const { slug } = useParams<{ slug?: string }>();
  const isEdit = Boolean(slug);
  const { user, token } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const [meta, setMeta] = useState<BlogMetaCapabilities | null>(null);
  const [availableUsers, setAvailableAuthors] = useState<LookupUser[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [canEditTarget, setCanEditTarget] = useState<boolean>(!isEdit);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editSlug,setEditSlug]=useState(slug??'');
  const [identity,setIdentity]=useState<number>();
  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState<string[]>([]);
  const [organizationId, setOrganizationId] = useState<number | null>(null);
  const [publishAfter, setPublishAfter] = useState<string>(() =>
    toLocalDateTimeInput(new Date().toISOString()),
  );
  const [isPublic, setIsPublic] = useState(true);
  const [isGlobal, setIsGlobal] = useState(false);
  const [isSticky, setIsSticky] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    Promise.all([
      fetch(`/api/v2/blog/meta?lang=${lang}`, { headers }).then((r) => r.json()).catch(() => null),
      token
        ? fetch('/api/v2/blog/authors-lookup?limit=50', { headers }).then((r) => r.json()).catch(() => null)
        : Promise.resolve(null),
      isEdit && slug
        ? fetch(`/api/v2/blog/${encodeURIComponent(slug)}?lang=${lang}`, { headers }).then((r) => r.json()).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([metaRes, authorsRes, postRes]) => {
        if (!active) return;
        if (metaRes?.data) {
          setMeta(metaRes.data as BlogMetaCapabilities);
        }
        if (Array.isArray(authorsRes?.data)) {
          setAvailableAuthors(authorsRes.data as LookupUser[]);
        }
        if (isEdit && postRes?.data) {
          const item = postRes.data as BlogPostItem;
          setCanEditTarget(Boolean(item.can_edit));
          setIdentity(item.id);setEditSlug(item.slug);
          setTitle(item.base_title || item.title || '');
          setSummary(item.base_summary ?? item.summary ?? '');
          setContent(item.base_content ?? item.content ?? '');
          setAuthors(item.authors.map((a) => a.username));
          setOrganizationId(item.organization_id ?? null);
          setPublishAfter(toLocalDateTimeInput(item.publish_after));
          setIsPublic(item.is_public);
          setIsGlobal(item.is_global);
          setIsSticky(item.is_sticky);
          setSelectedTags(item.tags.map((tg) => tg.slug));
        } else if (isEdit) {
          setCanEditTarget(false);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isEdit, slug, lang, token]);

  const addTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!selectedTags.some((tg) => tg.toLowerCase() === clean.toLowerCase())) {
      setSelectedTags((prev) => [...prev, clean]);
    }
    setTagDraft('');
  };

  const removeTag = (target: string) => {
    setSelectedTags((prev) => prev.filter((tg) => tg !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !title.trim()) {
      setErrorMsg(t('blog.title_required'));
      return;
    }

    if(!confirmRename(slug,editSlug,lang==='vi'))return;
    setSaving(true);
    setErrorMsg(null);

    const parsedDate = publishAfter ? new Date(publishAfter) : null;
    const publishIso =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : undefined;

    const payload: Record<string, unknown> = {
      title: title.trim(),expected_id:identity,slug:editSlug.trim()||undefined,
      summary,
      content,
      organization_id: organizationId,
      publish_after: publishIso,
      is_public: isPublic,
      tags: selectedTags,
      authors: authors.length > 0 ? authors : undefined,
    };

    if (meta?.can_set_global) {
      payload.is_global = isGlobal;
    }
    if (meta?.can_set_sticky) {
      payload.is_sticky = isSticky;
    }

    try {
      const targetUrl = isEdit && slug ? `/api/v2/blog/${encodeURIComponent(slug)}` : '/api/v2/blog';
      const res = await compressedFetch(targetUrl, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data?.slug) {
        navigate(`/blog/${json.data.slug}`, { replace: true });
      } else {
        setErrorMsg(res.status===409?conflictMessage(lang==='vi'):json?.error || t('blog.save_failed'));
      }
    } catch {
      setErrorMsg(t('blog.save_network_error'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center text-sm text-slate-600 dark:text-slate-400">
        {t('blog.loading_editor')}
      </div>
    );
  }

  if ((!isEdit && meta && !meta.can_create) || (isEdit && !canEditTarget)) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="rounded-3xl tyyoj-glass p-8 space-y-5">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-500/12 text-pink-600 dark:text-pink-400">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="font-display-page text-slate-900 dark:text-white">
            {t('auth.forbidden_title')}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 max-w-md mx-auto text-sm">
            {t('blog.create_forbidden')}
          </p>
          <div className="pt-2">
            <Link to="/blog" className="tyyoj-btn-primary inline-flex">
              <ArrowLeft className="w-4 h-4" />
              <span>{t('blog.back_to_blog')}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const suggestedTags = (meta?.tags || []).filter(
    (tg) =>
      !selectedTags.includes(tg.slug) &&
      (!tagDraft.trim() ||
        tg.name.toLowerCase().includes(tagDraft.toLowerCase()) ||
        tg.slug.toLowerCase().includes(tagDraft.toLowerCase())),
  );

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={isEdit && slug ? `/blog/${slug}` : '/blog'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('blog.back_to_blog')}</span>
        </Link>
        <h1 className="font-display-page text-slate-900 dark:text-white">
          {isEdit ? t('blog.edit_title') : t('blog.create_title')}
        </h1>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-3xl tyyoj-glass p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t('blog.post_title_label')} <span className="text-pink-500">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('blog.post_title_label')}
            className="w-full tyyoj-input"
          />
        </div>
        <label className="block">URL<input required={isEdit} className="w-full tyyoj-input" value={editSlug} onChange={e=>setEditSlug(e.target.value.toLowerCase())}/></label>
        {editSlug && <Shortname prefix="/blog/" original={slug} value={editSlug}/>}

        <div className="space-y-1.5">
          <SearchableUserMultiSelect
            label={t('blog.authors_label')}
            selected={authors}
            onChange={setAuthors}
            availableUsers={
              availableUsers.length > 0
                ? availableUsers
                : user
                  ? [{ id: user.id, username: user.username }]
                  : []
            }
            placeholder={t('blog.authors_placeholder')}
            chipTone="blue"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('blog.authors_hint')}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {meta && meta.admin_organizations.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                {t('blog.organization_label')}
              </label>
              <select
                value={organizationId ?? ''}
                onChange={(e) => setOrganizationId(e.target.value ? Number(e.target.value) : null)}
                className="w-full tyyoj-select"
              >
                <option value="">{t('blog.organization_none')}</option>
                {meta.admin_organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t('blog.publish_after_label')}
            </label>
            <input
              type="datetime-local"
              value={publishAfter}
              onChange={(e) => setPublishAfter(e.target.value)}
              className="w-full tyyoj-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-2xl tyyoj-glass-subtle p-4">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-pink-600 focus:ring-pink-500"
            />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {t('blog.public_label')}
            </span>
          </label>

          <label
            className={`flex items-start gap-2.5 ${
              meta?.can_set_global ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              checked={isGlobal}
              disabled={!meta?.can_set_global}
              onChange={(e) => setIsGlobal(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-pink-600 focus:ring-pink-500"
            />
            <div>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                {t('blog.global_label')}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                {t('blog.global_hint')}
              </span>
            </div>
          </label>

          <label
            className={`flex items-start gap-2.5 ${
              meta?.can_set_sticky ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              checked={isSticky}
              disabled={!meta?.can_set_sticky}
              onChange={(e) => setIsSticky(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-pink-600 focus:ring-pink-500"
            />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {t('blog.sticky_label')}
            </span>
          </label>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t('blog.tags_label')}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {selectedTags.map((tg) => (
              <span
                key={tg}
                className="inline-flex items-center gap-1 rounded-full bg-pink-500/12 border border-pink-500/25 px-2.5 py-0.5 text-xs font-medium text-pink-700 dark:text-pink-300"
              >
                <Tag className="w-3 h-3" />
                <span>{tg}</span>
                <button
                  type="button"
                  onClick={() => removeTag(tg)}
                  className="hover:text-pink-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag(tagDraft);
                }
              }}
              placeholder={t('blog.tags_placeholder')}
              className="flex-1 tyyoj-input"
            />
            <button
              type="button"
              onClick={() => addTag(tagDraft)}
              disabled={!tagDraft.trim()}
              className="tyyoj-btn-secondary px-3"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {suggestedTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {suggestedTags.slice(0, 8).map((tg) => (
                <button
                  key={tg.slug}
                  type="button"
                  onClick={() => addTag(tg.slug)}
                  className="rounded-full tyyoj-glass-subtle px-2.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:border-pink-400/50 cursor-pointer"
                >
                  + {lang === 'vi' && tg.name_vi ? tg.name_vi : tg.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t('blog.post_content_label')}
          </label>
          <MartorMarkdownEditor value={content} onChange={setContent} rows={12} />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t('blog.post_summary_label')}
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('blog.summary_word_hint')}</p>
          <MartorMarkdownEditor value={summary} onChange={setSummary} rows={5} />
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving || !title.trim()} className="tyyoj-btn-primary px-5">
            <Save className="w-4 h-4" />
            <span>{isEdit ? t('blog.save_changes_btn') : t('blog.create_btn')}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
