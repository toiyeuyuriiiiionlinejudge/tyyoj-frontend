import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractMathAndProtectCode,
  isHiddenOnlyMarkdown,
  parseMarkdownBlocks,
} from './markdownDirectives.ts';

test('extractMathAndProtectCode parses :::hidden blocks and strips extra blank line padding', () => {
  const md = [
    'Đoạn mở đầu với $a_1 + b_1$.',
    '',
    ':::hidden',
    'Dòng ẩn 1.',
    'Dòng ẩn 2 với $x_1$.',
    ':::',
    '',
    '',
    'Đoạn kết thúc.',
  ].join('\n');

  const { maskedText, mathEntries, hiddenEntries } = extractMathAndProtectCode(md);

  assert.equal(hiddenEntries.length, 1);
  assert.equal(hiddenEntries[0].block, true);
  assert.equal(hiddenEntries[0].content, 'Dòng ẩn 1.\nDòng ẩn 2 với $x_1$.');
  assert.equal(maskedText, 'Đoạn mở đầu với TYYOJMATH0TOKEN.\n\nTYYOJHIDDEN0TOKEN\n\nĐoạn kết thúc.');
  assert.deepEqual(mathEntries, [{ tex: 'a_1 + b_1', display: false }]);
});

test('extractMathAndProtectCode accepts optional space after ::: for ::: hidden and ::: spoiler', () => {
  const md = [
    '::: hidden',
    'Hidden with space',
    ':::',
    '',
    '::: spoiler [Gợi ý]',
    'Hint body',
    ':::',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, 'markdown');
  assert.equal(blocks[1].type, 'spoiler');
  if (blocks[1].type === 'spoiler') {
    assert.equal(blocks[1].title, 'Gợi ý');
    assert.equal(blocks[1].body, 'Hint body');
  }

  const { hiddenEntries } = extractMathAndProtectCode(md);
  assert.equal(hiddenEntries.length, 1);
  assert.equal(hiddenEntries[0].block, true);
  assert.equal(hiddenEntries[0].content, 'Hidden with space');
});

test('extractMathAndProtectCode parses inline \\hidden{...} with nested braces without breaking KaTeX', () => {
  const md = 'Cho $n$ số \\hidden{chỉ xét $a_{i} \\ge 0$ và {ngoặc}} rồi in \\t{YES}.';
  const { maskedText, mathEntries, codeEntries, hiddenEntries } = extractMathAndProtectCode(md);

  assert.equal(hiddenEntries.length, 1);
  assert.equal(hiddenEntries[0].block, false);
  assert.equal(hiddenEntries[0].content, 'chỉ xét $a_{i} \\ge 0$ và {ngoặc}');
  assert.deepEqual(mathEntries, [{ tex: 'n', display: false }]);
  assert.deepEqual(codeEntries, ['`YES`']);
  assert.equal(maskedText, 'Cho TYYOJMATH0TOKEN số TYYOJHIDDEN0TOKEN rồi in TYYOJCODE0TOKEN.');
});

test('fenced code blocks and inline code spans protect literal :::hidden and \\hidden{...}', () => {
  const md = [
    '```markdown',
    ':::hidden',
    'Should stay literal in code block',
    ':::',
    '\\hidden{literal in fence}',
    '```',
    '',
    'Inline `\\hidden{literal inline}` stays untouched.',
  ].join('\n');

  const { hiddenEntries, codeEntries } = extractMathAndProtectCode(md);
  assert.equal(hiddenEntries.length, 0);
  assert.equal(codeEntries.length, 2);
});

test('isHiddenOnlyMarkdown accurately identifies hidden-only segments', () => {
  assert.equal(isHiddenOnlyMarkdown(':::hidden\nSecret\n:::'), true);
  assert.equal(isHiddenOnlyMarkdown('  \\hidden{inline secret}  \n'), true);
  assert.equal(isHiddenOnlyMarkdown('Visible text\n:::hidden\nSecret\n:::'), false);
});
