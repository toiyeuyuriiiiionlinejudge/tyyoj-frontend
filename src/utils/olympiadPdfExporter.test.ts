import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OLYMPIAD_PRINT_CSS,
  CMU_SERIF_FONT_STACK,
  CMU_TYPEWRITER_FONT_STACK,
  sanitizePdfFilename,
  formatIoLabel,
  formatTimeLimitLabel,
  resolveStatementPrintBlocks,
  buildSingleProblemHeaderHtml,
  buildSampleTableHtml,
  buildContestCoverHtml,
  buildPrintIframeHtml,
  isKeepWithNextTag,
  paginateMeasuredFlow,
  type PaginationFlowItem,
  type ExportableProblemInput,
  type ContestExportPacket,
} from './olympiadPrintTemplate.ts';

test('sanitizePdfFilename produces clean filename-safe slugs preserving problem or contest identity', () => {
  assert.equal(sanitizePdfFilename('bonus', 'Vé thưởng đặc biệt'), 'bonus_Ve_thuong_dac_biet');
  assert.equal(sanitizePdfFilename('round-1', 'Kỳ thi thử 2026 / Đề #1'), 'round-1_Ky_thi_thu_2026_De_1');
});

test('single problem export uses CMU Serif title with inline points, borderless vertical meta table, and zero contest banner', () => {
  const prob: ExportableProblemInput = {
    code: 'phanmem',
    name: 'Phần mềm',
    points: 6,
    time_limit: 2,
    memory_limit: 262144,
    io_method: 'file',
    input_file: 'PHANMEM.INP',
    output_file: 'PHANMEM.OUT',
    statement: 'Cho số nguyên dương $n$.\n\n## Ràng buộc đặc biệt\n\n$1 \\le n \\le 10^9$.',
  };

  const headerHtml = buildSingleProblemHeaderHtml(prob, 'vi');
  assert.ok(headerHtml.includes('Phần mềm (6 điểm)'));
  assert.ok(!headerHtml.includes('olymp-problem-points'));
  assert.ok(!headerHtml.includes('olymp-meta-label'));
  assert.ok(headerHtml.includes('olymp-meta-key'));
  assert.ok(headerHtml.includes('Tệp dữ liệu vào:'));
  assert.ok(headerHtml.includes('PHANMEM.INP'));
  assert.ok(headerHtml.includes('Tệp kết quả:'));
  assert.ok(headerHtml.includes('PHANMEM.OUT'));
  assert.ok(headerHtml.includes('2 giây'));
  assert.ok(headerHtml.includes('256 MB'));
  assert.equal(formatTimeLimitLabel(1, 'en'), '1 second');
  assert.equal(formatTimeLimitLabel(2, 'en'), '2 seconds');

  const iframeDoc = buildPrintIframeHtml({
    mode: 'single',
    title: 'phanmem',
    lang: 'vi',
    stylesheetLinks: ['<link rel="stylesheet" href="/assets/katex-vendor.css">'],
    pagesHtml: ['<div class="olymp-page"><div class="olymp-body">Body</div><div class="olymp-page-footer">Trang 1 / 1</div></div>'],
  });

  // Single-problem PDF must NEVER render contest running header
  assert.ok(!iframeDoc.includes('<div class="olymp-page-header"'));
  // Zero external CDNs & zero inline <script> inside iframe (strict script-src 'self')
  assert.ok(!/<script\b/i.test(iframeDoc));
  assert.ok(!/jsdelivr|mathjax|googleapis|cdnjs|unpkg/i.test(iframeDoc));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('CMU Serif'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('CMU Typewriter Text'));
  assert.ok(!OLYMPIAD_PRINT_CSS.includes('Noto Serif'));
  assert.ok(CMU_SERIF_FONT_STACK.includes('"CMU Serif"'));
  assert.ok(CMU_TYPEWRITER_FONT_STACK.includes('"CMU Typewriter Text"'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('font-size: 18.5pt !important'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('font-size: 14.5pt !important'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('font-size: 11pt !important'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('list-style-type: disc !important'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('background: transparent !important'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('border: 0.7pt solid #000000 !important'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('size: A4 portrait'));
});

test('contest export builds cover block, overview table, inline problem points, and page count slot', () => {
  const packet: ContestExportPacket = {
    contest: {
      key: 'hsgtinh-2026',
      name: 'Kỳ thi Học sinh giỏi Tin học',
      description: 'Đề thi thử vòng tỉnh.',
      start_time: '2026-12-08T01:00:00Z',
      end_time: '2026-12-08T04:00:00Z',
      duration_minutes: 180,
      format_name: 'OI',
      organization_name: 'Trường THPT Chuyên Yuri',
      site_name: 'Toi Yêu Yuri Online Judge',
      rules_markdown: 'Thí sinh không sử dụng tài liệu.',
      is_rated: true,
    },
    problems: [
      {
        label: '1',
        order_index: 0,
        code: 'ovuong',
        name: 'Xếp ô vuông',
        points: 4.5,
        time_limit: 1.0,
        memory_limit: 262144,
        io_method: 'file',
        input_file: 'OVUONG.INP',
        output_file: 'OVUONG.OUT',
        statement: '## Mô tả\nTính diện tích.',
      },
      {
        label: '2',
        order_index: 1,
        code: 'bonus',
        name: 'Vé thưởng',
        points: 6,
        time_limit: 2.0,
        memory_limit: 524288,
        io_method: 'standard',
        input_file: 'stdin',
        output_file: 'stdout',
        statement: '## Tương tác\nHỏi tối đa 20 lần.',
      },
    ],
  };

  const prob1Hdr = buildSingleProblemHeaderHtml(packet.problems[0], 'vi', '1');
  assert.ok(prob1Hdr.includes('Câu 1. Xếp ô vuông (4,5 điểm)'));

  const coverHtml = buildContestCoverHtml(packet, 'vi', '08/12/2026');
  assert.ok(coverHtml.includes('exam-cover-block'));
  assert.ok(coverHtml.includes('exam-banner-table'));
  assert.ok(coverHtml.includes('exam-overview-table'));
  assert.ok(coverHtml.includes('Trường THPT Chuyên Yuri'));
  assert.ok(coverHtml.includes('ĐỀ THI CHÍNH THỨC'));
  assert.ok(coverHtml.includes('total-pages-slot'));
  assert.ok(coverHtml.includes('OVUONG.INP'));
  assert.ok(coverHtml.includes('OVUONG.OUT'));
  assert.ok(coverHtml.includes('stdin'));
  assert.ok(coverHtml.includes('stdout'));
  assert.ok(coverHtml.includes('180'));
});

test('resolveStatementPrintBlocks preserves dynamic sections, strips spoilers in contest mode, and uses structured samples only as fallback', () => {
  const blocksWithMarkdownSample = resolveStatementPrintBlocks({
    statement:
      '## Giới hạn & Ràng buộc\n\n$n \\le 10^5$\n\n:::spoiler [Gợi ý]\nThử DP.\n:::\n\n:::sample [Ví dụ 1]\n:::input\n3\n:::\n:::output\n6\n:::\n:::',
    samples: [{ input: '9', output: '18' }],
    stripSpoilers: true,
  });

  // Spoiler must be stripped when stripSpoilers=true
  assert.ok(!blocksWithMarkdownSample.some((b) => b.kind === 'spoiler'));
  // Markdown sample present -> do not duplicate fallback DB samples
  const sampleBlocks = blocksWithMarkdownSample.filter((b) => b.kind === 'sample');
  assert.equal(sampleBlocks.length, 1);
  assert.equal(sampleBlocks[0].input, '3');

  const blocksWithFallbackSamples = resolveStatementPrintBlocks({
    statement: '## Subtasks\n\nSubtask 1: $n \\le 100$.',
    samples: [
      { input: '1 2', output: '3' },
      { input: '4 5', output: '9' },
    ],
    stripSpoilers: false,
  });
  const fallbackSamples = blocksWithFallbackSamples.filter((b) => b.kind === 'sample');
  assert.equal(fallbackSamples.length, 2);
  assert.equal(formatIoLabel('standard', 'stdin', 'input', 'vi'), 'stdin');
  assert.equal(formatIoLabel('file', 'OVUONG.INP', 'input', 'vi'), 'OVUONG.INP');

  const sampleTableHtml = buildSampleTableHtml(
    { input: '1 2', output: '3', title: 'Ví dụ' },
    'OVUONG.INP',
    'OVUONG.OUT',
  );
  assert.ok(sampleTableHtml.includes('section-title'));
  assert.ok(sampleTableHtml.includes('olymp-sample-table'));
  assert.ok(sampleTableHtml.includes('OVUONG.INP'));
  assert.ok(sampleTableHtml.includes('OVUONG.OUT'));
  assert.ok(!/<button/i.test(sampleTableHtml));

  assert.equal(isKeepWithNextTag('H2'), true);
  assert.equal(isKeepWithNextTag('h3'), true);
  assert.equal(isKeepWithNextTag('p'), false);
});

test('paginateMeasuredFlow carries single and consecutive orphan headings onto the next page together with an overflowing sample table', () => {
  interface MockNode {
    id: string;
    height: number;
  }
  interface MockPage {
    nodes: MockNode[];
  }

  const PAGE_MAX_HEIGHT = 900;
  const sumHeight = (p: MockPage) => p.nodes.reduce((acc, n) => acc + n.height, 0);
  const runMockPagination = (items: PaginationFlowItem<MockNode>[]) =>
    paginateMeasuredFlow<MockNode, MockPage>(
      items,
      {
        createPage: () => ({ nodes: [] }),
        appendNode: (page, node) => {
          page.nodes.push(node);
        },
        removeNode: (page, node) => {
          const idx = page.nodes.lastIndexOf(node);
          if (idx >= 0) page.nodes.splice(idx, 1);
        },
        createProbe: (node) => ({ ...node }),
        overflows: (page) => sumHeight(page) > PAGE_MAX_HEIGHT,
        getRemainingAfterLastPx: (page) => PAGE_MAX_HEIGHT - sumHeight(page),
      },
      53,
    );

  // Case 1: Single heading "Ví dụ" followed by overflowing sample table
  const singleHeadingPages = runMockPagination([
    { node: { id: 'header', height: 140 }, keepWithNext: true },
    { node: { id: 'prose-1', height: 640 } },
    { node: { id: 'h2-examples', height: 35 }, keepWithNext: true },
    { node: { id: 'sample-table', height: 150 } },
  ]);
  assert.equal(singleHeadingPages.length, 2);
  assert.deepEqual(
    singleHeadingPages[0].nodes.map((n) => n.id),
    ['header', 'prose-1'],
  );
  assert.deepEqual(
    singleHeadingPages[1].nodes.map((n) => n.id),
    ['h2-examples', 'sample-table'],
  );

  // Case 2: Consecutive headings ("Ví dụ" + "Ví dụ 1") before overflowing sample table
  const consecutiveHeadingPages = runMockPagination([
    { node: { id: 'header', height: 140 }, keepWithNext: true },
    { node: { id: 'prose-1', height: 640 } },
    { node: { id: 'h2-examples', height: 32 }, keepWithNext: true },
    { node: { id: 'h3-example-1', height: 24 }, keepWithNext: true },
    { node: { id: 'sample-table', height: 140 } },
  ]);
  assert.equal(consecutiveHeadingPages.length, 2);
  assert.deepEqual(
    consecutiveHeadingPages[0].nodes.map((n) => n.id),
    ['header', 'prose-1'],
  );
  assert.deepEqual(
    consecutiveHeadingPages[1].nodes.map((n) => n.id),
    ['h2-examples', 'h3-example-1', 'sample-table'],
  );

  // Case 3: Heading sitting inside 14mm (53px) bottom clearance zone moves cleanly to next page
  const clearancePages = runMockPagination([
    { node: { id: 'prose-1', height: 830 } },
    { node: { id: 'h2-notes', height: 30 }, keepWithNext: true },
    { node: { id: 'note-p', height: 20 } },
  ]);
  assert.equal(clearancePages.length, 2);
  assert.deepEqual(
    clearancePages[0].nodes.map((n) => n.id),
    ['prose-1'],
  );
  assert.deepEqual(
    clearancePages[1].nodes.map((n) => n.id),
    ['h2-notes', 'note-p'],
  );
});
