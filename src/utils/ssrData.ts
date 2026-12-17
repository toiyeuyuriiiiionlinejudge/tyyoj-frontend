/**
 * @file Consumes anonymous backend SSR catalog hydration (`#tyyoj-ssr-data`)
 * once on initial page load so public views paint immediately without an API waterfall.
 */

export interface SsrEnvelope<T = unknown> {
  route?: string;
  lang?: string;
  ts?: number;
  data?: T;
}

const SSR_MAX_AGE_MS = 120_000;
let cachedParsed: SsrEnvelope | null | undefined;
const consumedRoutes = new Set<string>();

function readRawSsrEnvelope(): SsrEnvelope | null {
  if (cachedParsed !== undefined) return cachedParsed;
  if (typeof document === 'undefined') {
    cachedParsed = null;
    return null;
  }
  try {
    const el = document.getElementById('tyyoj-ssr-data');
    if (!el || !el.textContent) {
      cachedParsed = null;
      return null;
    }
    const parsed = JSON.parse(el.textContent) as SsrEnvelope;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.route !== 'string') {
      cachedParsed = null;
      return null;
    }
    if (typeof parsed.ts === 'number' && Math.abs(Date.now() - parsed.ts) > SSR_MAX_AGE_MS) {
      cachedParsed = null;
      return null;
    }
    cachedParsed = parsed;
    return parsed;
  } catch {
    cachedParsed = null;
    return null;
  }
}

/**
 * Peeks or consumes matching SSR initial data for `routeKey` (`"/"`, `"/problems"`,
 * `"/contests"`, `"/ranking"`, `"/blog"`, `"/pvp"`). Each route consumes its SSR payload
 * at most once so subsequent SPA navigations fetch live updates cleanly.
 */
export function peekSsrData<T>(routeKey: string, expectedLang?: string): T | null {
  if (consumedRoutes.has(routeKey)) return null;
  const env = readRawSsrEnvelope();
  if (!env || env.route !== routeKey || env.data === undefined) return null;
  if (expectedLang && env.lang && env.lang !== expectedLang) return null;
  return env.data as T;
}

export function markSsrDataConsumed(routeKey: string): void {
  consumedRoutes.add(routeKey);
}
