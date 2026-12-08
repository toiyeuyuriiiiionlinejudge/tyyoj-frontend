import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OLYMPIAD_PRINT_CSS,
  sanitizePdfFilename,
  formatIoLabel,
  resolveStatementPrintBlocks,
  buildSingleProblemHeaderHtml,
  buildSampleTableHtml,
  buildContestCoverHtml,
  buildPrintIframeHtml,
  isKeepWithNextTag,
  type ExportableProblemInput,
  type ContestExportPacket,
} from './olympiadPrintTemplate.ts';

test('sanitizePdfFilename produces clean filename-safe slugs preserving problem or contest identity', () => {
  assert.equal(sanitizePdfFilename('bonus', 'Vé thưởng đặc biệt'), 'bonus_Ve_thuong_dac_biet');
  assert.equal(sanitizePdfFilename('round-1', 'Kỳ thi thử 2026 / Đề #1'), 'round-1_Ky_thi_thu_2026_De_1');
});

test('single problem export omits contest running header and uses local Noto Serif + KaTeX typography', () => {
  const prob: ExportableProblemInput = {
    code: 'ovuong',
    name: 'Ô vuông',
    points: 100,
    time_limit: 1.5,
    memory_limit: 262144,
    io_method: 'file',
    input_file: 'OVUONG.INP',
    output_file: 'OVUONG.OUT',
    statement: 'Cho số nguyên dương $n$.\n\n## Ràng buộc đặc biệt\n\n$1 \\le n \\le 10^9$.',
  };

  const headerHtml = buildSingleProblemHeaderHtml(prob, 'vi');
  assert.ok(headerHtml.includes('Ô vuông'));
  assert.ok(headerHtml.includes('OVUONG.INP'));
  assert.ok(headerHtml.includes('OVUONG.OUT'));
  assert.ok(headerHtml.includes('1.5s') || headerHtml.includes('1.5 s'));
  assert.ok(headerHtml.includes('256'));

  const iframeDoc = buildPrintIframeHtml({
    mode: 'single',
    title: 'ovuong',
    lang: 'vi',
    stylesheetLinks: ['<link rel="stylesheet" href="/assets/index.css">'],
    pagesHtml: ['<div class="olymp-page"><div class="olymp-body">Body</div><div class="olymp-page-footer">Trang 1 / 1</div></div>'],
  });

  // Single-problem PDF must NEVER render contest running header
  assert.ok(!iframeDoc.includes('<div class="olymp-page-header"'));
  // Zero external CDNs & zero inline <script> inside iframe (strict script-src 'self')
  assert.ok(!/<script\b/i.test(iframeDoc));
  assert.ok(!/jsdelivr|mathjax|googleapis|cdnjs|unpkg/i.test(iframeDoc));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('Noto Serif'));
  assert.ok(OLYMPIAD_PRINT_CSS.includes('size: A4 portrait'));
});

test('contest export builds cover block, overview table, running header, and page count slot', () => {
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
        label: 'A',
        order_index: 0,
        code: 'ovuong',
        name: 'Ô vuông',
        points: 100,
        time_limit: 1.0,
        memory_limit: 262144,
        io_method: 'file',
        input_file: 'OVUONG.INP',
        output_file: 'OVUONG.OUT',
        statement: '## Mô tả\nTính diện tích.',
      },
      {
        label: 'B',
        order_index: 1,
        code: 'bonus',
        name: 'Vé thưởng',
        points: 200,
        time_limit: 2.0,
        memory_limit: 524288,
        io_method: 'standard',
        input_file: 'stdin',
        output_file: 'stdout',
        statement: '## Tương tác\nHỏi tối đa 20 lần.',
      },
    ],
  };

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
    { input: '1 2', output: '3', title: 'Ví dụ 1' },
    'OVUONG.INP',
    'OVUONG.OUT',
  );
  assert.ok(sampleTableHtml.includes('olymp-sample-table'));
  assert.ok(sampleTableHtml.includes('OVUONG.INP'));
  assert.ok(sampleTableHtml.includes('OVUONG.OUT'));
  assert.ok(!/<button/i.test(sampleTableHtml));

  assert.equal(isKeepWithNextTag('H2'), true);
  assert.equal(isKeepWithNextTag('h3'), true);
  assert.equal(isKeepWithNextTag('p'), false);
});
