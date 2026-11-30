/**
 * @file Full-page contest screenshot, focus-loss, print, context-menu, and copy
 * shield component with repeating diagonal forensic watermarks and debounced
 * security event telemetry.
 */

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useI18n } from '../context/useI18n';

export interface ContestFullPageShieldProps {
  /** Enables full-page contest protection overlays, curtains, and input guards. */
  enabled: boolean;
  /** Contest key used when reporting debounced security telemetry events. */
  contestKey?: string;
  /** Problem code associated with the protected contest view. */
  problemCode?: string;
  /** Authenticated bearer token used to emit contest security telemetry. */
  token?: string | null;
  /** Forensic diagonal watermark label rendered across the viewport. */
  watermarkText: string;
  /** Full page content rendered inside the protected contest container. */
  children: React.ReactNode;
}

const TELEMETRY_DEBOUNCE_MS = 2000;

function formatLocalTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isAllowedInteractiveSurface(el: Element | null): boolean {
  if (!el) return false;
  return Boolean(el.closest('[data-sample-io="true"], .cm-editor, textarea, input'));
}

function detectRestrictedShortcut(e: KeyboardEvent): 'capture_shortcut' | 'print_attempt' | null {
  const keyLower = (e.key || '').toLowerCase();
  const code = e.code || '';

  if (e.key === 'PrintScreen' || code === 'PrintScreen') {
    return 'capture_shortcut';
  }

  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && keyLower === 'p') {
    return 'print_attempt';
  }

  if (
    (e.ctrlKey || e.metaKey) &&
    e.shiftKey &&
    (keyLower === 's' ||
      keyLower === '3' ||
      keyLower === '4' ||
      keyLower === '5' ||
      code === 'KeyS' ||
      code === 'Digit3' ||
      code === 'Digit4' ||
      code === 'Digit5')
  ) {
    return 'capture_shortcut';
  }

  if (e.key === 'F12' || code === 'F12') {
    return 'capture_shortcut';
  }

  if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(keyLower)) {
    return 'capture_shortcut';
  }

  if (e.metaKey && e.altKey && ['i', 'j', 'c'].includes(keyLower)) {
    return 'capture_shortcut';
  }

  return null;
}

/**
 * Wraps a contest problem page with full-viewport watermark and blur protection
 * when enabled for regular contestants. Exempt staff/admins and non-contest
 * practice views render `children` completely untouched.
 */
export const ContestFullPageShield: React.FC<ContestFullPageShieldProps> = ({
  enabled,
  contestKey,
  problemCode,
  token,
  watermarkText,
  children,
}) => {
  const { t } = useI18n();
  const rawId = useId();
  const patternId = `tyyoj-full-wm-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [focusLost, setFocusLost] = useState(false);
  const [shortcutReason, setShortcutReason] = useState<'capture' | 'print' | null>(null);
  const [timestampLabel, setTimestampLabel] = useState(() => formatLocalTimestamp(new Date()));
  const lastEventSentAtRef = useRef<Record<string, number>>({});

  const emitSecurityEvent = useCallback(
    (eventType: string, details: string) => {
      if (!enabled || !contestKey || !token) return;
      const now = Date.now();
      const prev = lastEventSentAtRef.current[eventType] ?? 0;
      if (now - prev < TELEMETRY_DEBOUNCE_MS) {
        return;
      }
      lastEventSentAtRef.current[eventType] = now;

      void fetch(`/api/v2/contest/${encodeURIComponent(contestKey)}/security-events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          event_type: eventType,
          problem_code: problemCode || undefined,
          details,
        }),
        keepalive: true,
      }).catch(() => {});
    },
    [enabled, contestKey, problemCode, token],
  );

  useEffect(() => {
    if (!enabled) {
      document.body.classList.remove('tyyoj-contest-shielded');
      return;
    }

    document.body.classList.add('tyyoj-contest-shielded');
    const tickId = window.setInterval(() => {
      setTimestampLabel(formatLocalTimestamp(new Date()));
    }, 60_000);

    const handleWindowBlur = () => {
      setFocusLost(true);
      emitSecurityEvent('window_blur', 'Contest window lost focus');
    };

    const handleWindowFocus = () => {
      setFocusLost(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        setFocusLost(true);
        emitSecurityEvent('visibility_hidden', 'Contest tab became hidden');
      } else if (document.hasFocus()) {
        setFocusLost(false);
      }
    };

    const handleBeforePrint = (e: Event) => {
      e.preventDefault?.();
      setShortcutReason('print');
      emitSecurityEvent('print_attempt', 'Browser print requested');
    };

    const handleKeyGuard = (e: KeyboardEvent) => {
      const detected = detectRestrictedShortcut(e);
      if (!detected) return;
      e.preventDefault();
      e.stopPropagation();
      setShortcutReason(detected === 'print_attempt' ? 'print' : 'capture');
      emitSecurityEvent(detected, `Blocked shortcut: ${e.code || e.key}`);
    };

    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleKeyGuard, true);
    window.addEventListener('keyup', handleKeyGuard, true);

    return () => {
      document.body.classList.remove('tyyoj-contest-shielded');
      window.clearInterval(tickId);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKeyGuard, true);
      window.removeEventListener('keyup', handleKeyGuard, true);
    };
  }, [enabled, emitSecurityEvent]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!enabled) return;
      const targetEl = e.target as Element | null;
      if (isAllowedInteractiveSurface(targetEl)) {
        return;
      }
      e.preventDefault();
      emitSecurityEvent('context_menu', 'Blocked context menu on protected contest surface');
    },
    [enabled, emitSecurityEvent],
  );

  const handleCopyOrCut = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      if (!enabled) return;
      const targetEl = e.target as Element | null;
      if (isAllowedInteractiveSurface(targetEl)) {
        return;
      }
      const selection = window.getSelection();
      const anchorEl =
        selection?.anchorNode instanceof Element
          ? selection.anchorNode
          : selection?.anchorNode?.parentElement ?? null;
      if (isAllowedInteractiveSurface(anchorEl)) {
        return;
      }
      e.preventDefault();
      emitSecurityEvent('blocked_copy', 'Blocked clipboard copy outside allowed editor or sample I/O');
    },
    [enabled, emitSecurityEvent],
  );

  if (!enabled) {
    return <>{children}</>;
  }

  const isCurtainOpen = focusLost || shortcutReason !== null;
  const composedWatermark = watermarkText.includes(timestampLabel)
    ? watermarkText
    : `${watermarkText} • ${timestampLabel}`;

  const handleResumeExam = () => {
    window.focus();
    setFocusLost(false);
    setShortcutReason(null);
  };

  return (
    <div
      data-contest-shield="true"
      onContextMenu={handleContextMenu}
      onCopy={handleCopyOrCut}
      onCut={handleCopyOrCut}
      className="tyyoj-contest-shield-root select-none relative"
    >
      {/* Full-viewport repeating diagonal forensic watermark */}
      <div
        aria-hidden="true"
        data-contest-watermark="true"
        className="fixed inset-0 z-40 pointer-events-none overflow-hidden select-none text-slate-900/[0.06] dark:text-zinc-100/[0.08]"
      >
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern
              id={patternId}
              width="380"
              height="190"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-24)"
            >
              <text
                x="16"
                y="72"
                fill="currentColor"
                fontSize="11"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fontWeight="600"
              >
                {composedWatermark}
              </text>
              <text
                x="120"
                y="156"
                fill="currentColor"
                fontSize="11"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fontWeight="600"
              >
                {composedWatermark}
              </text>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      </div>

      {/* Protected content surface */}
      <div
        className="transition-all duration-150"
        style={isCurtainOpen ? { filter: 'blur(20px)', pointerEvents: 'none' } : undefined}
      >
        {children}
      </div>

      {/* Full-page security curtain on focus loss or capture/print shortcut */}
      {isCurtainOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          data-contest-curtain="true"
          className="fixed inset-0 z-50 backdrop-blur-2xl bg-slate-950/90 text-white flex items-center justify-center p-6 select-none"
        >
          <div className="max-w-md w-full rounded-2xl border border-rose-500/40 bg-slate-900/90 p-6 sm:p-8 text-center shadow-2xl space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              {shortcutReason === 'print'
                ? t('shield.print_title')
                : shortcutReason === 'capture'
                  ? t('shield.capture_title')
                  : t('shield.focus_title')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {shortcutReason === 'print'
                ? t('shield.print_desc')
                : shortcutReason === 'capture'
                  ? t('shield.capture_desc')
                  : t('shield.focus_desc')}
            </p>
            <button
              type="button"
              onClick={handleResumeExam}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-rose-600/30 transition cursor-pointer"
            >
              {t('shield.resume_exam')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
