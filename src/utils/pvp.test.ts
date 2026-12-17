import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcWinRatePct,
  computeReadyCheckPenalty,
  computeRemainingSecs,
  filterAllowedLanguageOptions,
  formatDurationClock,
  formatSearchExpansionWindow,
  getCheckinRewardForCycleDay,
  resolveSubmitLanguage,
  shouldShowActivePvpCard,
  validateAdminPvpSettings,
  type PvpActiveMatchSummary,
  type PvpSettings,
} from './pvp.ts';

test('formatDurationClock formats minutes and hours with zero padding', () => {
  assert.equal(formatDurationClock(0), '00:00');
  assert.equal(formatDurationClock(65), '01:05');
  assert.equal(formatDurationClock(300), '05:00');
  assert.equal(formatDurationClock(3600), '01:00:00');
  assert.equal(formatDurationClock(3661), '01:01:01');
  assert.equal(formatDurationClock(-12), '00:00');
});

test('computeRemainingSecs clamps past or invalid deadlines cleanly to zero', () => {
  const now = Date.parse('2026-12-09T12:00:00.000Z');
  assert.equal(computeRemainingSecs('2026-12-09T12:05:00.000Z', now), 300);
  assert.equal(computeRemainingSecs('2026-12-09T12:00:00.200Z', now), 1);
  assert.equal(computeRemainingSecs('2026-12-09T11:59:00.000Z', now), 0);
  assert.equal(computeRemainingSecs(null, now), 0);
  assert.equal(computeRemainingSecs('not-a-date', now), 0);
});

test('getCheckinRewardForCycleDay indexes 7-day reward cycle safely', () => {
  const rewards = [10, 15, 20, 25, 30, 40, 60];
  assert.equal(getCheckinRewardForCycleDay(rewards, 1), 10);
  assert.equal(getCheckinRewardForCycleDay(rewards, 4), 25);
  assert.equal(getCheckinRewardForCycleDay(rewards, 7), 60);
  assert.equal(getCheckinRewardForCycleDay(rewards, 9), 60);
  assert.equal(getCheckinRewardForCycleDay([], 1), 0);
});

test('shouldShowActivePvpCard hides floating banner on the active match arena route', () => {
  const match: PvpActiveMatchSummary = {
    match_id: '550e8400-e29b-41d4-a716-446655440000',
    mode: '1v1',
    problem_code: 'aplusb',
    problem_name: 'A + B',
    opponent_user_id: 2,
    opponent_username: 'alice',
    started_at: '2026-12-09T12:00:00Z',
    expires_at: '2026-12-09T13:00:00Z',
    duration_secs: 3600,
    disconnect_grace_secs: 300,
    my_disconnected_at: '2026-12-09T12:01:00Z',
    my_forfeit_deadline: '2026-12-09T12:06:00Z',
    opponent_connected: true,
    opponent_forfeit_deadline: null,
  };
  assert.equal(shouldShowActivePvpCard(null, '/'), false);
  assert.equal(shouldShowActivePvpCard(match, '/'), true);
  assert.equal(shouldShowActivePvpCard(match, '/pvp'), true);
  assert.equal(shouldShowActivePvpCard(match, '/problems'), true);
  assert.equal(
    shouldShowActivePvpCard(match, '/pvp/match/550e8400-e29b-41d4-a716-446655440000'),
    false
  );
});

test('validateAdminPvpSettings enforces draw_penalty < stake_points and 7 positive rewards', () => {
  const valid: PvpSettings = {
    enabled: true,
    stake_points: 20,
    draw_penalty_points: 5,
    duration_secs: 3600,
    disconnect_grace_secs: 300,
    wrong_sub_penalty_secs: 300,
    daily_checkin_rewards: [10, 15, 20, 25, 30, 40, 60],
  };
  assert.equal(validateAdminPvpSettings(valid), null);
  assert.equal(
    validateAdminPvpSettings({ ...valid, draw_penalty_points: 20 }),
    'admin.pvp_err_draw_lt_stake'
  );
  assert.equal(
    validateAdminPvpSettings({ ...valid, draw_penalty_points: 25 }),
    'admin.pvp_err_draw_lt_stake'
  );
  assert.equal(
    validateAdminPvpSettings({ ...valid, stake_points: 0 }),
    'admin.pvp_err_stake'
  );
  assert.equal(
    validateAdminPvpSettings({ ...valid, daily_checkin_rewards: [10, 15, 20] }),
    'admin.pvp_err_rewards'
  );
  assert.equal(
    validateAdminPvpSettings({ ...valid, daily_checkin_rewards: [10, 15, 20, 0, 30, 40, 60] }),
    'admin.pvp_err_rewards'
  );
});

test('formatSearchExpansionWindow matches widening matchmaking windows', () => {
  assert.equal(formatSearchExpansionWindow(5), 200);
  assert.equal(formatSearchExpansionWindow(20), 400);
  assert.equal(formatSearchExpansionWindow(35), 800);
  assert.equal(formatSearchExpansionWindow(50), 0);
});

import {
  DEFAULT_CODE_TEMPLATES,
  IDE_LANGUAGE_OPTIONS,
  isCppSyntaxLanguage,
  normalizeIdeLanguageKey,
} from './liveIdeUtils.ts';

test('filterAllowedLanguageOptions and resolveSubmitLanguage respect problem language allowlist', () => {
  const opts = filterAllowedLanguageOptions(['CPP14', 'PY3']);
  assert.deepEqual(
    opts.map((o) => o.value),
    ['CPP14', 'cpp_themis', 'PY3', 'CPP20']
  );
  const pyOnlyOpts = filterAllowedLanguageOptions(['PY3']);
  assert.deepEqual(
    pyOnlyOpts.map((o) => o.value),
    ['PY3']
  );
  assert.equal(resolveSubmitLanguage('PYTHON3', 'CPP14', ['PY3']), 'PY3');
  assert.equal(resolveSubmitLanguage('JAVA', 'PY3', ['CPP14', 'PY3']), 'PY3');
  assert.equal(resolveSubmitLanguage('CPP20', 'CPP14', ['CPP14']), 'CPP20');
  assert.equal(resolveSubmitLanguage('cpp_themis', 'CPP14', ['CPP14']), 'cpp_themis');
  assert.equal(resolveSubmitLanguage('CPP_THEMIS', 'CPP14', null), 'cpp_themis');
});

test('cpp_themis resolves C++ highlighting, label, and starter template cleanly', () => {
  const ideOpt = IDE_LANGUAGE_OPTIONS.find((o) => o.value === 'cpp_themis');
  assert.ok(ideOpt);
  assert.equal(ideOpt.label, 'C++ Themis (C++14)');
  assert.equal(normalizeIdeLanguageKey('CPP_THEMIS'), 'cpp_themis');
  assert.equal(isCppSyntaxLanguage('cpp_themis'), true);
  assert.ok(DEFAULT_CODE_TEMPLATES.cpp_themis.includes('#include <bits/stdc++.h>'));
});

test('computeReadyCheckPenalty scales linearly per day and caps at maxSecs', () => {
  assert.deepEqual(computeReadyCheckPenalty(false, 4, 15, 86400), {
    count: 1,
    penaltySecs: 15,
  });
  assert.deepEqual(computeReadyCheckPenalty(true, 1, 15, 86400), {
    count: 2,
    penaltySecs: 30,
  });
  assert.deepEqual(computeReadyCheckPenalty(true, 2, 15, 86400), {
    count: 3,
    penaltySecs: 45,
  });
  assert.deepEqual(computeReadyCheckPenalty(true, 9999, 15, 86400), {
    count: 10000,
    penaltySecs: 86400,
  });
  assert.equal(calcWinRatePct(3, 1, 0), 75);
  assert.equal(calcWinRatePct(0, 0, 0), 0);
});
