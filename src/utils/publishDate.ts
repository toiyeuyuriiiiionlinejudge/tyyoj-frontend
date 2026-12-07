export type ProblemVisibilityStatus = 'public' | 'scheduled' | 'org_private' | 'private';

export interface LocalDateTimeParts {
  date: string;
  time: string;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Formats a Date (or RFC3339/ISO timestamp string) into `YYYY-MM-DD` and `HH:mm`
 * using the browser's local timezone—never `.toISOString().slice(...)` UTC parts.
 */
export function formatLocalDateTimeParts(
  value?: string | Date | null,
): LocalDateTimeParts {
  const candidate =
    value instanceof Date ? value : value ? new Date(value) : new Date();
  const dt = Number.isNaN(candidate.getTime()) ? new Date() : candidate;
  return {
    date: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`,
    time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`,
  };
}

/**
 * Converts local `YYYY-MM-DD` + `HH:mm` form inputs into a canonical UTC RFC3339
 * timestamp string (`.toISOString()`). Returns `null` when either input is empty.
 */
export function localDateTimePartsToUtcIso(
  datePart: string,
  timePart: string,
): string | null {
  const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart.trim());
  const tMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timePart.trim());
  if (!dMatch || !tMatch) {
    return null;
  }
  const year = Number(dMatch[1]);
  const month = Number(dMatch[2]);
  const day = Number(dMatch[3]);
  const hour = Number(tMatch[1]);
  const minute = Number(tMatch[2]);
  const second = tMatch[3] ? Number(tMatch[3]) : 0;

  const localDt = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    Number.isNaN(localDt.getTime()) ||
    localDt.getFullYear() !== year ||
    localDt.getMonth() !== month - 1 ||
    localDt.getDate() !== day ||
    localDt.getHours() !== hour ||
    localDt.getMinutes() !== minute
  ) {
    return null;
  }
  return localDt.toISOString();
}

/**
 * Formats an explicit local RFC3339 timestamp preserving the browser's UTC offset
 * (e.g., `2026-12-07T21:53:00+07:00`) from local `YYYY-MM-DD` and `HH:mm` parts.
 */
export function localDateTimePartsToOffsetIso(
  datePart: string,
  timePart: string,
): string | null {
  const utcIso = localDateTimePartsToUtcIso(datePart, timePart);
  if (!utcIso) return null;
  const localDt = new Date(utcIso);
  const offsetEastMin = -localDt.getTimezoneOffset();
  const sign = offsetEastMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetEastMin);
  const offH = pad2(Math.floor(absMin / 60));
  const offM = pad2(absMin % 60);
  const parts = formatLocalDateTimeParts(localDt);
  return `${parts.date}T${parts.time}:00${sign}${offH}:${offM}`;
}

/**
 * Classifies live problem visibility directly from form flags + local publish date/time.
 */
export function classifyProblemVisibility(
  state: {
    is_public: boolean;
    is_organization_private: boolean;
    publish_date_part: string;
    publish_time_part: string;
  },
  nowMs: number = Date.now(),
): ProblemVisibilityStatus {
  if (state.is_organization_private) {
    return 'org_private';
  }
  if (!state.is_public) {
    return 'private';
  }
  const iso = localDateTimePartsToUtcIso(
    state.publish_date_part,
    state.publish_time_part,
  );
  if (iso && new Date(iso).getTime() > nowMs) {
    return 'scheduled';
  }
  return 'public';
}
