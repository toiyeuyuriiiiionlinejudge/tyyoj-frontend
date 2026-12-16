/**
 * @file Shared pure utilities for problem progress classification, percentage bars, and sorting.
 */

import { formatCompactScore } from './format.ts';

export type ProblemProgressFilter = 'all' | 'untried' | 'partial' | 'solved';
export type ProblemProgressState = Exclude<ProblemProgressFilter, 'all'>;

export interface ProblemProgressComparable {
  code: string;
  points: number;
  user_best_score?: number | null;
  user_is_solved?: boolean;
  user_has_attempted?: boolean;
  my_best_score?: number;
  my_attempts?: number;
  is_solved?: boolean;
}

/**
 * Normalizes a nullable raw score into a non-negative finite number clamped to `[0, maxScore]` when `maxScore > 0`.
 */
export function normalizeProgressScore(
  bestScore: number | null | undefined,
  maxScore: number,
): number {
  const raw = typeof bestScore === 'number' && Number.isFinite(bestScore) ? Math.max(0, bestScore) : 0;
  if (Number.isFinite(maxScore) && maxScore > 0) {
    return Math.min(maxScore, raw);
  }
  return raw;
}

/**
 * Classifies a problem into one of `untried`, `partial` (attempted and not solved), or `solved`.
 */
export function classifyProblemProgress(
  hasAttempted: boolean,
  isSolved: boolean,
): ProblemProgressState {
  if (isSolved) return 'solved';
  if (hasAttempted) return 'partial';
  return 'untried';
}

/**
 * Evaluates whether a problem satisfies an active progress status filter pill.
 */
export function matchesProblemProgressFilter(
  hasAttempted: boolean,
  isSolved: boolean,
  filter: ProblemProgressFilter,
): boolean {
  if (filter === 'all') return true;
  return classifyProblemProgress(hasAttempted, isSolved) === filter;
}

/**
 * Computes visual bar fill percentage (`0..100`), reserving a 4% minimum visible sliver for any non-zero partial score.
 */
export function computeProblemProgressPercent(
  bestScore: number | null | undefined,
  maxScore: number,
  isSolved: boolean,
): number {
  if (isSolved) return 100;
  const safeMax = Number.isFinite(maxScore) && maxScore > 0 ? maxScore : 0;
  const normalized = normalizeProgressScore(bestScore, safeMax);
  if (normalized <= 0 || safeMax <= 0) return 0;
  return Math.min(100, Math.max(4, (normalized / safeMax) * 100));
}

/**
 * Resolves normalized progress metrics from either problem archive or contest problem items.
 */
export function resolveItemProgress(item: ProblemProgressComparable): {
  bestScore: number;
  maxScore: number;
  isSolved: boolean;
  hasAttempted: boolean;
  ratio: number;
} {
  const maxScore = Number.isFinite(item.points) && item.points > 0 ? item.points : 0;
  const rawBest = item.user_best_score ?? item.my_best_score ?? 0;
  const bestScore = normalizeProgressScore(rawBest, maxScore);
  const isSolved = Boolean(item.user_is_solved ?? item.is_solved);
  const hasAttempted = Boolean(
    item.user_has_attempted ?? (typeof item.my_attempts === 'number' && item.my_attempts > 0),
  );
  const ratio = isSolved ? 1 : maxScore > 0 ? bestScore / maxScore : 0;
  return { bestScore, maxScore, isSolved, hasAttempted, ratio };
}

/**
 * Deterministic comparator matching backend progress sort order (`solved -> ratio -> bestScore -> hasAttempted -> code ASC`).
 */
export function compareProblemProgress(
  a: ProblemProgressComparable,
  b: ProblemProgressComparable,
  direction: 'asc' | 'desc',
): number {
  const pa = resolveItemProgress(a);
  const pb = resolveItemProgress(b);
  const mul = direction === 'asc' ? 1 : -1;

  if (pa.isSolved !== pb.isSolved) {
    return (Number(pa.isSolved) - Number(pb.isSolved)) * mul;
  }
  if (Math.abs(pa.ratio - pb.ratio) > 1e-9) {
    return (pa.ratio - pb.ratio) * mul;
  }
  if (Math.abs(pa.bestScore - pb.bestScore) > 1e-9) {
    return (pa.bestScore - pb.bestScore) * mul;
  }
  if (pa.hasAttempted !== pb.hasAttempted) {
    return (Number(pa.hasAttempted) - Number(pb.hasAttempted)) * mul;
  }
  return a.code.localeCompare(b.code);
}

export { formatCompactScore };
