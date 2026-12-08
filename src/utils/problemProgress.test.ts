import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactScore } from './format.ts';
import {
  classifyProblemProgress,
  compareProblemProgress,
  computeProblemProgressPercent,
  matchesProblemProgressFilter,
  resolveItemProgress,
} from './problemProgress.ts';

test('formatCompactScore renders clean integers, trimmed decimals, and safe fallbacks', () => {
  assert.equal(formatCompactScore(7), '7');
  assert.equal(formatCompactScore(7.0), '7');
  assert.equal(formatCompactScore(3.5), '3.5');
  assert.equal(formatCompactScore(4.25), '4.25');
  assert.equal(formatCompactScore(4.125), '4.125');
  assert.equal(formatCompactScore(3.500000001), '3.5');
  assert.equal(formatCompactScore(0), '0');
  assert.equal(formatCompactScore(-0), '0');
  assert.equal(formatCompactScore(null), '0');
  assert.equal(formatCompactScore(undefined), '0');
  assert.equal(formatCompactScore(Number.NaN), '0');
});

test('classifyProblemProgress and matchesProblemProgressFilter partition all states cleanly', () => {
  assert.equal(classifyProblemProgress(false, false), 'untried');
  assert.equal(classifyProblemProgress(true, false), 'partial');
  assert.equal(classifyProblemProgress(true, true), 'solved');
  assert.equal(classifyProblemProgress(false, true), 'solved');

  assert.equal(matchesProblemProgressFilter(false, false, 'untried'), true);
  assert.equal(matchesProblemProgressFilter(true, false, 'untried'), false);
  assert.equal(matchesProblemProgressFilter(true, false, 'partial'), true);
  assert.equal(matchesProblemProgressFilter(true, true, 'partial'), false);
  assert.equal(matchesProblemProgressFilter(true, true, 'solved'), true);
  assert.equal(matchesProblemProgressFilter(false, false, 'all'), true);
});

test('computeProblemProgressPercent clamps non-zero partial bars between 4% and 100%', () => {
  assert.equal(computeProblemProgressPercent(0, 7, false), 0);
  assert.equal(computeProblemProgressPercent(0.01, 100, false), 4);
  assert.equal(computeProblemProgressPercent(3.5, 7, false), 50);
  assert.equal(computeProblemProgressPercent(7, 7, true), 100);
  assert.equal(computeProblemProgressPercent(0, 0, true), 100);
  assert.equal(computeProblemProgressPercent(0, 0, false), 0);
});

test('compareProblemProgress ranks solved, partial ratio, attempted 0, and untried consistently', () => {
  const untried = { code: 'D', points: 7, user_best_score: 0, user_is_solved: false, user_has_attempted: false };
  const zeroWa = { code: 'C', points: 7, user_best_score: 0, user_is_solved: false, user_has_attempted: true };
  const partial = { code: 'B', points: 7, user_best_score: 3.5, user_is_solved: false, user_has_attempted: true };
  const solved = { code: 'A', points: 7, user_best_score: 7, user_is_solved: true, user_has_attempted: true };

  const sortedDesc = [untried, zeroWa, partial, solved].sort((x, y) =>
    compareProblemProgress(x, y, 'desc'),
  );
  assert.deepEqual(
    sortedDesc.map((item) => item.code),
    ['A', 'B', 'C', 'D'],
  );

  const sortedAsc = [solved, partial, zeroWa, untried].sort((x, y) =>
    compareProblemProgress(x, y, 'asc'),
  );
  assert.deepEqual(
    sortedAsc.map((item) => item.code),
    ['D', 'C', 'B', 'A'],
  );

  const resolvedPartial = resolveItemProgress(partial);
  assert.equal(resolvedPartial.bestScore, 3.5);
  assert.equal(resolvedPartial.ratio, 0.5);
});
