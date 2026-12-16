import test from 'node:test';
import assert from 'node:assert/strict';
import { getJudgeCrashBannerKind } from './judgeCrash.ts';

test('online judges never display a crash alert banner even with stale metadata', () => {
  assert.equal(
    getJudgeCrashBannerKind({
      online: true,
      auto_start: true,
      auto_start_disabled_by_crash: true,
      last_crash_reason: 'Container not found',
      last_crash_error_id: 'ERR-20261207-A7C119',
    }),
    'none',
  );
  assert.equal(
    getJudgeCrashBannerKind({
      online: true,
      auto_start: false,
      auto_start_disabled_by_crash: false,
      last_crash_error_id: 'ERR-20261207-A7C119',
    }),
    'none',
  );
});

test('offline circuit-breaker state displays autostart_disabled heading strictly', () => {
  assert.equal(
    getJudgeCrashBannerKind({
      online: false,
      auto_start: false,
      auto_start_disabled_by_crash: true,
      last_crash_error_id: 'ERR-20261207-A7C119',
    }),
    'autostart_disabled',
  );
  assert.equal(
    getJudgeCrashBannerKind({
      online: false,
      auto_start: true,
      auto_start_disabled_by_crash: true,
      last_crash_error_id: 'ERR-20261207-A7C119',
    }),
    'none',
  );
});

test('offline judge with manual failure details displays startup_failed heading', () => {
  assert.equal(
    getJudgeCrashBannerKind({
      online: false,
      auto_start: false,
      auto_start_disabled_by_crash: false,
      last_crash_reason: 'Podman container exited 137',
      last_crash_error_id: 'ERR-20261207-111111',
    }),
    'startup_failed',
  );
  assert.equal(
    getJudgeCrashBannerKind({
      online: false,
      auto_start: false,
      auto_start_disabled_by_crash: false,
      last_crash_reason: '',
      last_crash_error_id: '',
    }),
    'none',
  );
});
