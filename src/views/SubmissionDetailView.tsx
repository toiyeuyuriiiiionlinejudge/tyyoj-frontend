/**
 * @file Submission detail page (`/submission/:id`) displaying problem-scaled primary score
 * (`points / max_points`), live evaluation telemetry, raw testcase score breakdown
 * (`case_points / case_total`), per-testcase verdicts, compiler output, and source code.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  HardDrive,
  Layers,
  Loader2,
  RotateCcw,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { SubmissionHashBadge } from '../components/SubmissionHashBadge';
import { getSubmissionPath } from '../utils/submissionUrl';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { formatDateTime } from '../utils/format';
import { getCodeMirrorTheme } from '../utils/editorThemes';

interface SubmissionSubtaskItem {
  batch_id: number;
  verdict: string;
  points: number;
  max_points: number;
  passed_cases: number;
  total_cases: number;
  time_ms: number;
  memory_kb: number;
}

interface SubmissionTestcaseItem {
  testcase_id?: number | null;
  case_number?: number;
  batch_id?: number;
  is_pretest?: boolean;
  verdict: string;
  status?: string;
  points: number;
  max_points?: number;
  time_taken: number;
  time_ms?: number;
  memory_taken: number;
  memory_kb?: number;
  stdout?: string | null;
  stderr?: string | null;
  checker_feedback?: string | null;
  input_preview?: string | null;
  expected_preview?: string | null;
  output_preview?: string | null;
}

interface SubmissionDetailData {
  id: number;
  submission_id: number;
  public_id?: string;
  short_id?: string;
  username: string;
  avatar_url?: string;
  problem: string;
  problem_code?: string;
  contest_key?: string | null;
  language: string;
  status: 'queued' | 'compiling' | 'judging' | 'done' | string;
  result: string | null;
  verdict: string;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  is_virtual?: boolean | null;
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
  rejudged_at?: string | null;
  judge_node?: string | null;
  is_admin_view?: boolean;
  effective_visibility?: string;
  subtasks?: SubmissionSubtaskItem[];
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
  const { id, problemCode, hash } = useParams<{
    id?: string;
    problemCode?: string;
    hash?: string;
  }>();
  const lookupKey = (hash || id || '').trim();
  const routeProblemCode = (problemCode || '').trim();
  return (
    <SubmissionDetailInner
      key={`${routeProblemCode}:${lookupKey}`}
      lookupKey={lookupKey}
      routeProblemCode={routeProblemCode}
    />
  );
};

const SubmissionDetailInner: React.FC<{ lookupKey: string; routeProblemCode: string }> = ({
  lookupKey,
  routeProblemCode,
}) => {
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [expandedCases, setExpandedCases] = useState<Record<number, boolean>>({});
  const [actionBanner, setActionBanner] = useState<{ msg: string; err?: boolean } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const toggleCaseInspect = (idx: number) => {
    setExpandedCases((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const isNumericLookup = /^\d+$/.test(lookupKey) && Number(lookupKey) > 0;
  const isHexLookup = /^[a-f0-9]{7,64}$/i.test(lookupKey);
  const invalidId = !isNumericLookup && !isHexLookup;
  const queryKey = useMemo(
    () => ['submission-detail', routeProblemCode, lookupKey, Boolean(token)] as const,
    [routeProblemCode, lookupKey, token],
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
      const endpoint = routeProblemCode
        ? `/api/v2/problem/${encodeURIComponent(routeProblemCode)}/submission/${encodeURIComponent(lookupKey)}`
        : `/api/v2/submission/${encodeURIComponent(lookupKey)}`;
      const res = await fetch(endpoint, { headers });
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

  useEffect(() => {
    if (!detail?.public_id || !(detail.problem_code || detail.problem)) return;
    const canonical = getSubmissionPath(detail);
    const expectedCurrent = routeProblemCode
      ? `/${encodeURIComponent(routeProblemCode)}/submission/${lookupKey.toLowerCase()}`
      : `/submission/${lookupKey.toLowerCase()}`;
    if (canonical !== expectedCurrent) {
      navigate(canonical, { replace: true });
    }
  }, [detail, routeProblemCode, lookupKey, navigate]);

  const detailId = detail?.id;
  const detailPublicId = detail?.public_id;
  const isRunning = Boolean(detail && detail.status !== 'done' && detail.verdict === 'QU');

  const handleRealtimeUpdate = useCallback(
    (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const p = payload as Record<string, unknown>;
      const evId = Number(p.submission_id ?? p.id ?? 0);
      const evPub = typeof p.public_id === 'string' ? p.public_id.toLowerCase() : '';
      const matchedByNumeric =
        (isNumericLookup && Math.round(evId) === Number(lookupKey)) ||
        (detailId && Math.round(evId) === detailId);
      const matchedByHash =
        Boolean(evPub) &&
        (evPub === lookupKey.toLowerCase() ||
          (detailPublicId && evPub === detailPublicId.toLowerCase()));
      if (!matchedByNumeric && !matchedByHash) return;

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
    [detailId, detailPublicId, isNumericLookup, lookupKey, qc, queryKey, refetch],
  );

  const socketHandlers = useMemo(
    () => ({ submission_update: handleRealtimeUpdate }),
    [handleRealtimeUpdate],
  );

  useSocketRoom(
    isRunning && detail?.id ? `submission:${detail.id}` : null,
    token,
    socketHandlers,
  );
  useSocketRoom(
    isRunning && (detail?.public_id || isHexLookup)
      ? `submission:${detail?.public_id || lookupKey.toLowerCase()}`
      : null,
    token,
    socketHandlers,
  );
  useSocketRoom(
    isRunning && user?.id ? `user:${user.id}` : null,
    token,
    socketHandlers,
  );

  const sourceFetchKey = detail?.public_id || detail?.id || lookupKey;
  const { data: sourceCode = '', isLoading: sourceLoading } = useQuery<string>({
    queryKey: ['submission-source', sourceFetchKey, Boolean(token)],
    enabled: Boolean(!invalidId && detail?.can_view_source),
    retry: false,
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/v2/submission/${encodeURIComponent(String(sourceFetchKey))}/source`,
        { headers },
      );
      if (!res.ok) return '';
      const json = (await res.json()) as { data?: { source_code?: string } };
      return typeof json?.data?.source_code === 'string' ? json.data.source_code : '';
    },
  });

  const handleRejudge = async () => {
    if (!token || !detail || actionBusy) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/v2/submission/${detail.id}/rejudge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        qc.setQueryData<SubmissionDetailData>(queryKey, (prev) =>
          prev
            ? {
                ...prev,
                status: 'queued',
                verdict: 'QU',
                result: null,
                current_case: 0,
                passed_cases: 0,
                points: 0,
                case_points: 0,
                compile_error: '',
                subtasks: [],
                testcases: [],
              }
            : prev,
        );
        setActionBanner({ msg: t('submission.rejudge_queued_toast') });
        void refetch();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setActionBanner({ msg: d.error || t('admin.rejudge_err'), err: true });
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleAbort = async () => {
    if (!token || !detail || actionBusy) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/v2/submission/${detail.id}/abort`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setActionBanner({ msg: t('submission.abort_done_toast') });
        void refetch();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setActionBanner({ msg: d.error || t('admin.abort_err'), err: true });
      }
    } finally {
      setActionBusy(false);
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
    (displayVerdict === 'CE' ||
      displayVerdict === 'PA' ||
      (detail.points > 0 && detail.points < maxPts));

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
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/submissions"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-pink-600 dark:text-pink-300 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('submission.back_to_submissions')}</span>
          </Link>
          {detail.contest_key && (
            <Link
              to={`/contest/${detail.contest_key}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tyyoj-glass-subtle text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:text-pink-600 dark:hover:text-pink-300 transition"
            >
              <span>{t('problem.contest_mode')}: {detail.contest_key}</span>
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {detail.is_admin_view && (
            <span
              data-testid="submission-admin-view-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('submission.admin_view_badge')}</span>
            </span>
          )}
          {detail.can_abort && isRunning && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleAbort}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 disabled:opacity-50 transition cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{t('submissions.abort')}</span>
            </button>
          )}
          {detail.can_rejudge && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleRejudge}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 disabled:opacity-50 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('submissions.rejudge')}</span>
            </button>
          )}
        </div>
      </div>

      {actionBanner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            actionBanner.err
              ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {actionBanner.msg}
        </div>
      )}

      {/* Primary Summary Card */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display-page text-slate-900 dark:text-white tabular-nums-meta flex items-center gap-2">
                <SubmissionHashBadge
                  submission={detail}
                  problemCode={detail.problem_code || detail.problem}
                  asLink={false}
                  showCopy
                  className="text-base sm:text-lg"
                />
              </h1>
              {detail.status === 'done' ? (
                <div className="inline-flex flex-wrap items-center gap-2">
                  <ToneIcon className={`w-5 h-5 ${toneClass}`} />
                  <VerdictBadge
                    verdict={displayVerdict}
                    gradingPhase={detail.grading_phase}
                    pretestPassed={detail.pretest_passed}
                    includePretestPoints={detail.include_pretest_points}
                    showPretestScorePolicy
                    variant="pill"
                  />
                  {detail.is_virtual && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold border border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300">
                      {t('verdict.virtual_badge')}
                    </span>
                  )}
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
                to={
                  detail.contest_key
                    ? `/problem/${detail.problem}?contest=${detail.contest_key}`
                    : `/problem/${detail.problem}`
                }
                className="font-mono font-bold text-pink-600 dark:text-pink-300 hover:underline"
              >
                {detail.problem}
              </Link>
              <span>&bull;</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-900/5 dark:bg-white/10">
                {detail.language}
              </span>
              {detail.effective_visibility && (
                <>
                  <span>&bull;</span>
                  <span
                    data-testid="submission-effective-visibility"
                    className="text-xs px-2 py-0.5 rounded-md bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300"
                  >
                    {t('submission.visibility_label')}:{' '}
                    {t(`wpadmin.tc_vis_${detail.effective_visibility}`)}
                  </span>
                </>
              )}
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
          {detail.judge_node && (
            <span
              data-testid="submission-judge-node"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs"
            >
              <Server className="w-3.5 h-3.5" />
              {t('submission.judge_node_label')}: {detail.judge_node}
            </span>
          )}
          {detail.rejudged_at && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {t('submission.rejudged_at_label')}: {formatDateTime(detail.rejudged_at)}
            </span>
          )}
        </div>

        {detail.grading_phase === 'pretest' && (
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs font-medium text-cyan-800 dark:text-cyan-200">
            {t('submission.phase_pretest_note')}
          </div>
        )}
        {detail.grading_phase !== 'pretest' && detail.include_pretest_points === false && (
          <div className="rounded-xl border border-slate-400/30 bg-slate-500/10 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('submission.pretest_points_excluded_note')}
          </div>
        )}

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

      {/* Subtask Breakdown (when batched subtasks are available) */}
      {detail.subtasks && detail.subtasks.length > 0 && (
        <div
          data-testid="submission-subtask-breakdown"
          className="rounded-2xl tyyoj-glass overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-500" />
            <span>{t('submission.subtask_breakdown')}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm font-mono tabular-nums">
              <thead className="bg-white/40 dark:bg-black/20 border-b border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-2.5">{t('submission.subtask_label')}</th>
                  <th className="px-5 py-2.5">{t('submissions.verdict')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submission.subtask_passed')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submission.points_col')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submissions.time')}</th>
                  <th className="px-5 py-2.5 text-right">{t('submissions.memory')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {detail.subtasks.map((st) => (
                  <tr key={`subtask-${st.batch_id}`}>
                    <td className="px-5 py-2.5 font-semibold text-slate-700 dark:text-slate-200">
                      #{st.batch_id}
                    </td>
                    <td className="px-5 py-2.5">
                      <VerdictBadge verdict={st.verdict} variant="compact" />
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {st.passed_cases} / {st.total_cases}
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-900 dark:text-white">
                      {formatScore(st.points)} / {formatScore(st.max_points)}
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {Math.round(st.time_ms)} ms
                    </td>
                    <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {formatMemoryMb(st.memory_kb)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Per-Testcase Breakdown */}
      <div
        data-testid="submission-testcase-breakdown"
        className="rounded-2xl tyyoj-glass overflow-hidden"
      >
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
                  <th className="px-5 py-2.5 text-right">{t('submission.inspect_case')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {detail.testcases.map((tc, idx) => {
                  const caseNum = tc.case_number && tc.case_number > 0 ? tc.case_number : idx + 1;
                  const outPreview = tc.output_preview ?? tc.stdout ?? null;
                  const hasDiag = Boolean(
                    tc.checker_feedback ||
                      tc.input_preview ||
                      tc.expected_preview ||
                      outPreview ||
                      tc.stderr,
                  );
                  const isOpen = Boolean(expandedCases[idx]);
                  const timeMsVal =
                    tc.time_ms !== undefined ? tc.time_ms : tc.time_taken * 1000;
                  const memKbVal =
                    tc.memory_kb !== undefined ? tc.memory_kb : tc.memory_taken;

                  return (
                    <React.Fragment key={`${tc.testcase_id ?? 'tc'}-${idx}`}>
                      <tr
                        className={
                          hasDiag
                            ? 'hover:bg-white/45 dark:hover:bg-white/5 cursor-pointer transition'
                            : undefined
                        }
                        onClick={() => {
                          if (hasDiag) toggleCaseInspect(idx);
                        }}
                      >
                        <td className="px-5 py-2.5 text-slate-600 dark:text-slate-300">
                          <span>#{caseNum}</span>
                          {tc.batch_id && tc.batch_id > 0 ? (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[10px]">
                              B{tc.batch_id}
                            </span>
                          ) : null}
                          {tc.is_pretest ? (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 text-[10px] font-bold">
                              {t('submission.col_pretest_tag')}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-5 py-2.5">
                          <VerdictBadge verdict={tc.verdict} variant="compact" />
                        </td>
                        <td className="px-5 py-2.5 text-right text-slate-900 dark:text-white">
                          {tc.max_points && tc.max_points > 0
                            ? `${formatScore(tc.points)} / ${formatScore(tc.max_points)}`
                            : formatScore(tc.points)}
                        </td>
                        <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                          {Math.round(timeMsVal)} ms
                        </td>
                        <td className="px-5 py-2.5 text-right text-slate-600 dark:text-slate-300">
                          {formatMemoryMb(memKbVal)}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {hasDiag ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCaseInspect(idx);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg tyyoj-glass-subtle text-xs font-sans font-semibold text-pink-600 dark:text-pink-300 cursor-pointer"
                            >
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                              <span>{t('submission.inspect_case')}</span>
                            </button>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600">-</span>
                          )}
                        </td>
                      </tr>
                      {hasDiag && isOpen && (
                        <tr>
                          <td colSpan={6} className="px-5 py-4 bg-slate-950/[0.03] dark:bg-black/30">
                            <div className="space-y-3 font-sans">
                              {tc.checker_feedback && (
                                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                                  <div className="font-bold text-amber-800 dark:text-amber-300 mb-1">
                                    {t('submission.checker_feedback')}
                                  </div>
                                  <pre className="font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                                    {tc.checker_feedback}
                                  </pre>
                                </div>
                              )}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                {tc.input_preview !== null && tc.input_preview !== undefined && (
                                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-slate-900/80 p-3">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                                      {t('submission.input_preview')}
                                    </div>
                                    <pre className="font-mono text-xs max-h-40 overflow-auto whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                                      {tc.input_preview}
                                    </pre>
                                  </div>
                                )}
                                {tc.expected_preview !== null && tc.expected_preview !== undefined && (
                                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-slate-900/80 p-3">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                                      {t('submission.expected_preview')}
                                    </div>
                                    <pre className="font-mono text-xs max-h-40 overflow-auto whitespace-pre-wrap break-words text-emerald-700 dark:text-emerald-300">
                                      {tc.expected_preview}
                                    </pre>
                                  </div>
                                )}
                                {outPreview !== null && outPreview !== undefined && (
                                  <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-slate-900/80 p-3">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                                      {t('submission.output_preview')}
                                    </div>
                                    <pre className="font-mono text-xs max-h-40 overflow-auto whitespace-pre-wrap break-words text-rose-700 dark:text-rose-300">
                                      {outPreview}
                                    </pre>
                                  </div>
                                )}
                              </div>
                              {tc.stderr && (
                                <div className="rounded-xl border border-rose-500/20 bg-rose-500/8 p-3">
                                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-1">
                                    stderr
                                  </div>
                                  <pre className="font-mono text-xs max-h-32 overflow-auto whitespace-pre-wrap break-words text-rose-800 dark:text-rose-200">
                                    {tc.stderr}
                                  </pre>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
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
