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
  Upload,
  Plus,
  X,
  CheckSquare,
  AlertCircle,
  Shield,
  Tag,
} from 'lucide-react';
import {
  DifficultyRatingBadge,
  QUICK_RATING_VALUES,
  getRatingTier,
} from './DifficultyRatingBadge';
import { MartorMarkdownEditor } from './MartorMarkdownEditor';
import { SearchableUserMultiSelect, LookupUser } from './SearchableUserMultiSelect';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';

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
  difficulty_rating: number;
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
  onSaved: (message: string) => void;
}

function getTodayParts() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

export const WpAdminProblemEditor: React.FC<WpAdminProblemEditorProps> = ({
  editCode = null,
  token,
  currentUsername,
  onCancel,
  onSaved,
}) => {
  const { t } = useI18n();
  const { user } = useAuth();
  const canUploadMedia = Boolean(
    user && ((user.admin_tier && user.admin_tier !== 'none') || user.is_staff || user.is_superuser)
  );
  const isEditing = Boolean(editCode);
  const initialDate = getTodayParts();

  const [form, setForm] = useState<WpProblemFormState>({
    code: '',
    name: '',
    description: '',
    difficulty_rating: 800,
    is_public: true,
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
    testcase_visibility: 'authors',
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
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
            const pd = p.publish_date ? new Date(p.publish_date) : new Date();
            const dPart = pd.toISOString().slice(0, 10);
            const tPart = pd.toISOString().slice(11, 16);
            setForm({
              code: p.code || editCode,
              name: p.name || '',
              description: p.description || '',
              difficulty_rating: typeof p.difficulty_rating === 'number' ? p.difficulty_rating : 800,
              is_public: p.is_public ?? true,
              is_manually_managed: p.is_manually_managed ?? false,
              allow_view_feedback: p.allow_view_feedback ?? true,
              allow_full_markdown: p.allow_full_markdown ?? false,
              publish_date_part: dPart,
              publish_time_part: tPart,
              authors: p.authors || [],
              curators: p.curators || [],
              testers: p.testers || [],
              is_organization_private: p.is_organization_private ?? false,
              organization_id: p.organization_id ?? null,
              submission_source_visibility: p.submission_source_visibility || 'global',
              testcase_visibility: p.testcase_visibility || 'authors',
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

  const handlePdfUpload = async (file: File) => {
    setUploadingPdf(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/pdf',
          'X-Filename': file.name,
        },
        body: buf,
      });
      const d = await res.json();
      if (res.ok && d.url) {
        setForm((prev) => ({ ...prev, pdf_url: d.url }));
      } else {
        setErrorMsg(d.error || 'Failed to upload PDF file');
      }
    } catch {
      setErrorMsg('PDF upload network error');
    } finally {
      setUploadingPdf(false);
    }
  };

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

    setSaving(true);
    try {
      const isoPublishDate =
        form.publish_date_part && form.publish_time_part
          ? `${form.publish_date_part}T${form.publish_time_part}:00Z`
          : undefined;

      const rawRating = Number(form.difficulty_rating);
      const difficultyRating = Number.isFinite(rawRating)
        ? Math.max(0, Math.min(4000, Math.round(rawRating)))
        : 800;

      const payload = {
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
      const d = await res.json();
      if (res.ok) {
        onSaved(d.message || (isEditing ? 'Problem updated successfully' : 'Problem created successfully'));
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
      <div className="p-8 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-sm text-slate-500">
        Loading problem workspace for <span className="font-mono font-bold">{editCode}</span>...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top Sticky Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('wpadmin.cancel')}
          </button>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-zinc-100">
              {isEditing ? `${t('wpadmin.edit_problem')}: ${editCode}` : t('admin.add_problem')}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isEditing && editCode && (
            <Link
              to={`/admin/problems/${editCode}/data`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
            >
              <Database className="w-4 h-4" />
              {t('admin.edit_data')}
            </Link>
          )}
          <button
            type="submit"
            disabled={saving || !pdfValid}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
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
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
          1. {t('wpadmin.general_publishing')}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.code')} *
            </label>
            <input
              type="text"
              required
              disabled={isEditing}
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="e.g. aplusb"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 disabled:opacity-60 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">{t('wpadmin.code_hint')}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.name')} *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. A Plus B"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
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
              className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40 transition"
            >
              <input
                type="checkbox"
                checked={Boolean(form[chk.key])}
                onChange={(e) => setForm({ ...form, [chk.key]: e.target.checked })}
                className="rounded accent-rose-600 w-4 h-4"
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">{chk.label}</span>
            </label>
          ))}
        </div>

        {/* Date of publishing */}
        <div className="pt-1">
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
            {t('wpadmin.publish_date')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={form.publish_date_part}
                onChange={(e) => setForm({ ...form, publish_date_part: e.target.value })}
                className="bg-transparent text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="time"
                value={form.publish_time_part}
                onChange={(e) => setForm({ ...form, publish_time_part: e.target.value })}
                className="bg-transparent text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setForm({ ...form, publish_date_part: getTodayParts().date })}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer"
            >
              {t('wpadmin.today')}
            </button>
            <button
              type="button"
              onClick={() => {
                const p = getTodayParts();
                setForm({ ...form, publish_date_part: p.date, publish_time_part: p.time });
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer"
            >
              {t('wpadmin.now')}
            </button>
          </div>
        </div>
      </section>

      {/* 2. Difficulty (Numeric Rating 0–4000) */}
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            2. {t('wpadmin.difficulty_section')}
          </h3>
          <DifficultyRatingBadge rating={form.difficulty_rating} size="lg" showTier />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <label
              htmlFor="wpadmin-difficulty-rating"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1"
            >
              {t('problems.difficulty_rating_label')}
            </label>
            <input
              id="wpadmin-difficulty-rating"
              type="number"
              min={0}
              max={4000}
              step={100}
              value={form.difficulty_rating}
              onChange={(e) => {
                const next = Number(e.target.value);
                setForm({
                  ...form,
                  difficulty_rating: Number.isFinite(next)
                    ? Math.max(0, Math.min(4000, Math.round(next)))
                    : 800,
                });
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="md:col-span-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              {t('wpadmin.difficulty_presets')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_RATING_VALUES.map((val) => {
                const active = form.difficulty_rating === val;
                const tier = getRatingTier(val);
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setForm({ ...form, difficulty_rating: val })}
                    className={`px-2.5 py-1 rounded-xl border text-xs font-mono font-bold transition cursor-pointer ${
                      active
                        ? `${tier.badgeClass} ring-2 ring-rose-500/40 shadow-xs`
                        : 'bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-rose-400'
                    }`}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
          {t('wpadmin.difficulty_rating_hint')}
        </p>
      </section>

      {/* 3. Authors, Curators & Testers */}
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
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
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
          4. {t('wpadmin.org_visibility_section')}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_organization_private}
              onChange={(e) => setForm({ ...form, is_organization_private: e.target.checked })}
              className="rounded accent-rose-600 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              {t('wpadmin.org_private')}
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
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
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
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
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.source_vis')}
            </label>
            <select
              value={form.submission_source_visibility}
              onChange={(e) => setForm({ ...form, submission_source_visibility: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            >
              <option value="global">Global Default</option>
              <option value="always">Always Visible</option>
              <option value="after_ac">After AC Only</option>
              <option value="hidden">Hidden (Authors Only)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.tc_vis')}
            </label>
            <select
              value={form.testcase_visibility}
              onChange={(e) => setForm({ ...form, testcase_visibility: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            >
              <option value="authors">Authors & Curators Only</option>
              <option value="everyone">Everyone</option>
              <option value="hidden">Hidden</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.tc_res_vis')}
            </label>
            <select
              value={form.testcase_result_visibility}
              onChange={(e) => setForm({ ...form, testcase_result_visibility: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            >
              <option value="all">All Testcase Details</option>
              <option value="summary">Summary Only</option>
              <option value="hidden">Hidden</option>
            </select>
          </div>
        </div>
      </section>

      {/* 5. PDF Statement, Source & License */}
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
          5. {t('wpadmin.pdf_source_section')}
        </h3>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
            {t('wpadmin.pdf_url')}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[240px] flex items-center gap-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2">
              <FileText className="w-4 h-4 text-rose-500 shrink-0" />
              <input
                type="text"
                value={form.pdf_url}
                onChange={(e) => setForm({ ...form, pdf_url: e.target.value })}
                placeholder="/media/sample_statement.pdf or https://..."
                className="w-full bg-transparent text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none"
              />
            </div>
            {canUploadMedia && (
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingPdf ? '...' : 'Upload PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePdfUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
          <p className={`text-[11px] mt-1 ${pdfValid ? 'text-slate-400' : 'text-rose-500 font-semibold'}`}>
            {t('wpadmin.pdf_hint')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.source')}
            </label>
            <input
              type="text"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="e.g. VOI 2026 / ICPC Asia Pacific"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.license')}
            </label>
            <select
              value={form.license}
              onChange={(e) => setForm({ ...form, license: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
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
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
          6. {t('wpadmin.body_section')}
        </h3>
        <MartorMarkdownEditor
          value={form.description}
          onChange={(val) => setForm({ ...form, description: val })}
        />
      </section>

      {/* 7. Taxonomy */}
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
          7. {t('wpadmin.taxonomy_section')}
        </h3>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-2">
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
                      : 'bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border-slate-300 dark:border-zinc-700 hover:border-rose-400'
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
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.problem_group')}
            </label>
            <input
              type="text"
              list="wpadmin-problem-groups"
              value={form.problem_group}
              onChange={(e) => setForm({ ...form, problem_group: e.target.value })}
              placeholder="e.g. Dynamic Programming / Olympiad"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
            <datalist id="wpadmin-problem-groups">
              {groupsList.map((g) => (
                <option key={g.id} value={g.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.problem_tags')}
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5">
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
                className="p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 cursor-pointer"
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
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-mono text-slate-700 dark:text-zinc-200"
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
      <section className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5 shadow-xs">
        <h3 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
          8. {t('wpadmin.limits_justice_section')}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.points')}
            </label>
            <input
              type="number"
              min={0}
              value={form.points}
              onChange={(e) => setForm({ ...form, points: parseInt(e.target.value) || 0 })}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              {t('wpadmin.time_limit')}
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="60"
              value={form.time_limit}
              onChange={(e) => setForm({ ...form, time_limit: parseFloat(e.target.value) || 1.0 })}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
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
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer">
            <input
              type="checkbox"
              checked={form.partial_points}
              onChange={(e) => setForm({ ...form, partial_points: e.target.checked })}
              className="rounded accent-rose-600 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              {t('wpadmin.partial_points')}
            </span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer">
            <input
              type="checkbox"
              checked={form.short_circuit}
              onChange={(e) => setForm({ ...form, short_circuit: e.target.checked })}
              className="rounded accent-rose-600 w-4 h-4"
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              {t('wpadmin.short_circuit')}
            </span>
          </label>
        </div>

        {/* Allowed Languages */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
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
                className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/60 cursor-pointer hover:border-rose-500/40"
              >
                <input
                  type="checkbox"
                  checked={form.allowed_languages.includes(lang.key)}
                  onChange={() => toggleLanguage(lang.key)}
                  className="rounded accent-rose-600"
                />
                <span className="text-xs font-mono font-semibold text-slate-800 dark:text-zinc-200">
                  {lang.key}
                </span>
              </label>
            ))}
          </div>
        </div>

        {/* Persona non gratae */}
        <div className="pt-2 border-t border-slate-100 dark:border-zinc-800">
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

      {/* Bottom Save Action Bar */}
      <div className="flex items-center justify-end gap-3 pb-6">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer"
        >
          {t('wpadmin.cancel')}
        </button>
        <button
          type="submit"
          disabled={saving || !pdfValid}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-rose-600/20 transition cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? '...' : isEditing ? t('wpadmin.save_problem') : t('wpadmin.create_problem')}
        </button>
      </div>
    </form>
  );
};
