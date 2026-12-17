import DOMPurify from 'dompurify';
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';

import 'mathjax-full/js/input/tex/base/BaseConfiguration.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js';
import 'mathjax-full/js/input/tex/cancel/CancelConfiguration.js';
import 'mathjax-full/js/input/tex/color/ColorConfiguration.js';
import 'mathjax-full/js/input/tex/configmacros/ConfigMacrosConfiguration.js';
import 'mathjax-full/js/input/tex/mathtools/MathtoolsConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
import 'mathjax-full/js/input/tex/physics/PhysicsConfiguration.js';
import 'mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js';

export const MAX_TEX_LENGTH = 4096;
const MAX_CACHE_ENTRIES = 500;

export const SAFE_TEX_PACKAGES = [
  'base',
  'ams',
  'boldsymbol',
  'cancel',
  'color',
  'configmacros',
  'mathtools',
  'newcommand',
  'physics',
  'mhchem',
] as const;

const BLOCKED_TEX_SEQUENCE_RE =
  /\\(?:href|url|require|style|class|cssId|html[A-Za-z]*|bbox|unicode)\b/i;

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);

const svgCache = new Map<string, string>();

function makeCacheKey(tex: string, displayMode: boolean): string {
  return `${displayMode ? '1' : '0'}:${tex}`;
}

function setLruCache(key: string, value: string): void {
  if (svgCache.has(key)) {
    svgCache.delete(key);
  } else if (svgCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = svgCache.keys().next().value;
    if (oldestKey !== undefined) {
      svgCache.delete(oldestKey);
    }
  }
  svgCache.set(key, value);
}

/**
 * Clears the in-memory MathJax SVG LRU cache.
 */
export function clearMathJaxCache(): void {
  svgCache.clear();
}

/**
 * Validates raw LaTeX length and rejects unsafe HTML/URL/package escape macros.
 */
export function validateClientTexInput(tex: string): string {
  if (typeof tex !== 'string') {
    throw new Error('TeX expression must be a string');
  }
  const trimmed = tex.trim();
  if (!trimmed || trimmed.length > MAX_TEX_LENGTH) {
    throw new Error('TeX expression missing or exceeds 4096 character limit');
  }
  if (BLOCKED_TEX_SEQUENCE_RE.test(trimmed)) {
    throw new Error('Blocked LaTeX command rejected');
  }
  return trimmed;
}

/**
 * Strips potentially active elements, inline handlers, and scriptable URIs from SVG.
 */
export function sanitizeClientSvg(rawSvg: string): string {
  let cleaned = String(rawSvg || '')
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\s*foreignObject\b[^>]*>[\s\S]*?<\s*\/\s*foreignObject\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(?:javascript|vbscript):/gi, 'blocked:');

  if (typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function') {
    cleaned = DOMPurify.sanitize(cleaned, {
      USE_PROFILES: { svg: true, svgFilters: true },
      ADD_TAGS: [
        'svg',
        'g',
        'path',
        'rect',
        'line',
        'circle',
        'ellipse',
        'polygon',
        'polyline',
        'text',
        'tspan',
      ],
      ADD_ATTR: [
        'viewBox',
        'width',
        'height',
        'd',
        'transform',
        'fill',
        'stroke',
        'stroke-width',
        'x',
        'y',
        'dx',
        'dy',
        'x1',
        'y1',
        'x2',
        'y2',
        'cx',
        'cy',
        'r',
        'rx',
        'ry',
        'points',
        'style',
        'xmlns',
        'aria-hidden',
        'focusable',
        'role',
        'data-mml-node',
        'data-mjx-texclass',
        'data-mjx-error',
        'data-c',
      ],
      FORBID_TAGS: ['script', 'foreignObject', 'use'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'xlink:href'],
    });
  }

  return cleaned.trim();
}

/**
 * Returns a cached MathJax SVG synchronously if already rendered.
 */
export function getCachedMathJaxSvg(tex: string, displayMode = false): string | null {
  const trimmed = tex.trim();
  if (!trimmed) return null;
  return svgCache.get(makeCacheKey(trimmed, displayMode)) ?? null;
}

/**
 * Renders LaTeX to sanitized inline SVG using isolated per-call MathJax TeX state.
 */
export function renderMathJaxToSvg(tex: string, displayMode = false): string {
  const trimmed = validateClientTexInput(tex);
  const cacheKey = makeCacheKey(trimmed, displayMode);
  const cached = svgCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order on cache hit.
    setLruCache(cacheKey, cached);
    return cached;
  }

  // Fresh TeX parser + document instance per expression keeps \newcommand macros isolated.
  const texInput = new TeX({
    packages: [...SAFE_TEX_PACKAGES],
    maxMacros: 1000,
    maxBuffer: 5120,
    macros: {
      t: ['\\texttt{#1}', 1],
    },
  });
  // Inline glyph paths directly (fontCache: 'none') so DOMPurify never strips <use xlink:href>.
  const svgOutput = new SVG({ fontCache: 'none' });
  const doc = mathjax.document('', { InputJax: texInput, OutputJax: svgOutput });
  const container = doc.convert(trimmed, { display: Boolean(displayMode) });
  const html = adaptor.outerHTML(container);
  const svgMatch = html.match(/<svg[\s\S]*<\/svg>/i);
  if (!svgMatch) {
    throw new Error('MathJax SVG output missing <svg> element');
  }

  let svg = svgMatch[0];
  if (!/\bxmlns\s*=/.test(svg)) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/\bcolor\s*:/.test(svg)) {
    if (/^<svg\b[^>]*\bstyle\s*=\s*"/i.test(svg)) {
      svg = svg.replace(/^(<svg\b[^>]*\bstyle\s*=\s*")/i, '$1color:currentColor;');
    } else {
      svg = svg.replace('<svg', '<svg style="color:currentColor;"');
    }
  }

  const sanitized = sanitizeClientSvg(svg);
  if (!sanitized.startsWith('<svg')) {
    throw new Error('Sanitized MathJax output is empty');
  }
  setLruCache(cacheKey, sanitized);
  return sanitized;
}

/**
 * Safe wrapper for UI components: returns `{ svg, error }` instead of throwing.
 */
export function renderMathJaxToSvgSafe(
  tex: string,
  displayMode = false,
): { svg: string | null; error: string | null } {
  try {
    return { svg: renderMathJaxToSvg(tex, displayMode), error: null };
  } catch (err) {
    return {
      svg: null,
      error: err instanceof Error ? err.message : 'MathJax render error',
    };
  }
}
