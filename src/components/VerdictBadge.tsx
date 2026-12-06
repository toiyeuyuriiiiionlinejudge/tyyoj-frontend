/**
 * @file Unified submission and execution verdict badge component.
 */

import React from 'react';

/**
 * Display variant controlling badge geometry and human-readable suffix labels.
 */
export type VerdictBadgeVariant = 'table' | 'compact' | 'rounded' | 'pill';

export interface VerdictBadgeProps {
  /** Canonical verdict code (`AC`, `WA`, `TLE`, `MLE`, `OLE`, `RTE`, `CE`, `QU`, `AB`, `OK`, `?`, etc.). */
  verdict: string;
  /** Visual presentation preset matching the host view density. */
  variant?: VerdictBadgeVariant;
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

function getColorClasses(verdict: string, variant: VerdictBadgeVariant): string {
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
export const VerdictBadge: React.FC<VerdictBadgeProps> = ({ verdict, variant = 'table' }) => {
  const color = getColorClasses(verdict, variant);
  const shape =
    variant === 'pill'
      ? 'px-2.5 py-1 rounded-full text-xs font-bold border'
      : variant === 'rounded'
      ? 'px-2 py-0.5 rounded-full text-[10px] font-bold border'
      : variant === 'compact'
      ? 'px-2 py-0.5 rounded text-[11px] font-bold border'
      : 'px-2 py-0.5 rounded text-xs font-bold border font-mono';

  const label = variant === 'pill' ? (PILL_LABELS[verdict] ?? verdict) : verdict;
  return <span className={`${shape} ${color}`}>{label}</span>;
};
