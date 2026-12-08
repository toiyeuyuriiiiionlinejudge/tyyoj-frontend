/**
 * @file Shared client-side byte, duration, date, and WebCrypto digest formatters.
 */

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * Formats a byte count into a compact human-readable binary unit string (`B`..`TB`).
 *
 * @param bytes - Non-negative byte count to format.
 * @returns Human-readable size string (e.g., `"12.5 MB"`, `"0 B"`).
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < BYTE_UNITS.length - 1) {
    val /= 1024;
    idx += 1;
  }
  const decimals = val >= 100 || idx === 0 ? 0 : val >= 10 ? 1 : 2;
  return `${val.toFixed(decimals)} ${BYTE_UNITS[idx]}`;
}

/**
 * Formats an estimated transfer or duration interval in seconds (`< 1s`, `45s`, `3m 12s`, `2h 5m`).
 *
 * @param seconds - Non-negative duration in seconds or `null` when unknown.
 * @returns Compact duration label, or `"—"` when unavailable.
 */
export function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 1) return '< 1s';
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

let activeUserTimeZone = 'Asia/Ho_Chi_Minh';

/**
 * Synchronizes the default IANA timezone used by client-side date formatters
 * whenever the authenticated user's profile loads or updates.
 */
export function setActiveUserTimezone(tz?: string | null): void {
  const clean = (tz || '').trim();
  if (!clean) {
    activeUserTimeZone = 'Asia/Ho_Chi_Minh';
    return;
  }
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: clean });
    activeUserTimeZone = clean;
  } catch {
    activeUserTimeZone = 'Asia/Ho_Chi_Minh';
  }
}

/**
 * Returns the resolved active IANA timezone string (`Asia/Ho_Chi_Minh` fallback).
 */
export function getActiveUserTimezone(overrideTz?: string | null): string {
  const candidate = (overrideTz || '').trim();
  if (candidate) {
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: candidate });
      return candidate;
    } catch {
      // Fallback to synced active user timezone
    }
  }
  return activeUserTimeZone;
}

/**
 * Formats an ISO timestamp or Date value as a localized calendar date (`—` on invalid inputs)
 * honoring the user's configured IANA timezone.
 *
 * @param value - Date input value.
 * @param timeZone - Optional explicit IANA timezone identifier.
 * @returns Localized date string or `"—"`.
 */
export function formatDate(
  value: string | number | Date | null | undefined,
  timeZone?: string | null,
): string {
  if (value === null || value === undefined || value === '') return '—';
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  const tz = getActiveUserTimezone(timeZone);
  try {
    return parsed.toLocaleDateString(undefined, { timeZone: tz });
  } catch {
    return parsed.toLocaleDateString();
  }
}

/**
 * Formats an ISO timestamp or Date value as a localized date and time (`—` on invalid inputs)
 * honoring the user's configured IANA timezone.
 *
 * @param value - Date input value.
 * @param timeZone - Optional explicit IANA timezone identifier.
 * @returns Localized date-time string or `"—"`.
 */
export function formatDateTime(
  value: string | number | Date | null | undefined,
  timeZone?: string | null,
): string {
  if (value === null || value === undefined || value === '') return '—';
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  const tz = getActiveUserTimezone(timeZone);
  try {
    return parsed.toLocaleString(undefined, { timeZone: tz });
  } catch {
    return parsed.toLocaleString();
  }
}

/**
 * Computes a lowercase hexadecimal SHA-256 digest via the browser WebCrypto API.
 *
 * @param buffer - Raw binary buffer to hash.
 * @returns 64-character lowercase hex digest, or `undefined` if SubtleCrypto is unavailable.
 */
export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string | undefined> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return undefined;
  }
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Formats a numeric problem or contest score compactly (`7 -> "7"`, `3.5 -> "3.5"`, `0 -> "0"`),
 * stripping trailing fractional zeros and normalizing invalid or negative zero values to `"0"`.
 */
export function formatCompactScore(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return '0';
  }
  const rounded = Number(score.toFixed(3));
  const clean = Math.abs(rounded) < 1e-9 ? 0 : Math.max(0, rounded);
  return String(clean);
}
