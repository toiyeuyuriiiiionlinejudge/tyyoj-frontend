/**
 * @file Sanitized GFM Markdown, offline KaTeX formula renderer (with math protection &
 * `\t{...}` CP macro), paired sample I/O columns, Scenic Twilight callouts, and spoilers.
 */

import React, { useEffect, useMemo, useState } from 'react';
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
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSiteConfig } from '../context/useSiteConfig';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import {
  ClientMathEngine,
  normalizeMathEngine,
  resolveEffectiveMathEngine,
} from '../utils/mathEngine';
import {
  HiddenEntry,
  MarkdownAstBlock,
  MathEntry,
  extractMathAndProtectCode,
  isHiddenOnlyMarkdown,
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
  showHiddenPreview?: boolean;
  mathEngineOverride?: ClientMathEngine;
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
      'dataHiddenCopy',
      'data-hidden-copy',
      'dataHiddenLabel',
      'data-hidden-label',
    ],
    span: [
      ...(defaultSchema.attributes?.span || []),
      'className',
      'class',
      'dataHiddenCopy',
      'data-hidden-copy',
      'dataHiddenLabel',
      'data-hidden-label',
    ],
    a: ['href', 'title', 'target', 'rel'],
    code: ['className', 'class'],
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

const MATH_TOKEN_EXACT_RE = /^TYYOJMATH(\d+)TOKEN$/;
const HIDDEN_TOKEN_EXACT_RE = /^TYYOJHIDDEN(\d+)TOKEN$/;
const COMBINED_TOKEN_GLOBAL_RE = /TYYOJ(MATH|HIDDEN|CODE)(\d+)TOKEN/g;

interface PreparedHiddenNode {
  block: boolean;
  children: MdastGenericNode[];
}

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

function makeHiddenMdastNode(entry: PreparedHiddenNode, hiddenLabel?: string): MdastGenericNode {
  const hProperties: Record<string, unknown> = {
    className: ['tyyoj-hidden-copy'],
    dataHiddenCopy: 'true',
  };
  if (hiddenLabel) {
    hProperties['data-hidden-label'] = hiddenLabel;
  }
  return {
    type: 'hiddenCopy',
    data: {
      hName: 'span',
      hProperties,
    },
    children: entry.children.length > 0 ? entry.children : [{ type: 'text', value: '' }],
  };
}

function expandMathInMdast(
  node: MdastGenericNode,
  mathEntries: MathEntry[],
  hiddenEntries: PreparedHiddenNode[],
  hiddenLabel?: string,
  omitHidden = false,
) {
  if (!node.children || !Array.isArray(node.children)) return;

  const nextChildren: MdastGenericNode[] = [];
  for (const child of node.children) {
    if (
      child.type === 'paragraph' &&
      child.children?.length === 1 &&
      child.children[0].type === 'text'
    ) {
      const trimmedVal = (child.children[0].value || '').trim();
      const mMath = trimmedVal.match(MATH_TOKEN_EXACT_RE);
      if (mMath) {
        const entry = mathEntries[Number(mMath[1])];
        if (entry && entry.display) {
          nextChildren.push(makeMathMdastNode(entry, true));
          continue;
        }
      }
      const mHidden = trimmedVal.match(HIDDEN_TOKEN_EXACT_RE);
      if (mHidden) {
        if (!omitHidden) {
          const hiddenEntry = hiddenEntries[Number(mHidden[1])];
          if (hiddenEntry && hiddenEntry.block) {
            nextChildren.push(makeHiddenMdastNode(hiddenEntry, hiddenLabel));
          }
        }
        continue;
      }
    }

    if (child.type === 'text' && typeof child.value === 'string') {
      const str = child.value;
      COMBINED_TOKEN_GLOBAL_RE.lastIndex = 0;
      let lastIdx = 0;
      let match = COMBINED_TOKEN_GLOBAL_RE.exec(str);
      if (!match) {
        nextChildren.push(child);
        continue;
      }
      while (match) {
        if (match.index > lastIdx) {
          nextChildren.push({ type: 'text', value: str.slice(lastIdx, match.index) });
        }
        const kind = match[1];
        const idx = Number(match[2]);
        if (kind === 'MATH') {
          const entry = mathEntries[idx];
          if (entry) {
            nextChildren.push(makeMathMdastNode(entry, false));
          }
        } else if (kind === 'HIDDEN' && !omitHidden) {
          const hiddenEntry = hiddenEntries[idx];
          if (hiddenEntry) {
            nextChildren.push(makeHiddenMdastNode(hiddenEntry, hiddenLabel));
          }
        }
        lastIdx = match.index + match[0].length;
        match = COMBINED_TOKEN_GLOBAL_RE.exec(str);
      }
      if (lastIdx < str.length) {
        nextChildren.push({ type: 'text', value: str.slice(lastIdx) });
      }
      continue;
    }

    expandMathInMdast(child, mathEntries, hiddenEntries, hiddenLabel, omitHidden);
    nextChildren.push(child);
  }
  node.children = nextChildren;
}

const DOMPURIFY_BASE_CONFIG = {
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
};

function sanitizeHiddenEntry(
  rawEntry: HiddenEntry,
  parentMathEntries: MathEntry[],
): PreparedHiddenNode {
  const {
    maskedText,
    mathEntries: innerMath,
    codeEntries: innerCode,
  } = extractMathAndProtectCode(rawEntry.content, { parseHidden: false });

  const purified = DOMPurify.sanitize(maskedText, {
    ...DOMPURIFY_BASE_CONFIG,
    ALLOWED_TAGS: [],
  }).replace(DANGEROUS_MARKDOWN_URI_RE, '](#blocked)');

  const children: MdastGenericNode[] = [];
  COMBINED_TOKEN_GLOBAL_RE.lastIndex = 0;
  let lastIdx = 0;
  let match = COMBINED_TOKEN_GLOBAL_RE.exec(purified);

  while (match) {
    if (match.index > lastIdx) {
      children.push({ type: 'text', value: purified.slice(lastIdx, match.index) });
    }
    const kind = match[1];
    const idx = Number(match[2]);
    if (kind === 'MATH') {
      const mEntry = innerMath[idx];
      if (mEntry) {
        parentMathEntries.push(mEntry);
        children.push(makeMathMdastNode(mEntry, false));
      }
    } else if (kind === 'CODE') {
      const codeRaw = (innerCode[idx] ?? '').replace(FORBIDDEN_RAW_HTML_RE, '');
      const stripped = codeRaw.replace(/^`+/, '').replace(/`+$/, '');
      if (stripped) {
        children.push({ type: 'inlineCode', value: stripped });
      }
    }
    lastIdx = match.index + match[0].length;
    match = COMBINED_TOKEN_GLOBAL_RE.exec(purified);
  }
  if (lastIdx < purified.length) {
    children.push({ type: 'text', value: purified.slice(lastIdx) });
  }

  return { block: rawEntry.block, children };
}

function prepareSanitizedMarkdown(raw: string): {
  sanitized: string;
  mathEntries: MathEntry[];
  preparedHidden: PreparedHiddenNode[];
} {
  const { maskedText, mathEntries, codeEntries, hiddenEntries } = extractMathAndProtectCode(raw);

  const bqTokens: string[] = [];
  const withBqMasked = maskedText.replace(/^([ \t]*>+)/gm, (m) => {
    const idx = bqTokens.push(m) - 1;
    return `TYYOJBQ${idx}TOKEN`;
  });

  const purified = DOMPurify.sanitize(withBqMasked, DOMPURIFY_BASE_CONFIG).replace(
    DANGEROUS_MARKDOWN_URI_RE,
    '](#blocked)',
  );

  const restoredBq = purified.replace(/TYYOJBQ(\d+)TOKEN/g, (_m, idxStr) => bqTokens[Number(idxStr)] ?? '');
  const restored = restoredBq.replace(/TYYOJCODE(\d+)TOKEN/g, (_m, idxStr) => {
    const codeSeg = codeEntries[Number(idxStr)] ?? '';
    return codeSeg
      .replace(FORBIDDEN_RAW_HTML_RE, '')
      .replace(DANGEROUS_MARKDOWN_URI_RE, '](#blocked)');
  });

  const preparedHidden = hiddenEntries.map((entry) => sanitizeHiddenEntry(entry, mathEntries));

  return { sanitized: restored, mathEntries, preparedHidden };
}

export type MathJaxSvgRenderFn = (
  tex: string,
  displayMode?: boolean,
) => { svg: string | null; error: string | null };

/**
 * Shared GFM + math renderer usable both in interactive UI (`ProseSegment`)
 * and clean vector A4 print/PDF pipelines without Router/I18n hooks.
 */
export const PureProseSegment: React.FC<{
  content: string;
  className?: string;
  showHiddenPreview?: boolean;
  hiddenLabel?: string;
  printable?: boolean;
  mathEngineOverride?: ClientMathEngine;
  preloadedMathJaxRender?: MathJaxSvgRenderFn;
}> = ({
  content,
  className = '',
  showHiddenPreview = false,
  hiddenLabel,
  printable = false,
  mathEngineOverride,
  preloadedMathJaxRender,
}) => {
  const effectiveEngine = normalizeMathEngine(mathEngineOverride);
  const [lazyMathJaxRender, setLazyMathJaxRender] = useState<MathJaxSvgRenderFn | null>(null);

  useEffect(() => {
    if (effectiveEngine !== 'mathjax' || preloadedMathJaxRender || lazyMathJaxRender) return;
    let active = true;
    import('../utils/mathjaxRenderer')
      .then((mod) => {
        if (active) {
          setLazyMathJaxRender(() => mod.renderMathJaxToSvgSafe);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [effectiveEngine, preloadedMathJaxRender, lazyMathJaxRender]);

  const { sanitized, mathEntries, preparedHidden } = useMemo(
    () => prepareSanitizedMarkdown(content),
    [content],
  );

  const remarkPlugins = useMemo(
    () => [
      remarkGfm,
      function remarkRestoreMath() {
        return (tree: MdastGenericNode) => {
          if (mathEntries.length > 0 || preparedHidden.length > 0) {
            expandMathInMdast(tree, mathEntries, preparedHidden, hiddenLabel, printable);
          }
        };
      },
    ],
    [mathEntries, preparedHidden, hiddenLabel, printable],
  );

  const rehypePlugins = useMemo(() => {
    if (effectiveEngine === 'katex') {
      return [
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
      ] as NonNullable<React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']>;
    }
    return [[rehypeSanitize, customSanitizeSchema]] as NonNullable<
      React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']
    >;
  }, [effectiveEngine]);

  const activeMathJaxRender = preloadedMathJaxRender ?? lazyMathJaxRender;

  return (
    <div
      className={
        printable
          ? className
          : `tyyoj-markdown max-w-none ${showHiddenPreview ? 'tyyoj-markdown-preview' : ''} ${className}`
      }
    >
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={{
          pre: ({ node, children, ...props }) => {
            const firstChild = (
              node as { children?: Array<{ properties?: { className?: unknown } }> } | undefined
            )?.children?.[0];
            const rawCls = firstChild?.properties?.className;
            const clsList = Array.isArray(rawCls)
              ? rawCls.map(String)
              : typeof rawCls === 'string'
                ? rawCls.split(/\s+/)
                : [];
            if (effectiveEngine !== 'katex' && clsList.includes('language-math')) {
              return <>{children}</>;
            }
            return <pre {...props}>{children}</pre>;
          },
          code: ({ className: codeClassName, children, ...props }) => {
            const isMath =
              typeof codeClassName === 'string' && codeClassName.includes('language-math');
            if (isMath && effectiveEngine !== 'katex') {
              const tex = String(children ?? '').replace(/\n$/, '');
              const isDisplay = codeClassName.includes('math-display');
              if (effectiveEngine === 'mathoid') {
                const src = `/api/media/math/svg?tex=${encodeURIComponent(tex)}&display=${
                  isDisplay ? '1' : '0'
                }`;
                return (
                  <span
                    className={
                      isDisplay
                        ? 'tyyoj-server-math-display block text-center my-2.5 overflow-x-auto'
                        : 'tyyoj-server-math-inline inline-block align-middle mx-0.5'
                    }
                  >
                    <img
                      src={src}
                      alt={tex}
                      loading="lazy"
                      className="tyyoj-server-math-img inline-block align-middle max-w-full dark:invert"
                    />
                  </span>
                );
              }

              if (!activeMathJaxRender) {
                return <span className="font-mono text-xs opacity-75">{tex}</span>;
              }
              const { svg, error } = activeMathJaxRender(tex, isDisplay);
              if (svg && !error) {
                return (
                  <span
                    className={
                      isDisplay
                        ? 'tyyoj-vecmath tyyoj-vecmath-display block overflow-x-auto my-2.5 text-center'
                        : 'tyyoj-vecmath tyyoj-vecmath-inline inline-block align-middle mx-0.5'
                    }
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                );
              }
              return (
                <code className="px-1 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 font-mono text-xs">
                  {tex}
                </code>
              );
            }
            return (
              <code className={codeClassName} {...props}>
                {children}
              </code>
            );
          },
          table: ({ children }) =>
            printable ? (
              <table>{children}</table>
            ) : (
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

const ProseSegment: React.FC<{
  content: string;
  className?: string;
  showHiddenPreview?: boolean;
  mathEngineOverride?: ClientMathEngine;
}> = ({ content, className = '', showHiddenPreview = false, mathEngineOverride }) => {
  const { t } = useI18n();
  const { user } = useAuth();
  const { siteConfig } = useSiteConfig();
  const hiddenLabel = showHiddenPreview ? t('markdown.hidden_preview_badge') : undefined;
  const resolvedEngine = resolveEffectiveMathEngine({
    override: mathEngineOverride,
    userEngine: user?.math_engine,
    defaultEngine: siteConfig.default_math_engine,
  });
  return (
    <PureProseSegment
      content={content}
      className={className}
      showHiddenPreview={showHiddenPreview}
      hiddenLabel={hiddenLabel}
      mathEngineOverride={resolvedEngine}
    />
  );
};

const SpoilerCallout: React.FC<{
  block: Extract<MarkdownAstBlock, { type: 'spoiler' }>;
  depth: number;
  problemCode?: string;
  defaultLanguage?: string;
  onTrySample?: (input: string, output: string) => void;
  showHiddenPreview?: boolean;
  mathEngineOverride?: ClientMathEngine;
}> = ({
  block,
  depth,
  problemCode,
  defaultLanguage,
  onTrySample,
  showHiddenPreview = false,
  mathEngineOverride,
}) => {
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
            showHiddenPreview={showHiddenPreview}
            mathEngineOverride={mathEngineOverride}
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
  showHiddenPreview = false,
  mathEngineOverride,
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
    return (
      <ProseSegment
        content={blocks[0].content}
        className={className}
        showHiddenPreview={showHiddenPreview}
        mathEngineOverride={mathEngineOverride}
      />
    );
  }

  return (
    <div className={`relative space-y-4 ${className}`}>
      {blocks.map((blk, idx) => {
        if (blk.type === 'markdown') {
          const hiddenOnly = !showHiddenPreview && isHiddenOnlyMarkdown(blk.content);
          return (
            <ProseSegment
              key={idx}
              content={blk.content}
              className={hiddenOnly ? '!my-0 h-0' : ''}
              showHiddenPreview={showHiddenPreview}
              mathEngineOverride={mathEngineOverride}
            />
          );
        }

        if (blk.type === 'sample') {
          const ioSides = [
            {
              key: `md-in-${depth}-${idx}`,
              label: t('markdown.input_label'),
              value: blk.input,
            },
            {
              key: `md-out-${depth}-${idx}`,
              label: t('markdown.output_label'),
              value: blk.output,
            },
          ];
          return (
            <div
              key={idx}
              data-sample-io="true"
              className="my-4 rounded-xl bg-white/82 dark:bg-[#0f1420]/80 backdrop-blur-md border border-slate-900/10 dark:border-white/10 shadow-sm overflow-hidden"
            >
              <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-900/[0.025] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10">
                <span className="font-display font-medium text-lg tracking-[-0.015em] leading-[1.15] text-slate-900 dark:text-white">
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
                {ioSides.map((side) => (
                  <div
                    key={side.key}
                    className="p-4 min-w-0 space-y-2 bg-slate-900/[0.02] dark:bg-white/[0.015]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {side.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copy(side.value, side.key)}
                        title={t('ide.copy')}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                      >
                        {copiedKey === side.key ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === side.key ? t('ide.copied') : t('ide.copy')}</span>
                      </button>
                    </div>
                    <pre className="font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 bg-white/80 dark:bg-[#070b14]/85 border border-slate-900/10 dark:border-white/10 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap">
                      {side.value}
                    </pre>
                  </div>
                ))}
              </div>

              {blk.explain && (
                <div className="px-5 py-3.5 border-t border-slate-900/10 dark:border-white/10 bg-white/45 dark:bg-white/[0.02] text-xs sm:text-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-pink-600 dark:text-pink-300 mb-1">
                    {t('markdown.explain_label')}
                  </div>
                  <MathMarkdown
                    content={blk.explain}
                    depth={depth + 1}
                    problemCode={problemCode}
                    defaultLanguage={defaultLanguage}
                    onTrySample={onTrySample}
                    showHiddenPreview={showHiddenPreview}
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
              className="my-3 rounded-xl bg-white/82 dark:bg-[#0f1420]/80 backdrop-blur-md p-4 space-y-2 border border-slate-900/10 dark:border-white/10 shadow-sm"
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
                  showHiddenPreview={showHiddenPreview}
                  mathEngineOverride={mathEngineOverride}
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
            showHiddenPreview={showHiddenPreview}
            mathEngineOverride={mathEngineOverride}
          />
        );
      })}
    </div>
  );
};
