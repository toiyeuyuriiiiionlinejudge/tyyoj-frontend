/**
 * @file Sanitized GFM Markdown, offline KaTeX formula renderer (with math protection &
 * `\t{...}` CP macro), paired sample I/O columns, Scenic Twilight callouts, and spoilers.
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DOMPurify from 'dompurify';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Info,
  Lightbulb,
  Terminal,
} from 'lucide-react';
import 'katex/dist/katex.min.css';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import {
  MarkdownAstBlock,
  MathEntry,
  extractMathAndProtectCode,
  parseMarkdownBlocks,
} from '../utils/markdownDirectives';

export const LIVEIDE_HANDOFF_STORAGE_KEY = 'tyyoj_liveide_handoff';

interface MathMarkdownProps {
  content: string;
  className?: string;
  problemCode?: string;
  defaultLanguage?: string;
  onTrySample?: (input: string, output: string) => void;
  depth?: number;
}

const SAFE_URL_SCHEME_RE = /^(?:(?:https?|mailto):|\/media\/|\/avatars\/|\/backgrounds\/|#)/i;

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

const FORBIDDEN_RAW_HTML_RE =
  /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|style|form|input|textarea|button|base|meta|link)\b[^>]*>/gi;
const DANGEROUS_MARKDOWN_URI_RE = /\]\(\s*(?:javascript|vbscript|data):[^)]*\)/gi;

interface HastTextChild {
  type: 'text';
  value: string;
}

interface HastCodeElement {
  type: 'element';
  tagName: string;
  properties: Record<string, unknown>;
  children: HastTextChild[];
}

interface MdastGenericNode {
  type: string;
  value?: string;
  children?: MdastGenericNode[];
  data?: Record<string, unknown>;
}

const MATH_TOKEN_GLOBAL_RE = /TYYOJMATH(\d+)TOKEN/g;
const MATH_TOKEN_EXACT_RE = /^TYYOJMATH(\d+)TOKEN$/;

function makeMathMdastNode(entry: MathEntry, forceBlock = false): MdastGenericNode {
  const isDisplay = forceBlock || entry.display;
  if (forceBlock) {
    const codeChild: HastCodeElement = {
      type: 'element',
      tagName: 'code',
      properties: { className: ['language-math', 'math-display'] },
      children: [{ type: 'text', value: entry.tex }],
    };
    return {
      type: 'math',
      value: entry.tex,
      data: {
        hName: 'pre',
        hChildren: [codeChild],
      },
    };
  }

  return {
    type: 'inlineMath',
    value: entry.tex,
    data: {
      hName: 'code',
      hProperties: { className: ['language-math', isDisplay ? 'math-display' : 'math-inline'] },
      hChildren: [{ type: 'text', value: entry.tex }],
    },
  };
}

function expandMathInMdast(node: MdastGenericNode, mathEntries: MathEntry[]) {
  if (!node.children || !Array.isArray(node.children)) return;

  const nextChildren: MdastGenericNode[] = [];
  for (const child of node.children) {
    if (
      child.type === 'paragraph' &&
      child.children?.length === 1 &&
      child.children[0].type === 'text'
    ) {
      const m = (child.children[0].value || '').trim().match(MATH_TOKEN_EXACT_RE);
      if (m) {
        const entry = mathEntries[Number(m[1])];
        if (entry && entry.display) {
          nextChildren.push(makeMathMdastNode(entry, true));
          continue;
        }
      }
    }

    if (child.type === 'text' && typeof child.value === 'string') {
      const str = child.value;
      MATH_TOKEN_GLOBAL_RE.lastIndex = 0;
      let lastIdx = 0;
      let match = MATH_TOKEN_GLOBAL_RE.exec(str);
      if (!match) {
        nextChildren.push(child);
        continue;
      }
      while (match) {
        if (match.index > lastIdx) {
          nextChildren.push({ type: 'text', value: str.slice(lastIdx, match.index) });
        }
        const entry = mathEntries[Number(match[1])];
        if (entry) {
          nextChildren.push(makeMathMdastNode(entry, false));
        }
        lastIdx = match.index + match[0].length;
        match = MATH_TOKEN_GLOBAL_RE.exec(str);
      }
      if (lastIdx < str.length) {
        nextChildren.push({ type: 'text', value: str.slice(lastIdx) });
      }
      continue;
    }

    expandMathInMdast(child, mathEntries);
    nextChildren.push(child);
  }
  node.children = nextChildren;
}

function prepareSanitizedMarkdown(raw: string): { sanitized: string; mathEntries: MathEntry[] } {
  const { maskedText, mathEntries, codeEntries } = extractMathAndProtectCode(raw);

  const bqTokens: string[] = [];
  const withBqMasked = maskedText.replace(/^([ \t]*>+)/gm, (m) => {
    const idx = bqTokens.push(m) - 1;
    return `TYYOJBQ${idx}TOKEN`;
  });

  const purified = DOMPurify.sanitize(withBqMasked, {
    FORBID_TAGS: [
      'script',
      'iframe',
      'object',
      'embed',
      'svg',
      'math',
      'style',
      'form',
      'input',
      'button',
      'textarea',
      'select',
      'meta',
      'base',
    ],
    FORBID_ATTR: [
      'style',
      'onerror',
      'onload',
      'onclick',
      'onmouseover',
      'onfocus',
      'onblur',
      'autofocus',
      'srcdoc',
    ],
    ALLOWED_URI_REGEXP: SAFE_URL_SCHEME_RE,
  }).replace(DANGEROUS_MARKDOWN_URI_RE, '](#blocked)');

  const restoredBq = purified.replace(/TYYOJBQ(\d+)TOKEN/g, (_m, idxStr) => bqTokens[Number(idxStr)] ?? '');
  const restored = restoredBq.replace(/TYYOJCODE(\d+)TOKEN/g, (_m, idxStr) => {
    const codeSeg = codeEntries[Number(idxStr)] ?? '';
    return codeSeg
      .replace(FORBIDDEN_RAW_HTML_RE, '')
      .replace(DANGEROUS_MARKDOWN_URI_RE, '](#blocked)');
  });

  return { sanitized: restored, mathEntries };
}

const ProseSegment: React.FC<{ content: string; className?: string }> = ({ content, className = '' }) => {
  const { sanitized, mathEntries } = useMemo(() => prepareSanitizedMarkdown(content), [content]);

  const remarkPlugins = useMemo(
    () => [
      remarkGfm,
      function remarkRestoreMath() {
        return (tree: MdastGenericNode) => {
          if (mathEntries.length > 0) {
            expandMathInMdast(tree, mathEntries);
          }
        };
      },
    ],
    [mathEntries],
  );

  return (
    <div className={`tyyoj-markdown max-w-none ${className}`}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={[
          [
            rehypeKatex,
            {
              throwOnError: false,
              strict: false,
              trust: false,
              macros: { '\\t': '\\texttt{#1}' },
            },
          ],
          [rehypeSanitize, customSanitizeSchema],
        ]}
        components={{
          table: ({ children }) => (
            <div className="overflow-x-auto my-3">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {sanitized}
      </ReactMarkdown>
    </div>
  );
};

const SpoilerCallout: React.FC<{
  block: Extract<MarkdownAstBlock, { type: 'spoiler' }>;
  depth: number;
  problemCode?: string;
  defaultLanguage?: string;
  onTrySample?: (input: string, output: string) => void;
}> = ({ block, depth, problemCode, defaultLanguage, onTrySample }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <div className="my-3.5 rounded-xl tyyoj-glass-subtle overflow-hidden border border-purple-500/25">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-xs sm:text-sm font-bold text-purple-800 dark:text-purple-200 hover:bg-purple-500/8 transition cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          {open ? (
            <Eye className="w-4 h-4 text-purple-500 shrink-0" />
          ) : (
            <EyeOff className="w-4 h-4 text-purple-500 shrink-0" />
          )}
          <span className="truncate">{block.title || t('markdown.spoiler_default_title')}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-purple-600 dark:text-purple-300 shrink-0">
          <span>{open ? t('markdown.spoiler_hide') : t('markdown.spoiler_show')}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="px-4 py-3 border-t border-purple-500/15 bg-white/40 dark:bg-[#070b14]/40">
          <MathMarkdown
            content={block.body}
            depth={depth + 1}
            problemCode={problemCode}
            defaultLanguage={defaultLanguage}
            onTrySample={onTrySample}
          />
        </div>
      )}
    </div>
  );
};

export const MathMarkdown: React.FC<MathMarkdownProps> = ({
  content,
  className = '',
  problemCode,
  defaultLanguage,
  onTrySample,
  depth = 0,
}) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { copiedKey, copy } = useCopyToClipboard(2000);

  const blocks = useMemo(
    () => (depth < 3 ? parseMarkdownBlocks(content || '') : [{ type: 'markdown' as const, content: content || '' }]),
    [content, depth],
  );

  const handleTryInIde = (input: string, output: string) => {
    if (onTrySample) {
      onTrySample(input, output);
      return;
    }
    try {
      localStorage.setItem(
        LIVEIDE_HANDOFF_STORAGE_KEY,
        JSON.stringify({
          input,
          expected: output,
          problem_code: problemCode || undefined,
          language: defaultLanguage || undefined,
        }),
      );
    } catch {
      // ignore storage unavailability
    }
    navigate('/liveide');
  };

  if (blocks.length === 1 && blocks[0].type === 'markdown') {
    return <ProseSegment content={blocks[0].content} className={className} />;
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {blocks.map((blk, idx) => {
        if (blk.type === 'markdown') {
          return <ProseSegment key={idx} content={blk.content} />;
        }

        if (blk.type === 'sample') {
          const inKey = `md-in-${depth}-${idx}`;
          const outKey = `md-out-${depth}-${idx}`;
          return (
            <div
              key={idx}
              data-sample-io="true"
              className="my-4 rounded-2xl tyyoj-glass-subtle overflow-hidden border border-slate-900/12 dark:border-white/12"
            >
              <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-900/[0.03] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {blk.title || t('markdown.sample_default_title')}
                </span>
                <button
                  type="button"
                  onClick={() => handleTryInIde(blk.input, blk.output)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-pink-500/12 hover:bg-pink-500/20 text-pink-700 dark:text-pink-300 border border-pink-500/25 transition cursor-pointer"
                >
                  <Terminal className="w-3 h-3 shrink-0" />
                  <span>{t('markdown.run_in_liveide')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-900/10 dark:divide-white/10">
                <div className="p-3.5 min-w-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t('markdown.input_label')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copy(blk.input, inKey)}
                      title={t('ide.copy')}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                    >
                      {copiedKey === inKey ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === inKey ? t('ide.copied') : t('ide.copy')}</span>
                    </button>
                  </div>
                  <pre className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 bg-white/75 dark:bg-[#070b14]/75 border border-slate-900/10 dark:border-white/10 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap">
                    {blk.input}
                  </pre>
                </div>

                <div className="p-3.5 min-w-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t('markdown.output_label')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copy(blk.output, outKey)}
                      title={t('ide.copy')}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                    >
                      {copiedKey === outKey ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === outKey ? t('ide.copied') : t('ide.copy')}</span>
                    </button>
                  </div>
                  <pre className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 bg-white/75 dark:bg-[#070b14]/75 border border-slate-900/10 dark:border-white/10 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap">
                    {blk.output}
                  </pre>
                </div>
              </div>

              {blk.explain && (
                <div className="px-4 py-3 border-t border-slate-900/10 dark:border-white/10 bg-white/40 dark:bg-white/[0.02] text-xs sm:text-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-pink-600 dark:text-pink-300 mb-1">
                    {t('markdown.explain_label')}
                  </div>
                  <MathMarkdown
                    content={blk.explain}
                    depth={depth + 1}
                    problemCode={problemCode}
                    defaultLanguage={defaultLanguage}
                    onTrySample={onTrySample}
                  />
                </div>
              )}
            </div>
          );
        }

        if (blk.type === 'io_single') {
          const ioKey = `md-single-${depth}-${idx}`;
          return (
            <div
              key={idx}
              data-sample-io="true"
              className="my-3 rounded-xl tyyoj-glass-subtle p-3.5 space-y-2 border border-slate-900/10 dark:border-white/10"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {blk.kind === 'input' ? t('markdown.input_label') : t('markdown.output_label')}
                </span>
                <button
                  type="button"
                  onClick={() => void copy(blk.content, ioKey)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                >
                  {copiedKey === ioKey ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === ioKey ? t('ide.copied') : t('ide.copy')}</span>
                </button>
              </div>
              <pre className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 bg-white/75 dark:bg-[#070b14]/75 border border-slate-900/10 dark:border-white/10 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap">
                {blk.content}
              </pre>
            </div>
          );
        }

        if (blk.type === 'callout') {
          const palette =
            blk.kind === 'warning'
              ? {
                  border: 'border-amber-500/35 bg-amber-500/10',
                  heading: 'text-amber-800 dark:text-amber-300',
                  Icon: AlertTriangle,
                  defaultTitle: t('markdown.warning_default_title'),
                }
              : blk.kind === 'tip'
                ? {
                    border: 'border-emerald-500/35 bg-emerald-500/10',
                    heading: 'text-emerald-800 dark:text-emerald-300',
                    Icon: Lightbulb,
                    defaultTitle: t('markdown.tip_default_title'),
                  }
                : {
                    border: 'border-sky-500/35 bg-sky-500/10',
                    heading: 'text-sky-800 dark:text-sky-300',
                    Icon: Info,
                    defaultTitle: t('markdown.note_default_title'),
                  };
          const IconComp = palette.Icon;
          return (
            <div key={idx} className={`my-3.5 rounded-xl border backdrop-blur-md p-4 space-y-1.5 ${palette.border}`}>
              <div className={`text-xs sm:text-sm font-bold flex items-center gap-1.5 ${palette.heading}`}>
                <IconComp className="w-4 h-4 shrink-0" />
                <span>{blk.title || palette.defaultTitle}</span>
              </div>
              <div className="text-xs sm:text-sm">
                <MathMarkdown
                  content={blk.body}
                  depth={depth + 1}
                  problemCode={problemCode}
                  defaultLanguage={defaultLanguage}
                  onTrySample={onTrySample}
                />
              </div>
            </div>
          );
        }

        return (
          <SpoilerCallout
            key={idx}
            block={blk}
            depth={depth}
            problemCode={problemCode}
            defaultLanguage={defaultLanguage}
            onTrySample={onTrySample}
          />
        );
      })}
    </div>
  );
};
