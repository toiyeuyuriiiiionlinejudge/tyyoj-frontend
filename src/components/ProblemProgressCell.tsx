/**
 * @file Reusable compact rightmost progress cell showing status icon (green check or dash),
 * tabular best/total score, thin progress bar, and optional click-through to the user's
 * highest-scoring finalized submission.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { Check, Minus } from 'lucide-react';
import { getSubmissionPath } from '../utils/submissionUrl';
import {
  computeProblemProgressPercent,
  formatCompactScore,
  normalizeProgressScore,
} from '../utils/problemProgress';

export interface ProblemProgressCellProps {
  problemCode: string;
  bestScore: number | null | undefined;
  maxScore: number;
  isSolved: boolean;
  hasAttempted: boolean;
  bestSubmissionId?: string | null;
  isPretestPassed?: boolean;
  pretestLabel?: string;
  solvedAriaLabel: string;
  untriedAriaLabel: string;
  linkTitle: string;
}

export const ProblemProgressCell: React.FC<ProblemProgressCellProps> = ({
  problemCode,
  bestScore,
  maxScore,
  isSolved,
  hasAttempted,
  bestSubmissionId,
  isPretestPassed = false,
  pretestLabel,
  solvedAriaLabel,
  untriedAriaLabel,
  linkTitle,
}) => {
  const safeMax = Number.isFinite(maxScore) && maxScore > 0 ? maxScore : 0;
  const normalizedBest = normalizeProgressScore(bestScore, safeMax);
  const pct = computeProblemProgressPercent(normalizedBest, safeMax, isSolved);
  const hasPartialScore = !isSolved && normalizedBest > 0;
  const hasClickableSubmission = Boolean(hasAttempted && bestSubmissionId && bestSubmissionId.trim());

  const bestLabel = formatCompactScore(normalizedBest);
  const maxLabel = formatCompactScore(safeMax);
  const fractionText = `${bestLabel} / ${maxLabel}`;

  const icon = isSolved ? (
    <Check
      aria-label={solvedAriaLabel}
      className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.5] shrink-0"
    />
  ) : isPretestPassed ? (
    <Check
      aria-label={pretestLabel || solvedAriaLabel}
      className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 stroke-[2.25] shrink-0"
    />
  ) : (
    <Minus
      aria-label={untriedAriaLabel}
      className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 stroke-[2.25] shrink-0"
    />
  );

  const scoreToneClass = isSolved
    ? 'text-emerald-700 dark:text-emerald-300'
    : isPretestPassed
      ? 'text-cyan-700 dark:text-cyan-300'
      : hasPartialScore
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-slate-500 dark:text-slate-400';

  const barFillClass = isSolved
    ? 'bg-emerald-500 dark:bg-emerald-400'
    : hasPartialScore
      ? 'bg-amber-500 dark:bg-amber-400'
      : '';

  const content = (
    <>
      <div className="flex items-center justify-between gap-2 w-full">
        {icon}
        <span
          className={`font-mono text-[11px] font-semibold leading-none tabular-nums-meta whitespace-nowrap ${scoreToneClass}`}
        >
          {fractionText}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={fractionText}
        className="mt-1.5 h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden"
      >
        {pct > 0 && (
          <div
            className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      {isPretestPassed && !isSolved && pretestLabel && (
        <span className="mt-1 text-[10px] font-semibold leading-none text-cyan-700 dark:text-cyan-300 text-right truncate">
          {pretestLabel}
        </span>
      )}
    </>
  );

  if (hasClickableSubmission && bestSubmissionId) {
    const targetPath = getSubmissionPath(
      { public_id: bestSubmissionId.trim(), problem_code: problemCode },
      problemCode,
    );
    return (
      <Link
        to={targetPath}
        onClick={(e) => e.stopPropagation()}
        title={`${linkTitle} (${fractionText})`}
        data-testid={`problem-progress-${problemCode}`}
        className="group inline-flex flex-col w-[96px] sm:w-[108px] rounded-lg px-2 py-1 -mx-2 -my-1 hover:bg-slate-900/5 dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500/50 transition cursor-pointer"
      >
        {content}
      </Link>
    );
  }

  return (
    <div
      title={fractionText}
      data-testid={`problem-progress-${problemCode}`}
      className="inline-flex flex-col w-[96px] sm:w-[108px] px-2 py-1 -mx-2 -my-1"
    >
      {content}
    </div>
  );
};
