/**
 * @file Inline live submission judging progress & final score summary card
 * rendered directly below the problem submission button on problem pages.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  HardDrive,
  Loader2,
  XCircle,
} from 'lucide-react';
import { VerdictBadge } from './VerdictBadge';
import { SubmissionHashBadge } from './SubmissionHashBadge';
import { getSubmissionPath } from '../utils/submissionUrl';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { usePageVisibility } from '../hooks/usePageVisibility';

export type SubmissionLifecycleStatus = 'queued' | 'compiling' | 'judging' | 'done';

export interface LiveSubmissionProgress {
  submission_id: number;
  public_id?: string | null;
  short_id?: string | null;
  problem_code?: string | null;
  status: SubmissionLifecycleStatus;
  result: string | null;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  is_virtual?: boolean | null;
  current_case: number;
  total_cases: number;
  passed_cases: number;
  points: number;
  max_points: number;
  time_ms: number;
  memory_kb: number;
  compile_error: string;
}

export interface InlineSubmissionInitialSeed {
  public_id?: string | null;
  short_id?: string | null;
  problem_code?: string | null;
  status?: string | null;
  result?: string | null;
  verdict?: string | null;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  is_virtual?: boolean | null;
  current_case?: number | null;
  total_cases?: number | null;
  passed_cases?: number | null;
  points?: number | null;
  max_points?: number | null;
  time_ms?: number | null;
  memory_kb?: number | null;
  compile_error?: string | null;
}

export interface InlineSubmissionStatusCardProps {
  submissionId: number;
  publicId?: string | null;
  shortId?: string | null;
  problemCode?: string | null;
  problemPoints?: number;
  initialSeed?: InlineSubmissionInitialSeed | null;
  onFinalAccepted?: (submissionId: number) => void;
}

const STAGE_RANK: Record<SubmissionLifecycleStatus, number> = {
  queued: 0,
  compiling: 1,
  judging: 2,
  done: 3,
};

function normalizeStatus(raw: unknown, verdictFallback?: unknown): SubmissionLifecycleStatus {
  if (raw === 'queued' || raw === 'compiling' || raw === 'judging' || raw === 'done') {
    return raw;
  }
  if (typeof verdictFallback === 'string' && verdictFallback && verdictFallback !== 'QU') {
    return 'done';
  }
  return 'queued';
}

function normalizeResult(rawResult: unknown, rawVerdict?: unknown): string | null {
  const candidate =
    typeof rawResult === 'string' && rawResult.trim()
      ? rawResult.trim()
      : typeof rawVerdict === 'string' && rawVerdict.trim() && rawVerdict !== 'QU' && rawVerdict !== '?'
        ? rawVerdict.trim()
        : null;
  if (!candidate) return null;
  return candidate === 'RTE' ? 'RE' : candidate;
}

function normalizeNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function createInitialProgress(
  submissionId: number,
  seed?: InlineSubmissionInitialSeed | null,
  problemPoints?: number,
  publicId?: string | null,
  shortId?: string | null,
  problemCode?: string | null,
): LiveSubmissionProgress {
  const status = normalizeStatus(seed?.status, seed?.verdict);
  const fallbackMax =
    typeof problemPoints === 'number' && problemPoints > 0 ? problemPoints : 100;
  const maxPts = Math.max(0, normalizeNumber(seed?.max_points, fallbackMax));
  return {
    submission_id: submissionId,
    public_id: publicId ?? seed?.public_id ?? null,
    short_id: shortId ?? seed?.short_id ?? null,
    problem_code: problemCode ?? seed?.problem_code ?? null,
    status,
    result: status === 'done' ? normalizeResult(seed?.result, seed?.verdict) : null,
    grading_phase: seed?.grading_phase ?? 'full',
    pretest_passed: seed?.pretest_passed ?? null,
    include_pretest_points: seed?.include_pretest_points ?? true,
    is_virtual: seed?.is_virtual ?? false,
    current_case: Math.max(0, Math.round(normalizeNumber(seed?.current_case, 0))),
    total_cases: Math.max(0, Math.round(normalizeNumber(seed?.total_cases, 0))),
    passed_cases: Math.max(0, Math.round(normalizeNumber(seed?.passed_cases, 0))),
    points: Math.max(0, normalizeNumber(seed?.points, 0)),
    max_points: maxPts > 0 ? maxPts : fallbackMax,
    time_ms: Math.max(0, normalizeNumber(seed?.time_ms, 0)),
    memory_kb: Math.max(0, Math.round(normalizeNumber(seed?.memory_kb, 0))),
    compile_error: typeof seed?.compile_error === 'string' ? seed.compile_error : '',
  };
}

function mergeMonotonicProgress(
  prev: LiveSubmissionProgress,
  rawPayload: Record<string, unknown>,
  expectedSubmissionId: number,
): LiveSubmissionProgress {
  const payloadSubId = normalizeNumber(
    rawPayload.submission_id ?? rawPayload.id,
    expectedSubmissionId,
  );
  const incomingPubId =
    typeof rawPayload.public_id === 'string' && rawPayload.public_id
      ? rawPayload.public_id
      : prev.public_id ?? null;
  const incomingShortId =
    typeof rawPayload.short_id === 'string' && rawPayload.short_id
      ? rawPayload.short_id
      : prev.short_id ?? null;
  const incomingProbCode =
    typeof rawPayload.problem_code === 'string' && rawPayload.problem_code
      ? rawPayload.problem_code
      : typeof rawPayload.problem === 'string' && rawPayload.problem
        ? rawPayload.problem
        : prev.problem_code ?? null;

  const matchedByPub =
    Boolean(prev.public_id) &&
    typeof rawPayload.public_id === 'string' &&
    rawPayload.public_id === prev.public_id;
  if (Math.round(payloadSubId) !== expectedSubmissionId && !matchedByPub) {
    return prev;
  }

  const nextStatus = normalizeStatus(rawPayload.status, rawPayload.verdict);
  const prevRank = STAGE_RANK[prev.status];
  const nextRank = STAGE_RANK[nextStatus];

  const nextPhase =
    typeof rawPayload.grading_phase === 'string' && rawPayload.grading_phase
      ? rawPayload.grading_phase
      : prev.grading_phase ?? 'full';
  const nextPretestPassed =
    rawPayload.pretest_passed !== undefined
      ? (rawPayload.pretest_passed as boolean | null)
      : prev.pretest_passed ?? null;
  const nextIncludePretestPoints =
    typeof rawPayload.include_pretest_points === 'boolean'
      ? rawPayload.include_pretest_points
      : prev.include_pretest_points ?? true;
  const nextIsVirtual =
    typeof rawPayload.is_virtual === 'boolean'
      ? rawPayload.is_virtual
      : prev.is_virtual ?? false;

  if (nextRank < prevRank) {
    return {
      ...prev,
      public_id: incomingPubId,
      short_id: incomingShortId,
      problem_code: incomingProbCode,
      grading_phase: nextPhase,
      pretest_passed: nextPretestPassed,
      include_pretest_points: nextIncludePretestPoints,
      is_virtual: nextIsVirtual,
    };
  }

  const nextTotalCases = Math.max(
    prev.total_cases,
    Math.round(normalizeNumber(rawPayload.total_cases, prev.total_cases)),
  );
  const incomingMaxPoints = normalizeNumber(rawPayload.max_points, prev.max_points);
  const nextMaxPoints =
    incomingMaxPoints > 0 ? incomingMaxPoints : prev.max_points > 0 ? prev.max_points : 100;

  if (nextStatus === 'done') {
    const finalTimeMs =
      rawPayload.time_ms !== undefined
        ? normalizeNumber(rawPayload.time_ms, prev.time_ms)
        : normalizeNumber(rawPayload.time_taken, prev.time_ms / 1000) * 1000;
    const finalMemoryKb =
      rawPayload.memory_kb !== undefined
        ? Math.round(normalizeNumber(rawPayload.memory_kb, prev.memory_kb))
        : Math.round(normalizeNumber(rawPayload.memory_taken, prev.memory_kb));
    const finalCurrent =
      rawPayload.current_case !== undefined
        ? Math.max(0, Math.round(normalizeNumber(rawPayload.current_case, nextTotalCases)))
        : nextTotalCases;
    const incomingCompileErr =
      typeof rawPayload.compile_error === 'string'
        ? rawPayload.compile_error
        : prev.compile_error;

    return {
      submission_id: expectedSubmissionId,
      public_id: incomingPubId,
      short_id: incomingShortId,
      problem_code: incomingProbCode,
      status: 'done',
      result: normalizeResult(rawPayload.result, rawPayload.verdict),
      grading_phase: nextPhase,
      pretest_passed: nextPretestPassed,
      include_pretest_points: nextIncludePretestPoints,
      is_virtual: nextIsVirtual,
      current_case: finalCurrent,
      total_cases: nextTotalCases,
      passed_cases: Math.max(
        0,
        Math.round(normalizeNumber(rawPayload.passed_cases, prev.passed_cases)),
      ),
      points: Math.max(0, normalizeNumber(rawPayload.points, prev.points)),
      max_points: nextMaxPoints,
      time_ms: Math.max(0, finalTimeMs),
      memory_kb: Math.max(0, finalMemoryKb),
      compile_error: incomingCompileErr,
    };
  }

  const incomingCase = Math.max(0, Math.round(normalizeNumber(rawPayload.current_case, 0)));
  const incomingPassed = Math.max(0, Math.round(normalizeNumber(rawPayload.passed_cases, 0)));
  const incomingPoints = Math.max(0, normalizeNumber(rawPayload.points, 0));
  const incomingTimeMs =
    rawPayload.time_ms !== undefined
      ? Math.max(0, normalizeNumber(rawPayload.time_ms, prev.time_ms))
      : Math.max(0, normalizeNumber(rawPayload.time_taken, prev.time_ms / 1000) * 1000);
  const incomingMemoryKb =
    rawPayload.memory_kb !== undefined
      ? Math.max(0, Math.round(normalizeNumber(rawPayload.memory_kb, prev.memory_kb)))
      : Math.max(0, Math.round(normalizeNumber(rawPayload.memory_taken, prev.memory_kb)));

  if (nextRank === prevRank && nextStatus === 'judging') {
    return {
      ...prev,
      public_id: incomingPubId,
      short_id: incomingShortId,
      problem_code: incomingProbCode,
      grading_phase: nextPhase,
      pretest_passed: nextPretestPassed,
      include_pretest_points: nextIncludePretestPoints,
      is_virtual: nextIsVirtual,
      status: 'judging',
      current_case: Math.max(prev.current_case, incomingCase),
      total_cases: nextTotalCases,
      passed_cases: Math.max(prev.passed_cases, incomingPassed),
      points: Math.max(prev.points, incomingPoints),
      max_points: nextMaxPoints,
      time_ms: Math.max(prev.time_ms, incomingTimeMs),
      memory_kb: Math.max(prev.memory_kb, incomingMemoryKb),
    };
  }

  return {
    ...prev,
    public_id: incomingPubId,
    short_id: incomingShortId,
    problem_code: incomingProbCode,
    grading_phase: nextPhase,
    pretest_passed: nextPretestPassed,
    include_pretest_points: nextIncludePretestPoints,
    is_virtual: nextIsVirtual,
    status: nextStatus,
    result: null,
    current_case: Math.max(prev.current_case, incomingCase),
    total_cases: nextTotalCases,
    passed_cases: Math.max(prev.passed_cases, incomingPassed),
    points: Math.max(prev.points, incomingPoints),
    max_points: nextMaxPoints,
    time_ms: Math.max(prev.time_ms, incomingTimeMs),
    memory_kb: Math.max(prev.memory_kb, incomingMemoryKb),
    compile_error:
      typeof rawPayload.compile_error === 'string' && rawPayload.compile_error
        ? rawPayload.compile_error
        : prev.compile_error,
  };
}

function formatPoints(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatMemoryMb(memoryKb: number): string {
  const mb = Math.max(0, memoryKb) / 1024;
  if (mb >= 10) return mb.toFixed(1);
  if (mb >= 1) return mb.toFixed(2).replace(/\.?0+$/, '');
  return mb.toFixed(2);
}

export const InlineSubmissionStatusCard: React.FC<InlineSubmissionStatusCardProps> = ({
  submissionId,
  publicId,
  shortId,
  problemCode,
  problemPoints,
  initialSeed,
  onFinalAccepted,
}) => {
  const { token, user } = useAuth();
  const { t } = useI18n();
  const [progress, setProgress] = useState<LiveSubmissionProgress>(() =>
    createInitialProgress(submissionId, initialSeed, problemPoints, publicId, shortId, problemCode),
  );
  const [compileExpanded, setCompileExpanded] = useState(false);
  const acceptedFiredForRef = useRef<number | null>(null);
  const isPageVisible = usePageVisibility();

  const isDone = progress.status === 'done';

  const applyIncomingPayload = useCallback(
    (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const record = payload as Record<string, unknown>;
      setProgress((prev) => mergeMonotonicProgress(prev, record, submissionId));
    },
    [submissionId],
  );

  const socketHandlers = useMemo(
    () => ({
      submission_update: applyIncomingPayload,
    }),
    [applyIncomingPayload],
  );

  useSocketRoom(
    !isDone && submissionId ? `submission:${submissionId}` : null,
    token,
    socketHandlers,
  );
  useSocketRoom(
    !isDone && progress.public_id ? `submission:${progress.public_id}` : null,
    token,
    socketHandlers,
  );
  useSocketRoom(
    !isDone && user?.id ? `user:${user.id}` : null,
    token,
    socketHandlers,
  );

  useEffect(() => {
    if (isDone || !isPageVisible) return;

    let cancelled = false;
    let activeController: AbortController | null = null;

    const pollOnce = async () => {
      if (cancelled) return;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`/api/v2/submission/${submissionId}`, {
          headers,
          signal: controller.signal,
        });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { data?: Record<string, unknown> };
        if (!cancelled && json?.data) {
          setProgress((prev) => mergeMonotonicProgress(prev, json.data!, submissionId));
        }
      } catch {
        // Ignore transient poll aborts/network retries; next tick retries cleanly
      }
    };

    const initialTimer = window.setTimeout(() => {
      void pollOnce();
    }, 120);
    const intervalId = window.setInterval(() => {
      void pollOnce();
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      activeController?.abort();
    };
  }, [submissionId, token, isDone, isPageVisible]);

  useEffect(() => {
    if (
      progress.status === 'done' &&
      progress.result === 'AC' &&
      progress.grading_phase !== 'pretest' &&
      acceptedFiredForRef.current !== submissionId
    ) {
      acceptedFiredForRef.current = submissionId;
      onFinalAccepted?.(submissionId);
    }
  }, [progress.status, progress.result, progress.grading_phase, submissionId, onFinalAccepted]);

  if (progress.status === 'queued') {
    return (
      <div
        data-testid="inline-submission-status-card"
        data-status="queued"
        className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs sm:text-sm text-sky-800 dark:text-sky-200 space-y-2 transition-colors"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500" />
            </span>
            <span className="truncate">
              {t('submission.queued_banner')} (#{submissionId})
            </span>
          </div>
          <Link
            to={`/submission/${submissionId}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline shrink-0"
          >
            <span>#{submissionId}</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>
    );
  }

  if (progress.status === 'compiling') {
    return (
      <div
        data-testid="inline-submission-status-card"
        data-status="compiling"
        className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5 text-xs sm:text-sm text-indigo-800 dark:text-indigo-200 space-y-2 transition-colors"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold min-w-0">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
            <span className="truncate">
              {t('submission.compiling_banner')} (#{submissionId})...
            </span>
          </div>
          <Link
            to={`/submission/${submissionId}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline shrink-0"
          >
            <span>#{submissionId}</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>
    );
  }

  if (progress.status === 'judging') {
    const hasKnownTotal = progress.total_cases > 0;
    const boundedCase = hasKnownTotal
      ? Math.min(progress.total_cases, Math.max(0, progress.current_case))
      : progress.current_case;
    const pct = hasKnownTotal
      ? Math.min(100, Math.round((boundedCase / progress.total_cases) * 100))
      : 0;

    return (
      <div
        data-testid="inline-submission-status-card"
        data-status="judging"
        className="rounded-xl border border-pink-500/30 bg-pink-500/10 p-3.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 space-y-2.5 transition-colors"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold min-w-0">
            <Loader2 className="w-4 h-4 animate-spin text-pink-500 shrink-0" />
            <span className="truncate">
              {hasKnownTotal
                ? `${t('submission.judging_case')} ${boundedCase} / ${progress.total_cases}`
                : `${t('submission.judging_generic')} (#${submissionId})...`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasKnownTotal && (
              <span className="font-mono font-bold tabular-nums text-pink-700 dark:text-pink-300">
                {pct}%
              </span>
            )}
            <Link
              to={`/submission/${submissionId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-pink-700 dark:text-pink-300 hover:underline"
            >
              <span>#{submissionId}</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
          {hasKnownTotal ? (
            <div
              className="h-full rounded-full bg-gradient-to-r from-pink-500 via-fuchsia-500 to-indigo-500 transition-all duration-300 ease-out"
              style={{ width: `${Math.max(pct, boundedCase > 0 ? 4 : 8)}%` }}
            />
          ) : (
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-pink-500 via-fuchsia-500 to-indigo-500 animate-pulse" />
          )}
        </div>

        {hasKnownTotal && (
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>
              {progress.passed_cases} / {progress.total_cases} {t('submission.passed_cases_unit')}
            </span>
            <span>
              {formatPoints(progress.points)} / {formatPoints(progress.max_points)}{' '}
              {t('submission.points_unit')}
            </span>
          </div>
        )}
      </div>
    );
  }

  // Final completed card (`status === 'done'`)
  const verdictCode = progress.result || 'AC';
  const isPretestPhase = progress.grading_phase === 'pretest';
  const isFullAccepted = verdictCode === 'AC' && !isPretestPhase;
  const isPretestPassed = verdictCode === 'AC' && isPretestPhase;
  const isPartialOrCompile =
    !isFullAccepted &&
    !isPretestPassed &&
    (verdictCode === 'CE' || (progress.points > 0 && progress.points < progress.max_points));

  const cardToneClass = isFullAccepted
    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
    : isPretestPassed
      ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-900 dark:text-cyan-100'
      : isPartialOrCompile
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100'
        : 'border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-100';

  const ToneIcon = isFullAccepted || isPretestPassed
    ? CheckCircle2
    : isPartialOrCompile
      ? AlertCircle
      : XCircle;
  const iconToneClass = isFullAccepted
    ? 'text-emerald-600 dark:text-emerald-400'
    : isPretestPassed
      ? 'text-cyan-600 dark:text-cyan-400'
      : isPartialOrCompile
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';

  const hasCompileError = verdictCode === 'CE' && progress.compile_error.trim().length > 0;

  return (
    <div
      data-testid="inline-submission-status-card"
      data-status="done"
      data-result={verdictCode}
      className={`rounded-xl border p-3.5 text-xs sm:text-sm space-y-2.5 transition-colors ${cardToneClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ToneIcon className={`w-4 h-4 shrink-0 ${iconToneClass}`} />
          <VerdictBadge
            verdict={verdictCode}
            gradingPhase={progress.grading_phase}
            pretestPassed={progress.pretest_passed}
            includePretestPoints={progress.include_pretest_points}
            showPretestScorePolicy
            variant="pill"
          />
        </div>
        <div className="font-mono font-bold tabular-nums text-sm">
          {formatPoints(progress.points)} / {formatPoints(progress.max_points)}{' '}
          <span className="font-sans text-xs font-medium opacity-85">
            {t('submission.points_unit')}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
        <div className="flex flex-wrap items-center gap-3">
          {progress.total_cases > 0 && (
            <span>
              {progress.passed_cases} / {progress.total_cases} {t('submission.passed_cases_unit')}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 opacity-75" />
            {Math.round(progress.time_ms)} ms
          </span>
          <span className="inline-flex items-center gap-1">
            <HardDrive className="w-3.5 h-3.5 opacity-75" />
            {formatMemoryMb(progress.memory_kb)} MB
          </span>
        </div>

        <div className="inline-flex items-center gap-2">
          <SubmissionHashBadge
            submission={{
              id: submissionId,
              public_id: progress.public_id,
              short_id: progress.short_id,
              problem_code: problemCode || progress.problem_code,
            }}
            problemCode={problemCode || progress.problem_code}
            showCopy
          />
          <Link
            to={getSubmissionPath(
              {
                id: submissionId,
                public_id: progress.public_id,
                short_id: progress.short_id,
                problem_code: problemCode || progress.problem_code,
              },
              problemCode || progress.problem_code,
            )}
            className="inline-flex items-center gap-1 font-sans font-semibold underline underline-offset-2 hover:opacity-80"
          >
            <span>{t('submission.details_link')} &rarr;</span>
          </Link>
        </div>
      </div>

      {hasCompileError && (
        <div className="pt-1 border-t border-amber-500/20">
          <button
            type="button"
            onClick={() => setCompileExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
          >
            {compileExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            <span>
              {compileExpanded
                ? t('submission.hide_compile_error')
                : t('submission.view_compile_error')}
            </span>
          </button>

          {compileExpanded && (
            <pre className="mt-2 max-h-44 overflow-auto rounded-lg border border-amber-500/25 bg-slate-950/90 text-amber-100 p-2.5 text-[11px] font-mono whitespace-pre-wrap break-words leading-relaxed">
              {progress.compile_error}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
