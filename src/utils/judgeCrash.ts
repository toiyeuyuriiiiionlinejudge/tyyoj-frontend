/**
 * @file Strict judge crash alert state classifier shared across Admin and Status views.
 */

export interface JudgeCrashState {
  online?: boolean;
  auto_start?: boolean;
  auto_start_disabled_by_crash?: boolean;
  last_crash_reason?: string | null;
  last_crash_error_id?: string | null;
}

export type JudgeCrashBannerKind = 'none' | 'autostart_disabled' | 'startup_failed';

/**
 * Determines whether a judge card should render a crash banner and which heading applies:
 * - Never displays a crash alert when the judge is currently `online === true`.
 * - Shows `autostart_disabled` strictly when `!online && auto_start_disabled_by_crash && !auto_start`.
 * - Shows `startup_failed` when `!online && !auto_start_disabled_by_crash` and crash details exist.
 */
export function getJudgeCrashBannerKind(judge: JudgeCrashState): JudgeCrashBannerKind {
  if (judge.online) {
    return 'none';
  }
  if (judge.auto_start_disabled_by_crash && !judge.auto_start) {
    return 'autostart_disabled';
  }
  const hasCrashDetails = Boolean(
    judge.last_crash_reason?.trim() || judge.last_crash_error_id?.trim(),
  );
  if (!judge.auto_start_disabled_by_crash && hasCrashDetails) {
    return 'startup_failed';
  }
  return 'none';
}
