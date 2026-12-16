/**
 * @file Bilingual content translation modal for problems, contests, organizations, and blogs.
 */

import React, { useState } from 'react';
import { X, Globe, Save, Trash2, Eye, Edit3, CheckCircle, AlertCircle, Columns } from 'lucide-react';
import { MathMarkdown } from './MathMarkdown';
import { useAuth } from '../context/useAuth';
import { useI18n, Language } from '../context/useI18n';
import { ModalOverlay } from './Portal';

type TranslationEntry = Record<string, string | undefined>;

export interface TranslationModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: 'problem' | 'contest' | 'organization' | 'blog';
  entityId: string;
  initialLang?: Language;
  existingTranslations?: Record<string, TranslationEntry>;
  onSuccess?: () => void;
}

export const TranslationModal: React.FC<TranslationModalProps> = (props) => {
  if (!props.isOpen) return null;
  return (
    <TranslationModalInner
      key={`${props.entityType}:${props.entityId}:${props.initialLang || 'vi'}`}
      {...props}
    />
  );
};

const TranslationModalInner: React.FC<TranslationModalProps> = ({
  onClose,
  entityType,
  entityId,
  initialLang = 'vi',
  existingTranslations = {},
  onSuccess,
}) => {
  const { token } = useAuth();
  const { t } = useI18n();

  const initialEntry = existingTranslations[initialLang] || {};
  const [activeLang, setActiveLang] = useState<Language>(initialLang);
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Field states initialized synchronously from selected language entry
  const [name, setName] = useState(initialEntry.name || initialEntry.title || '');
  const [description, setDescription] = useState(
    initialEntry.description || initialEntry.content || ''
  );
  const [inputFormat, setInputFormat] = useState(initialEntry.input_format || '');
  const [outputFormat, setOutputFormat] = useState(initialEntry.output_format || '');
  const [constraints, setConstraints] = useState(initialEntry.constraints || '');
  const [notes, setNotes] = useState(initialEntry.notes || '');
  const [editorial, setEditorial] = useState(initialEntry.editorial || '');
  const [rules, setRules] = useState(initialEntry.rules || '');
  const [about, setAbout] = useState(initialEntry.about || '');
  const [notice, setNotice] = useState(initialEntry.notice || '');
  const [summary, setSummary] = useState(initialEntry.summary || '');

  const selectLanguage = (nextLang: Language) => {
    setActiveLang(nextLang);
    const current = existingTranslations[nextLang] || {};
    setName(current.name || current.title || '');
    setDescription(current.description || current.content || '');
    setInputFormat(current.input_format || '');
    setOutputFormat(current.output_format || '');
    setConstraints(current.constraints || '');
    setNotes(current.notes || '');
    setEditorial(current.editorial || '');
    setRules(current.rules || '');
    setAbout(current.about || '');
    setNotice(current.notice || '');
    setSummary(current.summary || '');
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const getApiPath = () => {
    switch (entityType) {
      case 'problem':
        return `/api/v2/problem/${encodeURIComponent(entityId)}/translations/${activeLang}`;
      case 'contest':
        return `/api/v2/contest/${encodeURIComponent(entityId)}/translations/${activeLang}`;
      case 'organization':
        return `/api/v2/organization/${encodeURIComponent(entityId)}/translations/${activeLang}`;
      case 'blog':
        return `/api/v2/blog/${encodeURIComponent(entityId)}/translations/${activeLang}`;
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setErrorMsg('Please sign in to save translations');
      return;
    }
    setLoading(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    let payload: Record<string, string> = {};
    if (entityType === 'problem') {
      payload = {
        name,
        description,
        input_format: inputFormat,
        output_format: outputFormat,
        constraints,
        notes,
        editorial,
      };
    } else if (entityType === 'contest') {
      payload = {
        name,
        description,
        rules,
      };
    } else if (entityType === 'organization') {
      payload = {
        name,
        about,
        notice,
      };
    } else if (entityType === 'blog') {
      payload = {
        title: name,
        content: description,
        summary,
      };
    }

    try {
      const res = await fetch(getApiPath(), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setSuccessMsg(t('translations.success'));
        if (onSuccess) onSuccess();
        setTimeout(() => setSuccessMsg(null), 3000);
      } else {
        setErrorMsg(data.error || t('translations.error'));
      }
    } catch {
      setErrorMsg(t('translations.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(t('translations.confirm_delete'))) return;
    if (!token) return;
    setLoading(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      const res = await fetch(getApiPath(), {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setSuccessMsg(t('translations.delete_success'));
        setName('');
        setDescription('');
        setInputFormat('');
        setOutputFormat('');
        setConstraints('');
        setNotes('');
        setEditorial('');
        setRules('');
        setAbout('');
        setNotice('');
        setSummary('');
        if (onSuccess) onSuccess();
        setTimeout(() => setSuccessMsg(null), 3000);
      } else {
        setErrorMsg(data.error || 'Failed to delete translation');
      }
    } catch {
      setErrorMsg('Failed to delete translation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalOverlay
      isOpen={true}
      onClose={onClose}
      containerClassName="max-w-5xl"
      backdropClass="bg-black/60 backdrop-blur-xs"
    >
      <div className="tyyoj-glass-modal rounded-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>{t('translations.manage')}</span>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-slate-300">
                  {entityId}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('translations.select_lang')}: {activeLang === 'vi' ? 'Tiếng Việt' : 'English'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switch Tabs */}
            <div className="flex items-center p-1 bg-slate-200 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => selectLanguage('vi')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  activeLang === 'vi'
                    ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                🇻🇳 Tiếng Việt
              </button>
              <button
                type="button"
                onClick={() => selectLanguage('en')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  activeLang === 'en'
                    ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                🇬🇧 English
              </button>
            </div>

            {/* View Mode Controls */}
            <div className="hidden sm:flex items-center p-1 bg-slate-200 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                title="Edit Only"
                className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                  viewMode === 'edit'
                    ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('split')}
                title="Split Preview"
                className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                  viewMode === 'split'
                    ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Columns className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                title="Preview Only"
                className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                  viewMode === 'preview'
                    ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Messages */}
        {successMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <form id="translation-form" onSubmit={handleSave} className="space-y-4">
            {/* Title / Name Field */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('translations.name')} ({activeLang.toUpperCase()})
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter localized title..."
                className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
              />
            </div>

            {/* Entity-specific Fields & Markdown Editors */}
            {entityType === 'blog' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('translations.summary')}
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Short post summary..."
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                />
              </div>
            )}

            {/* Main Description / Statement Field with Split Preview */}
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {entityType === 'problem'
                  ? t('translations.description')
                  : entityType === 'organization'
                  ? t('translations.about')
                  : t('translations.content')}
                {' '}(Markdown & LaTeX)
              </label>

              <div
                className={`grid gap-4 ${
                  viewMode === 'split'
                    ? 'grid-cols-1 md:grid-cols-2'
                    : viewMode === 'preview'
                    ? 'grid-cols-1'
                    : 'grid-cols-1'
                }`}
              >
                {(viewMode === 'edit' || viewMode === 'split') && (
                  <textarea
                    rows={8}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Enter statement / description in Markdown..."
                    className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500 resize-y"
                  />
                )}

                {(viewMode === 'preview' || viewMode === 'split') && (
                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] p-4 overflow-y-auto max-h-[300px]">
                    <div className="text-xs text-slate-400 dark:text-slate-400 mb-2 font-mono uppercase tracking-wider">
                      {t('translations.preview')}
                    </div>
                    {description.trim() ? (
                      <MathMarkdown content={description} showHiddenPreview={true} />
                    ) : (
                      <div className="text-xs text-slate-400 italic">No content to preview</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Problem Specific Sections */}
            {entityType === 'problem' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('translations.input_format')}
                  </label>
                  <textarea
                    rows={4}
                    value={inputFormat}
                    onChange={(e) => setInputFormat(e.target.value)}
                    placeholder="Input format description..."
                    className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('translations.output_format')}
                  </label>
                  <textarea
                    rows={4}
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value)}
                    placeholder="Output format description..."
                    className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('translations.constraints')}
                  </label>
                  <textarea
                    rows={4}
                    value={constraints}
                    onChange={(e) => setConstraints(e.target.value)}
                    placeholder="Constraints (e.g. $1 \le N \le 10^5$)..."
                    className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('translations.notes')}
                  </label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Notes or explanations..."
                    className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('translations.editorial')}
                  </label>
                  <textarea
                    rows={4}
                    value={editorial}
                    onChange={(e) => setEditorial(e.target.value)}
                    placeholder="Editorial walkthrough or solution approach..."
                    className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                  />
                </div>
              </div>
            )}

            {/* Contest Specific Section */}
            {entityType === 'contest' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('translations.rules')}
                </label>
                <textarea
                  rows={5}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder="Contest rules and scoring penalty details..."
                  className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                />
              </div>
            )}

            {/* Organization Specific Section */}
            {entityType === 'organization' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('translations.notice')}
                </label>
                <textarea
                  rows={4}
                  value={notice}
                  onChange={(e) => setNotice(e.target.value)}
                  placeholder="Notice or announcement for organization members..."
                  className="w-full font-mono text-xs rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-3 text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
                />
              </div>
            )}
          </form>
        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]">
          <button
            type="button"
            onClick={handleDelete}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('translations.delete')}
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              {t('translations.close')}
            </button>
            <button
              type="submit"
              form="translation-form"
              disabled={loading}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-xs font-semibold text-white shadow-md shadow-pink-500/20 transition cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {loading ? t('translations.saving') : t('translations.save')}
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
