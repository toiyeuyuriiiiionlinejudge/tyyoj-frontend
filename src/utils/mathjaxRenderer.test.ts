import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TEX_LENGTH,
  clearMathJaxCache,
  renderMathJaxToSvg,
  renderMathJaxToSvgSafe,
} from './mathjaxRenderer.ts';
import { extractMathAndProtectCode } from './markdownDirectives.ts';
import {
  normalizeMathEngine,
  normalizeServerMathEngine,
  resolveEffectiveMathEngine,
  resolvePdfMathEngine,
} from './mathEngine.ts';

test('renderMathJaxToSvg renders core, physics, mhchem, cancel, and newcommand formulas cleanly', () => {
  clearMathJaxCache();

  const samples = [
    { tex: 'x^2 + y^2 = z^2', display: false },
    { tex: '\\dv{f}{x} + \\pdv{g}{t}', display: true },
    { tex: '\\ce{CO2 + H2O <-> H2CO3}', display: false },
    { tex: '\\cancel{a + b} + \\coloneqq c', display: true },
    { tex: '\\newcommand{\\vecx}{\\mathbf{x}} \\vecx \\cdot \\vecx', display: false },
  ];

  for (const sample of samples) {
    const svg = renderMathJaxToSvg(sample.tex, sample.display);
    assert.ok(svg.startsWith('<svg '), `Expected <svg> for ${sample.tex}`);
    const openTag = svg.match(/^<svg[^>]*>/i)?.[0] || '';
    assert.equal((openTag.match(/\bstyle\s*=/gi) || []).length, 1, 'Root <svg> must have single style attribute');
    assert.ok(svg.includes('currentColor'), 'Expected currentColor theme inheritance');
    assert.match(svg, /<path\b[^>]*\bd="[^"]+"/i, `Expected self-contained inline <path d="..."> geometry for ${sample.tex}`);
    assert.ok(!/<use\b/i.test(svg), `Must emit inline paths rather than <use> references for ${sample.tex}`);
    assert.ok(!/<defs\b/i.test(svg), `Must emit self-contained SVG without <defs> cache for ${sample.tex}`);
    assert.ok(!svg.includes('<script'), 'Must never contain <script>');
    assert.ok(!svg.includes('<foreignObject'), 'Must never contain <foreignObject>');
  }

  // Inline and display modes both emit concrete glyph geometry without external refs.
  const chemReaction = renderMathJaxToSvg('\\ce{2H2 + O2 -> 2H2O}', false);
  assert.match(chemReaction, /<path\b[^>]*\bd="M/i);
  assert.ok(!/<use\b/i.test(chemReaction));
});

test('renderMathJaxToSvg isolates newcommand macros across calls', () => {
  clearMathJaxCache();

  const defined = renderMathJaxToSvg('\\newcommand{\\leaktest}{42}\\leaktest', false);
  assert.ok(defined.startsWith('<svg '));

  const next = renderMathJaxToSvg('\\leaktest', false);
  assert.match(next, /data-mml-node="merror"|\\leaktest/);
});

test('renderMathJaxToSvg rejects dangerous commands and oversized TeX inputs', () => {
  const blocked = [
    '\\href{javascript:alert(1)}{click}',
    '\\url{https://evil.example}',
    '\\require{html}',
    '\\style{color:red}{x}',
    '\\class{foo}{x}',
    '\\cssId{bar}{x}',
    'x'.repeat(MAX_TEX_LENGTH + 1),
  ];

  for (const bad of blocked) {
    assert.throws(() => renderMathJaxToSvg(bad, false));
    const safe = renderMathJaxToSvgSafe(bad, false);
    assert.equal(safe.svg, null);
    assert.ok(safe.error);
  }
});

test('extractMathAndProtectCode supports all four math delimiters and protects code blocks', () => {
  const md = [
    'Inline $a + b$ and \\(c + d\\).',
    '',
    '$$\\ce{H2O}$$',
    '',
    '\\[\\dv{f}{x}\\]',
    '',
    '```tex',
    '$not_math$ \\[not_math\\] \\(not_math\\)',
    '```',
  ].join('\n');

  const { mathEntries, codeEntries } = extractMathAndProtectCode(md);
  assert.equal(codeEntries.length, 1);
  assert.deepEqual(mathEntries, [
    { tex: 'a + b', display: false },
    { tex: 'c + d', display: false },
    { tex: '\\ce{H2O}', display: true },
    { tex: '\\dv{f}{x}', display: true },
  ]);
});

test('mathEngine normalization and PDF fallback resolve consistently', () => {
  assert.equal(normalizeMathEngine('svg'), 'mathoid');
  assert.equal(normalizeMathEngine('mathoid'), 'mathoid');
  assert.equal(normalizeMathEngine('mathjax'), 'mathjax');
  assert.equal(normalizeMathEngine('unknown'), 'katex');
  assert.equal(normalizeServerMathEngine('auto'), 'auto');
  assert.equal(normalizeServerMathEngine('invalid'), 'mathjax');
  assert.equal(resolvePdfMathEngine('auto', 'mathjax'), 'mathjax');
  assert.equal(resolvePdfMathEngine('auto', 'mathoid'), 'katex');
  assert.equal(resolvePdfMathEngine('mathjax', 'katex'), 'mathjax');
  assert.equal(resolveEffectiveMathEngine({ userEngine: 'mathjax', defaultEngine: 'katex' }), 'mathjax');
  assert.equal(resolveEffectiveMathEngine({ override: 'svg', userEngine: 'katex' }), 'mathoid');
});

test('built JS chunks contain zero eval or Function constructor CSP hazards', () => {
  const assetsDir = path.resolve(import.meta.dirname, '../../dist/assets');
  if (!fs.existsSync(assetsDir)) return;
  const forbiddenRe =
    /\beval\s*\(|\(\s*0\s*,\s*eval\s*\)|\bnew\s+Function\s*\(|\bFunction\s*\(\s*["'`]|set(?:Timeout|Interval)\s*\(\s*["'`]/;
  const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.some((f) => f.startsWith('mathjax-vendor-')), 'Expected lazy mathjax-vendor chunk');
  for (const file of jsFiles) {
    const code = fs.readFileSync(path.join(assetsDir, file), 'utf8');
    const hit = forbiddenRe.exec(code);
    assert.equal(hit, null, `CSP violation pattern found in ${file}: ${hit?.[0]}`);
  }
});
