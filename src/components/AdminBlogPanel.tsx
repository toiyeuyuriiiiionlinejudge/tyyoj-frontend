import {confirmRename, conflictMessage} from '../utils/shortnames';
import { Shortname } from '../components/Shortname';
/**
 * @file Admin Blog Studio: paginated post list + full-panel WordPress-style editor
 * with dual-pane tag selection, split publish scheduling, and translation management.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Clock,
  Eye,
  Globe,
  Plus,
  Save,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { MartorMarkdownEditor } from './MartorMarkdownEditor';
import { SearchableUserMultiSelect, LookupUser } from './SearchableUserMultiSelect';
import { TranslationModal } from './TranslationModal';
import { PaginationBar } from './PaginationBar';
import { UserAvatar } from './UserAvatar';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';
import type { BlogPostItem, BlogTagItem, BlogPaginationMeta } from '../types/blog';
import { ModalOverlay } from './Portal';

/** Visibility filter options for the admin blog list. */
export type BlogVisibilityFilter = 'all' | 'public' | 'hidden' | 'global' | 'sticky' | 'scheduled';

/** Organization option for the `Organization` dropdown (site-wide = `null`). */
export interface AdminOrganizationOption {
  id: number;
  slug: string;
  name: string;
}

/** Props for {@link AdminBlogPanel}. */
export interface AdminBlogPanelProps {
  /** Staff auth token used for `/api/v2/admin/*` calls. */
  token: string | null;
  /** Username of the signed-in admin; seeds `Authors` for new posts. */
  currentUsername?: string;
  /** Toast callback `(message, isError)`. */
  onToast?: (message: string, isError?: boolean) => void;
}

/** Mutable form state for the Admin Blog Studio editor. */
interface BlogFormState {
  title: string;
  slug: string;
  summary: string;
  content: string;
  /** Author usernames. */
  authors: string[];
  organization_id: number | null;
  is_global: boolean;
  is_public: boolean;
  is_sticky: boolean;
  /** `YYYY-MM-DD` local date part for `publish_after`. */
  publish_after_date: string;
  /** `HH:mm` local time part for `publish_after`. */
  publish_after_time: string;
  og_image: string;
  /** Chosen tag ids. */
  tag_ids: number[];
}

/** Save-and-* action variants for the studio footer. */
type SaveMode = 'close' | 'add_another' | 'continue';

/** Inline `+` tag creation draft. */
interface NewTagDraft {
  name: string;
  name_vi: string;
  slug: string;
}

/** Built-in bilingual fallbacks for admin blog keys not registered in I18n. */
const BLOG_T_FALLBACK: Record<string, { en: string; vi: string }> = {
  'admin.blog_available_tags': { en: 'Available tags', vi: 'Thẻ có sẵn' },
  'admin.blog_choose_all': { en: 'Choose all', vi: 'Chọn tất cả' },
  'admin.blog_chosen_tags': { en: 'Chosen tags', vi: 'Thẻ đã chọn' },
  'admin.blog_remove_all': { en: 'Remove all', vi: 'Bỏ chọn tất cả' },
  'admin.blog_add_tag': { en: 'Add tag', vi: 'Thêm thẻ' },
  'admin.blog_today': { en: 'Today', vi: 'Hôm nay' },
  'admin.blog_now': { en: 'Now', vi: 'Bây giờ' },
  'admin.blog_show': { en: 'Show', vi: 'Hiện' },
  'admin.blog_hide': { en: 'Hide', vi: 'Ẩn' },
  'admin.blog_save': { en: 'Save', vi: 'Lưu' },
  'admin.blog_save_add_another': { en: 'Save and add another', vi: 'Lưu và thêm bài khác' },
  'admin.blog_save_continue': { en: 'Save and continue editing', vi: 'Lưu và tiếp tục chỉnh sửa' },
};

const PER_PAGE = 20;
const SLUG_PATTERN = '[a-z0-9-_]';

const VISIBILITY_OPTIONS: BlogVisibilityFilter[] = ['all', 'public', 'hidden', 'global', 'sticky', 'scheduled'];

/* ---------- pure helpers ---------- */

/** Lowercase slugify `[a-z0-9-_]`, stripping diacritics, for auto-slug mode. */
function slugify(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-_]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
}

/** Sanitize a manually-entered slug to `[a-z0-9-_]`. */
function sanitizeSlugManual(value: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9-_]/g, '');
}

/** Current local `{date, time}` parts for quick `Today` / `Now` buttons. */
function getTodayParts(): { date: string; time: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

/** Split an ISO timestamp into local `YYYY-MM-DD` + `HH:mm` parts. */
function splitIsoParts(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '', time: '' };
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${day}`, time: `${hh}:${mm}` };
}

/** Combine split local date + time into a single ISO timestamp string. */
function combinePublishAfter(date: string, time: string): string | undefined {
  if (!date) return undefined;
  const candidate = new Date(`${date}T${time || '00:00'}`);
  if (Number.isNaN(candidate.getTime())) return undefined;
  return candidate.toISOString();
}

/** Fresh, clean form for `Add blog post`. */
function emptyForm(currentUsername?: string): BlogFormState {
  const now = getTodayParts();
  return {
    title: '',
    slug: '',
    summary: '',
    content: '',
    authors: currentUsername ? [currentUsername] : [],
    organization_id: null,
    is_global: false,
    is_public: true,
    is_sticky: false,
    publish_after_date: now.date,
    publish_after_time: now.time,
    og_image: '',
    tag_ids: [],
  };
}

/** Clean `TranslationModal` entries from `BlogPostItem.translations`. */
function translationEntries(p: BlogPostItem | null): Record<string, Record<string, string | undefined>> {
  const raw = p?.translations ?? {};
  const out: Record<string, Record<string, string | undefined>> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[k] = { title: v.title, summary: v.summary, content: v.content };
  }
  return out;
}

/** Localized label for a visibility filter option. */
function visibilityLabel(v: BlogVisibilityFilter, t: (key: string, en: string, vi: string) => string): string {
  switch (v) {
    case 'all':
      return t('admin.blog_vis_all', 'All', 'Tất cả');
    case 'public':
      return t('admin.blog_vis_public', 'Public', 'Công khai');
    case 'hidden':
      return t('admin.blog_vis_hidden', 'Hidden', 'Ẩn');
    case 'global':
      return t('admin.blog_vis_global', 'Global', 'Toàn cục');
    case 'sticky':
      return t('admin.blog_vis_sticky', 'Sticky', 'Ghim');
    case 'scheduled':
      return t('admin.blog_vis_scheduled', 'Scheduled', 'Hẹn giờ');
    default:
      return v;
  }
}

/** Boolean flag cell. */
function flagCell(value: boolean) {
  return value ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">✓</span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-slate-400">✕</span>
  );
}

/* ---------- component ---------- */

/**
 * Admin Blog Studio panel: list mode (`GET /api/v2/admin/blogs` + `GET /api/v2/admin/blog-tags`)
 * and full-panel create/edit mode wired to `/api/v2/admin/blogs[...]`.
 */
export const AdminBlogPanel: React.FC<AdminBlogPanelProps> = ({
  token,
  currentUsername,
  onToast,
}) => {
  const { t: tBase, lang } = useI18n();

  /** Bilingual `t(key)` with readable vi/en fallback when the key is unregistered. */
  const t = useCallback(
    (key: string, en?: string, vi?: string): string => {
      const value = tBase(key);
      if (value !== key) return value;
      if (en !== undefined) return lang === 'vi' ? vi ?? en : en;
      const fb = BLOG_T_FALLBACK[key];
      if (fb) return lang === 'vi' ? fb.vi : fb.en;
      return key;
    },
    [tBase, lang]
  );

  const notify = useCallback(
    (message: string, isError = false) => {
      if (onToast) onToast(message, isError);
    },
    [onToast]
  );

  const headers = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  }, [token]);

  /* ---------- list mode state ---------- */
  const [mode, setMode] = useState<'list' | 'studio'>('list');
  const [posts, setPosts] = useState<BlogPostItem[]>([]);
  const [pagination, setPagination] = useState<BlogPaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [visibility, setVisibility] = useState<BlogVisibilityFilter>('all');
  const [listError, setListError] = useState<string | null>(null);

  /* ---------- shared studio data ---------- */
  const [allTags, setAllTags] = useState<BlogTagItem[]>([]);
  const [organizations, setOrganizations] = useState<AdminOrganizationOption[]>([]);
  const [authorsLookup, setAuthorsLookup] = useState<LookupUser[]>([]);

  /* ---------- studio state ---------- */
  const [post, setPost] = useState<BlogPostItem | null>(null);
  const [form, setForm] = useState<BlogFormState>(() => emptyForm(currentUsername));
  const [autoSlug, setAutoSlug] = useState(true);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);

  /* ---------- tag dual-pane ---------- */
  const [availableQuery, setAvailableQuery] = useState('');
  const [chosenQuery, setChosenQuery] = useState('');
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState<NewTagDraft>({ name: '', name_vi: '', slug: '' });
  const [tagSaving, setTagSaving] = useState(false);

  /* ---------- translations ---------- */
  const [translationPost, setTranslationPost] = useState<BlogPostItem | null>(null);
  const [studioTranslationsOpen, setStudioTranslationsOpen] = useState(false);

  const isEditing = post !== null;

  /* ---------- data loading ---------- */

  const loadTags = useCallback((): Promise<void> => {
    return fetch('/api/v2/admin/blog-tags', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) setAllTags(d.data as BlogTagItem[]);
      })
      .catch(() => {
        /* keep existing tags */
      });
  }, [headers]);

  const loadOrganizations = useCallback((): Promise<void> => {
    return fetch('/api/v2/admin/organizations', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) setOrganizations(d.data as AdminOrganizationOption[]);
      })
      .catch(() => {
        /* keep existing organizations */
      });
  }, [headers]);

  const loadAuthors = useCallback((): Promise<void> => {
    return fetch('/api/v2/blog/authors-lookup?limit=50', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) setAuthorsLookup(d.data as LookupUser[]);
      })
      .catch(() => {
        /* keep existing authors */
      });
  }, [headers]);

  const loadList = useCallback((): Promise<void> => {
    const qs = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE) });
    if (q.trim()) qs.set('q', q.trim());
    if (visibility !== 'all') qs.set('visibility', visibility);
    return fetch(`/api/v2/admin/blogs?${qs.toString()}`, { headers })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) {
          setListError(typeof d.error === 'string' ? d.error : t('admin.blog_load_failed', 'Failed to load blog posts', 'Không tải được bài viết'));
          setPosts([]);
          setPagination(null);
          return;
        }
        setListError(null);
        setPosts(Array.isArray(d.data) ? (d.data as BlogPostItem[]) : []);
        setPagination((d.pagination as BlogPaginationMeta) ?? null);
      })
      .catch(() => {
        setListError(t('admin.blog_load_failed', 'Failed to load blog posts', 'Không tải được bài viết'));
        setPosts([]);
        setPagination(null);
      });
  }, [headers, page, q, visibility, t]);

  useEffect(() => {
    void loadTags();
    void loadOrganizations();
    void loadAuthors();
  }, [loadTags, loadOrganizations, loadAuthors]);

  useEffect(() => {
    if (mode === 'list') void loadList();
  }, [mode, loadList]);

  /* ---------- form helpers ---------- */

  const updateForm = useCallback((patch: Partial<BlogFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetForm = useCallback(() => {
    setForm(emptyForm(currentUsername));
    setAutoSlug(true);
    setSummaryOpen(false);
    setStudioError(null);
  }, [currentUsername]);

  const openAddStudio = useCallback(() => {
    setPost(null);
    resetForm();
    setAvailableQuery('');
    setChosenQuery('');
    setStudioTranslationsOpen(false);
    setMode('studio');
  }, [resetForm]);

  const applyPostToForm = useCallback((p: BlogPostItem) => {
    const baseTitle = p.base_title ?? p.title ?? '';
    const baseSummary = p.base_summary ?? p.summary ?? '';
    const baseContent = p.base_content ?? p.content ?? '';
    const parts = splitIsoParts(p.publish_after);
    const authorNames = Array.isArray(p.authors) ? p.authors.map((a) => a.username).filter(Boolean) : [];
    setPost(p);
    setForm({
      title: baseTitle,
      slug: p.slug ?? '',
      summary: baseSummary,
      content: baseContent,
      authors: authorNames.length > 0 ? authorNames : p.author ? [p.author] : [],
      organization_id: p.organization_id ?? null,
      is_global: Boolean(p.is_global),
      is_public: p.is_public ?? true,
      is_sticky: Boolean(p.is_sticky),
      publish_after_date: parts.date,
      publish_after_time: parts.time,
      og_image: p.og_image ?? '',
      tag_ids: Array.isArray(p.tags) ? p.tags.map((tg) => tg.id) : [],
    });
    setAutoSlug(false);
    setSummaryOpen(baseSummary.trim().length > 0);
    setStudioError(null);
  }, []);

  const openEditStudio = useCallback(
    async (id: number) => {
      setStudioError(null);
      try {
        const res = await fetch(`/api/v2/admin/blogs/${id}`, { headers });
        const d = await res.json();
        if (!res.ok || !d.data) {
          notify(typeof d.error === 'string' ? d.error : t('admin.blog_load_failed', 'Failed to load blog post', 'Không tải được bài viết'), true);
          return;
        }
        applyPostToForm(d.data as BlogPostItem);
        setMode('studio');
      } catch {
        notify(t('admin.blog_load_failed', 'Failed to load blog post', 'Không tải được bài viết'), true);
      }
    },
    [headers, notify, t, applyPostToForm]
  );

  const backToList = useCallback(() => {
    setMode('list');
    setStudioTranslationsOpen(false);
    setTagModalOpen(false);
  }, []);

  /* ---------- title / slug ---------- */

  const onTitleChange = useCallback(
    (value: string) => {
      setForm((prev) => {
        const next = { ...prev, title: value };
        if (!isEditing && autoSlug) next.slug = slugify(value);
        return next;
      });
    },
    [isEditing, autoSlug]
  );

  const onSlugChange = useCallback((value: string) => {
    setAutoSlug(false);
    setForm((prev) => ({ ...prev, slug: sanitizeSlugManual(value) }));
  }, []);

  const toggleAutoSlug = useCallback(() => {
    setAutoSlug((prev) => {
      const next = !prev;
      if (next && !isEditing) setForm((f) => ({ ...f, slug: slugify(f.title) }));
      return next;
    });
  }, [isEditing]);

  /* ---------- publish after ---------- */

  const onTodayClick = useCallback(() => {
    updateForm({ publish_after_date: getTodayParts().date });
  }, [updateForm]);

  const onNowClick = useCallback(() => {
    updateForm({ publish_after_time: getTodayParts().time });
  }, [updateForm]);

  /* ---------- tags ---------- */

  const chosenTags = useMemo(
    () => allTags.filter((tg) => form.tag_ids.includes(tg.id)),
    [allTags, form.tag_ids]
  );

  const availableTags = useMemo(() => {
    const query = availableQuery.trim().toLowerCase();
    return allTags
      .filter((tg) => !form.tag_ids.includes(tg.id))
      .filter(
        (tg) =>
          !query ||
          tg.name.toLowerCase().includes(query) ||
          (tg.name_vi ?? '').toLowerCase().includes(query) ||
          tg.slug.toLowerCase().includes(query)
      );
  }, [allTags, form.tag_ids, availableQuery]);

  const filteredChosenTags = useMemo(() => {
    const query = chosenQuery.trim().toLowerCase();
    return chosenTags.filter(
      (tg) =>
        !query ||
        tg.name.toLowerCase().includes(query) ||
        (tg.name_vi ?? '').toLowerCase().includes(query) ||
        tg.slug.toLowerCase().includes(query)
    );
  }, [chosenTags, chosenQuery]);

  const addTag = useCallback((id: number) => {
    setForm((prev) => (prev.tag_ids.includes(id) ? prev : { ...prev, tag_ids: [...prev.tag_ids, id] }));
  }, []);

  const removeTag = useCallback((id: number) => {
    setForm((prev) => ({ ...prev, tag_ids: prev.tag_ids.filter((x) => x !== id) }));
  }, []);

  const chooseAllTags = useCallback(() => {
    setForm((prev) => {
      const ids = new Set(prev.tag_ids);
      for (const tg of availableTags) ids.add(tg.id);
      return { ...prev, tag_ids: Array.from(ids) };
    });
  }, [availableTags]);

  const removeAllTags = useCallback(() => {
    setForm((prev) => ({ ...prev, tag_ids: [] }));
  }, []);

  const createTag = useCallback(async () => {
    const name = tagDraft.name.trim();
    if (!name) return;
    setTagSaving(true);
    try {
      const payload: { name: string; name_vi?: string; slug?: string } = { name };
      if (tagDraft.name_vi.trim()) payload.name_vi = tagDraft.name_vi.trim();
      if (tagDraft.slug.trim()) payload.slug = sanitizeSlugManual(tagDraft.slug.trim());
      const res = await fetch('/api/v2/admin/blog-tags', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok || !d.data) {
        notify(typeof d.error === 'string' ? d.error : t('admin.blog_tag_create_failed', 'Failed to create tag', 'Không tạo được thẻ'), true);
        return;
      }
      const created = d.data as BlogTagItem;
      await loadTags();
      setForm((prev) => (prev.tag_ids.includes(created.id) ? prev : { ...prev, tag_ids: [...prev.tag_ids, created.id] }));
      // Ensure the newly created tag is selectable immediately even if list refresh raced.
      setAllTags((prev) => (prev.some((tg) => tg.id === created.id) ? prev : [...prev, created]));
      setTagDraft({ name: '', name_vi: '', slug: '' });
      setTagModalOpen(false);
      notify(t('admin.blog_tag_created', 'Tag created', 'Đã tạo thẻ'));
    } catch {
      notify(t('admin.blog_tag_create_failed', 'Failed to create tag', 'Không tạo được thẻ'), true);
    } finally {
      setTagSaving(false);
    }
  }, [tagDraft, headers, notify, t, loadTags]);

  /* ---------- save ---------- */

  const buildPayload = useCallback(() => {
    const tags = chosenTags.map((tg) => tg.name);
    const publish_after = combinePublishAfter(form.publish_after_date, form.publish_after_time);
    const payload: Record<string, unknown> = {
      title: form.title.trim(),
      slug: form.slug.trim(),
      summary: form.summary,
      content: form.content,
      authors: form.authors.length > 0 ? form.authors : currentUsername ? [currentUsername] : [],
      organization_id: form.organization_id,
      is_global: form.is_global,
      is_public: form.is_public,
      is_sticky: form.is_sticky,
      og_image: form.og_image.trim(),
      tags,
    };
    if (publish_after) payload['publish_after'] = publish_after;
    return payload;
  }, [form, chosenTags, currentUsername]);

  const savePost = useCallback(
    async (saveMode: SaveMode) => {
      setStudioError(null);
      if (!form.title.trim()) {
        setStudioError(t('admin.blog_title_required', 'Post title is required', 'Tiêu đề bài viết là bắt buộc'));
        return;
      }
      setSaving(true);
      try {
        const payload = buildPayload();
        const current = post;
        payload.expected_id=current?.id;
        if(!confirmRename(current?.slug,String(payload.slug??current?.slug??''),lang==='vi'))return;
        const url = current ? `/api/v2/admin/blogs/${current.id}` : '/api/v2/admin/blogs';
        const res = await fetch(url, {
          method: current ? 'PUT' : 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = res.status===409?conflictMessage(lang==='vi'):typeof d.error === 'string' ? d.error : t('admin.blog_save_failed', 'Failed to save blog post', 'Không lưu được bài viết');
          setStudioError(msg);
          notify(msg, true);
          return;
        }
        const saved = (d.data ?? {}) as Partial<BlogPostItem> & { id?: number; slug?: string };
        const savedId = saved.id ?? current?.id ?? null;

        if (saveMode === 'add_another') {
          notify(t('admin.blog_saved_add_another', 'Saved. Add another post.', 'Đã lưu. Thêm bài khác.'));
          resetForm();
          setPost(null);
          setMode('studio');
        } else if (saveMode === 'continue') {
          notify(t('admin.blog_saved_continue', 'Saved. Continue editing.', 'Đã lưu. Tiếp tục chỉnh sửa.'));
          if (savedId !== null) {
            await openEditStudio(savedId);
          }
        } else {
          notify(t('admin.blog_saved', 'Saved', 'Đã lưu'));
          backToList();
        }
        await loadList();
      } catch {
        const msg = t('admin.blog_save_failed', 'Failed to save blog post', 'Không lưu được bài viết');
        setStudioError(msg);
        notify(msg, true);
      } finally {
        setSaving(false);
      }
    },
    [lang, form.title, buildPayload, post, headers, notify, t, resetForm, openEditStudio, backToList, loadList]
  );

  /* ---------- delete ---------- */

  const deletePost = useCallback(
    async (target: BlogPostItem) => {
      if (!confirm(t('admin.blog_confirm_delete', `Delete blog post "${target.title}"?`, `Xoá bài viết "${target.title}"?`))) return;
      try {
        const res = await fetch(`/api/v2/admin/blogs/${target.id}`, { method: 'DELETE', headers });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          notify(typeof d.error === 'string' ? d.error : t('admin.blog_delete_failed', 'Failed to delete blog post', 'Không xoá được bài viết'), true);
          return;
        }
        notify(t('admin.blog_deleted', 'Blog post deleted', 'Đã xoá bài viết'));
        await loadList();
      } catch {
        notify(t('admin.blog_delete_failed', 'Failed to delete blog post', 'Không xoá được bài viết'), true);
      }
    },
    [headers, notify, t, loadList]
  );

  /* ---------- shared render helpers ---------- */

  const orgBadge = (p: BlogPostItem) => {
    if (p.organization) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 max-w-full truncate">
          <Building2 className="w-3 h-3 shrink-0" />
          <span className="truncate">{p.organization.name}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-slate-400">
        {t('admin.blog_sitewide', 'Site-wide', 'Toàn trang')}
      </span>
    );
  };

  // Render

  /* ---------------- STUDIO MODE ---------------- */
  if (mode === 'studio') {
    return (
      <div className="w-full min-w-0 max-w-full space-y-5">
        {/* Studio header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 dark:border-white/10 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={backToList}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('admin.blog_back_to_list', 'Back', 'Quay lại')}</span>
            </button>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {isEditing
                ? t('admin.blog_change_post', 'Change blog post', 'Sửa bài viết')
                : t('admin.blog_add_post', 'Add blog post', 'Thêm bài viết')}
            </h2>
          </div>

          {isEditing && (
            <button
              type="button"
              onClick={() => setStudioTranslationsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t('admin.blog_manage_translations', 'Manage Translations (VI / EN)', 'Quản lý bản dịch (VI / EN)')}</span>
            </button>
          )}
        </div>

        {studioError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold break-words">
            {studioError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void savePost('close');
          }}
          className="space-y-5"
        >
          {/* Title + Slug */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('admin.blog_post_title', 'Post title', 'Tiêu đề bài viết')}
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => onTitleChange(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('admin.blog_slug', 'Slug', 'Slug')}
                </label>
                <button
                  type="button"
                  onClick={toggleAutoSlug}
                  aria-pressed={autoSlug}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                    autoSlug
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-slate-400 border-slate-900/15 dark:border-white/15'
                  }`}
                >
                  {autoSlug && <Check className="w-3 h-3" />}
                  {t('admin.blog_auto', 'Auto', 'Tự động')}
                </button>
              </div>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => onSlugChange(e.target.value)}
                pattern={`${SLUG_PATTERN}+`}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="w-full min-w-0 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
              />
<Shortname prefix="/blog/" original={post?.slug} value={form.slug} />
              <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-400 font-mono">[a-z0-9-_]</p>
            </div>
          </section>

          {/* Authors + Organization */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
            <div className="min-w-0">
              <SearchableUserMultiSelect
                label={t('admin.blog_authors', 'Authors', 'Tác giả')}
                selected={form.authors}
                onChange={(next) => updateForm({ authors: next })}
                availableUsers={authorsLookup}
                placeholder={t('admin.blog_search_authors', 'Search user by username...', 'Tìm tác giả...')}
              />
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('admin.blog_organization', 'Organization', 'Tổ chức')}
              </label>
              <select
                value={form.organization_id ?? ''}
                onChange={(e) => updateForm({ organization_id: e.target.value === '' ? null : Number(e.target.value) })}
                className="w-full min-w-0 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
              >
                <option value="">{t('admin.blog_org_sitewide', 'Site-wide (no organization)', 'Toàn trang (không tổ chức)')}</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Flags */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40 transition">
                <input
                  type="checkbox"
                  checked={form.is_global}
                  onChange={(e) => updateForm({ is_global: e.target.checked })}
                  className="rounded accent-pink-600 w-4 h-4"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('admin.blog_global', 'Global post', 'Bài viết toàn cục')}</span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40 transition">
                <input
                  type="checkbox"
                  checked={form.is_public}
                  onChange={(e) => updateForm({ is_public: e.target.checked })}
                  className="rounded accent-pink-600 w-4 h-4"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('admin.blog_public', 'Public visibility', 'Hiển thị công khai')}</span>
              </label>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40 transition">
                <input
                  type="checkbox"
                  checked={form.is_sticky}
                  onChange={(e) => updateForm({ is_sticky: e.target.checked })}
                  className="rounded accent-pink-600 w-4 h-4"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('admin.blog_sticky', 'Sticky', 'Ghim')}</span>
              </label>
            </div>
          </section>

          {/* Publish after */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-3 shadow-xs">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.blog_publish_after', 'Publish after', 'Xuất bản sau')}
            </label>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t('admin.blog_date', 'Date', 'Ngày')}</span>
                <input
                  type="date"
                  value={form.publish_after_date}
                  onChange={(e) => updateForm({ publish_after_date: e.target.value })}
                  className="bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={onTodayClick}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {t('admin.blog_today')}
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t('admin.blog_time', 'Time', 'Giờ')}</span>
                <input
                  type="time"
                  value={form.publish_after_time}
                  onChange={(e) => updateForm({ publish_after_time: e.target.value })}
                  className="bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={onNowClick}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {t('admin.blog_now')}
              </button>
            </div>
          </section>

          {/* Tags dual-pane */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                {t('admin.blog_tags', 'Tags', 'Thẻ')}
              </label>
              <button
                type="button"
                onClick={() => setTagModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-bold border border-rose-500/25 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                {t('admin.blog_add_tag')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
              {/* Available tags */}
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 min-w-0 flex flex-col">
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-900/10 dark:border-white/10">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                    {t('admin.blog_available_tags')}
                  </span>
                  <button
                    type="button"
                    onClick={chooseAllTags}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                  >
                    {t('admin.blog_choose_all')}
                  </button>
                </div>
                <div className="p-2 border-b border-slate-900/10 dark:border-white/10">
                  <div className="inline-flex items-center gap-1.5 w-full px-2 py-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={availableQuery}
                      onChange={(e) => setAvailableQuery(e.target.value)}
                      placeholder={t('admin.blog_filter_tags', 'Filter tags...', 'Lọc thẻ...')}
                      className="w-full min-w-0 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                  {availableTags.length === 0 ? (
                    <p className="px-2 py-3 text-[11px] text-slate-400 dark:text-slate-400 italic">{t('admin.blog_no_tags', 'No tags', 'Không có thẻ')}</p>
                  ) : (
                    availableTags.map((tg) => (
                      <button
                        key={tg.id}
                        type="button"
                        onClick={() => addTag(tg.id)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-rose-500/10 text-slate-700 dark:text-slate-300 transition cursor-pointer min-w-0"
                      >
                        <span className="truncate min-w-0">{tg.name_vi && lang === 'vi' ? tg.name_vi : tg.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 truncate shrink-0">{tg.slug}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Chosen tags */}
              <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 min-w-0 flex flex-col">
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-900/10 dark:border-white/10">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                    {t('admin.blog_chosen_tags')}
                  </span>
                  <button
                    type="button"
                    onClick={removeAllTags}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                  >
                    {t('admin.blog_remove_all')}
                  </button>
                </div>
                <div className="p-2 border-b border-slate-900/10 dark:border-white/10">
                  <div className="inline-flex items-center gap-1.5 w-full px-2 py-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={chosenQuery}
                      onChange={(e) => setChosenQuery(e.target.value)}
                      placeholder={t('admin.blog_filter_tags', 'Filter tags...', 'Lọc thẻ...')}
                      className="w-full min-w-0 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredChosenTags.length === 0 ? (
                    <p className="px-2 py-3 text-[11px] text-slate-400 dark:text-slate-400 italic">{t('admin.blog_no_chosen', 'No tags chosen', 'Chưa chọn thẻ')}</p>
                  ) : (
                    filteredChosenTags.map((tg) => (
                      <button
                        key={tg.id}
                        type="button"
                        onClick={() => removeTag(tg.id)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-rose-500/10 text-slate-700 dark:text-slate-300 transition cursor-pointer min-w-0"
                      >
                        <span className="truncate min-w-0">{tg.name_vi && lang === 'vi' ? tg.name_vi : tg.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 truncate shrink-0">{tg.slug}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Post content */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-3 shadow-xs min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.blog_post_content', 'Post content', 'Nội dung bài viết')}
            </label>
            <div className="min-w-0">
              <MartorMarkdownEditor
                rows={12}
                value={form.content}
                onChange={(v) => updateForm({ content: v })}
                placeholder={t('admin.blog_content_placeholder', 'Write your post in Markdown...', 'Viết nội dung bằng Markdown...')}
              />
            </div>
          </section>

          {/* OpenGraph image */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-3 shadow-xs min-w-0">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.blog_og_image', 'OpenGraph image', 'Ảnh OpenGraph')}
            </label>
            <div className="flex flex-col sm:flex-row gap-3 min-w-0">
              <input
                type="text"
                value={form.og_image}
                onChange={(e) => updateForm({ og_image: e.target.value })}
                placeholder="https://... /media/... /avatars/..."
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="flex-1 min-w-0 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
              />
              {form.og_image.trim() && (
                <div className="shrink-0 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] overflow-hidden w-24 h-24">
                  <img
                    src={form.og_image.trim()}
                    alt={t('admin.blog_og_preview', 'OpenGraph preview', 'Xem trước OpenGraph')}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          </section>

          {/* Collapsible Summary */}
          <section className="p-4 sm:p-6 rounded-2xl tyyoj-glass space-y-3 shadow-xs min-w-0">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.blog_summary', 'Summary', 'Tóm tắt')}
              </label>
              <button
                type="button"
                onClick={() => setSummaryOpen((v) => !v)}
                aria-expanded={summaryOpen}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {summaryOpen ? t('admin.blog_hide') : t('admin.blog_show')}
              </button>
            </div>
            {summaryOpen && (
              <div className="min-w-0">
                <MartorMarkdownEditor
                  rows={4}
                  value={form.summary}
                  onChange={(v) => updateForm({ summary: v })}
                  placeholder={t('admin.blog_summary_placeholder', 'Short summary...', 'Tóm tắt ngắn...')}
                />
              </div>
            )}
          </section>

          {/* Footer actions */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 pb-4">
            <button
              type="button"
              onClick={backToList}
              className="px-4 py-2.5 rounded-xl border border-slate-900/15 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {t('admin.cancel')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void savePost('add_another')}
              className="px-4 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {t('admin.blog_save_add_another')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void savePost('continue')}
              className="px-4 py-2.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {t('admin.blog_save_continue')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-md shadow-pink-500/20 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? t('admin.blog_saving', 'Saving...', 'Đang lưu...') : t('admin.blog_save')}
            </button>
          </div>
        </form>

        {/* Edit-mode translation modal */}
        {isEditing && studioTranslationsOpen && post && (
          <TranslationModal
            isOpen={true}
            onClose={() => setStudioTranslationsOpen(false)}
            entityType="blog"
            entityId={post.slug}
            initialLang={lang}
            existingTranslations={translationEntries(post)}
            onSuccess={() => {
              notify(t('admin.blog_translation_saved', 'Translation updated successfully', 'Đã cập nhật bản dịch'));
            }}
          />
        )}

        {/* Inline tag creation modal */}
        <ModalOverlay
          isOpen={tagModalOpen}
          onClose={() => setTagModalOpen(false)}
          containerClassName="max-w-md"
          backdropClass="bg-black/60 backdrop-blur-xs"
        >
            <div className="w-full rounded-2xl tyyoj-glass-modal p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Tag className="w-4 h-4 text-rose-500" />
                  {t('admin.blog_add_tag')}
                </h3>
                <button type="button" onClick={() => setTagModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer" aria-label={t('admin.cancel')}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('admin.blog_tag_name', 'Name', 'Tên')}
                  </label>
                  <input
                    type="text"
                    required
                    value={tagDraft.name}
                    onChange={(e) => setTagDraft((d) => ({ ...d, name: e.target.value }))}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('admin.blog_tag_name_vi', 'Name (VI)', 'Tên (VI)')} <span className="text-slate-400">{t('admin.optional', 'optional', 'tuỳ chọn')}</span>
                  </label>
                  <input
                    type="text"
                    value={tagDraft.name_vi}
                    onChange={(e) => setTagDraft((d) => ({ ...d, name_vi: e.target.value }))}
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('admin.blog_tag_slug', 'Slug', 'Slug')} <span className="text-slate-400">{t('admin.optional', 'optional', 'tuỳ chọn')}</span>
                  </label>
                  <input
                    type="text"
                    value={tagDraft.slug}
                    onChange={(e) => setTagDraft((d) => ({ ...d, slug: e.target.value }))}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTagModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 text-xs font-semibold cursor-pointer"
                >
                  {t('admin.cancel')}
                </button>
                <button
                  type="button"
                  disabled={tagSaving || !tagDraft.name.trim()}
                  onClick={() => void createTag()}
                  className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {tagSaving ? t('admin.blog_saving', 'Saving...', 'Đang lưu...') : t('admin.blog_add_tag')}
                </button>
              </div>
            </div>
        </ModalOverlay>
      </div>
    );
  }

  /* ---------------- LIST MODE ---------------- */
  return (
    <div className="w-full min-w-0 max-w-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.blogs')}</h2>
        <button
          type="button"
          onClick={openAddStudio}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t('admin.blog_add_post', 'Add blog post', 'Thêm bài viết')}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center p-3 rounded-2xl tyyoj-glass">
        <div className="inline-flex items-center gap-1.5 flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={t('admin.blog_search', 'Search posts...', 'Tìm bài viết...')}
            className="w-full min-w-0 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
        <select
          value={visibility}
          onChange={(e) => {
            setVisibility(e.target.value as BlogVisibilityFilter);
            setPage(1);
          }}
          className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
        >
          {VISIBILITY_OPTIONS.map((v) => (
            <option key={v} value={v}>
              {visibilityLabel(v, t)}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl tyyoj-glass overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_title', 'Title', 'Tiêu đề')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_authors', 'Authors', 'Tác giả')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_organization', 'Organization', 'Tổ chức')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_global', 'Global', 'Toàn cục')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_public', 'Public', 'Công khai')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_sticky', 'Sticky', 'Ghim')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('admin.blog_col_publish_after', 'Publish After', 'Xuất bản sau')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
              {listError ? (
                <tr>
                  <td colSpan={8} className="py-8 px-4 text-center text-rose-600 dark:text-rose-400">
                    {listError}
                  </td>
                </tr>
              ) : posts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 px-4 text-center text-slate-400 dark:text-slate-400">
                    {t('admin.blog_empty', 'No blog posts found.', 'Không tìm thấy bài viết.')}
                  </td>
                </tr>
              ) : (
                posts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                    <td className="py-3 px-4 min-w-0 max-w-[280px]">
                      <div className="font-medium text-slate-900 dark:text-white truncate" title={p.title}>
                        {p.title}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 dark:text-slate-400 truncate" title={p.slug}>
                        {p.slug}
                      </div>
                    </td>
                    <td className="py-3 px-4 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(p.authors ?? []).map((a) => (
                          <span key={a.id} className="inline-flex items-center gap-1 min-w-0" title={a.username}>
                            <UserAvatar username={a.username} avatarUrl={a.avatar_url} size="xs" />
                            <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[90px]">{a.username}</span>
                          </span>
                        ))}
                        {(!p.authors || p.authors.length === 0) && p.author && (
                          <span className="inline-flex items-center gap-1 min-w-0" title={p.author}>
                            <UserAvatar username={p.author} avatarUrl={p.author_avatar} size="xs" />
                            <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[90px]">{p.author}</span>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 min-w-0">{orgBadge(p)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{flagCell(p.is_global)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{flagCell(p.is_public)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{flagCell(p.is_sticky)}</td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-500 dark:text-slate-400">{formatDateTime(p.publish_after)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={() => void openEditStudio(p.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                        >
                          {t('admin.edit', 'Edit', 'Sửa')}
                        </button>
                        <Link
                          to={`/blog/${p.slug}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-[11px] font-semibold"
                        >
                          <Eye className="w-3 h-3" />
                          {t('admin.view', 'View', 'Xem')}
                        </Link>
                        <button
                          type="button"
                          onClick={() => setTranslationPost(p)}
                          className="px-2.5 py-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[11px] font-semibold cursor-pointer"
                        >
                          {t('admin.translations', 'Translations', 'Bản dịch')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deletePost(p)}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 text-[11px] font-semibold cursor-pointer"
                        >
                          {t('admin.delete', 'Delete', 'Xoá')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <PaginationBar
        page={page}
        hasNext={Boolean(pagination?.has_next)}
        onPageChange={(next) => setPage(next)}
        prevLabel={t('admin.pagination_prev', 'Previous', 'Trước')}
        nextLabel={t('admin.pagination_next', 'Next', 'Sau')}
      />

      {/* List-mode translation modal */}
      {translationPost && (
        <TranslationModal
          isOpen={true}
          onClose={() => setTranslationPost(null)}
          entityType="blog"
          entityId={translationPost.slug}
          initialLang={lang}
          existingTranslations={translationEntries(translationPost)}
          onSuccess={() => {
            notify(t('admin.blog_translation_saved', 'Translation updated successfully', 'Đã cập nhật bản dịch'));
            void loadList();
          }}
        />
      )}
    </div>
  );
};

export default AdminBlogPanel;
