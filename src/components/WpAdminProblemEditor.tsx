import {confirmRename, conflictMessage} from '../utils/shortnames';
import { Shortname } from '../components/Shortname';
/**
 * @file Full admin problem metadata editor (limits, visibility policies, compilers, roles, bans).
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Database,
  Calendar,
  Clock,
  FileText,
  FolderOpen,
  Plus,
  X,
  CheckSquare,
  AlertCircle,
  Shield,
  Tag,
  Globe,
  Lock,
} from 'lucide-react';
import { DifficultyRatingBadge } from './DifficultyRatingBadge';
import { ProblemRatingSlider } from './ProblemRatingSlider';
import { MartorMarkdownEditor } from './MartorMarkdownEditor';
import { MediaLibraryPickerModal } from './MediaLibraryPickerModal';
import { SearchableUserMultiSelect, LookupUser } from './SearchableUserMultiSelect';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { canUploadMedia as canUploadMediaPerm } from '../utils/permissions';
import {
  classifyProblemVisibility,
  formatLocalDateTimeParts,
  localDateTimePartsToOffsetIso,
} from '../utils/publishDate';

interface OrganizationItem {
  id: number;
  slug: string;
  name: string;
}

interface ProblemGroupItem {
  id: number;
  name: string;
}

export interface WpProblemFormState {
  code: string;
  name: string;
  description: string;
  difficulty_rating: number | null;
  is_public: boolean;
  is_manually_managed: boolean;
  allow_view_feedback: boolean;
  allow_full_markdown: boolean;
  publish_date_part: string;
  publish_time_part: string;
  authors: string[];
  curators: string[];
  testers: string[];
  is_organization_private: boolean;
  organization_id: number | null;
  submission_source_visibility: string;
  testcase_visibility: string;
  testcase_result_visibility: string;
  pdf_url: string;
  source: string;
  license: string;
  problem_types: string[];
  problem_group: string;
  problem_tags: string[];
  points: number;
  partial_points: boolean;
  short_circuit: boolean;
  time_limit: number;
  memory_limit: number;
  allowed_languages: string[];
  banned_users: string[];
}

const DEFAULT_PROBLEM_TYPES = [
  'dp',
  'graphs',
  'math',
  'greedy',
  'data-structures',
  'strings',
  'geometry',
  'number-theory',
  'implementation',
  'binary-search',
  'combinatorics',
  'trees',
];

const ALL_LANGUAGES = [
  { key: 'CPP14', label: 'C++14 (GCC 14)' },
  { key: 'cpp_themis', label: 'C++ Themis (C++14)' },
  { key: 'C11', label: 'C11 (GCC 14)' },
  { key: 'PAS', label: 'Free Pascal (.pas)' },
  { key: 'PP', label: 'Free Pascal (.pp)' },
  { key: 'PY3', label: 'Python 3 (3.13)' },
  { key: 'JAVA', label: 'Java 21 (OpenJDK)' },
];

const LICENSES = ['', 'AGPL-3.0', 'CC-BY-SA-4.0', 'CC-BY-4.0', 'MIT', 'Public Domain'];

interface WpAdminProblemEditorProps {
  editCode?: string | null;
  token: string;
  currentUsername?: string;
  onCancel: () => void;
  onSaved: (message: string, savedCode?: string) => void;
}

export const WpAdminProblemEditor: React.FC<WpAdminProblemEditorProps> = ({
  editCode = null,
  token,
  currentUsername,
  onCancel,
  onSaved,
}) => {
  const { t, lang } = useI18n();
  const [identity,setIdentity]=useState<{id:number;uid?:string}>();
  const { user } = useAuth();
  const canUploadMedia = canUploadMediaPerm(token, user);
  const isEditing = Boolean(editCode);
  const initialDate = formatLocalDateTimeParts();

  const [form, setForm] = useState<WpProblemFormState>({
    code: '',
    name: '',
    description: '',
    difficulty_rating: null,
    is_public: false,
    is_manually_managed: false,
    allow_view_feedback: true,
    allow_full_markdown: false,
    publish_date_part: initialDate.date,
    publish_time_part: initialDate.time,
    authors: currentUsername ? [currentUsername] : [],
    curators: [],
    testers: [],
    is_organization_private: false,
    organization_id: null,
    submission_source_visibility: 'global',
    testcase_visibility: 'case_verdict_only',
    testcase_result_visibility: 'all',
    pdf_url: '',
    source: '',
    license: '',
    problem_types: [],
    problem_group: '',
    problem_tags: [],
    points: 100,
    partial_points: true,
    short_circuit: false,
    time_limit: 1.0,
    memory_limit: 65536,
    allowed_languages: ALL_LANGUAGES.map((l) => l.key),
    banned_users: [],
  });

  const [usersLookup, setUsersLookup] = useState<LookupUser[]>([]);
  const [orgsList, setOrgsList] = useState<OrganizationItem[]>([]);
  const [groupsList, setGroupsList] = useState<ProblemGroupItem[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [showPdfPicker, setShowPdfPicker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishNowAnchorIso, setPublishNowAnchorIso] = useState<string | null>(() =>
    isEditing ? null : new Date(Date.now() - 1000).toISOString(),
  );

  const rawLiveVisibility = classifyProblemVisibility(form);
  const liveVisibility =
    publishNowAnchorIso && rawLiveVisibility === 'scheduled' ? 'public' : rawLiveVisibility;

  const handleSetPublishNow = () => {
    const now = new Date();
    const parts = formatLocalDateTimeParts(now);
    setPublishNowAnchorIso(new Date(now.getTime() - 1000).toISOString());
    setForm((prev) => ({
      ...prev,
      publish_date_part: parts.date,
      publish_time_part: parts.time,
    }));
  };

  useEffect(() => {
    const headers = { Authorization: `Bearer ${token}` };

    fetch('/api/v2/admin/users/lookup', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setUsersLookup(d.data);
      })
      .catch(() => {});

    fetch('/api/v2/admin/organizations', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setOrgsList(d.data);
      })
      .catch(() => {});

    fetch('/api/v2/admin/problem-groups', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setGroupsList(d.data);
      })
      .catch(() => {});

    if (editCode) {
      fetch(`/api/v2/admin/problem/${editCode}`, { headers })
        .then((r) => r.json())
        .then((res) => {
          if (res.data) {
            const p = res.data;
            setIdentity(p);
            const loadedParts = formatLocalDateTimeParts(p.publish_date);
            setPublishNowAnchorIso(null);
            setForm({
              code: p.code || editCode,
              name: p.name || '',
              description: p.description || '',
              difficulty_rating:
                typeof p.difficulty_rating === 'number' && p.difficulty_rating > 0
                  ? p.difficulty_rating
                  : null,
              is_public: p.is_public ?? false,
              is_manually_managed: p.is_manually_managed ?? false,
              allow_view_feedback: p.allow_view_feedback ?? true,
              allow_full_markdown: p.allow_full_markdown ?? false,
              publish_date_part: loadedParts.date,
              publish_time_part: loadedParts.time,
              authors: p.authors || [],
              curators: p.curators || [],
              testers: p.testers || [],
              is_organization_private: p.is_organization_private ?? false,
              organization_id: p.organization_id ?? null,
              submission_source_visibility: p.submission_source_visibility || 'global',
              testcase_visibility:
                p.testcase_visibility === 'everyone'
                  ? 'full_detail'
                  : p.testcase_visibility === 'authors' || p.testcase_visibility === 'hidden'
                    ? 'summary_only'
                    : p.testcase_visibility || 'case_verdict_only',
              testcase_result_visibility: p.testcase_result_visibility || 'all',
              pdf_url: p.pdf_url || '',
              source: p.source || '',
              license: p.license || '',
              problem_types: p.problem_types || [],
              problem_group: p.problem_group || '',
              problem_tags: p.problem_tags || [],
              points: p.points ?? 100,
              partial_points: p.partial_points ?? true,
              short_circuit: p.short_circuit ?? false,
              time_limit: p.time_limit ?? 1.0,
              memory_limit: p.memory_limit ?? 65536,
              allowed_languages: p.allowed_languages || ALL_LANGUAGES.map((l) => l.key),
              banned_users: p.banned_users || [],
            });
          }
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [editCode, token]);

  const pdfValid =
    !form.pdf_url.trim() ||
    form.pdf_url.trim().startsWith('https://') ||
    form.pdf_url.trim().startsWith('http://') ||
    form.pdf_url.trim().startsWith('/media/');

  const toggleType = (typeKey: string) => {
    setForm((prev) => ({
      ...prev,
      problem_types: prev.problem_types.includes(typeKey)
        ? prev.problem_types.filter((t) => t !== typeKey)
        : [...prev.problem_types, typeKey],
    }));
  };

  const addTag = () => {
    const clean = newTagInput.trim();
    if (!clean || form.problem_tags.includes(clean)) {
      setNewTagInput('');
      return;
    }
    setForm((prev) => ({ ...prev, problem_tags: [...prev.problem_tags, clean] }));
    setNewTagInput('');
  };

  const removeTag = (tag: string) => {
    setForm((prev) => ({
      ...prev,
      problem_tags: prev.problem_tags.filter((tg) => tg !== tag),
    }));
  };

  const toggleLanguage = (langKey: string) => {
    setForm((prev) => ({
      ...prev,
      allowed_languages: prev.allowed_languages.includes(langKey)
        ? prev.allowed_languages.filter((l) => l !== langKey)
        : [...prev.allowed_languages, langKey],
    }));
  };

  const allLangsChecked = ALL_LANGUAGES.every((l) => form.allowed_languages.includes(l.key));

  const toggleAllLanguages = () => {
    setForm((prev) => ({
      ...prev,
      allowed_languages: allLangsChecked ? [] : ALL_LANGUAGES.map((l) => l.key),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!pdfValid) {
      setErrorMsg('PDF statement URL must be empty or start with https://, http://, or /media/.');
      return;
    }

    if(!confirmRename(editCode,form.code,lang==='vi'))return;
    setSaving(true);
    try {
      const isoPublishDate =
        publishNowAnchorIso ??
        localDateTimePartsToOffsetIso(form.publish_date_part, form.publish_time_part);

      const difficultyRating =
        form.difficulty_rating !== null &&
        Number.isFinite(form.difficulty_rating) &&
        form.difficulty_rating > 0
          ? Math.max(1, Math.min(4000, Math.round(form.difficulty_rating)))
          : null;

      const payload = {
        expected_id:isEditing?identity?.id:undefined,expected_uid:identity?.uid,
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description,
        difficulty_rating: difficultyRating,
        is_public: form.is_public,
        is_manually_managed: form.is_manually_managed,
        allow_view_feedback: form.allow_view_feedback,
        allow_full_markdown: form.allow_full_markdown,
        publish_date: isoPublishDate,
        authors: form.authors,
        curators: form.curators,
        testers: form.testers,
        is_organization_private: form.is_organization_private,
        organization_id: form.organization_id ? Number(form.organization_id) : null,
        submission_source_visibility: form.submission_source_visibility,
        testcase_visibility: form.testcase_visibility,
        testcase_result_visibility: form.testcase_result_visibility,
        pdf_url: form.pdf_url.trim(),
        source: form.source.trim(),
        license: form.license.trim(),
        problem_types: form.problem_types,
        problem_group: form.problem_group.trim(),
        problem_tags: form.problem_tags,
        points: Number(form.points),
        partial_points: form.partial_points,
        short_circuit: form.short_circuit,
        time_limit: Number(form.time_limit),
        memory_limit: Number(form.memory_limit),
        allowed_languages: form.allowed_languages,
        banned_users: form.banned_users,
      };

      const url = isEditing
        ? `/api/v2/admin/problem/${editCode}`
        : '/api/v2/admin/problems';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(()=>({}));
      if(res.status===409){setErrorMsg(conflictMessage(lang==='vi'));return};
      if (res.ok) {
        onSaved(
          d.message || (isEditing ? 'Problem updated successfully' : 'Problem created successfully'),
          d.code || form.code.trim(),
        );
      } else {
        setErrorMsg(d.error || 'Failed to save problem');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while saving problem');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="tyyoj-glass p-8 rounded-2xl text-center text-sm text-slate-600 dark:text-slate-300">
        {t('admin.loading_workspace')} <span className="font-mono font-bold">{editCode}</span>...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top Sticky Action Bar (Single Unified Save Control) */}
      <div className="sticky top-14 z-20 tyyoj-glass-header flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('wpadmin.cancel')}
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-medium text-slate-900 dark:text-white truncate">
              {isEditing ? `${t('wpadmin.edit_problem')}: ${editCode}` : t('admin.add_problem')}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isEditing && editCode && (
            <Link
              to={`/admin/problems/${editCode}/data`}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg border border-emerald-500/35 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
            >
              <Database className="w-4 h-4" />
              {t('admin.edit_data')}
            </Link>
          )}
          <button
            type="submit"
            disabled={saving || !pdfValid}
            className="tyyoj-btn-primary inline-flex items-center gap-2 px-5 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? '...' : isEditing ? t('wpadmin.save_problem') : t('wpadmin.create_problem')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. General & Publishing */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            1. {t('wpadmin.general_publishing')}
          </h3>
          {liveVisibility === 'public' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
              <Globe className="w-3.5 h-3.5" />
              <span>{t('wpadmin.vis_live_public')}</span>
            </span>
          )}
          {liveVisibility === 'scheduled' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-200">
              <Clock className="w-3.5 h-3.5" />
              <span>{t('wpadmin.vis_live_scheduled')}</span>
            </span>
          )}
          {liveVisibility === 'org_private' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300">
              <Shield className="w-3.5 h-3.5" />
              <span>{t('wpadmin.vis_live_org_private')}</span>
            </span>
          )}
          {liveVisibility === 'private' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300">
              <Lock className="w-3.5 h-3.5" />
              <span>{t('wpadmin.vis_live_private')}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.code')} *
            </label>
            <input
              type="text"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="e.g. aplusb"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-900/[0.03] dark:bg-white/[0.03] disabled:opacity-60 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
            />
<Shortname prefix="/problem/" original={editCode} value={form.code} uid={identity?.uid}/>
            <p className="text-[11px] text-slate-400 mt-1">{t('wpadmin.code_hint')}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.name')} *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. A Plus B"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {(
            [
              { key: 'is_public', label: t('wpadmin.is_public') },
              { key: 'is_manually_managed', label: t('wpadmin.is_manually_managed') },
              { key: 'allow_view_feedback', label: t('wpadmin.allow_view_feedback') },
              { key: 'allow_full_markdown', label: t('wpadmin.allow_full_markdown') },
            ] as const
          ).map((chk) => (
            <label
              key={chk.key}
              className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40 transition"
            >
              <input
                type="checkbox"
                checked={Boolean(form[chk.key])}
                onChange={(e) => setForm({ ...form, [chk.key]: e.target.checked })}
                className="rounded accent-pink-600 w-4 h-4"
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{chk.label}</span>
              {chk.key === 'is_public' && (
                <span
                  className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                    liveVisibility === 'public'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : liveVisibility === 'scheduled'
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                        : liveVisibility === 'org_private'
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t(
                    liveVisibility === 'public'
                      ? 'admin.status_public'
                      : liveVisibility === 'scheduled'
                        ? 'admin.status_scheduled'
                        : liveVisibility === 'org_private'
                          ? 'admin.status_org_private'
                          : 'admin.status_private',
                  )}
                </span>
              )}
            </label>
          ))}
        </div>

        {/* Date of publishing */}
        <div className="pt-1">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wpadmin.publish_date')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={form.publish_date_part}
                onChange={(e) => {
                  setPublishNowAnchorIso(null);
                  setForm({ ...form, publish_date_part: e.target.value });
                }}
                className="bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="time"
                value={form.publish_time_part}
                onChange={(e) => {
                  setPublishNowAnchorIso(null);
                  setForm({ ...form, publish_time_part: e.target.value });
                }}
                className="bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setPublishNowAnchorIso(null);
                setForm({ ...form, publish_date_part: formatLocalDateTimeParts().date });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {t('wpadmin.today')}
            </button>
            <button
              type="button"
              onClick={handleSetPublishNow}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {t('wpadmin.now')}
            </button>
            {liveVisibility === 'scheduled' && (
              <button
                type="button"
                onClick={handleSetPublishNow}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer transition"
              >
                {t('wpadmin.publish_now_action')}
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            {t('wpadmin.publish_tz_local_hint')}
          </p>
        </div>
      </section>

      {/* 2. Difficulty (Nullable Unrated or Numeric Rating 1–4000) */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            2. {t('wpadmin.difficulty_section')}
          </h3>
          <DifficultyRatingBadge rating={form.difficulty_rating} size="lg" showTier />
        </div>

        <ProblemRatingSlider
          id="wpadmin-difficulty-rating"
          value={form.difficulty_rating}
          onChange={(next) => setForm({ ...form, difficulty_rating: next })}
        />

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          {t('wpadmin.difficulty_rating_hint')}
        </p>
      </section>

      {/* 3. Authors, Curators & Testers */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          3. {t('wpadmin.roles_section')}
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SearchableUserMultiSelect
            label={t('wpadmin.authors_label')}
            selected={form.authors}
            onChange={(next) => setForm({ ...form, authors: next })}
            availableUsers={usersLookup}
            chipTone="emerald"
          />
          <SearchableUserMultiSelect
            label={t('wpadmin.curators_label')}
            selected={form.curators}
            onChange={(next) => setForm({ ...form, curators: next })}
            availableUsers={usersLookup}
            chipTone="blue"
          />
          <SearchableUserMultiSelect
            label={t('wpadmin.testers_label')}
            selected={form.testers}
            onChange={(next) => setForm({ ...form, testers: next })}
            availableUsers={usersLookup}
            chipTone="purple"
          />
        </div>
      </section>

      {/* 4. Organization & Access Visibility */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          4. {t('wpadmin.org_visibility_section')}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_organization_private}
              onChange={(e) => setForm({ ...form, is_organization_private: e.target.checked })}
              className="rounded accent-pink-600 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('wpadmin.org_private')}
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.organization')}
            </label>
            <select
              value={form.organization_id ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  organization_id: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
            >
              <option value="">{t('wpadmin.none_org')}</option>
              {orgsList.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.slug})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.source_vis')}
            </label>
            <select
              value={form.submission_source_visibility}
              onChange={(e) => setForm({ ...form, submission_source_visibility: e.target.value })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              <option value="global">{t('wpadmin.source_vis_global')}</option>
              <option value="always">{t('wpadmin.source_vis_always')}</option>
              <option value="after_ac">{t('wpadmin.source_vis_after_ac')}</option>
              <option value="hidden">{t('wpadmin.source_vis_hidden')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.tc_vis')}
            </label>
            <select
              value={form.testcase_visibility}
              onChange={(e) => setForm({ ...form, testcase_visibility: e.target.value })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              <option value="case_verdict_only">{t('wpadmin.tc_vis_case_verdict_only')}</option>
              <option value="subtask_only">{t('wpadmin.tc_vis_subtask_only')}</option>
              <option value="summary_only">{t('wpadmin.tc_vis_summary_only')}</option>
              <option value="full_detail">{t('wpadmin.tc_vis_full_detail')}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.tc_res_vis')}
            </label>
            <select
              value={form.testcase_result_visibility}
              onChange={(e) => setForm({ ...form, testcase_result_visibility: e.target.value })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              <option value="all">{t('wpadmin.tc_res_all')}</option>
              <option value="summary">{t('wpadmin.tc_res_summary')}</option>
              <option value="hidden">{t('wpadmin.tc_vis_hidden')}</option>
            </select>
          </div>
        </div>
      </section>

      {/* 5. PDF Statement, Source & License */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          5. {t('wpadmin.pdf_source_section')}
        </h3>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('wpadmin.pdf_url')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[240px] flex items-center gap-2 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2">
              <FileText className="w-4 h-4 text-rose-500 shrink-0" />
              <input
                type="text"
                value={form.pdf_url}
                onChange={(e) => setForm({ ...form, pdf_url: e.target.value })}
                placeholder="/media/sample_statement.pdf or https://..."
                className="w-full bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            {canUploadMedia && (
              <button
                type="button"
                onClick={() => setShowPdfPicker(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-pink-500" />
                <span>{t('wpadmin.pick_from_media')}</span>
              </button>
            )}
          </div>
          <p className={`text-[11px] mt-1 ${pdfValid ? 'text-slate-400' : 'text-rose-500 font-semibold'}`}>
            {t('wpadmin.pdf_hint')}
          </p>
          <MediaLibraryPickerModal
            isOpen={showPdfPicker}
            onClose={() => setShowPdfPicker(false)}
            initialFilter="pdf"
            onSelect={(item) => setForm((prev) => ({ ...prev, pdf_url: item.relative_url }))}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.source')}
            </label>
            <input
              type="text"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="e.g. VOI 2026 / ICPC Asia Pacific"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.license')}
            </label>
            <select
              value={form.license}
              onChange={(e) => setForm({ ...form, license: e.target.value })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              {LICENSES.map((lic) => (
                <option key={lic || 'none'} value={lic}>
                  {lic || '-- Unspecified --'}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 6. Problem Body - Martor-Style Rich Markdown Editor */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          6. {t('wpadmin.body_section')}
        </h3>
        <MartorMarkdownEditor
          value={form.description}
          onChange={(val) => setForm({ ...form, description: val })}
          showHiddenPreview={true}
        />
      </section>

      {/* 7. Taxonomy */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-5 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          7. {t('wpadmin.taxonomy_section')}
        </h3>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            {t('wpadmin.problem_types')}
          </label>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_PROBLEM_TYPES.map((pt) => {
              const selected = form.problem_types.includes(pt);
              return (
                <button
                  key={pt}
                  type="button"
                  onClick={() => toggleType(pt)}
                  className={`px-3 py-1 rounded-full text-xs font-mono font-semibold border transition cursor-pointer ${
                    selected
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 border-slate-900/15 dark:border-white/15 hover:border-rose-400'
                  }`}
                >
                  {pt}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.problem_group')}
            </label>
            <input
              type="text"
              list="wpadmin-problem-groups"
              value={form.problem_group}
              onChange={(e) => setForm({ ...form, problem_group: e.target.value })}
              placeholder="e.g. Dynamic Programming / Olympiad"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
            />
            <datalist id="wpadmin-problem-groups">
              {groupsList.map((g) => (
                <option key={g.id} value={g.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.problem_tags')}
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-1.5">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Add tag & press Enter..."
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={addTag}
                className="p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                title="Add tag"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {form.problem_tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {form.problem_tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-zinc-800 border border-slate-900/15 dark:border-white/15 text-xs font-mono text-slate-700 dark:text-slate-200"
                  >
                    #{tg}
                    <button
                      type="button"
                      onClick={() => removeTag(tg)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 8. Points, Limits, Allowed Languages & Justice */}
      <section className="p-6 rounded-2xl tyyoj-glass space-y-5 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          8. {t('wpadmin.limits_justice_section')}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.points')}
            </label>
            <input
              type="number"
              min={0}
              value={form.points}
              onChange={(e) => setForm({ ...form, points: parseInt(e.target.value) || 0 })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('wpadmin.time_limit')}
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="60"
              value={form.time_limit}
              onChange={(e) => setForm({ ...form, time_limit: parseFloat(e.target.value) || 1.0 })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('wpadmin.memory_limit')}
              </label>
              <span className="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400">
                = {(form.memory_limit / 1024).toFixed(1)} MB
              </span>
            </div>
            <input
              type="number"
              min={4096}
              max={2097152}
              step={1024}
              value={form.memory_limit}
              onChange={(e) => setForm({ ...form, memory_limit: parseInt(e.target.value) || 65536 })}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer">
            <input
              type="checkbox"
              checked={form.partial_points}
              onChange={(e) => setForm({ ...form, partial_points: e.target.checked })}
              className="rounded accent-pink-600 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('wpadmin.partial_points')}
            </span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer">
            <input
              type="checkbox"
              checked={form.short_circuit}
              onChange={(e) => setForm({ ...form, short_circuit: e.target.checked })}
              className="rounded accent-pink-600 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('wpadmin.short_circuit')}
            </span>
          </label>
        </div>

        {/* Allowed Languages */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('wpadmin.allowed_languages')}
            </label>
            <button
              type="button"
              onClick={toggleAllLanguages}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {allLangsChecked ? t('wpadmin.uncheck_all') : t('wpadmin.check_all')}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {ALL_LANGUAGES.map((lang) => (
              <label
                key={lang.key}
                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40"
              >
                <input
                  type="checkbox"
                  checked={form.allowed_languages.includes(lang.key)}
                  onChange={() => toggleLanguage(lang.key)}
                  className="rounded accent-pink-600"
                />
                <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {lang.key}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Persona non gratae */}
        <div className="pt-2 border-t border-slate-900/10 dark:border-white/10">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 mb-2">
            <Shield className="w-3.5 h-3.5" />
            <span>Justice & Access Control</span>
          </div>
          <SearchableUserMultiSelect
            label={t('wpadmin.banned_users')}
            selected={form.banned_users}
            onChange={(next) => setForm({ ...form, banned_users: next })}
            availableUsers={usersLookup}
            chipTone="rose"
            placeholder="Select banned users for this problem..."
          />
        </div>
      </section>
    </form>
  );
};
