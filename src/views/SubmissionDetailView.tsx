/**
 * @file Submission detail page (`/submission/:id`) displaying problem-scaled primary score
 * (`points / max_points`), live evaluation telemetry, raw testcase score breakdown
 * (`case_points / case_total`), per-testcase verdicts, compiler output, and source code.
 */

import React, { useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  HardDrive,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { getCodeMirrorTheme } from '../utils/editorThemes';

interface SubmissionTestcaseItem {
  testcase_id?: number | null;
  verdict: string;
  points: number;
  time_taken: number;
  memory_taken: number;
  stdout?: string | null;
  stderr?: string | null;
}

interface SubmissionDetailData {
  id: number;
  submission_id: number;
  username: string;
  avatar_url?: string;
  problem: string;
  language: string;
  status: 'queued' | 'compiling' | 'judging' | 'done' | string;
  result: string | null;
  verdict: string;
  current_case: number;
  total_cases: number;
  passed_cases: number;
  points: number;
  max_points: number;
  case_points: number;
  case_total: number;
  time_ms: number;
  time_taken: number;
  memory_kb: number;
  memory_taken: number;
  compile_error: string;
  submitted_at: string;
  testcases: SubmissionTestcaseItem[];
  is_owner?: boolean;
  can_view_source?: boolean;
  can_rejudge?: boolean;
  can_abort?: boolean;
}

function formatScore(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatMemoryMb(memoryKb: number): string {
  const kb = Math.max(0, memoryKb);
  if (kb === 0) return '0 MB';
  const mb = kb / 1024;
  if (mb >= 10) return `${mb.toFixed(1)} MB`;
  if (mb >= 1) return `${mb.toFixed(2).replace(/\.?0+$/, '')} MB`;
  return `${mb.toFixed(2)} MB`;
}

export const SubmissionDetailView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const subId = Number(id || '0');
  return <SubmissionDetailInner key={subId} subId={subId} />;
};

const SubmissionDetailInner: React.FC<{ subId: number }> = ({ subId }) => {
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();
  const qc = useQueryClient();

  const invalidId = !Number.isInteger(subId) || subId <= 0;
  const queryKey = useMemo(
    () => ['submission-detail', subId, Boolean(token)] as const,
    [subId, token],
  );

  const {
    data: detail,
    isLoading: loading,
    isError: notFoundErr,
    refetch,
  } = useQuery<SubmissionDetailData>({
    queryKey,
    enabled: !invalidId,
    retry: false,
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v2/submission/${subId}`, { headers });
      if (!res.ok) {
        throw new Error('Not found');
      }
      const json = (await res.json()) as { data?: SubmissionDetailData };
      if (!json?.data) {
        throw new Error('Not found');
      }
      return json.data;
    },
    refetchInterval: (q) => {
      const cur = q.state.data;
      return cur && cur.status !== 'done' && cur.verdict === 'QU' ? 1200 : false;
    },
  });

  const isRunning = Boolean(detail && detail.status !== 'done' && detail.verdict === 'QU');

  const handleRealtimeUpdate = useCallback(
    (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const p = payload as Record<string, unknown>;
      const evId = Number(p.submission_id ?? p.id ?? 0);
      if (Math.round(evId) !== subId) return;

      qc.setQueryData<SubmissionDetailData>(queryKey, (prev) => {
        if (!prev) return prev;
        const nextStatus = typeof p.status === 'string' ? p.status : prev.status;
        return {
          ...prev,
          status: nextStatus,
          result:
            p.result === null || typeof p.result === 'string'
              ? (p.result as string | null)
              : prev.result,
          verdict: typeof p.verdict === 'string' ? p.verdict : prev.verdict,
          current_case:
            typeof p.current_case === 'number' ? p.current_case : prev.current_case,
          total_cases: typeof p.total_cases === 'number' ? p.total_cases : prev.total_cases,
          passed_cases:
            typeof p.passed_cases === 'number' ? p.passed_cases : prev.passed_cases,
          points: typeof p.points === 'number' ? p.points : prev.points,
          max_points:
            typeof p.max_points === 'number' && p.max_points > 0
              ? p.max_points
              : prev.max_points,
          case_points:
            typeof p.case_points === 'number' ? p.case_points : prev.case_points,
          case_total: typeof p.case_total === 'number' ? p.case_total : prev.case_total,
          time_ms: typeof p.time_ms === 'number' ? p.time_ms : prev.time_ms,
          memory_kb: typeof p.memory_kb === 'number' ? p.memory_kb : prev.memory_kb,
          compile_error:
            typeof p.compile_error === 'string' ? p.compile_error : prev.compile_error,
        };
      });

      if (p.status === 'done') {
        void refetch();
      }
    },
    [subId, qc, queryKey, refetch],
  );

  const socketHandlers = useMemo(
    () => ({ submission_update: handleRealtimeUpdate }),
    [handleRealtimeUpdate],
  );

  useSocketRoom(
    isRunning && subId > 0 ? `submission:${subId}` : null,
    token,
    socketHandlers,
  );
  useSocketRoom(
    isRunning && user?.id ? `user:${user.id}` : null,
    token,
    socketHandlers,
  );

  const { data: sourceCode = '', isLoading: sourceLoading } = useQuery<string>({
    queryKey: ['submission-source', subId, Boolean(token)],
    enabled: Boolean(!invalidId && detail?.can_view_source),
    retry: false,
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/v2/submission/${subId}/source`, { headers });
      if (!res.ok) return '';
      const json = (await res.json()) as { data?: { source_code?: string } };
      return typeof json?.data?.source_code === 'string' ? json.data.source_code : '';
    },
  });

  const handleRejudge = async () => {
    if (!token || !detail) return;
    const res = await fetch(`/api/admin/rejudge/${detail.id}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      void refetch();
    }
  };

  if (loading) {
    return (
      <div className="tyyoj-glass rounded-2xl p-8 text-center text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-pink-500" />
        <span>{t('submission.loading')}</span>
      </div>
    );
  }

  if (notFoundErr || !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/submissions"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-pink-600 dark:text-pink-300 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('submission.back_to_submissions')}</span>
        </Link>
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-300">
          {t('submission.not_found')}
        </div>
      </div>
    );
  }

  const displayVerdict = detail.result || detail.verdict || 'QU';
  const maxPts = detail.max_points > 0 ? detail.max_points : 100;
  const isAccepted = displayVerdict === 'AC';
  const isPartial =
    !isAccepted &&
    (displayVerdict === 'CE' || (detail.points > 0 && detail.points < maxPts));

  const ToneIcon = isAccepted ? CheckCircle2 : isPartial ? AlertCircle : XCircle;
  const toneClass = isAccepted
    ? 'text-emerald-600 dark:text-emerald-400'
    : isPartial
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  const runtimeMs =
    detail.time_ms > 0 ? detail.time_ms : Math.round(detail.time_taken * 1000);
  const memKb = detail.memory_kb > 0 ? detail.memory_kb : detail.memory_taken;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/submissions"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-pink-600 dark:text-pink-300 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('submission.back_to_submissions')}</span>
        </Link>
        {detail.can_rejudge && (
          <button
            type="button"
            onClick={handleRejudge}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('submissions.rejudge')}</span>
          </button>
        )}
      </div>

      {/* Primary Summary Card */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white font-mono">
                #{detail.id}
              </h1>
              {detail.status === 'done' ? (
                <div className="inline-flex items-center gap-2">
                  <ToneIcon className={`w-5 h-5 ${toneClass}`} />
                  <VerdictBadge verdict={displayVerdict} variant="pill" />
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>
                    {detail.status === 'judging' && detail.total_cases > 0
                      ? `${t('submission.judging_case')} ${detail.current_case} / ${detail.total_cases}`
                      : detail.status === 'compiling'
                        ? t('submission.compiling_banner')
                        : t('submission.queued_banner')}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
              <Link
                to={`/user/${detail.username}`}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300"
              >
                <UserAvatar username={detail.username} avatarUrl={detail.avatar_url} size="xs" />
                <span>{detail.username}</span>
              </Link>
              <span>&bull;</span>
              <Link
                to={`/problem/${detail.problem}`}
                className="font-mono font-bold text-pink-600 dark:text-pink-300 hover:underline"
              >
                {detail.problem}
              </Link>
              <span>&bull;</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-900/5 dark:bg-white/10">
                {detail.language}
              </span>
            </div>
          </div>

          {/* Primary Scaled Score Box */}
          <div
            data-testid="submission-primary-score"
            className="rounded-xl border border-slate-900/10 dark:border-white/15 bg-white/50 dark:bg-black/25 px-4 py-3 text-right min-w-[170px]"
          >
            <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
              {t('submissions.score')}
            </div>
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatScore(detail.points)} / {formatScore(maxPts)}{' '}
              <span className="text-sm font-sans font-medium opacity-75">
                {t('submission.points_unit')}
              </span>
            </div>
          </div>
        </div>

        {/* Secondary Metrics & Raw Case Breakdown */}
        <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-slate-900/10 dark:border-white/10 text-xs sm:text-sm font-mono tabular-nums text-slate-700 dark:text-slate-200">
          {detail.total_cases > 0 && (
            <span data-testid="submission-passed-ratio">
              {detail.passed_cases} / {detail.total_cases} {t('submission.passed_cases_unit')}
            </span>
          )}
          {detail.case_total > 0 && (
            <span
              data-testid="submission-raw-case-score"
              className="px-2.5 py-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300"
            >
              {t('submission.raw_case_score')}: {formatScore(detail.case_points)} /{' '}
              {formatScore(detail.case_total)}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-500" />
            {Math.round(runtimeMs)} ms
          </span>
          <span className="inline-flex items-center gap-1">
            <HardDrive className="w-3.5 h-3.5 text-purple-500" />
            {formatMemoryMb(memKb)}
          </span>
        </div>

        {detail.compile_error?.trim() && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
            <div className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
              {t('submission.view_compile_error')}
            </div>
            <pre className="max-h-60 overflow-auto rounded-lg bg-slate-950/90 text-amber-100 p-3 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed">
              {detail.compile_error}
            </pre>
          </div>
        )}
      </div>

      {/* Per-Testcase Breakdown */}
      <div className="rounded-2xl tyyoj-glass overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 font-bold text-sm text-slate-900 dark:text-white">
          {t('submission.testcase_breakdown')}
        </div>
        {detail.testcases.length === 0 ? (
          <div className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            {t('submission.no_testcase_results')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm font-mono tabular-nums">
              <thead className="bg-white/40 dark:bg-black/20 border-b border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-2.5">{t('submission.testcase_col')}</th>
                  <th className="px-5 py-2.5">{t('submissions.verdict')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submission.points_col')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submissions.time')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submissions.memory')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {detail.testcases.map((tc, idx) => (
                  <tr key={`${tc.testcase_id ?? 'tc'}-${idx}`}>
                    <td className="px-5 py-2.5 text-slate-500 dark:text-slate-400">
                      #{idx + 1}
                    </td>
                    <td className="px-5 py-2.5">
                      <VerdictBadge verdict={tc.verdict} variant="compact" />
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-900 dark:text-white">
                      {formatScore(tc.points)}
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {Math.round(tc.time_taken * 1000)} ms
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {formatMemoryMb(tc.memory_taken)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Source Code Section (Owner / Authorized Viewers) */}
      {detail.can_view_source && (
        <div className="rounded-2xl tyyoj-glass overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Code2 className="w-4 h-4 text-pink-500" />
            <span>{t('submission.source_section')}</span>
          </div>
          <div className="p-4">
            {sourceLoading ? (
              <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('submissions.loading_source')}
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-slate-900/10 dark:border-white/10 text-sm">
                <CodeMirror
                  value={sourceCode || ''}
                  height="340px"
                  theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
                  extensions={detail.language?.startsWith('PY') ? [python()] : [cpp()]}
                  editable={false}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
