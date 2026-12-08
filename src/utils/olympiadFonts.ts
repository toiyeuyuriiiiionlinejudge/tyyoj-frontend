import cmuSerif400Url from 'computer-modern/fonts/cmu-serif-500-roman.woff2?url';
import cmuSerif400ItalicUrl from 'computer-modern/fonts/cmu-serif-500-italic.woff2?url';
import cmuSerif700Url from 'computer-modern/fonts/cmu-serif-700-roman.woff2?url';
import cmuSerif700ItalicUrl from 'computer-modern/fonts/cmu-serif-700-italic.woff2?url';
import cmuTypewriter400Url from 'computer-modern/fonts/cmu-typewriter-text-500-roman.woff2?url';
import cmuTypewriter400ItalicUrl from 'computer-modern/fonts/cmu-typewriter-text-500-italic.woff2?url';
import cmuTypewriter700Url from 'computer-modern/fonts/cmu-typewriter-text-700-roman.woff2?url';
import cmuTypewriter700ItalicUrl from 'computer-modern/fonts/cmu-typewriter-text-700-italic.woff2?url';
import { escapeHtml } from './olympiadPrintTemplate';

interface PrintFontFaceDef {
  family: string;
  weight: 400 | 700;
  style: 'normal' | 'italic';
  assetUrl: string;
}

const PRINT_FONT_FACES: PrintFontFaceDef[] = [
  { family: 'CMU Serif', weight: 400, style: 'normal', assetUrl: cmuSerif400Url },
  { family: 'CMU Serif', weight: 400, style: 'italic', assetUrl: cmuSerif400ItalicUrl },
  { family: 'CMU Serif', weight: 700, style: 'normal', assetUrl: cmuSerif700Url },
  { family: 'CMU Serif', weight: 700, style: 'italic', assetUrl: cmuSerif700ItalicUrl },
  { family: 'CMU Typewriter Text', weight: 400, style: 'normal', assetUrl: cmuTypewriter400Url },
  { family: 'CMU Typewriter Text', weight: 400, style: 'italic', assetUrl: cmuTypewriter400ItalicUrl },
  { family: 'CMU Typewriter Text', weight: 700, style: 'normal', assetUrl: cmuTypewriter700Url },
  { family: 'CMU Typewriter Text', weight: 700, style: 'italic', assetUrl: cmuTypewriter700ItalicUrl },
];

/**
 * Emits self-hosted Computer Modern `@font-face` rules resolved against `origin`
 * with proper CSS `font-weight: 400/700` and `font-style: normal/italic`.
 */
export function buildCmuFontFaceCss(origin: string): string {
  return PRINT_FONT_FACES.map(({ family, weight, style, assetUrl }) => {
    const absUrl = new URL(assetUrl, origin).href;
    return `@font-face {
  font-family: "${family}";
  font-style: ${style};
  font-weight: ${weight};
  font-display: block;
  src: url("${absUrl}") format("woff2");
}`;
  }).join('\n');
}

function absolutizeCssUrls(cssText: string, baseHref: string): string {
  return cssText.replace(/url\((['"]?)([^)'"]+)\1\)/g, (_m, _q, rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || trimmed.startsWith('data:')) {
      return `url("${trimmed}")`;
    }
    try {
      return `url("${new URL(trimmed, baseHref).href}")`;
    } catch {
      return `url("${trimmed}")`;
    }
  });
}

function collectRuleListKatexCss(rules: CSSRuleList, baseHref: string, out: string[]): void {
  for (const rule of Array.from(rules)) {
    const text = rule.cssText || '';
    if (
      text.includes('.katex') ||
      text.includes('KaTeX_') ||
      text.includes('@keyframes')
    ) {
      out.push(absolutizeCssUrls(text, baseHref));
      continue;
    }
    if ('cssRules' in rule) {
      try {
        const nested = (rule as CSSGroupingRule).cssRules;
        const inner: string[] = [];
        collectRuleListKatexCss(nested, baseHref, inner);
        if (inner.length > 0 && rule instanceof CSSMediaRule) {
          out.push(`@media ${rule.conditionText} {\n${inner.join('\n')}\n}`);
        }
      } catch {
        // Ignore unreadable nested rules
      }
    }
  }
}

/**
 * Collects ONLY KaTeX styles (excluding main app / Tailwind CSS preflight) plus
 * self-hosted CMU `@font-face` rules resolved against `window.location.origin`.
 */
export function collectIsolatedPrintAssets(): { stylesheetLinks: string[]; fontFaceCss: string } {
  const origin = window.location.origin;
  const stylesheetLinks: string[] = [];
  const katexInlineChunks: string[] = [];

  for (const link of Array.from(document.querySelectorAll('link[rel="stylesheet"]'))) {
    const href = (link as HTMLLinkElement).href || '';
    if (href.startsWith(origin) && /katex/i.test(href)) {
      stylesheetLinks.push(`<link rel="stylesheet" href="${escapeHtml(href)}">`);
    }
  }

  // Fallback for dev mode or unified bundles without a standalone katex-vendor CSS link:
  // extract only `.katex` and `@font-face KaTeX_*` rules from same-origin stylesheets.
  if (stylesheetLinks.length === 0) {
    for (const sheet of Array.from(document.styleSheets)) {
      const sheetHref = sheet.href || window.location.href;
      if (sheet.href && !sheet.href.startsWith(origin)) continue;
      try {
        collectRuleListKatexCss(sheet.cssRules, sheetHref, katexInlineChunks);
      } catch {
        // Skip restricted stylesheets
      }
    }
  }

  const fontFaceCss = [buildCmuFontFaceCss(origin), ...katexInlineChunks]
    .filter(Boolean)
    .join('\n');

  return { stylesheetLinks, fontFaceCss };
}
