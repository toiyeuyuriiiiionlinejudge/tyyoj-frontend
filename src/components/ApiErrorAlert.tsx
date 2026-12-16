/**
 * @file Role-aware API error alert banner in Scenic Twilight Glass style.
 * Regular users & guests see calm safe messaging + copyable `error_id`.
 * Privileged admins additionally see root cause, hints, and redacted stderr/stdout.
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Lightbulb,
  Terminal,
  X,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import type { ParsedApiError } from '../utils/apiError';

interface ApiErrorAlertProps {
  error: ParsedApiError | string | null;
  isAdmin?: boolean;
  onDismiss?: () => void;
  className?: string;
}

export const ApiErrorAlert: React.FC<ApiErrorAlertProps> = ({
  error,
  isAdmin = false,
  onDismiss,
  className = '',
}) => {
  const { t } = useI18n();
  const { copiedKey, copy } = useCopyToClipboard(2000);
  const [diagExpanded, setDiagExpanded] = useState(true);

  if (!error) return null;

  const parsed: ParsedApiError =
    typeof error === 'string' ? { message: error } : error;

  const diag = parsed.diagnostics;
  const showAdminBlock = Boolean(
    isAdmin && (parsed.detail || parsed.subsystem || diag),
  );
  const hasConsoleFields = Boolean(
    diag && (diag.step || diag.exit_code !== undefined || diag.stderr || diag.stdout),
  );

  const copyPayload = [
    parsed.errorId ? `error_id: ${parsed.errorId}` : '',
    parsed.subsystem ? `subsystem: ${parsed.subsystem}` : '',
    `error: ${parsed.message}`,
    parsed.detail ? `detail: ${parsed.detail}` : '',
    diag?.step ? `step: ${diag.step}` : '',
    diag?.exit_code !== undefined ? `exit_code: ${diag.exit_code}` : '',
    diag?.stderr ? `stderr:\n${diag.stderr}` : '',
    diag?.stdout ? `stdout:\n${diag.stdout}` : '',
    diag?.hint ? `hint: ${diag.hint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div
      role="alert"
      className={`rounded-2xl border border-rose-500/30 bg-rose-500/8 dark:bg-rose-950/30 backdrop-blur-md p-4 text-sm text-rose-900 dark:text-rose-100 shadow-sm space-y-2.5 min-w-0 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-semibold text-rose-800 dark:text-rose-200 break-words [overflow-wrap:anywhere]">
              {parsed.message}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {parsed.errorId && (
                <button
                  type="button"
                  onClick={() => void copy('error_id', parsed.errorId!)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-mono text-[11px] font-semibold cursor-pointer transition"
                  title={t('err.copy_id')}
                >
                  <span>
                    {t('err.ref_id')}: {parsed.errorId}
                  </span>
                  {copiedKey === 'error_id' ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}

              {showAdminBlock && parsed.subsystem && (
                <span className="px-2 py-0.5 rounded-full bg-slate-900/10 dark:bg-white/10 border border-slate-900/15 dark:border-white/15 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {parsed.subsystem}
                </span>
              )}

              {showAdminBlock && (
                <button
                  type="button"
                  onClick={() => void copy('diag', copyPayload)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-900/15 dark:border-white/15 bg-white/60 dark:bg-zinc-900/60 hover:bg-white dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition"
                >
                  {copiedKey === 'diag' ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{t('err.copy_diagnostics')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-lg text-rose-700/70 dark:text-rose-300/70 hover:bg-rose-500/15 cursor-pointer shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showAdminBlock && (
        <div className="pt-2 border-t border-rose-500/20 space-y-2 text-xs">
          {parsed.detail && (
            <div className="rounded-xl bg-white/65 dark:bg-zinc-950/60 border border-rose-500/20 p-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 mb-1">
                {t('err.root_cause')}
              </div>
              <p className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-words [overflow-wrap:anywhere] whitespace-pre-wrap">
                {parsed.detail}
              </p>
            </div>
          )}

          {diag?.hint && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-amber-900 dark:text-amber-200">
              <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold">{t('err.hint_label')}: </span>
                <span className="break-words [overflow-wrap:anywhere]">{diag.hint}</span>
              </div>
            </div>
          )}

          {hasConsoleFields && diag && (
            <div className="rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-900/95 text-slate-100 overflow-hidden">
              <button
                type="button"
                onClick={() => setDiagExpanded((prev) => !prev)}
                className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-mono text-slate-300 hover:bg-white/5 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-pink-400" />
                  <span>
                    {diag.step ? `${t('err.step')}: ${diag.step}` : t('err.diagnostics_console')}
                    {diag.exit_code !== undefined ? ` · exit=${diag.exit_code}` : ''}
                  </span>
                </span>
                {diagExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {diagExpanded && (diag.stderr || diag.stdout) && (
                <pre className="px-3 pb-3 pt-1 text-[11px] font-mono leading-relaxed text-rose-200 overflow-x-auto max-h-48 whitespace-pre-wrap break-all border-t border-white/10">
                  {diag.stderr || diag.stdout}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
