/**
 * @file React hook managing clipboard writes with automatic timed indicator reset.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Result object returned by {@link useCopyToClipboard}.
 */
export interface UseCopyToClipboardResult {
  /** Key of the item currently flagged as copied (`null` when idle). */
  copiedKey: string | null;
  /** Convenience predicate returning `true` when `key` is currently marked copied. */
  isCopied: (key?: string) => boolean;
  /** Copies `text` to the system clipboard and highlights `key` temporarily. */
  copy: (text: string, key?: string) => Promise<boolean>;
  /** Immediately clears the active copied indicator. */
  reset: () => void;
}

/**
 * Provides a safe clipboard-copy helper that resets its active feedback indicator
 * after `resetDelayMs` milliseconds and cleans up timers on unmount.
 *
 * @param resetDelayMs - Duration before `copiedKey` resets to `null`.
 * @returns Clipboard state, `isCopied`, `copy`, and `reset` controls.
 */
export function useCopyToClipboard(resetDelayMs = 2000): UseCopyToClipboardResult {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const reset = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCopiedKey(null);
  }, []);

  const copy = useCallback(
    async (text: string, key = 'default'): Promise<boolean> => {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        return false;
      }
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, resetDelayMs);
        return true;
      } catch {
        return false;
      }
    },
    [resetDelayMs]
  );

  const isCopied = useCallback(
    (key = 'default'): boolean => copiedKey === key,
    [copiedKey]
  );

  return { copiedKey, isCopied, copy, reset };
}
