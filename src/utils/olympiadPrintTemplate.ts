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

/**
 * Exact A4 vector print CSS enforcing zero external CDNs, self-hosted Noto Serif +
 * JetBrains Mono fonts, black-bordered Olympiad sample tables, and running headers/footers.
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
  margin: 0;
  padding: 0;
  background: #ffffff !important;
  color: #000000 !important;
  font-family: "Noto Serif", "Times New Roman", Georgia, serif;
  font-size: 11pt;
  line-height: 1.48;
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
  page-break-after: always;
  break-after: page;
  overflow: hidden;
  position: relative;
}
.olymp-page:last-child {
  page-break-after: auto;
  break-after: auto;
}
.olymp-page-header {
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6mm;
  border-bottom: 0.75pt solid #334155;
  padding-bottom: 2mm;
  margin-bottom: 4mm;
  font-size: 9pt;
  font-style: italic;
  color: #1e293b;
}
.olymp-page-header-title {
  font-weight: 700;
  font-style: normal;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.olymp-page-header-date {
  flex-shrink: 0;
  font-family: "JetBrains Mono", monospace;
  font-size: 8.5pt;
  font-style: normal;
}
.olymp-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.olymp-page-footer {
  flex: 0 0 auto;
  margin-top: auto;
  border-top: 0.65pt solid #94a3b8;
  padding-top: 1.8mm;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  font-size: 9pt;
  color: #334155;
}
.olymp-header {
  margin: 0 0 3.5mm;
  padding-bottom: 1.5mm;
}
.olymp-problem-title-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 4mm;
  margin-bottom: 2mm;
}
.olymp-problem-title {
  margin: 0;
  font-size: 14pt;
  font-weight: 700;
  line-height: 1.25;
  color: #000000;
}
.olymp-problem-points {
  flex-shrink: 0;
  font-size: 10pt;
  font-weight: 700;
  font-style: italic;
  color: #1e293b;
}
.olymp-meta-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 9.5pt;
  margin-bottom: 1.5mm;
}
.olymp-meta-table td {
  border: 0.75pt solid #334155;
  padding: 1.3mm 2.4mm;
  vertical-align: middle;
}
.olymp-meta-label {
  font-weight: 700;
  background: #f8fafc;
  width: 24%;
}
.olymp-meta-val {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 9pt;
  width: 26%;
}
.olymp-body h1,
.olymp-body h2,
.olymp-body h3,
.olymp-body h4 {
  font-family: "Noto Serif", "Times New Roman", Georgia, serif;
  font-weight: 700;
  color: #000000;
  line-height: 1.28;
  margin: 3.8mm 0 1.6mm;
}
.olymp-body h1 { font-size: 12.5pt; }
.olymp-body h2 { font-size: 11.5pt; }
.olymp-body h3 { font-size: 11pt; }
.olymp-body h4 { font-size: 10.5pt; font-style: italic; }
.olymp-body p {
  margin: 0 0 2.4mm;
  text-align: justify;
  color: #000000;
}
.olymp-body ul,
.olymp-body ol {
  margin: 0 0 2.6mm;
  padding-left: 6.5mm;
  color: #000000;
}
.olymp-body li {
  margin-bottom: 1mm;
}
.olymp-body blockquote {
  margin: 2.5mm 0;
  padding: 1.5mm 3.5mm;
  border-left: 2pt solid #334155;
  background: #f8fafc;
  font-style: italic;
}
.olymp-body code {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 9.5pt;
  background: #f1f5f9;
  padding: 0.2mm 1mm;
  border-radius: 1.5pt;
}
.olymp-body pre {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 9.2pt;
  line-height: 1.38;
  background: #f8fafc;
  border: 0.75pt solid #cbd5e1;
  padding: 2mm 2.8mm;
  margin: 2.5mm 0;
  white-space: pre-wrap;
  word-break: break-word;
}
.olymp-body pre code {
  background: transparent;
  padding: 0;
}
.olymp-math-center {
  display: flex;
  justify-content: center;
  margin: 2.5mm 0 3mm;
  width: 100%;
}
.olymp-math-center .katex-display {
  margin: 0;
}
.olymp-figure {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 3mm 0 3.5mm;
  text-align: center;
}
.olymp-figure img,
.olymp-figure svg,
.olymp-body img {
  max-width: 100%;
  max-height: 195mm;
  height: auto;
  display: block;
  margin: 0 auto;
}
.olymp-sample-title {
  font-weight: 700;
  font-size: 10.5pt;
  margin: 3mm 0 1mm;
}
.olymp-sample-table {
  width: 100%;
  border-collapse: collapse;
  margin: 1.2mm 0 3.5mm;
  table-layout: fixed;
}
.olymp-sample-table th {
  border: 1pt solid #000000;
  background: #f8fafc;
  padding: 1.5mm 2.5mm;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 9.5pt;
  font-weight: 700;
  text-align: left;
  width: 50%;
}
.olymp-sample-table td {
  border: 1pt solid #000000;
  padding: 2mm 2.5mm;
  vertical-align: top;
  width: 50%;
}
.olymp-sample-table td pre {
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 9.2pt;
  line-height: 1.36;
  white-space: pre-wrap;
  word-break: break-word;
}
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) {
  width: 100%;
  border-collapse: collapse;
  margin: 2.5mm 0 3.5mm;
  font-size: 10pt;
}
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) th,
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) td {
  border: 0.75pt solid #334155;
  padding: 1.5mm 2.4mm;
  vertical-align: top;
}
.olymp-body table:not(.olymp-meta-table):not(.olymp-sample-table):not(.exam-banner-table):not(.exam-overview-table) th {
  background: #f8fafc;
  font-weight: 700;
}
.olymp-callout {
  border-left: 2.5pt solid #334155;
  background: #f8fafc;
  padding: 2mm 3.2mm;
  margin: 2.8mm 0;
}
.olymp-callout-title {
  font-weight: 700;
  font-size: 10.5pt;
  margin-bottom: 1mm;
}
.exam-cover-block {
  margin-bottom: 5mm;
}
.exam-banner-table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 4mm;
}
.exam-banner-table td {
  width: 50%;
  vertical-align: top;
  padding: 1.5mm 3mm;
  text-align: center;
}
.exam-banner-org {
  font-size: 10.5pt;
  font-weight: 700;
  text-transform: uppercase;
  line-height: 1.3;
}
.exam-banner-rule {
  width: 42%;
  border: none;
  border-top: 0.75pt solid #000000;
  margin: 1.8mm auto;
}
.exam-banner-official {
  font-size: 10.5pt;
  font-weight: 700;
  letter-spacing: 0.4pt;
}
.exam-banner-title {
  font-size: 12pt;
  font-weight: 700;
  text-transform: uppercase;
  margin-bottom: 1.5mm;
}
.exam-banner-meta {
  font-size: 9.5pt;
  line-height: 1.4;
}
.exam-overview-heading {
  text-align: center;
  font-size: 11.5pt;
  font-weight: 700;
  text-transform: uppercase;
  margin: 3mm 0 2mm;
}
.exam-overview-table {
  width: 100%;
  border-collapse: collapse;
  margin: 0 0 3.5mm;
  font-size: 9.2pt;
}
.exam-overview-table th,
.exam-overview-table td {
  border: 0.75pt solid #000000;
  padding: 1.4mm 2mm;
  text-align: left;
  vertical-align: middle;
}
.exam-overview-table th {
  background: #f1f5f9;
  font-weight: 700;
  text-align: center;
}
.exam-overview-mono {
  font-family: "JetBrains Mono", ui-monospace, monospace;
  font-size: 8.8pt;
}
.exam-rules-block {
  border: 0.75pt solid #334155;
  padding: 2.2mm 3.2mm;
  margin: 0 0 3mm;
  font-size: 9.8pt;
}
.exam-rules-title {
  font-weight: 700;
  margin-bottom: 1mm;
}
.exam-leadin {
  font-style: italic;
  font-weight: 700;
  margin: 2mm 0 3mm;
  border-bottom: 1pt solid #000000;
  padding-bottom: 1.8mm;
}
`;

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
 */
export function buildSampleTableHtml(
  sample: { input: string; output: string; title?: string },
  inputHeader: string,
  outputHeader: string,
): string {
  const titleHtml = sample.title
    ? `<div class="olymp-sample-title">${escapeHtml(sample.title)}</div>`
    : '';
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
 * Builds the `.olymp-header` HTML block for an individual problem or contest problem.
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
  const pointsText =
    pointsVal !== null
      ? `(${pointsVal} ${lang === 'vi' ? 'điểm' : pointsVal === 1 ? 'point' : 'points'})`
      : '';

  const lblIn = lang === 'vi' ? 'Tệp dữ liệu vào' : 'Input file';
  const lblOut = lang === 'vi' ? 'Tệp kết quả' : 'Output file';
  const lblTime = lang === 'vi' ? 'Giới hạn thời gian' : 'Time limit';
  const lblMem = lang === 'vi' ? 'Giới hạn bộ nhớ' : 'Memory limit';

  return `<div class="olymp-header">
  <div class="olymp-problem-title-row">
    <h1 class="olymp-problem-title">${escapeHtml(headingPrefix)}${escapeHtml(prob.name)}</h1>
    ${pointsText ? `<span class="olymp-problem-points">${escapeHtml(pointsText)}</span>` : ''}
  </div>
  <table class="olymp-meta-table">
    <tbody>
      <tr>
        <td class="olymp-meta-label">${escapeHtml(lblIn)}</td>
        <td class="olymp-meta-val">${escapeHtml(io.input)}</td>
        <td class="olymp-meta-label">${escapeHtml(lblTime)}</td>
        <td class="olymp-meta-val">${escapeHtml(String(prob.time_limit))}s</td>
      </tr>
      <tr>
        <td class="olymp-meta-label">${escapeHtml(lblOut)}</td>
        <td class="olymp-meta-val">${escapeHtml(io.output)}</td>
        <td class="olymp-meta-label">${escapeHtml(lblMem)}</td>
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
        <td class="exam-overview-mono" style="text-align:center">${escapeHtml(String(p.time_limit))}s</td>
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
