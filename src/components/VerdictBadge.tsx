/**
 * @file Unified submission and execution verdict badge component.
 */

import React from 'react';
import { useI18n } from '../context/useI18n';

/**
 * Display variant controlling badge geometry and human-readable suffix labels.
 */
export type VerdictBadgeVariant = 'table' | 'compact' | 'rounded' | 'pill';

export interface VerdictBadgeProps {
  /** Canonical verdict code (`AC`, `WA`, `TLE`, `MLE`, `OLE`, `RTE`, `CE`, `QU`, `AB`, `OK`, `?`, etc.). */
  verdict: string;
  /** Visual presentation preset matching the host view density. */
  variant?: VerdictBadgeVariant;
  /** Submission grading phase (`"pretest"` or `"full"`). */
  gradingPhase?: string | null;
  /** Whether all pretest cases passed (`true`/`false`/`null`). */
  pretestPassed?: boolean | null;
  /** Whether pretests contribute to points (`false` surfaces an unobtrusive pill in `pill` mode). */
  includePretestPoints?: boolean | null;
  /** Whether to show the `Không tính điểm` pill alongside final verdict when pretests are excluded. */
  showPretestScorePolicy?: boolean;
}

const PILL_LABELS: Record<string, string> = {
  OK: 'OK (Accepted)',
  AC: 'OK (Accepted)',
  PA: 'PA (Partially Accepted)',
  CE: 'CE (Compile Error)',
  TLE: 'TLE (Time Limit Exceeded)',
  MLE: 'MLE (Memory Limit Exceeded)',
  RTE: 'RTE (Runtime Error)',
  RE: 'RE (Runtime Error)',
  OLE: 'OLE (Output Limit Exceeded)',
};

function getColorClasses(
  verdict: string,
  variant: VerdictBadgeVariant,
  isPretestPhase: boolean,
  pretestPassed?: boolean | null,
): string {
  if (isPretestPhase) {
    if (verdict === 'AC' || verdict === 'OK' || pretestPassed === true) {
      return 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/30';
    }
    if (verdict === 'QU' || verdict === '?') {
      return `bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/25${verdict === 'QU' ? ' animate-pulse' : ''}`;
    }
  }
  switch (verdict) {
    case 'OK':
    case 'AC':
      return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
    case 'PA':
      return 'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/30';
    case 'WA':
      return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
    case 'CE':
    case 'TLE':
      return variant === 'pill' && verdict === 'TLE'
        ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20'
        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
    case 'RTE':
    case 'RE':
      return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
    case 'OLE':
    case 'QU':
    case '?':
      return `bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20${verdict === 'QU' ? ' animate-pulse' : ''}`;
    case 'AB':
      return 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20';
    default:
      return variant === 'compact' || variant === 'rounded'
        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
        : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20';
  }
}

/**
 * Renders a consistent theme-aware status badge for judge and Live IDE verdicts.
 */
export const VerdictBadge: React.FC<VerdictBadgeProps> = ({
  verdict,
  variant = 'table',
  gradingPhase,
  pretestPassed,
  includePretestPoints,
  showPretestScorePolicy = false,
}) => {
  const { t } = useI18n();
  const isPretestPhase = gradingPhase === 'pretest';
  const color = getColorClasses(verdict, variant, isPretestPhase, pretestPassed);
  const shape =
    variant === 'pill'
      ? 'px-2.5 py-1 rounded-full text-xs font-bold border'
      : variant === 'rounded'
      ? 'px-2 py-0.5 rounded-full text-[10px] font-bold border'
      : variant === 'compact'
      ? 'px-2 py-0.5 rounded text-[11px] font-bold border'
      : 'px-2 py-0.5 rounded text-xs font-bold border font-mono';

  let label = variant === 'pill' ? (PILL_LABELS[verdict] ?? verdict) : verdict;
  if (isPretestPhase && verdict !== '?') {
    if (verdict === 'AC' || verdict === 'OK' || pretestPassed === true) {
      label = t('verdict.pretest_passed');
    } else if (verdict !== 'QU') {
      label = `${t('verdict.pretest_prefix')} ${verdict}`;
    }
  }

  const showExcludedPill =
    showPretestScorePolicy && !isPretestPhase && includePretestPoints === false;

  if (!showExcludedPill) {
    return <span className={`inline-flex items-center ${shape} ${color}`}>{label}</span>;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`inline-flex items-center ${shape} ${color}`}>{label}</span>
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border border-slate-400/35 bg-slate-500/10 text-slate-600 dark:text-slate-300">
        {t('verdict.pretest_not_counted')}
      </span>
    </span>
  );
};
