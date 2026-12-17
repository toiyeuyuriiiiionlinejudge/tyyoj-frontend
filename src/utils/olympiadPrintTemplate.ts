import { parseMarkdownBlocks } from './markdownDirectives.ts';

export type ExportLanguage = 'vi' | 'en';

export interface ProblemSampleInput {
  input: string;
  output: string;
}

export interface ExportableProblemInput {
  label?: string;
  order_index?: number;
  code: string;
  name: string;
  points?: number;
  partial_points?: boolean;
  time_limit: number;
  memory_limit: number;
  io_method?: string;
  input_file?: string;
  output_file?: string;
  io_input_file?: string;
  io_output_file?: string;
  statement?: string;
  description?: string;
  input_format?: string;
  output_format?: string;
  constraints?: string;
  notes?: string;
  samples?: ProblemSampleInput[];
  pdf_url?: string;
}

export interface ContestExportPacket {
  contest: {
    key: string;
    name: string;
    description?: string;
    start_time: string;
    end_time: string;
    duration_minutes: number;
    format_name?: string;
    organization_name?: string | null;
    site_name?: string;
    rules_markdown?: string;
    is_rated?: boolean;
    run_pretests_only?: boolean;
  };
  problems: ExportableProblemInput[];
}

export type PrintStatementBlock =
  | { kind: 'markdown'; content: string }
  | { kind: 'sample'; title?: string; input: string; output: string; explain?: string }
  | { kind: 'callout'; calloutKind: 'note' | 'warning' | 'tip'; title?: string; body: string }
  | { kind: 'spoiler'; title?: string; body: string };

export const CMU_SERIF_FONT_STACK =
  '"CMU Serif", "Computer Modern", "Latin Modern Roman", "Times New Roman", serif';
export const CMU_TYPEWRITER_FONT_STACK =
  '"CMU Typewriter Text", "Latin Modern Mono", "Courier New", monospace';

/** 14mm expressed in CSS px (at 96dpi) for heading minimum bottom clearance. */
export const MIN_HEADING_BOTTOM_CLEARANCE_PX = Math.round((14 * 96) / 25.4);

/**
 * Exact A4 vector print CSS enforcing zero external CDNs, self-hosted Computer Modern
 * (`CMU Serif` + `CMU Typewriter Text`) typography, crisp `0.7pt solid #000000` Olympiad
 * tables, borderless vertical `.olymp-meta-table`, transparent inline code, and explicit
 * list bullets isolated from Tailwind preflight.
 */
export const OLYMPIAD_PRINT_CSS = `
@page {
  size: A4 portrait;
  margin: 0;
}
* {
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
  box-sizing: border-box;
}
html, body {
  margin: 0 !important;
  padding: 0 !important;
  background: #ffffff !important;
  color: #000000 !important;
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 11pt !important;
  font-weight: 400 !important;
  line-height: 1.38 !important;
}
.olymp-page,
.olymp-staging-page {
  width: 210mm;
  height: 296.5mm;
  padding: 13mm 18mm;
  display: flex;
  flex-direction: column;
  background: #ffffff !important;
  color: #000000 !important;
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 11pt !important;
  line-height: 1.38 !important;
  page-break-after: always;
  break-after: page;
  overflow: hidden;
  position: relative;
}
.olymp-page:last-child {
  page-break-after: auto;
  break-after: auto;
}
.olymp-mono {
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
}
.olymp-page-header {
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6mm;
  border-bottom: 0.6pt solid #000000 !important;
  padding-bottom: 2mm;
  margin-bottom: 4mm;
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 9.5pt !important;
  font-style: italic;
  color: #000000 !important;
}
.olymp-page-header-title {
  font-weight: 700 !important;
  font-style: normal !important;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.olymp-page-header-date {
  flex-shrink: 0;
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: 9pt !important;
  font-style: normal !important;
}
.olymp-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 11pt !important;
  line-height: 1.38 !important;
  color: #000000 !important;
}
.olymp-page-footer {
  flex: 0 0 auto;
  margin-top: auto;
  border-top: 0.6pt solid #000000 !important;
  padding-top: 1.8mm;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 9.5pt !important;
  color: #000000 !important;
}
.olymp-header {
  margin: 0 0 6pt 0 !important;
  padding: 0 !important;
}
.olymp-header .olymp-problem-title {
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 18.5pt !important;
  font-weight: 700 !important;
  line-height: 1.2 !important;
  color: #000000 !important;
  text-align: left !important;
  margin: 0 0 5pt 0 !important;
  padding: 0 !important;
}
.olymp-meta-table {
  margin: 0 0 0 15pt !important;
  border-collapse: collapse !important;
  border: none !important;
  background: transparent !important;
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 11pt !important;
  line-height: 1.28 !important;
  color: #000000 !important;
  width: auto !important;
}
.olymp-meta-table tr,
.olymp-meta-table th,
.olymp-meta-table td {
  border: none !important;
  padding: 0.5pt 0 !important;
  background: transparent !important;
  color: #000000 !important;
  vertical-align: baseline !important;
  text-align: left !important;
}
.olymp-meta-table .olymp-meta-key {
  width: 120pt !important;
  padding-right: 8pt !important;
  white-space: nowrap !important;
  font-weight: 400 !important;
}
.olymp-meta-table .olymp-meta-val {
  font-weight: 400 !important;
}
.olymp-body .section-title,
.olymp-body h1:not(.olymp-problem-title),
.olymp-body h2,
.olymp-body h3 {
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 14.5pt !important;
  font-weight: 700 !important;
  line-height: 1.25 !important;
  margin: 10pt 0 4pt 0 !important;
  text-align: left !important;
  color: #000000 !important;
}
.olymp-body h4,
.olymp-body .olymp-sample-title {
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-size: 12pt !important;
  font-weight: 700 !important;
  font-style: normal !important;
  line-height: 1.25 !important;
  margin: 7pt 0 3pt 0 !important;
  text-align: left !important;
  color: #000000 !important;
}
.olymp-body p {
  margin: 0 0 4.5pt 0 !important;
  text-align: justify !important;
  text-align-last: left !important;
  color: #000000 !important;
  font-size: 11pt !important;
  line-height: 1.38 !important;
}
.olymp-body ul {
  list-style-type: disc !important;
  list-style-position: outside !important;
  margin: 2pt 0 5pt 0 !important;
  padding-left: 18pt !important;
  color: #000000 !important;
}
.olymp-body ul ul {
  list-style-type: circle !important;
  margin: 1.5pt 0 !important;
}
.olymp-body ol {
  list-style-type: decimal !important;
  list-style-position: outside !important;
  margin: 2pt 0 5pt 0 !important;
  padding-left: 18pt !important;
  color: #000000 !important;
}
.olymp-body li {
  display: list-item !important;
  margin-bottom: 1.5pt !important;
  line-height: 1.36 !important;
  text-align: justify !important;
  text-align-last: left !important;
  color: #000000 !important;
}
.olymp-body li p {
  margin: 0 0 2pt 0 !important;
}
.olymp-body li > p:last-child {
  margin-bottom: 0 !important;
}
.olymp-body blockquote {
  margin: 4pt 0 5pt 0 !important;
  padding: 2pt 0 2pt 8pt !important;
  border-left: 1.5pt solid #000000 !important;
  background: transparent !important;
  font-style: italic !important;
  color: #000000 !important;
}
.olymp-body code,
.olymp-body tt {
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: 10.5pt !important;
  background: transparent !important;
  border: none !important;
  padding: 0 !important;
  border-radius: 0 !important;
  color: #000000 !important;
}
.olymp-body pre {
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: 10pt !important;
  line-height: 1.35 !important;
  background: #ffffff !important;
  color: #000000 !important;
  border: 0.7pt solid #000000 !important;
  border-radius: 0 !important;
  padding: 4pt 6pt !important;
  margin: 4pt 0 5pt 0 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
.olymp-body pre code {
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: inherit !important;
  background: transparent !important;
  border: none !important;
  padding: 0 !important;
}
.olymp-body strong,
.olymp-body b {
  font-weight: 700 !important;
}
.olymp-body em,
.olymp-body i {
  font-style: italic !important;
}
.katex {
  font-size: 1.05em !important;
  color: #000000 !important;
}
.katex-display {
  display: block !important;
  width: 100% !important;
  text-align: center !important;
  margin: 5pt auto !important;
  overflow: visible !important;
}
.olymp-math-center {
  display: block !important;
  width: 100% !important;
  text-align: center !important;
  margin: 5pt auto !important;
}
.olymp-math-center .katex-display {
  margin: 0 auto !important;
}
.tyyoj-vecmath-inline svg {
  vertical-align: middle !important;
  color: #000000 !important;
}
.tyyoj-vecmath-display,
.olymp-math-center .tyyoj-vecmath-display {
  display: block !important;
  width: 100% !important;
  text-align: center !important;
  margin: 5pt auto !important;
  color: #000000 !important;
}
.tyyoj-vecmath-display svg {
  max-width: 100% !important;
  height: auto !important;
  margin: 0 auto !important;
}
.olymp-figure {
  display: flex !important;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 5pt 0 6pt 0 !important;
  text-align: center !important;
}
.olymp-figure img,
.olymp-figure svg,
.olymp-body img {
  max-width: 100% !important;
  max-height: 195mm !important;
  height: auto !important;
  display: block;
  margin: 0 auto;
}
.olymp-sample-table {
  width: 100% !important;
  border-collapse: collapse !important;
  margin: 2pt 0 6pt 0 !important;
  table-layout: fixed !important;
  background: #ffffff !important;
  border: 0.7pt solid #000000 !important;
}
.olymp-sample-table th,
.olymp-sample-table td {
  border: 0.7pt solid #000000 !important;
  background: #ffffff !important;
  color: #000000 !important;
  width: 50% !important;
  text-align: left !important;
  vertical-align: top !important;
}
.olymp-sample-table th {
  padding: 2.5pt 5pt !important;
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: 10.5pt !important;
  font-weight: 700 !important;
}
.olymp-sample-table td {
  padding: 3.5pt 5pt !important;
}
.olymp-sample-table td pre {
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  background: transparent !important;
  color: #000000 !important;
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: 10.5pt !important;
  line-height: 1.32 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) {
  width: 100% !important;
  border-collapse: collapse !important;
  border: 0.7pt solid #000000 !important;
  margin: 4pt 0 6pt 0 !important;
  font-size: 10.5pt !important;
  background: #ffffff !important;
  color: #000000 !important;
}
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) th,
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) td {
  border: 0.7pt solid #000000 !important;
  background: #ffffff !important;
  color: #000000 !important;
  padding: 2.5pt 5pt !important;
  vertical-align: top !important;
}
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) th {
  font-weight: 700 !important;
}
.olymp-callout {
  border-left: 1.8pt solid #000000 !important;
  background: #ffffff !important;
  color: #000000 !important;
  padding: 2.5pt 0 2.5pt 8pt !important;
  margin: 5pt 0 !important;
}
.olymp-callout-title {
  font-family: ${CMU_SERIF_FONT_STACK} !important;
  font-weight: 700 !important;
  font-size: 11pt !important;
  margin-bottom: 2pt !important;
  color: #000000 !important;
}
.exam-cover-block {
  margin-bottom: 6pt !important;
  color: #000000 !important;
}
.exam-banner-table {
  width: 100% !important;
  border-collapse: collapse !important;
  border: none !important;
  margin-bottom: 5pt !important;
}
.exam-banner-table td {
  width: 50%;
  border: none !important;
  background: transparent !important;
  color: #000000 !important;
  vertical-align: top;
  padding: 2pt 6pt;
  text-align: center;
}
.exam-banner-org {
  font-size: 11pt;
  font-weight: 700;
  text-transform: uppercase;
  line-height: 1.3;
}
.exam-banner-rule {
  width: 42%;
  border: none;
  border-top: 0.7pt solid #000000;
  margin: 3pt auto;
}
.exam-banner-official {
  font-size: 10.5pt;
  font-weight: 700;
  letter-spacing: 0.4pt;
}
.exam-banner-title {
  font-size: 12.5pt;
  font-weight: 700;
  text-transform: uppercase;
  margin-bottom: 2.5pt;
}
.exam-banner-meta {
  font-size: 10pt;
  line-height: 1.38;
}
.exam-overview-heading {
  text-align: center;
  font-size: 11.5pt;
  font-weight: 700;
  text-transform: uppercase;
  margin: 5pt 0 3pt;
}
.exam-overview-table {
  width: 100% !important;
  border-collapse: collapse !important;
  border: 0.7pt solid #000000 !important;
  margin: 0 0 6pt !important;
  font-size: 10pt !important;
  background: #ffffff !important;
  color: #000000 !important;
}
.exam-overview-table th,
.exam-overview-table td {
  border: 0.7pt solid #000000 !important;
  background: #ffffff !important;
  color: #000000 !important;
  padding: 2.5pt 4pt !important;
  text-align: left;
  vertical-align: middle;
}
.exam-overview-table th {
  font-weight: 700 !important;
  text-align: center !important;
}
.exam-overview-mono {
  font-family: ${CMU_TYPEWRITER_FONT_STACK} !important;
  font-size: 9.5pt !important;
}
.exam-rules-block {
  border: 0.7pt solid #000000 !important;
  background: #ffffff !important;
  color: #000000 !important;
  padding: 4pt 7pt !important;
  margin: 0 0 5pt !important;
  font-size: 10.5pt !important;
}
.exam-rules-title {
  font-weight: 700 !important;
  margin-bottom: 2pt !important;
}
.exam-leadin {
  font-style: italic;
  font-weight: 700;
  margin: 4pt 0 6pt !important;
  border-bottom: 0.7pt solid #000000 !important;
  padding-bottom: 3pt !important;
}
`;

export interface PaginationFlowItem<T> {
  node: T;
  forcePageBreakBefore?: boolean;
  keepWithNext?: boolean;
}

export interface PaginationAdapter<T, P> {
  createPage(): P;
  appendNode(page: P, node: T): void;
  removeNode(page: P, node: T): void;
  createProbe(node: T): T;
  overflows(page: P): boolean;
  getRemainingAfterLastPx?(page: P): number;
  splitNode?(
    node: T,
    page: P,
  ): { fitted: boolean; fittedNode?: T; remainder: T | null };
}

/**
 * Pure lookahead + trailing-run pagination engine guaranteeing consecutive
 * headings (`H1-H4`, `.section-title`, `.olymp-sample-title`) carry forward
 * onto the next page together with their companion block/table/list whenever
 * the companion probe overflows or insufficient bottom clearance (`minClearancePx`)
 * remains on the current page.
 */
export function paginateMeasuredFlow<T, P>(
  flowItems: PaginationFlowItem<T>[],
  adapter: PaginationAdapter<T, P>,
  minHeadingClearancePx = MIN_HEADING_BOTTOM_CLEARANCE_PX,
): P[] {
  const pages: Array<{ page: P; placed: PaginationFlowItem<T>[] }> = [];
  const createFreshShell = () => {
    const shell = { page: adapter.createPage(), placed: [] as PaginationFlowItem<T>[] };
    pages.push(shell);
    return shell;
  };

  let cur = createFreshShell();
  const queue = [...flowItems];

  const extractTrailingKeepWithRun = (shell: {
    page: P;
    placed: PaginationFlowItem<T>[];
  }): PaginationFlowItem<T>[] => {
    const firstTrailingHeadingIdx = (() => {
      let idx = shell.placed.length;
      while (idx > 0 && shell.placed[idx - 1].keepWithNext) {
        idx -= 1;
      }
      return idx;
    })();
    if (firstTrailingHeadingIdx <= 0 || firstTrailingHeadingIdx >= shell.placed.length) {
      return [];
    }
    const pulled = shell.placed.splice(firstTrailingHeadingIdx);
    for (let i = pulled.length - 1; i >= 0; i -= 1) {
      adapter.removeNode(shell.page, pulled[i].node);
    }
    return pulled;
  };

  const advanceWithTrailingHeadings = () => {
    const pulled = extractTrailingKeepWithRun(cur);
    cur = createFreshShell();
    for (const h of pulled) {
      adapter.appendNode(cur.page, h.node);
      cur.placed.push(h);
    }
  };

  while (queue.length > 0) {
    const item = queue.shift()!;
    if (item.forcePageBreakBefore && cur.placed.length > 0) {
      cur = createFreshShell();
    }

    adapter.appendNode(cur.page, item.node);
    cur.placed.push(item);

    if (!adapter.overflows(cur.page)) {
      const hasAnchorBefore = cur.placed.some((p) => !p.keepWithNext);
      if (item.keepWithNext && hasAnchorBefore) {
        // Gather contiguous subsequent keepWithNext headings + first real companion block
        const tempAdded: Array<{ node: T; isProbe: boolean }> = [];
        let k = 0;
        while (k < queue.length && queue[k].keepWithNext && !queue[k].forcePageBreakBefore) {
          tempAdded.push({ node: queue[k].node, isProbe: false });
          k += 1;
        }
        const companion =
          k < queue.length && !queue[k].forcePageBreakBefore ? queue[k] : null;

        let overflowedDuringLookahead = false;
        const attachedLookahead: T[] = [];
        for (const extra of tempAdded) {
          adapter.appendNode(cur.page, extra.node);
          attachedLookahead.push(extra.node);
          if (adapter.overflows(cur.page)) {
            overflowedDuringLookahead = true;
            break;
          }
        }

        const remainingBelowHeads =
          !overflowedDuringLookahead && adapter.getRemainingAfterLastPx
            ? adapter.getRemainingAfterLastPx(cur.page)
            : Number.POSITIVE_INFINITY;

        if (!overflowedDuringLookahead && companion) {
          const probeNode = adapter.createProbe(companion.node);
          attachedLookahead.push(probeNode);
          adapter.appendNode(cur.page, probeNode);
          if (adapter.overflows(cur.page)) {
            overflowedDuringLookahead = true;
          }
        }

        for (let i = attachedLookahead.length - 1; i >= 0; i -= 1) {
          adapter.removeNode(cur.page, attachedLookahead[i]);
        }

        const insufficientClearance = remainingBelowHeads < minHeadingClearancePx;
        if (overflowedDuringLookahead || insufficientClearance) {
          advanceWithTrailingHeadings();
        }
      }
      continue;
    }

    // Current candidate overflowed `cur.page` -> pop candidate and attempt split or advance
    cur.placed.pop();
    adapter.removeNode(cur.page, item.node);

    if (adapter.splitNode) {
      const res = adapter.splitNode(item.node, cur.page);
      if (res.fitted) {
        cur.placed.push({ node: res.fittedNode ?? item.node, keepWithNext: false });
        if (res.remainder) {
          cur = createFreshShell();
          queue.unshift({ node: res.remainder });
        }
        continue;
      }
    }

    if (cur.placed.length > 0 && !cur.placed.every((p) => p.keepWithNext)) {
      advanceWithTrailingHeadings();
      adapter.appendNode(cur.page, item.node);
      if (!adapter.overflows(cur.page)) {
        cur.placed.push(item);
      } else {
        adapter.removeNode(cur.page, item.node);
        if (adapter.splitNode) {
          const res = adapter.splitNode(item.node, cur.page);
          if (res.fitted) {
            cur.placed.push({ node: res.fittedNode ?? item.node, keepWithNext: false });
            if (res.remainder) {
              cur = createFreshShell();
              queue.unshift({ node: res.remainder });
            }
            continue;
          }
        }
        adapter.appendNode(cur.page, item.node);
        cur.placed.push(item);
      }
    } else {
      // Fresh page or only headings exist on this page so far -> try split, else keep together
      if (adapter.splitNode) {
        const res = adapter.splitNode(item.node, cur.page);
        if (res.fitted) {
          cur.placed.push({ node: res.fittedNode ?? item.node, keepWithNext: false });
          if (res.remainder) {
            cur = createFreshShell();
            queue.unshift({ node: res.remainder });
          }
          continue;
        }
      }
      adapter.appendNode(cur.page, item.node);
      cur.placed.push(item);
    }
  }

  return pages.map((p) => p.page);
}

/**
 * Escapes HTML special characters for safe interpolated print markup.
 */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Converts code + Unicode title (including Vietnamese diacritics) into a clean
 * filesystem-safe filename stem for the browser's Print-to-PDF default filename.
 */
export function sanitizePdfFilename(code: string, title?: string): string {
  const cleanSegment = (val: string) =>
    val
      .replace(/Đ/g, 'D')
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/_+/g, '_');

  const safeCode = cleanSegment(code) || 'document';
  const safeTitle = title ? cleanSegment(title) : '';
  return safeTitle ? `${safeCode}_${safeTitle}` : safeCode;
}

/**
 * Formats integer KB memory limit cleanly as MB.
 */
export function formatMemoryMb(memoryKb: number): number {
  return Math.max(1, Math.round((memoryKb || 65536) / 1024));
}

/**
 * Formats time limit in localized natural units (`2 giây` / `2 seconds`).
 */
export function formatTimeLimitLabel(seconds: number, lang: ExportLanguage): string {
  const val = Number.isFinite(seconds) && seconds > 0 ? seconds : 1;
  const cleanNum = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
  if (lang === 'vi') {
    return `${cleanNum} giây`;
  }
  return val === 1 ? '1 second' : `${cleanNum} seconds`;
}

/**
 * Formats inline problem points label (e.g. `6 điểm` or `4,5 điểm` / `6 points`).
 */
export function formatPointsLabel(points: number, lang: ExportLanguage): string {
  const cleanNum = Number.isInteger(points)
    ? String(points)
    : lang === 'vi'
      ? Number(points.toFixed(2)).toString().replace('.', ',')
      : Number(points.toFixed(2)).toString();
  if (lang === 'vi') {
    return `${cleanNum} điểm`;
  }
  return points === 1 ? '1 point' : `${cleanNum} points`;
}

/**
 * Resolves exact display string for input/output specification (`OVUONG.INP` or `stdin`).
 */
export function formatIoLabel(
  ioMethod: string | undefined,
  fileName: string | undefined,
  direction: 'input' | 'output',
  _lang: ExportLanguage,
): string {
  const trimmed = (fileName || '').trim();
  if ((ioMethod === 'file' || (trimmed && trimmed !== 'stdin' && trimmed !== 'stdout')) && trimmed) {
    return trimmed;
  }
  return direction === 'input' ? 'stdin' : 'stdout';
}

/**
 * Resolves `(inputLabel, outputLabel)` consistently for both `ProblemDetail` (`io_input_file`)
 * and `ContestExportPacket` (`input_file`).
 */
export function resolveProblemIoPair(
  prob: ExportableProblemInput,
  lang: ExportLanguage,
): { input: string; output: string } {
  const inRaw = prob.input_file ?? prob.io_input_file ?? '';
  const outRaw = prob.output_file ?? prob.io_output_file ?? '';
  return {
    input: formatIoLabel(prob.io_method, inRaw, 'input', lang),
    output: formatIoLabel(prob.io_method, outRaw, 'output', lang),
  };
}

/**
 * Formats ISO timestamp as localized `DD/MM/YYYY` calendar date.
 */
export function formatExamDate(isoTime: string, lang: ExportLanguage): string {
  const dt = new Date(isoTime);
  if (Number.isNaN(dt.getTime())) return isoTime;
  return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt);
}

/**
 * Formats localized page footer (`Trang X / Y` vs `Page X of Y`).
 */
export function formatPageFooter(pageNum: number, totalPages: number, lang: ExportLanguage): string {
  return lang === 'vi'
    ? `Trang ${pageNum} / ${totalPages}`
    : `Page ${pageNum} of ${totalPages}`;
}

/**
 * Splits a problem's Markdown + optional extra metadata sections into ordered
 * print blocks while dynamically preserving all statement headings, filtering out
 * contest spoilers, and falling back to structured DB samples only if none appeared in Markdown.
 */
export function resolveStatementPrintBlocks(opts: {
  statement?: string;
  input_format?: string;
  output_format?: string;
  constraints?: string;
  notes?: string;
  samples?: ProblemSampleInput[];
  lang?: ExportLanguage;
  stripSpoilers: boolean;
}): PrintStatementBlock[] {
  const lang: ExportLanguage = opts.lang || 'vi';
  const rawMain = (opts.statement || '').trim();
  const ast = parseMarkdownBlocks(rawMain);
  const blocks: PrintStatementBlock[] = [];
  let hasMarkdownSample = false;

  for (const node of ast) {
    if (node.type === 'spoiler') {
      if (!opts.stripSpoilers) {
        blocks.push({ kind: 'spoiler', title: node.title, body: node.body });
      }
      continue;
    }
    if (node.type === 'sample') {
      hasMarkdownSample = true;
      blocks.push({
        kind: 'sample',
        title: node.title,
        input: node.input,
        output: node.output,
        explain: node.explain,
      });
      continue;
    }
    if (node.type === 'io_single') {
      hasMarkdownSample = true;
      blocks.push({
        kind: 'sample',
        input: node.kind === 'input' ? node.content : '',
        output: node.kind === 'output' ? node.content : '',
      });
      continue;
    }
    if (node.type === 'callout') {
      blocks.push({
        kind: 'callout',
        calloutKind: node.kind,
        title: node.title,
        body: node.body,
      });
      continue;
    }
    blocks.push({ kind: 'markdown', content: node.content });
  }

  const extraSections: Array<{ heading: string; body?: string }> = [
    { heading: lang === 'vi' ? 'Dữ liệu vào' : 'Input', body: opts.input_format },
    { heading: lang === 'vi' ? 'Kết quả' : 'Output', body: opts.output_format },
    { heading: lang === 'vi' ? 'Ràng buộc' : 'Constraints', body: opts.constraints },
    { heading: lang === 'vi' ? 'Ghi chú' : 'Notes', body: opts.notes },
  ];
  for (const sec of extraSections) {
    const trimmed = (sec.body || '').trim();
    if (trimmed) {
      blocks.push({
        kind: 'markdown',
        content: `## ${sec.heading}\n\n${trimmed}`,
      });
    }
  }

  if (!hasMarkdownSample && opts.samples && opts.samples.length > 0) {
    const multi = opts.samples.length > 1;
    opts.samples.forEach((s, idx) => {
      blocks.push({
        kind: 'sample',
        title: multi
          ? `${lang === 'vi' ? 'Ví dụ' : 'Sample'} ${idx + 1}`
          : lang === 'vi'
            ? 'Ví dụ'
            : 'Sample',
        input: s.input,
        output: s.output,
      });
    });
  }

  return blocks;
}

/**
 * Renders an Olympiad black-bordered 2-column sample table using real I/O column headers.
 * When `sample.title` is a standalone section title (`Ví dụ` / `Sample`), promotes it
 * to `.section-title` (`14.5pt`) unless numbered as a subsection (`Ví dụ 1`).
 */
export function buildSampleTableHtml(
  sample: { input: string; output: string; title?: string },
  inputHeader: string,
  outputHeader: string,
): string {
  let titleHtml = '';
  if (sample.title) {
    const isTopLevelSampleHeading = /^(?:ví dụ|example|samples?)$/i.test(sample.title.trim());
    const cls = isTopLevelSampleHeading ? 'section-title' : 'olymp-sample-title';
    titleHtml = `<div class="${cls}">${escapeHtml(sample.title)}</div>`;
  }
  return `${titleHtml}<table class="olymp-sample-table">
  <thead>
    <tr>
      <th>${escapeHtml(inputHeader)}</th>
      <th>${escapeHtml(outputHeader)}</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><pre>${escapeHtml(sample.input || '')}</pre></td>
      <td><pre>${escapeHtml(sample.output || '')}</pre></td>
    </tr>
  </tbody>
</table>`;
}

/**
 * Builds the `.olymp-header` HTML block with a single bold left-aligned `.olymp-problem-title`
 * (including inline points when present) and borderless 2-column vertical `.olymp-meta-table`.
 */
export function buildSingleProblemHeaderHtml(
  prob: ExportableProblemInput,
  lang: ExportLanguage,
  contestLabel?: string,
): string {
  const io = resolveProblemIoPair(prob, lang);
  const memMb = formatMemoryMb(prob.memory_limit);
  const pointsVal = typeof prob.points === 'number' && prob.points > 0 ? prob.points : null;

  const headingPrefix = contestLabel
    ? `${lang === 'vi' ? 'Câu' : 'Problem'} ${contestLabel}. `
    : '';
  const pointsSuffix =
    pointsVal !== null ? ` (${formatPointsLabel(pointsVal, lang)})` : '';

  const lblIn = lang === 'vi' ? 'Tệp dữ liệu vào:' : 'Input file:';
  const lblOut = lang === 'vi' ? 'Tệp kết quả:' : 'Output file:';
  const lblTime = lang === 'vi' ? 'Giới hạn thời gian:' : 'Time limit:';
  const lblMem = lang === 'vi' ? 'Giới hạn bộ nhớ:' : 'Memory limit:';

  return `<div class="olymp-header">
  <h1 class="olymp-problem-title">${escapeHtml(headingPrefix)}${escapeHtml(prob.name)}${escapeHtml(pointsSuffix)}</h1>
  <table class="olymp-meta-table">
    <tbody>
      <tr>
        <td class="olymp-meta-key">${escapeHtml(lblIn)}</td>
        <td class="olymp-meta-val"><span class="olymp-mono">${escapeHtml(io.input)}</span></td>
      </tr>
      <tr>
        <td class="olymp-meta-key">${escapeHtml(lblOut)}</td>
        <td class="olymp-meta-val"><span class="olymp-mono">${escapeHtml(io.output)}</span></td>
      </tr>
      <tr>
        <td class="olymp-meta-key">${escapeHtml(lblTime)}</td>
        <td class="olymp-meta-val">${escapeHtml(formatTimeLimitLabel(prob.time_limit, lang))}</td>
      </tr>
      <tr>
        <td class="olymp-meta-key">${escapeHtml(lblMem)}</td>
        <td class="olymp-meta-val">${escapeHtml(String(memMb))} MB</td>
      </tr>
    </tbody>
  </table>
</div>`;
}

/**
 * Builds `.exam-cover-block` HTML including org/site banner, dynamic `#total-pages-slot`,
 * `.exam-overview-table`, and localized contest instructions matching the contest's real I/O mode.
 */
export function buildContestCoverHtml(
  packet: ContestExportPacket,
  lang: ExportLanguage,
  localizedDate: string,
  extraRulesHtml = '',
): string {
  const c = packet.contest;
  const orgOrSite =
    (c.organization_name && c.organization_name.trim()) ||
    (c.site_name && c.site_name.trim()) ||
    'Toi Yêu Yuri Online Judge';
  const officialLabel = lang === 'vi' ? 'ĐỀ THI CHÍNH THỨC' : 'OFFICIAL CONTEST';
  const durationLine =
    lang === 'vi'
      ? `Thời gian làm bài: ${c.duration_minutes} phút`
      : `Duration: ${c.duration_minutes} minutes`;
  const dateLine =
    lang === 'vi' ? `Ngày thi: ${localizedDate}` : `Contest date: ${localizedDate}`;
  const pagesCountPhrase =
    lang === 'vi'
      ? `Đề thi gồm <span id="total-pages-slot">__</span> trang, ${packet.problems.length} câu`
      : `Packet consists of <span id="total-pages-slot">__</span> pages, ${packet.problems.length} problems`;

  const hasPoints = packet.problems.some((p) => typeof p.points === 'number' && p.points > 0);
  const ioSet = new Set(packet.problems.map((p) => (p.io_method === 'file' ? 'file' : 'standard')));
  const defaultIoNote = (() => {
    if (ioSet.size === 1 && ioSet.has('file')) {
      return lang === 'vi'
        ? 'Các bài toán sử dụng tệp văn bản đầu vào/đầu ra theo đúng tên tệp quy định ở từng bài.'
        : 'Read input from and write output to the exact files specified in each problem header.';
    }
    if (ioSet.size === 1 && ioSet.has('standard')) {
      return lang === 'vi'
        ? 'Các bài toán sử dụng luồng vào chuẩn (stdin) và luồng ra chuẩn (stdout).'
        : 'All problems read from standard input (stdin) and write to standard output (stdout).';
    }
    return lang === 'vi'
      ? 'Tuân thủ đúng phương thức vào/ra (tệp hoặc stdin/stdout) và giới hạn tài nguyên của từng bài.'
      : 'Follow each problem’s specified I/O format (file or stdin/stdout) and resource limits.';
  })();

  const overviewRows = packet.problems
    .map((p, idx) => {
      const lbl = p.label || String(idx + 1);
      const io = resolveProblemIoPair(p, lang);
      const memMb = formatMemoryMb(p.memory_limit);
      return `<tr>
        <td style="text-align:center;font-weight:700">${escapeHtml(lbl)}</td>
        <td style="font-weight:700">${escapeHtml(p.name)}</td>
        <td class="exam-overview-mono" style="text-align:center">${escapeHtml(p.code)}</td>
        <td class="exam-overview-mono">${escapeHtml(io.input)}</td>
        <td class="exam-overview-mono">${escapeHtml(io.output)}</td>
        <td class="exam-overview-mono" style="text-align:center">${escapeHtml(formatTimeLimitLabel(p.time_limit, lang))}</td>
        <td class="exam-overview-mono" style="text-align:center">${escapeHtml(String(memMb))} MB</td>
        ${hasPoints ? `<td class="exam-overview-mono" style="text-align:right">${escapeHtml(String(p.points ?? 0))}</td>` : ''}
      </tr>`;
    })
    .join('');

  return `<div class="exam-cover-block">
  <table class="exam-banner-table">
    <tbody>
      <tr>
        <td>
          <div class="exam-banner-org">${escapeHtml(orgOrSite)}</div>
          <hr class="exam-banner-rule" />
          <div class="exam-banner-official">${escapeHtml(officialLabel)}</div>
        </td>
        <td>
          <div class="exam-banner-title">${escapeHtml(c.name)}</div>
          <div class="exam-banner-meta">
            <div>${escapeHtml(durationLine)}</div>
            <div>${escapeHtml(dateLine)}</div>
            <div>${pagesCountPhrase}</div>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
  <div class="exam-overview-heading">${lang === 'vi' ? 'TỔNG QUAN ĐỀ THI' : 'CONTEST OVERVIEW'}</div>
  <table class="exam-overview-table">
    <thead>
      <tr>
        <th>${lang === 'vi' ? 'Câu' : '#'}</th>
        <th>${lang === 'vi' ? 'Tiêu đề' : 'Problem'}</th>
        <th>${lang === 'vi' ? 'Mã bài / File nộp' : 'Code / File'}</th>
        <th>${lang === 'vi' ? 'Đầu vào' : 'Input'}</th>
        <th>${lang === 'vi' ? 'Đầu ra' : 'Output'}</th>
        <th>${lang === 'vi' ? 'Thời gian' : 'Time'}</th>
        <th>${lang === 'vi' ? 'Bộ nhớ' : 'Memory'}</th>
        ${hasPoints ? `<th>${lang === 'vi' ? 'Điểm' : 'Points'}</th>` : ''}
      </tr>
    </thead>
    <tbody>${overviewRows}</tbody>
  </table>
  <div class="exam-rules-block">
    <div class="exam-rules-title">${lang === 'vi' ? 'Quy định & Ghi chú' : 'Rules & Notes'}</div>
    ${extraRulesHtml ? `<div>${extraRulesHtml}</div>` : ''}
    <div>${escapeHtml(defaultIoNote)}</div>
  </div>
  <div class="exam-leadin">${lang === 'vi' ? 'Hãy lập trình giải các bài toán sau:' : 'Solve the following problems:'}</div>
</div>`;
}

/**
 * Returns true if a tag represents a heading/header block that should stay with its following block.
 */
export function isKeepWithNextTag(tagName: string): boolean {
  const upper = tagName.trim().toUpperCase();
  return upper === 'H1' || upper === 'H2' || upper === 'H3' || upper === 'H4';
}

/**
 * Builds the complete static HTML document written into the hidden print `<iframe>`.
 * Strictly free of external CDN URLs and free of `<script>` tags (`script-src 'self'`).
 */
export function buildPrintIframeHtml(opts: {
  mode: 'single' | 'contest';
  title: string;
  lang: ExportLanguage;
  stylesheetLinks: string[];
  fontFaceCss?: string;
  pagesHtml: string[];
}): string {
  const safeTitle = escapeHtml(opts.title);
  const headStyles = [
    ...opts.stylesheetLinks,
    opts.fontFaceCss ? `<style>${opts.fontFaceCss}</style>` : '',
    `<style>${OLYMPIAD_PRINT_CSS}</style>`,
  ]
    .filter(Boolean)
    .join('\n');

  const bodyContent = opts.pagesHtml.join('\n');
  // In single mode, verify caller never passed a contest running header
  const cleanedBody =
    opts.mode === 'single'
      ? bodyContent.replace(/<div class="olymp-page-header"[\s\S]*?<\/div>\s*/g, '')
      : bodyContent;

  return `<!DOCTYPE html>
<html lang="${opts.lang}">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  ${headStyles}
</head>
<body>
${cleanedBody}
</body>
</html>`;
}
