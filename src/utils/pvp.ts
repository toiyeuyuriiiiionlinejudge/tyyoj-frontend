/**
 * @file Shared PvP Arena and Daily Check-In data contracts, timer helpers, and validators.
 */

export interface CheckinStatus {
  checked_in_today: boolean;
  checkin_enabled?: boolean;
  current_streak: number;
  best_streak: number;
  effective_display_streak: number;
  next_cycle_day: number;
  today_reward: number;
  rewards_7d: number[];
  pvp_points: number;
  last_checkin_date: string | null;
  today_vn: string;
  next_reset_at_utc: string;
}

export interface CheckinClaimResult {
  claimed: boolean;
  points_awarded: number;
  new_pvp_points: number;
  new_streak: number;
  new_best_streak: number;
  cycle_day: number;
  checkin_date: string;
  next_reset_at_utc: string;
}

export interface PvpSettings {
  enabled: boolean;
  checkin_enabled?: boolean;
  stake_points: number;
  draw_penalty_points: number;
  duration_secs: number;
  disconnect_grace_secs: number;
  wrong_sub_penalty_secs: number;
  ready_check_secs?: number;
  ready_penalty_base_secs?: number;
  ready_penalty_max_secs?: number;
  daily_checkin_rewards: number[];
}

export interface PvpUserStats {
  id: number;
  username: string;
  pvp_points: number;
  pvp_wins: number;
  pvp_losses: number;
  pvp_draws: number;
  win_rate?: number;
  checkin_streak: number;
  checkin_best_streak: number;
  pvp_ready_miss_count?: number;
}

export interface PvpQueueEntrySummary {
  user_id?: number;
  mode: string;
  effective_rating: number;
  queued_at: string;
  last_heartbeat_at?: string;
  priority_boost?: number;
}

export interface PvpReadyCheckSummary {
  ready_check_id: string;
  id?: string;
  mode: string;
  status: 'pending' | 'accepted' | 'cancelled' | string;
  my_status: 'pending' | 'ready' | 'declined' | 'timeout' | string;
  opponent_status: 'pending' | 'ready' | 'declined' | 'timeout' | string;
  opponent_ready?: boolean;
  ready_count: number;
  total_players: number;
  match_id?: string | null;
  created_at: string;
  expires_at: string;
  remaining_secs?: number;
}

export interface PvpActiveMatchSummary {
  match_id: string;
  mode: string;
  problem_code: string;
  problem_name: string;
  opponent_user_id: number;
  opponent_username: string;
  opponent_avatar_url?: string | null;
  started_at: string;
  expires_at: string;
  duration_secs: number;
  disconnect_grace_secs: number;
  my_disconnected_at: string | null;
  my_forfeit_deadline: string | null;
  opponent_connected: boolean;
  opponent_forfeit_deadline: string | null;
}

export interface PvpOverview {
  user: PvpUserStats;
  in_queue: boolean;
  queue_entry: PvpQueueEntrySummary | null;
  queue_size: number;
  active_match: PvpActiveMatchSummary | null;
  pending_ready_check?: PvpReadyCheckSummary | null;
  queue_ban_until?: string | null;
  queue_ban_remaining_secs?: number;
  daily_ready_miss_count?: number;
  settings: PvpSettings;
}

export interface PvpParticipantView {
  user_id: number;
  username: string;
  avatar_url?: string | null;
  slot: number;
  effective_rating: number;
  best_score: number;
  best_score_at: string | null;
  ac_at: string | null;
  submission_count: number;
  wrong_subs_before_best: number;
  penalty_secs: number;
  is_connected: boolean;
  last_seen_at: string;
  disconnected_at: string | null;
  forfeit_deadline: string | null;
  surrendered: boolean;
  points_delta: number;
}

export interface PvpMatchMetadata {
  id: string;
  mode: string;
  status: 'active' | 'finished' | 'cancelled' | string;
  target_rating: number | null;
  stake_points: number;
  draw_penalty_points: number;
  wrong_sub_penalty_secs: number;
  duration_secs: number;
  disconnect_grace_secs: number;
  started_at: string;
  expires_at: string;
  finished_at: string | null;
  winner_user_id: number | null;
  finish_reason: string | null;
  settlement_json: Record<string, unknown>;
}

export interface PvpProblemDetail {
  id: number;
  code: string;
  name: string;
  description: string;
  input_format?: string;
  output_format?: string;
  constraints?: string;
  notes?: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  difficulty_rating: number | null;
  io_method?: string;
  io_input_file?: string;
  io_output_file?: string;
  allowed_languages?: string[];
  samples?: Array<{ input: string; output: string }>;
  pdf_url?: string;
}

export interface PvpSubmissionItem {
  id: number;
  public_id: string;
  short_id: string;
  language: string;
  verdict: string;
  result?: string;
  points: number;
  max_points?: number;
  time_taken: number;
  memory_taken: number;
  passed_cases?: number;
  total_cases?: number;
  compile_error?: string;
  submitted_at: string;
}

export interface PvpMatchDetailResponse {
  match: PvpMatchMetadata;
  problem: PvpProblemDetail;
  participants: PvpParticipantView[];
  my_submissions: PvpSubmissionItem[];
}

export interface PvpHistoryItem {
  match_id: string;
  mode: string;
  status: string;
  outcome: 'win' | 'loss' | 'draw' | string;
  problem_code: string;
  problem_name: string;
  problem_rating?: number | null;
  opponent_user_id: number | null;
  opponent_username: string;
  opponent_avatar_url?: string | null;
  started_at: string;
  finished_at: string | null;
  winner_user_id: number | null;
  finish_reason: string | null;
  my_score: number;
  my_submissions?: number;
  my_penalty_secs?: number;
  opponent_score: number;
  opponent_submissions?: number;
  opponent_penalty_secs?: number;
  points_delta: number;
}

export interface PvpLeaderboardItem {
  rank: number;
  user_id: number;
  username: string;
  avatar_url?: string | null;
  is_verified?: boolean;
  rating?: number;
  pvp_points: number;
  pvp_wins: number;
  pvp_losses: number;
  pvp_draws: number;
  matches_played: number;
  win_rate?: number;
  checkin_streak: number;
  checkin_best_streak?: number;
}

export interface StreakLeaderboardItem {
  rank: number;
  user_id: number;
  username: string;
  avatar_url?: string | null;
  is_verified?: boolean;
  rating?: number;
  pvp_points: number;
  checkin_streak: number;
  checkin_best_streak: number;
  last_checkin_date?: string | null;
  checked_in_today?: boolean;
}

export interface ProfilePvpStats {
  pvp_points: number;
  pvp_wins: number;
  pvp_losses: number;
  pvp_draws: number;
  matches_played: number;
  win_rate: number;
  recent_matches: PvpHistoryItem[];
}

export interface ProfileCheckinStats {
  current_streak: number;
  best_streak: number;
  last_checkin_date: string | null;
  checked_in_today: boolean;
  total_checkins: number;
}

/**
 * Computes PvP win rate percentage (`0..100`) rounded to 1 decimal place.
 */
export function calcWinRatePct(wins: number, losses: number, draws: number): number {
  const total = Math.max(0, wins) + Math.max(0, losses) + Math.max(0, draws);
  if (total <= 0) return 0;
  return Math.round((Math.max(0, wins) / total) * 1000) / 10;
}

/**
 * Computes linear daily ready-check dodge penalty capped at `maxSecs` (default 86,400s).
 */
export function computeReadyCheckPenalty(
  sameDay: boolean,
  prevMissCount: number,
  baseSecs = 15,
  maxSecs = 86400
): { count: number; penaltySecs: number } {
  const safeBase = Math.max(5, Math.floor(baseSecs));
  const safeMax = Math.max(safeBase, Math.min(86400, Math.floor(maxSecs)));
  const nextCount = sameDay ? Math.max(0, Math.floor(prevMissCount)) + 1 : 1;
  return {
    count: nextCount,
    penaltySecs: Math.min(safeMax, safeBase * nextCount),
  };
}

/**
 * Computes non-negative remaining whole seconds until an ISO-8601 deadline timestamp.
 */
export function computeRemainingSecs(deadlineIso: string | null | undefined, nowMs: number): number {
  if (!deadlineIso) return 0;
  const targetMs = Date.parse(deadlineIso);
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

/**
 * Formats seconds cleanly as `MM:SS` or `HH:MM:SS` for countdown displays.
 */
export function formatDurationClock(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSecs) ? totalSecs : 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

/**
 * Returns the configured reward for a 1-based cycle day (`1..7`), defaulting cleanly if needed.
 */
export function getCheckinRewardForCycleDay(
  rewards7d: readonly number[] | null | undefined,
  cycleDay: number
): number {
  if (!rewards7d || rewards7d.length === 0) return 0;
  const idx = Math.max(0, Math.min(rewards7d.length - 1, Math.floor(cycleDay) - 1));
  return rewards7d[idx] ?? 0;
}

/**
 * Returns `true` strictly when the user has an active PvP match and is outside its arena route.
 */
export function shouldShowActivePvpCard(
  activeMatch: PvpActiveMatchSummary | null | undefined,
  currentPath: string
): boolean {
  if (!activeMatch || !activeMatch.match_id) return false;
  const arenaPrefix = `/pvp/match/${encodeURIComponent(activeMatch.match_id)}`;
  const rawPrefix = `/pvp/match/${activeMatch.match_id}`;
  return !currentPath.startsWith(arenaPrefix) && !currentPath.startsWith(rawPrefix);
}

/**
 * Validates Admin PvP settings before submission, returning an i18n error key or `null`.
 */
export function validateAdminPvpSettings(settings: PvpSettings): string | null {
  if (!Number.isInteger(settings.stake_points) || settings.stake_points < 1) {
    return 'admin.pvp_err_stake';
  }
  if (
    !Number.isInteger(settings.draw_penalty_points) ||
    settings.draw_penalty_points < 0 ||
    settings.draw_penalty_points >= settings.stake_points
  ) {
    return 'admin.pvp_err_draw_lt_stake';
  }
  if (!Number.isInteger(settings.duration_secs) || settings.duration_secs < 60) {
    return 'admin.pvp_err_timing';
  }
  if (!Number.isInteger(settings.disconnect_grace_secs) || settings.disconnect_grace_secs < 10) {
    return 'admin.pvp_err_timing';
  }
  if (!Number.isInteger(settings.wrong_sub_penalty_secs) || settings.wrong_sub_penalty_secs < 0) {
    return 'admin.pvp_err_timing';
  }
  if (
    settings.ready_check_secs !== undefined &&
    (!Number.isInteger(settings.ready_check_secs) ||
      settings.ready_check_secs < 5 ||
      settings.ready_check_secs > 300)
  ) {
    return 'admin.pvp_err_timing';
  }
  if (
    settings.ready_penalty_base_secs !== undefined &&
    (!Number.isInteger(settings.ready_penalty_base_secs) ||
      settings.ready_penalty_base_secs < 5 ||
      settings.ready_penalty_base_secs > 86400)
  ) {
    return 'admin.pvp_err_timing';
  }
  if (
    settings.ready_penalty_max_secs !== undefined &&
    (!Number.isInteger(settings.ready_penalty_max_secs) ||
      settings.ready_penalty_max_secs < (settings.ready_penalty_base_secs ?? 5) ||
      settings.ready_penalty_max_secs > 86400)
  ) {
    return 'admin.pvp_err_timing';
  }
  if (
    !Array.isArray(settings.daily_checkin_rewards) ||
    settings.daily_checkin_rewards.length !== 7 ||
    settings.daily_checkin_rewards.some((v) => !Number.isInteger(v) || v <= 0)
  ) {
    return 'admin.pvp_err_rewards';
  }
  return null;
}

/**
 * Formats seconds to concise minutes/seconds label for queue elapsed timers.
 */
export function formatSearchExpansionWindow(elapsedSecs: number): number {
  if (elapsedSecs < 15) return 200;
  if (elapsedSecs < 30) return 400;
  if (elapsedSecs < 45) return 800;
  return 0;
}

export const PROBLEM_SUBMIT_LANGUAGE_OPTIONS = [
  { value: 'CPP14', label: 'C++14 (GCC 14)' },
  { value: 'cpp_themis', label: 'C++ Themis (C++14)' },
  { value: 'C11', label: 'C11 (GCC 14)' },
  { value: 'PAS', label: 'Free Pascal (.pas)' },
  { value: 'PP', label: 'Free Pascal (.pp)' },
  { value: 'PY3', label: 'Python 3 (3.13)' },
  { value: 'JAVA', label: 'Java 21 (OpenJDK)' },
  { value: 'CPP20', label: 'C++20 (GCC 14)' },
  { value: 'C', label: 'C (GCC 14)' },
] as const;

const CPP_FAMILY_KEYS = new Set(['CPP', 'CPP14', 'CPP17', 'CPP20', 'CPP23', 'C++', 'CPP_THEMIS']);

export function filterAllowedLanguageOptions(
  allowedRaw?: readonly string[] | null
): Array<{ value: string; label: string }> {
  if (!Array.isArray(allowedRaw) || allowedRaw.length === 0) {
    return [...PROBLEM_SUBMIT_LANGUAGE_OPTIONS];
  }
  const allowed = new Set(allowedRaw.map((l) => l.toUpperCase()));
  const hasAnyCpp = Array.from(allowed).some((k) => CPP_FAMILY_KEYS.has(k));
  return PROBLEM_SUBMIT_LANGUAGE_OPTIONS.filter(
    (opt) =>
      allowed.has(opt.value.toUpperCase()) ||
      (opt.value === 'cpp_themis' && hasAnyCpp) ||
      (opt.value === 'CPP20' && allowed.has('CPP14')) ||
      (opt.value === 'C' && allowed.has('C11'))
  ).map((opt) => ({ value: opt.value, label: opt.label }));
}

function normalizeSubmitLanguageKey(raw?: string | null): string {
  const upper = String(raw || '').trim().toUpperCase();
  if (!upper) return 'CPP14';
  if (upper === 'CPP_THEMIS' || upper === 'CPP-THEMIS' || upper === 'C++_THEMIS' || upper === 'THEMIS') {
    return 'cpp_themis';
  }
  if (upper === 'CPP') return 'CPP14';
  if (upper === 'C') return 'C11';
  if (upper === 'PYTHON3') return 'PY3';
  if (upper === 'PASCAL') return 'PAS';
  return upper;
}

export function resolveSubmitLanguage(
  candidate: string | undefined | null,
  preferredLang: string,
  allowedRaw?: readonly string[] | null
): string {
  const normalized = normalizeSubmitLanguageKey(candidate || preferredLang || 'CPP14');
  if (!Array.isArray(allowedRaw) || allowedRaw.length === 0) {
    return normalized;
  }
  const allowed = allowedRaw.map((l) => l.toUpperCase());
  if (allowed.includes(normalized.toUpperCase())) return normalized;
  if (normalized === 'cpp_themis' && allowed.some((k) => CPP_FAMILY_KEYS.has(k))) return 'cpp_themis';
  if (normalized === 'CPP20' && allowed.includes('CPP14')) return 'CPP20';
  if (normalized === 'C' && allowed.includes('C11')) return 'C';
  const normPref = normalizeSubmitLanguageKey(preferredLang);
  const fallback = allowed.includes(normPref.toUpperCase())
    ? normPref
    : normalizeSubmitLanguageKey(allowed[0]);
  return fallback || normalized;
}

