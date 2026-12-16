/**
 * @file Generic value debouncing hook for search boxes and filter inputs.
 */

import { useEffect, useState } from 'react';

/**
 * Delays propagating rapid changes to `value` until `delayMs` milliseconds pass
 * without further updates.
 *
 * @param value - Rapidly changing state value to debounce.
 * @param delayMs - Quiet window in milliseconds before emitting the updated value.
 * @returns Latest debounced value.
 */
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}
