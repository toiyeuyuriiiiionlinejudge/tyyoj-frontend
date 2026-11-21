import React from 'react';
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
  const normalized = normalizeMathDelimiters(content);

  return (
    <div className={`prose dark:prose-invert max-w-none text-zinc-800 dark:text-zinc-200 ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { throwOnError: false }],
          [rehypeSanitize, customSanitizeSchema],
        ]}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
};
