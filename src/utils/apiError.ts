/**
 * @file Normalized API error payload parser and write-only authenticated client
 * error reporter matching backend `AppError` and RBAC error-shaping responses.
 */

export interface ApiErrorDiagnostics {
  step?: string;
  exit_code?: number;
  stderr?: string;
  stdout?: string;
  hint?: string;
  request_id?: string;
  extra?: unknown;
}

export interface ParsedApiError {
  message: string;
  errorId?: string;
  subsystem?: string;
  detail?: string;
  diagnostics?: ApiErrorDiagnostics;
  statusCode?: number;
}

/** Parses unknown JSON response payloads into a structured `ParsedApiError`. */
export function parseApiError(
  payload: unknown,
  fallbackMessage: string,
  statusCode?: number,
): ParsedApiError {
  if (typeof payload === 'string' && payload.trim()) {
    return { message: payload.trim(), statusCode };
  }
  if (!payload || typeof payload !== 'object') {
    return { message: fallbackMessage, statusCode };
  }
  const obj = payload as Record<string, unknown>;
  const rawMessage =
    typeof obj.error === 'string' && obj.error.trim()
      ? obj.error.trim()
      : typeof obj.message === 'string' && obj.message.trim()
        ? obj.message.trim()
        : fallbackMessage;

  const errorId =
    typeof obj.error_id === 'string' && obj.error_id.trim()
      ? obj.error_id.trim()
      : undefined;
  const subsystem =
    typeof obj.subsystem === 'string' && obj.subsystem.trim()
      ? obj.subsystem.trim()
      : undefined;
  const detail =
    typeof obj.detail === 'string' && obj.detail.trim()
      ? obj.detail.trim()
      : undefined;

  let diagnostics: ApiErrorDiagnostics | undefined;
  if (obj.diagnostics && typeof obj.diagnostics === 'object' && !Array.isArray(obj.diagnostics)) {
    const rawDiag = obj.diagnostics as Record<string, unknown>;
    const normalized: ApiErrorDiagnostics = {};
    if (typeof rawDiag.step === 'string' && rawDiag.step.trim()) normalized.step = rawDiag.step;
    if (typeof rawDiag.exit_code === 'number') normalized.exit_code = rawDiag.exit_code;
    if (typeof rawDiag.stderr === 'string' && rawDiag.stderr.trim()) normalized.stderr = rawDiag.stderr;
    if (typeof rawDiag.stdout === 'string' && rawDiag.stdout.trim()) normalized.stdout = rawDiag.stdout;
    if (typeof rawDiag.hint === 'string' && rawDiag.hint.trim()) normalized.hint = rawDiag.hint;
    if (typeof rawDiag.request_id === 'string' && rawDiag.request_id.trim()) {
      normalized.request_id = rawDiag.request_id;
    }
    if (rawDiag.extra !== undefined) normalized.extra = rawDiag.extra;
    if (Object.keys(normalized).length > 0) {
      diagnostics = normalized;
    }
  }

  return {
    message: rawMessage,
    errorId,
    subsystem,
    detail,
    diagnostics,
    statusCode,
  };
}

/** Sends a non-blocking, write-only client error report when authenticated. */
export async function reportClientError(
  token: string | null | undefined,
  report: {
    user_message: string;
    detail?: string;
    subsystem?: string;
    severity?: 'warning' | 'error' | 'critical';
    path?: string;
    context?: unknown;
  },
): Promise<string | null> {
  if (!token) return null;
  try {
    const res = await fetch('/api/v2/client-errors', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        severity: report.severity ?? 'error',
        subsystem: report.subsystem ?? 'system',
        path: report.path ?? window.location.pathname,
        user_message: report.user_message,
        detail: report.detail,
        context: report.context,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { error_id?: string };
    return data.error_id ?? null;
  } catch {
    return null;
  }
}
