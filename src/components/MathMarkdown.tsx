/**
 * @file Sanitized GFM Markdown and offline KaTeX math formula renderer.
 */

import React from 'react';
import DOMPurify from 'dompurify';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import 'katex/dist/katex.min.css';

interface MathMarkdownProps {
  content: string;
  className?: string;
}

const SAFE_URL_SCHEME_RE = /^(?:(?:https?|mailto):|\/media\/|\/avatars\/|#)/i;

// Custom sanitizer schema allowing KaTeX elements and SVGs while removing unsafe scripts
const customSanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames || []),
    'math',
    'semantics',
    'mrow',
    'mi',
    'mo',
    'mn',
    'msup',
    'msub',
    'mfrac',
    'msqrt',
    'mroot',
    'mtable',
    'mtr',
    'mtd',
    'mtext',
    'annotation',
    'annotation-xml',
    'svg',
    'path',
    'g',
    'line',
    'rect',
    'circle',
    'text',
    'tspan',
    'span',
    'div',
  ],
  attributes: {
    ...defaultSchema.attributes,
    '*': [
      ...(defaultSchema.attributes?.['*'] || []),
      'className',
      'class',
      'style',
      'ariaHidden',
      'aria-hidden',
      'viewBox',
      'xmlns',
      'd',
      'fill',
      'stroke',
      'strokeWidth',
      'stroke-width',
      'width',
      'height',
      'x',
      'y',
    ],
    a: ['href', 'title', 'target', 'rel'],
  },
};

const FORBIDDEN_RAW_HTML_RE = /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|style|form|input|textarea|button|base|meta|link)\b[^>]*>/gi;
const DANGEROUS_MARKDOWN_URI_RE = /\]\(\s*(?:javascript|vbscript|data):[^)]*\)/gi;

/**
 * Pre-sanitizes raw Markdown/HTML using DOMPurify while preserving fenced code blocks,
 * inline code spans, TeX delimiters, and line-leading Markdown blockquote prefixes (`> `).
 */
function sanitizeMarkdownSource(raw: string): string {
  if (!raw) return '';
  const protectedSegments: string[] = [];
  const placeholder = (index: number) => `@@TYYOJ_SEG_${index}@@`;

  // Temporarily isolate code fences, inline code, and TeX blocks so DOMPurify doesn't rewrite `<`/`&`.
  let masked = raw.replace(/```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$|\$[^$\n]+?\$/g, (seg) => {
    const cleanedSeg = seg
      .replace(FORBIDDEN_RAW_HTML_RE, '')
      .replace(DANGEROUS_MARKDOWN_URI_RE, '](#blocked)');
    const idx = protectedSegments.push(cleanedSeg) - 1;
    return placeholder(idx);
  });

  // Preserve leading Markdown blockquote `> ` markers across lines.
  masked = masked.replace(/^([ \t]*>+)/gm, (m) => {
    const idx = protectedSegments.push(m) - 1;
    return placeholder(idx);
  });

  const purified = DOMPurify.sanitize(masked, {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'svg', 'math', 'style', 'form', 'input', 'button', 'textarea', 'select', 'meta', 'base'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'autofocus', 'srcdoc'],
    ALLOWED_URI_REGEXP: SAFE_URL_SCHEME_RE,
  }).replace(DANGEROUS_MARKDOWN_URI_RE, '](#blocked)');

  return purified.replace(/@@TYYOJ_SEG_(\d+)@@/g, (_m, idxStr) => protectedSegments[Number(idxStr)] ?? '');
}

/**
 * Normalizes TeX delimiters:
 * Replaces \( ... \) with $ ... $
 * Replaces \[ ... \] with $$ ... $$
 */
function normalizeMathDelimiters(text: string): string {
  if (!text) return '';
  return text
    .replace(/\\\(([\s\S]*?)\\\)/g, '$$$1$$')
    .replace(/\\\[([\s\S]*?)\\\]/g, '$$$$$1$$$$');
}

export const MathMarkdown: React.FC<MathMarkdownProps> = ({ content, className = '' }) => {
  const normalized = sanitizeMarkdownSource(normalizeMathDelimiters(content));

  return (
    <div className={`prose dark:prose-invert max-w-none text-zinc-800 dark:text-zinc-200 ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false, trust: false }],
          [rehypeSanitize, customSanitizeSchema],
        ]}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
};
