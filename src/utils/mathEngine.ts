export type ClientMathEngine = 'katex' | 'mathjax' | 'mathoid' | 'svg';
export type NormalizedMathEngine = 'katex' | 'mathjax' | 'mathoid';
export type PdfMathEngineOption = 'auto' | 'katex' | 'mathjax';

export const MATH_ENGINE_STORAGE_KEY = 'tyyoj_math_engine';
export const PDF_MATH_ENGINE_STORAGE_KEY = 'tyyoj_pdf_math_engine';

export function normalizeMathEngine(raw?: string | null): NormalizedMathEngine {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'mathjax') return 'mathjax';
  if (value === 'mathoid' || value === 'svg' || value === 'server') return 'mathoid';
  return 'katex';
}

export function normalizeServerMathEngine(raw?: string | null): 'mathjax' | 'katex' | 'auto' {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'katex' || value === 'auto') return value;
  return 'mathjax';
}

export function readStoredMathEngine(): NormalizedMathEngine | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MATH_ENGINE_STORAGE_KEY);
    return raw ? normalizeMathEngine(raw) : null;
  } catch {
    return null;
  }
}

export function writeStoredMathEngine(engine?: string | null): void {
  if (typeof window === 'undefined' || !engine) return;
  try {
    window.localStorage.setItem(MATH_ENGINE_STORAGE_KEY, normalizeMathEngine(engine));
  } catch {
    // Ignore restricted storage environments.
  }
}

export function readStoredPdfMathEngine(): PdfMathEngineOption {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(PDF_MATH_ENGINE_STORAGE_KEY);
    if (raw === 'katex' || raw === 'mathjax') return raw;
  } catch {
    // Ignore restricted storage environments.
  }
  return 'auto';
}

export function writeStoredPdfMathEngine(option: PdfMathEngineOption): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PDF_MATH_ENGINE_STORAGE_KEY, option);
  } catch {
    // Ignore restricted storage environments.
  }
}

export function resolveEffectiveMathEngine(opts: {
  override?: string | null;
  userEngine?: string | null;
  defaultEngine?: string | null;
}): NormalizedMathEngine {
  if (opts.override) return normalizeMathEngine(opts.override);
  if (opts.userEngine) return normalizeMathEngine(opts.userEngine);
  const stored = readStoredMathEngine();
  if (stored) return stored;
  if (opts.defaultEngine) return normalizeMathEngine(opts.defaultEngine);
  return 'katex';
}

export function resolvePdfMathEngine(
  option: PdfMathEngineOption,
  activeEngine: NormalizedMathEngine,
): 'katex' | 'mathjax' {
  if (option === 'katex' || option === 'mathjax') return option;
  return activeEngine === 'mathjax' ? 'mathjax' : 'katex';
}
