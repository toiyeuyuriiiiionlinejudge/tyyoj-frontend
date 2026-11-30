/**
 * @file Problem statement reader, PDF viewer, sample I/O copy controls, integrated
 * custom test runner, and source submission panel.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { Send, ArrowLeft, Clock, HardDrive, Award, Copy, Check, ShieldAlert, ShieldCheck, Ban, Globe, BookOpen, FileText, Play, Terminal, Lock, ChevronDown, ChevronUp, ExternalLink, Download, Tag, Users } from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { MathMarkdown } from '../components/MathMarkdown';
import { ProtectedStatement } from '../components/ProtectedStatement';
import { ContestFullPageShield } from '../components/ContestFullPageShield';
import { TranslationModal } from '../components/TranslationModal';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n, Language } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { getCodeMirrorTheme } from '../utils/editorThemes';
import { canCreateProblem, hasAnyEffectivePermission } from '../utils/permissions';

interface ProblemDetail {
  code: string;
  name: string;
  description: string;
  input_format?: string;
  output_format?: string;
  constraints?: string;
  notes?: string;
  editorial?: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  is_public: boolean;
  author_id?: number;
  difficulty_rating: number;
  difficulty_tier?: string;
  pdf_url?: string;
  source?: string;
  license?: string;
  partial_points?: boolean;
  short_circuit?: boolean;
  problem_group?: string;
  problem_types?: string[];
  problem_tags?: string[];
  authors?: string[];
  allowed_languages?: string[];
  is_organization_private?: boolean;
  organization_name?: string;
  is_authenticated?: boolean;
  can_edit?: boolean;
  can_manage_data?: boolean;
  can_manage_translations?: boolean;
  can_rejudge?: boolean;
  can_submit?: boolean;
  lang?: string;
  available_languages?: string[];
  translations?: Record<string, Record<string, string | undefined>>;
  samples?: { input: string; output: string }[];
  screenshot_protection?: {
    enabled: boolean;
    is_privileged_exempt: boolean;
    watermark_text: string;
    session_nonce: string;
  };
  contest_banned_until?: string | null;
  contest_ban_reason?: string | null;
}

export const ProblemDetailView: React.FC = () => {
  const { code, key: pathContestKey } = useParams<{ code: string; key?: string }>();
  const [searchParams] = useSearchParams();
  const contestKey = (pathContestKey || searchParams.get('contest') || '').trim();
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t, lang: globalLang } = useI18n();

  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [isTranslationModalOpen, setIsTranslationModalOpen] = useState(false);
  const [sourceCode, setSourceCode] = useState('// Enter your solution here\n#include <iostream>\nusing namespace std;\n\nint main() {\n    int a, b;\n    if (cin >> a >> b) {\n        cout << a + b << endl;\n    }\n    return 0;\n}\n');
  const [language, setLanguage] = useState<string>(user?.default_language || 'CPP14');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [forbiddenStatus, setForbiddenStatus] = useState<number | null>(null);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [submitBannedUntil, setSubmitBannedUntil] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const { copiedKey: copiedSample, copy: copySample } = useCopyToClipboard(2000);
  const [customInput, setCustomInput] = useState<string>('');
  const [isCustomTestOpen, setIsCustomTestOpen] = useState<boolean>(true);
  const [ideRunning, setIdeRunning] = useState<boolean>(false);
  const [ideResult, setIdeResult] = useState<{
    status: string;
    stdout: string;
    stderr: string;
    time_used: number;
    memory_used: number;
    applied_time_limit: number;
    applied_memory_limit: number;
  } | null>(null);
  const [ideError, setIdeError] = useState<string | null>(null);

  const preferredLang = (user?.default_language || 'CPP14').toUpperCase();

  const fetchProblem = useCallback(async (targetLang: Language) => {
    if (!code) return;
    setIsForbidden(false);
    setForbiddenStatus(null);
    setForbiddenMessage(null);
    setErrorMsg(null);

    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const endpoint = contestKey
        ? `/api/v2/contest/${encodeURIComponent(contestKey)}/problem/${encodeURIComponent(code)}?lang=${targetLang}`
        : `/api/v2/problem/${encodeURIComponent(code)}?lang=${targetLang}`;
      const res = await fetch(endpoint, { headers });
      if (res.status === 403 || res.status === 401) {
        let detail: string | null = null;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (typeof errJson?.error === 'string' && errJson.error.trim()) {
            detail = errJson.error;
          }
        } catch {
          // ignore non-JSON body
        }
        setForbiddenStatus(res.status);
        setForbiddenMessage(detail);
        setIsForbidden(true);
        return;
      }
      const d = await res.json();
      if (!res.ok) {
        setErrorMsg(d?.error || 'Failed to load problem statement');
        return;
      }
      if (d && d.data) {
        setProblem(d.data);
        setSubmitBannedUntil(d.data.contest_banned_until || null);
        setNowMs(Date.now());
        if (Array.isArray(d.data.samples) && d.data.samples.length > 0) {
          setCustomInput(d.data.samples[0].input);
        }
        if (Array.isArray(d.data.allowed_languages) && d.data.allowed_languages.length > 0) {
          const allowed = d.data.allowed_languages.map((l: string) => l.toUpperCase());
          setLanguage((prev) => {
            const p = (prev || preferredLang).toUpperCase();
            const isAllowed =
              allowed.includes(p) ||
              (p === 'CPP20' && allowed.includes('CPP14')) ||
              (p === 'C' && allowed.includes('C11'));
            if (isAllowed) return prev;
            return allowed.includes(preferredLang) ? preferredLang : allowed[0];
          });
        }
      }
    } catch {
      setErrorMsg('Failed to load problem statement');
    }
  }, [code, token, preferredLang, contestKey]);

  useEffect(() => {
    if (!code) return;
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const endpoint = contestKey
      ? `/api/v2/contest/${encodeURIComponent(contestKey)}/problem/${encodeURIComponent(code)}?lang=${globalLang}`
      : `/api/v2/problem/${encodeURIComponent(code)}?lang=${globalLang}`;
    fetch(endpoint, { headers })
      .then(async (res) => {
        if (!active) return null;
        if (res.status === 403 || res.status === 401) {
          let detail: string | null = null;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (typeof errJson?.error === 'string' && errJson.error.trim()) {
              detail = errJson.error;
            }
          } catch {
            // ignore non-JSON body
          }
          if (active) {
            setForbiddenStatus(res.status);
            setForbiddenMessage(detail);
            setIsForbidden(true);
          }
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (!active || !d?.data) return;
        setIsForbidden(false);
        setForbiddenStatus(null);
        setForbiddenMessage(null);
        setErrorMsg(null);
        setProblem(d.data);
        setSubmitBannedUntil(d.data.contest_banned_until || null);
        setNowMs(Date.now());
        if (Array.isArray(d.data.samples) && d.data.samples.length > 0) {
          setCustomInput(d.data.samples[0].input);
        }
        if (Array.isArray(d.data.allowed_languages) && d.data.allowed_languages.length > 0) {
          const allowed = d.data.allowed_languages.map((l: string) => l.toUpperCase());
          const preferred = (user?.default_language || 'CPP14').toUpperCase();
          setLanguage((prev) => {
            const p = (prev || preferred).toUpperCase();
            const isAllowed =
              allowed.includes(p) ||
              (p === 'CPP20' && allowed.includes('CPP14')) ||
              (p === 'C' && allowed.includes('C11'));
            if (isAllowed) return prev;
            return allowed.includes(preferred) ? preferred : allowed[0];
          });
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Failed to load problem statement');
      });

    return () => {
      active = false;
    };
  }, [code, token, user?.default_language, globalLang, contestKey]);

  const canEditProblem = Boolean(token && user && (problem?.can_edit || canCreateProblem(token, user) && false));
  const canManageData = Boolean(token && user && (problem?.can_manage_data ?? problem?.can_edit));
  const canTranslate = Boolean(
    token &&
      user &&
      (problem?.can_manage_translations ||
        problem?.can_edit ||
        hasAnyEffectivePermission(user, ['edit_all_problem', 'edit_own_problem']) ||
        (problem && problem.author_id === user.id))
  );
  const effectiveBanUntil = submitBannedUntil || problem?.contest_banned_until || null;
  const isContestBanned = Boolean(
    contestKey &&
      effectiveBanUntil &&
      (new Date(effectiveBanUntil).getTime() > nowMs || problem?.can_submit === false)
  );
  const canSubmit = Boolean(token && user && problem?.can_submit !== false && !isContestBanned);
  void canEditProblem;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setErrorMsg('Please sign in to access this feature.');
      return;
    }
    if (!sourceCode.trim() || !code) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      const res = await fetch('/api/v2/submissions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          problem_code: code,
          language,
          source_code: sourceCode,
          ...(contestKey ? { contest_key: contestKey } : {}),
        }),
      });

      const data = await res.json();
      if (res.ok && data.submission_id) {
        setSubmittedId(data.submission_id);
      } else {
        if (typeof data.banned_until === 'string' && data.banned_until) {
          setSubmitBannedUntil(data.banned_until);
          setNowMs(Date.now());
        }
        setErrorMsg(data.error || 'Invalid request. Please check your input and try again.');
      }
    } catch {
      setErrorMsg('An unexpected server error occurred. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySample = (text: string, id: string) => {
    void copySample(text, id);
  };

  if (isForbidden) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-zinc-100 mb-3">
          {contestKey ? t('problem.contest_forbidden_title') : '403 Forbidden — Private Problem'}
        </h1>
        <p className="text-slate-600 dark:text-zinc-400 mb-8 max-w-md mx-auto">
          {contestKey
            ? forbiddenMessage || t('problem.contest_forbidden_desc')
            : 'This problem is private. You do not have permission to view this problem statement.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {contestKey && (
            <Link
              to={`/contest/${contestKey}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium transition shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" /> {t('problem.back_to_contest')}
            </Link>
          )}
          {(!token || forbiddenStatus === 401) && (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-100 font-medium transition hover:bg-slate-50 dark:hover:bg-zinc-800"
            >
              {t('auth.signin')}
            </Link>
          )}
          <Link
            to="/problems"
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium transition shadow-sm ${
              contestKey
                ? 'border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
          >
            <ArrowLeft className="w-4 h-4" /> Return to Problems
          </Link>
        </div>
      </div>
    );
  }

  if (!problem) {
    return (
      <div className="py-12 text-center text-slate-500 dark:text-zinc-400">
        Loading problem details for <span className="font-mono text-slate-700 dark:text-zinc-200">{code}</span>...
      </div>
    );
  }

  const getLanguageExtension = () => {
    if (language.startsWith('PY')) return [python()];
    return [cpp()];
  };

  const isValidPdfUrl = (url?: string): url is string => {
    if (!url) return false;
    const trimmed = url.trim();
    return (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/media/')
    );
  };

  const hasValidPdf = isValidPdfUrl(problem.pdf_url);

  const ALL_LANGUAGE_OPTIONS = [
    { value: 'CPP14', label: 'C++14 (GCC 14)' },
    { value: 'C11', label: 'C11 (GCC 14)' },
    { value: 'PAS', label: 'Free Pascal (.pas)' },
    { value: 'PP', label: 'Free Pascal (.pp)' },
    { value: 'PY3', label: 'Python 3 (3.13)' },
    { value: 'JAVA', label: 'Java 21 (OpenJDK)' },
    { value: 'CPP20', label: 'C++20 (GCC 14)' },
    { value: 'C', label: 'C (GCC 14)' },
  ];

  const allowedLangsSet =
    problem.allowed_languages && problem.allowed_languages.length > 0
      ? new Set(problem.allowed_languages.map((l) => l.toUpperCase()))
      : null;

  const displayedLanguageOptions = allowedLangsSet
    ? ALL_LANGUAGE_OPTIONS.filter(
        (opt) =>
          allowedLangsSet.has(opt.value) ||
          (opt.value === 'CPP20' && allowedLangsSet.has('CPP14')) ||
          (opt.value === 'C' && allowedLangsSet.has('C11'))
      )
    : ALL_LANGUAGE_OPTIONS;

  const shieldEnabled = Boolean(
    contestKey &&
      problem.screenshot_protection?.enabled &&
      !problem.screenshot_protection?.is_privileged_exempt
  );
  const shieldWatermarkText =
    problem.screenshot_protection?.watermark_text ||
    `${user?.username || 'contestant'} • ${contestKey} • ${problem.code}`;

  return (
    <ContestFullPageShield
      enabled={shieldEnabled}
      contestKey={contestKey || undefined}
      problemCode={problem.code}
      token={token}
      watermarkText={shieldWatermarkText}
    >
      <div className="space-y-6 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/problems" className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition">
              <ArrowLeft className="w-4 h-4" />
              {t('problems.title')}
            </Link>
            {contestKey && (
              <Link
                to={`/contest/${contestKey}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-500/20 transition"
              >
                Contest Mode: <span className="font-mono">{contestKey}</span>
              </Link>
            )}
            {shieldEnabled && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                {t('shield.active_badge')}
              </span>
            )}
          </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {canManageData && problem && (
            <Link
              to={`/admin/problems/${problem.code}/data`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition shadow-xs"
            >
              {t('admin.edit_data')}
            </Link>
          )}
          {canTranslate && (
            <button
              onClick={() => setIsTranslationModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-700/60 transition shadow-xs cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-rose-500" />
              {t('translations.manage')}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Statement with Embedded PDF (if set) + Offline MathMarkdown */}
        <div className="lg:col-span-2 min-w-0 space-y-6">
          <div className="border-b border-slate-200 dark:border-zinc-800 pb-4 space-y-3">
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-zinc-100 tracking-tight">{problem.name}</h1>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500 dark:text-zinc-400">
              <DifficultyRatingBadge rating={problem.difficulty_rating ?? 800} showTier />
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                {problem.time_limit}s
              </span>
              <span className="flex items-center gap-1">
                <HardDrive className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                {Math.round(problem.memory_limit / 1024)}MB
              </span>
              <span className="flex items-center gap-1 text-amber-500 dark:text-amber-400 font-semibold">
                <Award className="w-3.5 h-3.5" />
                {problem.points} {t('problems.points')}
              </span>
              {!problem.is_public && (
                <span className="px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-sans font-medium text-[11px]">
                  Private
                </span>
              )}
              {problem.is_organization_private && problem.organization_name && (
                <span className="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 font-sans font-medium text-[11px]">
                  Org: {problem.organization_name}
                </span>
              )}
            </div>

            {/* Extended Metadata Row: Authors, Group, Types, Tags, Source, License */}
            {(Boolean(problem.authors?.length) ||
              Boolean(problem.problem_group) ||
              Boolean(problem.problem_types?.length) ||
              Boolean(problem.problem_tags?.length) ||
              Boolean(problem.source) ||
              Boolean(problem.license)) && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600 dark:text-zinc-400">
                {problem.authors && problem.authors.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 font-medium">
                    <Users className="w-3 h-3 text-emerald-500" />
                    {t('problem.author')}: {problem.authors.join(', ')}
                  </span>
                )}
                {problem.problem_group && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 font-mono">
                    {t('problem.group')}: {problem.problem_group}
                  </span>
                )}
                {problem.source && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800">
                    {t('problem.source')}: {problem.source}
                  </span>
                )}
                {problem.license && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 font-mono">
                    {problem.license}
                  </span>
                )}
                {problem.problem_types?.map((pt) => (
                  <span key={pt} className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono font-semibold">
                    {pt}
                  </span>
                ))}
                {problem.problem_tags?.map((tg) => (
                  <span key={tg} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 font-mono">
                    <Tag className="w-2.5 h-2.5" />
                    {tg}
                  </span>
                ))}
              </div>
            )}
          </div>

          <ProtectedStatement
            problemCode={problem.code}
            username={user?.username}
            userId={user?.id}
            hideWatermark={shieldEnabled}
            disableCurtain={shieldEnabled}
            className="space-y-6"
          >
          {/* Embedded PDF Statement Viewer directly above Problem Description when pdf_url is set */}
          {hasValidPdf && (
            <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-zinc-800">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-zinc-100">
                  <FileText className="w-4 h-4 text-rose-500" />
                  <span>{t('problem.pdf_statement')}</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <a
                    href={problem.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 font-medium transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t('problem.open_pdf')}
                  </a>
                  <a
                    href={problem.pdf_url}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('problem.download_pdf')}
                  </a>
                </div>
              </div>
              <iframe
                src={problem.pdf_url}
                title={problem.name}
                className="w-full h-[780px] rounded-lg border border-slate-200 dark:border-zinc-800 bg-white"
              />
            </div>
          )}

          <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm">
            <MathMarkdown content={problem.description} />
          </div>

          {/* Input & Output Format if present */}
          {(problem.input_format || problem.output_format) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {problem.input_format && (
                <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-rose-500" />
                    {t('problem.input')}
                  </h4>
                  <div className="text-xs text-slate-700 dark:text-zinc-300">
                    <MathMarkdown content={problem.input_format} />
                  </div>
                </div>
              )}
              {problem.output_format && (
                <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-rose-500" />
                    {t('problem.output')}
                  </h4>
                  <div className="text-xs text-slate-700 dark:text-zinc-300">
                    <MathMarkdown content={problem.output_format} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Constraints if present */}
          {problem.constraints && (
            <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                {t('problem.constraints')}
              </h4>
              <div className="text-xs text-slate-700 dark:text-zinc-300">
                <MathMarkdown content={problem.constraints} />
              </div>
            </div>
          )}

          {/* Sample test cases section (raw clipboard copy preserved via data-sample-io) */}
          <div className="space-y-4 pt-2" data-sample-io="true">
            <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100">{t('problem.samples')}</h3>
            {(!problem.samples || problem.samples.length === 0) ? (
              <div className="border border-dashed border-slate-200 dark:border-zinc-800 rounded-xl p-4 text-xs text-slate-500 dark:text-zinc-400">
                {t('problem.no_samples')}
              </div>
            ) : (
              <div className="space-y-4">
                {problem.samples.map((sample, idx) => (
                  <div key={idx} className="space-y-2">
                    {problem.samples && problem.samples.length > 1 && (
                      <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                        {t('problem.sample_case')} #{idx + 1}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/80 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">{t('problem.sample_input')}</span>
                          <button
                            type="button"
                            onClick={() => handleCopySample(sample.input, `sample-in-${idx}`)}
                            className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition cursor-pointer"
                            title="Copy input"
                          >
                            {copiedSample === `sample-in-${idx}` ? <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                        <pre className="font-mono text-sm text-slate-900 dark:text-zinc-200 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-900 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap">{sample.input || t('problem.empty_sample')}</pre>
                      </div>

                      <div className="border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/80 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">{t('problem.sample_output')}</span>
                          <button
                            type="button"
                            onClick={() => handleCopySample(sample.output, `sample-out-${idx}`)}
                            className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition cursor-pointer"
                            title="Copy output"
                          >
                            {copiedSample === `sample-out-${idx}` ? <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                        <pre className="font-mono text-sm text-slate-900 dark:text-zinc-200 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-900 p-2.5 rounded-lg overflow-x-auto whitespace-pre-wrap">{sample.output || t('problem.empty_sample')}</pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notes & Editorial if present */}
          {problem.notes && (
            <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                {t('translations.notes')}
              </h4>
              <div className="text-xs text-slate-700 dark:text-zinc-300">
                <MathMarkdown content={problem.notes} />
              </div>
            </div>
          )}

          {problem.editorial && (
            <div className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 rounded-xl p-5 shadow-sm space-y-2">
              <h4 className="text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-amber-500" />
                {t('problem.editorial')}
              </h4>
              <div className="text-xs text-slate-700 dark:text-zinc-300">
                <MathMarkdown content={problem.editorial} />
              </div>
            </div>
          )}
          </ProtectedStatement>
        </div>

        {/* Right: Code Editor & Submission Box */}
        <div className="min-w-0 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 space-y-4 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Send className="w-4 h-4 text-rose-500" />
              {t('problem.submit')}
            </h3>

            {submittedId && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
                Submission registered! ID: #{submittedId}.
                <Link to="/submissions" className="block mt-1 font-semibold underline">
                  View Live Status &rarr;
                </Link>
              </div>
            )}

            {isContestBanned && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Ban className="w-4 h-4 shrink-0" />
                  <span>{t('problem.contest_banned_title')}</span>
                </div>
                {problem.contest_ban_reason && (
                  <p className="opacity-90">{problem.contest_ban_reason}</p>
                )}
                {effectiveBanUntil && (
                  <p className="font-mono text-[11px]">
                    {t('problem.contest_banned_until')}: {new Date(effectiveBanUntil).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-400">
                {errorMsg}
              </div>
            )}

            {!token && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
                You are currently browsing as a guest. Please <Link to="/login" className="underline font-bold">sign in</Link> to submit your solution.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">{t('problem.language')}</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
                >
                  {displayedLanguageOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">{t('problem.source_code')}</label>
                <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-zinc-800 text-sm">
                  <CodeMirror
                    value={sourceCode}
                    height="280px"
                    theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
                    extensions={getLanguageExtension()}
                    onChange={(val) => setSourceCode(val)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !sourceCode.trim() || !canSubmit}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-600/20 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? t('problem.submitting') : !token ? t('auth.signin') : !canSubmit ? t('auth.forbidden_title') : t('problem.submit_button')}
              </button>
            </form>

            {/* Embedded Live IDE Custom Test Panel */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-zinc-800">
              <div
                onClick={() => setIsCustomTestOpen(!isCustomTestOpen)}
                className="flex items-center justify-between cursor-pointer select-none py-1"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-zinc-200">
                  <Terminal className="w-4 h-4 text-rose-500" />
                  <span>{t('ide.custom_test')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400">
                    <Lock className="w-3 h-3 text-amber-500" />
                    {problem.time_limit}s / {Math.ceil(problem.memory_limit / 1024)}MB
                  </span>
                  {isCustomTestOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </div>
              </div>

              {isCustomTestOpen && (
                <div className="mt-3 space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                        {t('ide.stdin')}
                      </label>
                      <button
                        type="button"
                        onClick={() => setCustomInput(problem.samples?.[0]?.input ?? '')}
                        className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        {t('ide.load_sample')}
                      </button>
                    </div>
                    <textarea
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      rows={3}
                      placeholder="Input data to feed into program..."
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2.5 font-mono text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!code || !sourceCode.trim()) return;
                        setIdeRunning(true);
                        setIdeError(null);
                        try {
                          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
                          if (token) headers['Authorization'] = `Bearer ${token}`;
                          const res = await fetch('/api/v2/ide/run', {
                            method: 'POST',
                            headers,
                            body: JSON.stringify({
                              language,
                              code: sourceCode,
                              input: customInput,
                              problem_code: code,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) {
                            setIdeError(data.error || 'Execution failed');
                          } else {
                            setIdeResult(data);
                          }
                        } catch (err: unknown) {
                          setIdeError(err instanceof Error ? err.message : 'Execution error');
                        } finally {
                          setIdeRunning(false);
                        }
                      }}
                      disabled={ideRunning || !sourceCode.trim() || !token}
                      className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 disabled:opacity-50 py-2 text-xs font-semibold text-white transition cursor-pointer"
                    >
                      <Play className={`w-3.5 h-3.5 ${ideRunning ? 'animate-spin' : ''}`} />
                      <span>{ideRunning ? t('ide.running') : !token ? t('auth.signin') : t('ide.run')}</span>
                    </button>
                    <Link
                      to="/liveide"
                      target="_blank"
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium text-slate-600 dark:text-zinc-300 transition"
                      title="Open Dedicated Live IDE"
                    >
                      Full IDE ↗
                    </Link>
                  </div>

                  {ideError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
                      {ideError}
                    </div>
                  )}

                  {ideResult && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700 dark:text-zinc-300">
                          Verdict: <span className={ideResult.status === 'OK' ? 'text-emerald-500' : 'text-rose-500'}>{ideResult.status}</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {ideResult.time_used.toFixed(2)}s | {(ideResult.memory_used / 1024).toFixed(1)}MB
                        </span>
                      </div>
                      <div className="font-mono text-xs max-h-36 overflow-y-auto p-2 rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                        {ideResult.stdout ? (
                          <pre className="text-slate-800 dark:text-zinc-200 whitespace-pre-wrap">{ideResult.stdout}</pre>
                        ) : (
                          <span className="text-slate-400 italic">(no stdout)</span>
                        )}
                      </div>
                      {ideResult.stderr && (
                        <div className="font-mono text-xs max-h-24 overflow-y-auto p-2 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400">
                          <pre className="whitespace-pre-wrap">{ideResult.stderr}</pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Translation Management Modal */}
      {code && (
        <TranslationModal
          isOpen={isTranslationModalOpen}
          onClose={() => setIsTranslationModalOpen(false)}
          entityType="problem"
          entityId={code}
          initialLang={globalLang}
          existingTranslations={problem.translations}
          onSuccess={() => fetchProblem(globalLang)}
        />
      )}
      </div>
    </ContestFullPageShield>
  );
};
