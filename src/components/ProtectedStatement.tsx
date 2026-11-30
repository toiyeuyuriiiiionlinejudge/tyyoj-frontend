/**
 * @file Reusable problem statement protection wrapper adding a diagonal forensic
 * watermark overlay, focus-loss and capture-shortcut blur curtain, print hiding,
 * hidden DOM attribution spans, and copy-time tracking without altering sample I/O copies.
 */

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useI18n } from '../context/useI18n';

export interface ProtectedStatementProps {
  /** Unique problem identifier code shown inside the forensic watermark. */
  problemCode: string;
  /** Authenticated viewer username (falls back to `'guest'`). */
  username?: string | null;
  /** Authenticated viewer numeric user ID (falls back to `0`). */
  userId?: number | null;
  /** Problem statement sections wrapped inside the protected surface. */
  children: React.ReactNode;
  /** Optional extra container class names. */
  className?: string;
  /** Disables inner watermark overlay when an outer full-page shield is active. */
  hideWatermark?: boolean;
  /** Disables inner focus/capture blur curtain when handled by an outer shield. */
  disableCurtain?: boolean;
}

const ZERO_WIDTH_DIGITS = ['\u200B', '\u200C', '\u200D', '\u2060'] as const;

function formatLocalTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function encodeZeroWidthFingerprint(userId: number, problemCode: string): string {
  const raw = `${userId}:${problemCode}`;
  let result = '';
  for (let i = 0; i < raw.length; i += 1) {
    const byte = raw.charCodeAt(i) & 0xff;
    result += ZERO_WIDTH_DIGITS[(byte >> 6) & 3];
    result += ZERO_WIDTH_DIGITS[(byte >> 4) & 3];
    result += ZERO_WIDTH_DIGITS[(byte >> 2) & 3];
    result += ZERO_WIDTH_DIGITS[byte & 3];
  }
  return result;
}

const HIDDEN_TRACKER_STYLE: React.CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  opacity: 0,
  pointerEvents: 'none',
};

/**
 * Protects problem statement prose with dynamic diagonal watermarks, focus-loss /
 * capture-shortcut blurring, `@media print` suppression, and copy tracking.
 * Any child wrapped with `data-sample-io="true"` retains verbatim clipboard output.
 */
export const ProtectedStatement: React.FC<ProtectedStatementProps> = ({
  problemCode,
  username,
  userId,
  children,
  className = '',
  hideWatermark = false,
  disableCurtain = false,
}) => {
  const { t } = useI18n();
  const rawId = useId();
  const patternId = `tyyoj-wm-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [focusLost, setFocusLost] = useState(false);
  const [captureTriggered, setCaptureTriggered] = useState(false);
  const [timestampLabel, setTimestampLabel] = useState(() => formatLocalTimestamp(new Date()));
  const captureTimerRef = useRef<number | null>(null);

  const viewerName = (username || '').trim() || 'guest';
  const viewerId = typeof userId === 'number' && Number.isFinite(userId) ? userId : 0;
  const watermarkLabel = `${viewerName} • #${viewerId} • ${problemCode} • ${timestampLabel}`;
  const zwFingerprint = encodeZeroWidthFingerprint(viewerId, problemCode);
  const trackingFooter = `[Toi Yêu Yuri Online Judge | Tài khoản: ${viewerName} | Bài: ${problemCode} | Thời gian: ${timestampLabel}]`;

  useEffect(() => {
    const refreshTick = window.setInterval(() => {
      setTimestampLabel(formatLocalTimestamp(new Date()));
    }, 60_000);
    return () => window.clearInterval(refreshTick);
  }, []);

  useEffect(() => {
    if (disableCurtain) {
      return;
    }

    const triggerCaptureCurtain = () => {
      setCaptureTriggered(true);
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
      captureTimerRef.current = window.setTimeout(() => {
        setCaptureTriggered(false);
        captureTimerRef.current = null;
      }, 4000);
    };

    const handleVisibilityChange = () => {
      setFocusLost(document.visibilityState === 'hidden');
    };

    const handleWindowBlur = () => {
      setFocusLost(true);
    };

    const handleWindowFocus = () => {
      setFocusLost(false);
    };

    const handleCaptureShortcuts = (e: KeyboardEvent) => {
      const keyLower = (e.key || '').toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen';
      const isShiftS = (e.ctrlKey || e.metaKey) && e.shiftKey && keyLower === 's';
      const isPrint = (e.ctrlKey || e.metaKey) && !e.shiftKey && keyLower === 'p';
      if (isPrintScreen || isShiftS || isPrint) {
        e.preventDefault();
        triggerCaptureCurtain();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('keydown', handleCaptureShortcuts, true);
    window.addEventListener('keyup', handleCaptureShortcuts, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('keydown', handleCaptureShortcuts, true);
      window.removeEventListener('keyup', handleCaptureShortcuts, true);
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
    };
  }, [disableCurtain]);

  const handleCopy = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('[data-sample-io="true"]')) {
        return;
      }
      const selection = window.getSelection();
      const selectedText = selection?.toString() ?? '';
      if (!selectedText.trim()) {
        return;
      }
      const anchorEl =
        selection?.anchorNode instanceof HTMLElement
          ? selection.anchorNode
          : selection?.anchorNode?.parentElement;
      if (anchorEl?.closest('[data-sample-io="true"]')) {
        return;
      }
      e.preventDefault();
      const copyTime = formatLocalTimestamp(new Date());
      const fingerprinted = selectedText.includes(zwFingerprint)
        ? selectedText
        : /\s/.test(selectedText)
          ? selectedText.replace(/\s/, (ws) => `${ws}${zwFingerprint}`)
          : `${zwFingerprint}${selectedText}`;
      const stamped = `${fingerprinted}\n\n[Toi Yêu Yuri Online Judge | Tài khoản: ${viewerName} | Bài: ${problemCode} | Thời gian: ${copyTime}]\n`;
      e.clipboardData.setData('text/plain', stamped);
    },
    [problemCode, viewerName, zwFingerprint],
  );

  const isBlurred = !disableCurtain && (focusLost || captureTriggered);

  return (
    <div className={`relative ${className}`}>
      <div className="tyyoj-print-notice rounded-xl border border-amber-500/40 bg-amber-500/10 p-6 text-center text-sm font-semibold text-amber-800 dark:text-amber-300">
        {t('statement.print_blocked')}
      </div>

      <div
        className="tyyoj-protected-statement-content relative overflow-hidden rounded-xl"
        onCopy={handleCopy}
      >
        {/* Dynamic diagonal SVG forensic watermark overlay */}
        {!hideWatermark && (
          <div
            aria-hidden="true"
            data-watermark-overlay="true"
            className="pointer-events-none select-none absolute inset-0 z-10 overflow-hidden text-slate-900/[0.06] dark:text-zinc-100/[0.08]"
          >
            <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <pattern
                  id={patternId}
                  width="360"
                  height="180"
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
                    {watermarkLabel}
                  </text>
                  <text
                    x="110"
                    y="152"
                    fill="currentColor"
                    fontSize="11"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fontWeight="600"
                  >
                    {watermarkLabel}
                  </text>
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill={`url(#${patternId})`} />
            </svg>
          </div>
        )}

        <div
          data-protected-body="true"
          className="relative z-0 space-y-6 transition-all duration-150 select-text"
          style={isBlurred ? { filter: 'blur(18px)' } : undefined}
        >
          <span aria-hidden="true" style={HIDDEN_TRACKER_STYLE}>
            {`${zwFingerprint}${trackingFooter}`}
          </span>

          {children}

          <span aria-hidden="true" style={HIDDEN_TRACKER_STYLE}>
            {`${trackingFooter}${zwFingerprint}`}
          </span>
        </div>

        {isBlurred && (
          <div
            role="alert"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-xl bg-white/80 dark:bg-zinc-950/85 backdrop-blur-sm p-6 text-center select-none"
          >
            <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400" />
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
              {captureTriggered ? t('statement.curtain_capture_title') : t('statement.curtain_focus_title')}
            </h4>
            <p className="max-w-md text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
              {captureTriggered ? t('statement.curtain_capture_desc') : t('statement.curtain_focus_desc')}
            </p>
            <button
              type="button"
              onClick={() => {
                setFocusLost(false);
                setCaptureTriggered(false);
              }}
              className="mt-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
            >
              {t('statement.curtain_resume')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
