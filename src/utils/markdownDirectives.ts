/**
 * @file Custom Markdown directive tokenizer (`:::sample`, `:::input`, `:::output`,
 * `:::note`, `:::warning`, `:::tip`, `:::spoiler`, `:::hidden`, `\hidden{...}`, paired fenced input/output)
 * and pre-Markdown math protection + CP macro transformer.
 */

export type MarkdownAstBlock =
  | { type: 'markdown'; content: string }
  | { type: 'sample'; title?: string; input: string; output: string; explain?: string }
  | { type: 'io_single'; kind: 'input' | 'output'; content: string }
  | { type: 'callout'; kind: 'note' | 'warning' | 'tip'; title?: string; body: string }
  | { type: 'spoiler'; title?: string; body: string };

export interface MathEntry {
  tex: string;
  display: boolean;
}

export interface HiddenEntry {
  content: string;
  block: boolean;
}

function stripOptionalBrackets(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    return inner || undefined;
  }
  return trimmed;
}

function consumeDirectiveLines(
  lines: string[],
  startIdx: number,
): { bodyLines: string[]; nextIdx: number } {
  let depth = 1;
  const collected: string[] = [];
  let inFence = false;
  let i = startIdx;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      collected.push(lines[i]);
      i += 1;
      continue;
    }
    if (!inFence) {
      if (/^:::\s*(sample|input|output|explain|note|warning|tip|spoiler|hidden)\b/i.test(trimmed)) {
        depth += 1;
        collected.push(lines[i]);
        i += 1;
        continue;
      }
      if (trimmed === ':::') {
        depth -= 1;
        if (depth === 0) {
          return { bodyLines: collected, nextIdx: i + 1 };
        }
        collected.push(lines[i]);
        i += 1;
        continue;
      }
    }
    collected.push(lines[i]);
    i += 1;
  }

  return { bodyLines: collected, nextIdx: i };
}

function consumeFencedBlock(
  lines: string[],
  startIdx: number,
): { lang: string; content: string; nextIdx: number } | null {
  const first = lines[startIdx].trim();
  const match = first.match(/^```([a-zA-Z0-9_-]*)\s*$/);
  if (!match) return null;
  const lang = match[1].toLowerCase();
  const body: string[] = [];
  let i = startIdx + 1;
  while (i < lines.length) {
    if (lines[i].trim() === '```') {
      return { lang, content: body.join('\n'), nextIdx: i + 1 };
    }
    body.push(lines[i]);
    i += 1;
  }
  return { lang, content: body.join('\n'), nextIdx: i };
}

function parseSampleInnerLines(innerLines: string[], title?: string): MarkdownAstBlock {
  let input = '';
  let output = '';
  let explain = '';
  let i = 0;

  while (i < innerLines.length) {
    const trimmed = innerLines[i].trim();
    const dirMatch = trimmed.match(/^:::\s*(input|output|explain)\b/i);
    if (dirMatch) {
      const subKind = dirMatch[1].toLowerCase();
      const subBody: string[] = [];
      i += 1;
      while (i < innerLines.length && innerLines[i].trim() !== ':::') {
        subBody.push(innerLines[i]);
        i += 1;
      }
      if (i < innerLines.length && innerLines[i].trim() === ':::') {
        i += 1;
      }
      const joined = subBody.join('\n');
      if (subKind === 'input') input = joined;
      else if (subKind === 'output') output = joined;
      else explain = joined.trim();
      continue;
    }

    if (/^```(?:input|output)\s*$/i.test(trimmed)) {
      const fenced = consumeFencedBlock(innerLines, i);
      if (fenced) {
        if (fenced.lang === 'input') input = fenced.content;
        else if (fenced.lang === 'output') output = fenced.content;
        i = fenced.nextIdx;
        continue;
      }
    }

    i += 1;
  }

  return {
    type: 'sample',
    title,
    input,
    output,
    ...(explain ? { explain } : {}),
  };
}

function skipBlankLines(lines: string[], idx: number): number {
  let cur = idx;
  while (cur < lines.length && lines[cur].trim() === '') {
    cur += 1;
  }
  return cur;
}

/**
 * Splits raw competitive programming Markdown into standard Markdown segments
 * and rich structural directives (`:::sample`, paired `input`/`output`, callouts, spoilers).
 */
export function parseMarkdownBlocks(raw: string): MarkdownAstBlock[] {
  if (!raw) return [];
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownAstBlock[] = [];
  let mdBuffer: string[] = [];

  const flushMarkdown = () => {
    if (mdBuffer.length > 0) {
      const chunk = mdBuffer.join('\n');
      if (chunk.trim()) {
        blocks.push({ type: 'markdown', content: chunk });
      }
      mdBuffer = [];
    }
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();

    // 1. Check paired ```input + ```output fenced code blocks
    if (/^```input\s*$/i.test(trimmed)) {
      const inFence = consumeFencedBlock(lines, i);
      if (inFence) {
        const afterIn = skipBlankLines(lines, inFence.nextIdx);
        if (afterIn < lines.length && /^```output\s*$/i.test(lines[afterIn].trim())) {
          const outFence = consumeFencedBlock(lines, afterIn);
          if (outFence) {
            flushMarkdown();
            blocks.push({
              type: 'sample',
              input: inFence.content,
              output: outFence.content,
            });
            i = outFence.nextIdx;
            continue;
          }
        }
      }
    }

    // 2. Preserve standard ```...``` code fences verbatim so ::: inside code stays literal
    if (/^```/.test(trimmed)) {
      mdBuffer.push(lines[i]);
      i += 1;
      while (i < lines.length) {
        mdBuffer.push(lines[i]);
        if (lines[i].trim() === '```') {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // 3. :::sample [Optional Title]
    const sampleOpen = trimmed.match(/^:::\s*sample\b(.*)$/i);
    if (sampleOpen) {
      flushMarkdown();
      const title = stripOptionalBrackets(sampleOpen[1] || '');
      const { bodyLines, nextIdx } = consumeDirectiveLines(lines, i + 1);
      blocks.push(parseSampleInnerLines(bodyLines, title));
      i = nextIdx;
      continue;
    }

    // 4. Standalone :::input auto-paired with immediately following :::output (+ optional :::explain)
    if (/^:::\s*input\b/i.test(trimmed)) {
      flushMarkdown();
      const { bodyLines: inLines, nextIdx: afterIn } = consumeDirectiveLines(lines, i + 1);
      const nextNonBlank = skipBlankLines(lines, afterIn);
      if (nextNonBlank < lines.length && /^:::\s*output\b/i.test(lines[nextNonBlank].trim())) {
        const { bodyLines: outLines, nextIdx: afterOut } = consumeDirectiveLines(
          lines,
          nextNonBlank + 1,
        );
        let finalIdx = afterOut;
        let explain: string | undefined;
        const maybeExplainIdx = skipBlankLines(lines, afterOut);
        if (
          maybeExplainIdx < lines.length &&
          /^:::\s*explain\b/i.test(lines[maybeExplainIdx].trim())
        ) {
          const { bodyLines: expLines, nextIdx: afterExp } = consumeDirectiveLines(
            lines,
            maybeExplainIdx + 1,
          );
          explain = expLines.join('\n').trim() || undefined;
          finalIdx = afterExp;
        }
        blocks.push({
          type: 'sample',
          input: inLines.join('\n'),
          output: outLines.join('\n'),
          explain,
        });
        i = finalIdx;
        continue;
      }
      blocks.push({ type: 'io_single', kind: 'input', content: inLines.join('\n') });
      i = afterIn;
      continue;
    }

    // 5. Orphan :::output
    if (/^:::\s*output\b/i.test(trimmed)) {
      flushMarkdown();
      const { bodyLines: outLines, nextIdx } = consumeDirectiveLines(lines, i + 1);
      blocks.push({ type: 'io_single', kind: 'output', content: outLines.join('\n') });
      i = nextIdx;
      continue;
    }

    // 6. Callouts (:::note, :::warning, :::tip)
    const calloutMatch = trimmed.match(/^:::\s*(note|warning|tip)\b(.*)$/i);
    if (calloutMatch) {
      flushMarkdown();
      const kind = calloutMatch[1].toLowerCase() as 'note' | 'warning' | 'tip';
      const title = stripOptionalBrackets(calloutMatch[2] || '');
      const { bodyLines, nextIdx } = consumeDirectiveLines(lines, i + 1);
      blocks.push({ type: 'callout', kind, title, body: bodyLines.join('\n').trim() });
      i = nextIdx;
      continue;
    }

    // 7. Collapsible hint (:::spoiler [Title])
    const spoilerMatch = trimmed.match(/^:::\s*spoiler\b(.*)$/i);
    if (spoilerMatch) {
      flushMarkdown();
      const title = stripOptionalBrackets(spoilerMatch[1] || '');
      const { bodyLines, nextIdx } = consumeDirectiveLines(lines, i + 1);
      blocks.push({ type: 'spoiler', title, body: bodyLines.join('\n').trim() });
      i = nextIdx;
      continue;
    }

    mdBuffer.push(lines[i]);
    i += 1;
  }

  flushMarkdown();
  return blocks;
}

/**
 * Normalizes legacy escaped underscores (`a\_1` -> `a_1`) inside extracted TeX math
 * without breaking prose outside math expressions.
 */
export function normalizeTexSubscripts(tex: string): string {
  return tex
    .replace(/([A-Za-z0-9}\])])\\_/g, '$1_')
    .replace(/\\_(?=[A-Za-z0-9{])/g, '_');
}

function isEscaped(src: string, idx: number): boolean {
  let backslashes = 0;
  let pos = idx - 1;
  while (pos >= 0 && src[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

function findBalancedBraceClose(src: string, openBraceIdx: number): number {
  let depth = 1;
  let k = openBraceIdx + 1;
  while (k < src.length) {
    if (src[k] === '\n' && src[k + 1] === '\n') {
      return -1;
    }
    if (src[k] === '\\') {
      k += 2;
      continue;
    }
    if (src[k] === '{') {
      depth += 1;
    } else if (src[k] === '}') {
      depth -= 1;
      if (depth === 0) return k;
    }
    k += 1;
  }
  return -1;
}

function consumeHiddenBlockFromRaw(
  src: string,
  startIdx: number,
): { content: string; nextIdx: number } | null {
  const lineEnd = src.indexOf('\n', startIdx);
  if (lineEnd === -1) return null;
  const openLine = src.slice(startIdx, lineEnd);
  if (!/^[ \t]*:::\s*hidden(?:\s*\[[^\]]*\])?[ \t]*$/i.test(openLine)) {
    return null;
  }

  let depth = 1;
  let inFence = false;
  const bodyLines: string[] = [];
  let cursor = lineEnd + 1;

  while (cursor < src.length) {
    const nextNl = src.indexOf('\n', cursor);
    const curLine = src.slice(cursor, nextNl === -1 ? src.length : nextNl);
    const trimmed = curLine.trim();

    if (/^```/.test(trimmed)) {
      inFence = !inFence;
    } else if (!inFence) {
      if (/^:::\s*(sample|input|output|explain|note|warning|tip|spoiler|hidden)\b/i.test(trimmed)) {
        depth += 1;
      } else if (trimmed === ':::') {
        depth -= 1;
        if (depth === 0) {
          return {
            content: bodyLines.join('\n').trim(),
            nextIdx: nextNl === -1 ? src.length : nextNl + 1,
          };
        }
      }
    }

    bodyLines.push(curLine);
    if (nextNl === -1) break;
    cursor = nextNl + 1;
  }

  return {
    content: bodyLines.join('\n').trim(),
    nextIdx: src.length,
  };
}

/**
 * Masks code spans, fenced blocks, `\[...\]`, `\(...\)`, `$$...$$`, `$...$`,
 * `:::hidden ... :::` blocks, and `\hidden{...}` inline directives into pure alphanumeric
 * placeholders BEFORE CommonMark/DOMPurify parsing so math underscores (`$a_1, a_2$`)
 * are never corrupted and hidden copy spans keep zero layout height.
 * Also translates standalone `\t{...}` macros in prose into clean inline monospace chips.
 */
export function extractMathAndProtectCode(
  rawInput: string,
  options?: { parseHidden?: boolean },
): {
  maskedText: string;
  mathEntries: MathEntry[];
  codeEntries: string[];
  hiddenEntries: HiddenEntry[];
} {
  const src = (rawInput || '').replace(/\r\n/g, '\n');
  const parseHidden = options?.parseHidden !== false;
  const mathEntries: MathEntry[] = [];
  const codeEntries: string[] = [];
  const hiddenEntries: HiddenEntry[] = [];
  const out: string[] = [];
  let i = 0;
  const n = src.length;

  const pushMath = (tex: string, display: boolean) => {
    const idx = mathEntries.push({ tex: normalizeTexSubscripts(tex.trim()), display }) - 1;
    out.push(`TYYOJMATH${idx}TOKEN`);
  };

  const pushCode = (seg: string) => {
    const idx = codeEntries.push(seg) - 1;
    out.push(`TYYOJCODE${idx}TOKEN`);
  };

  const pushHidden = (content: string, block: boolean) => {
    const idx = hiddenEntries.push({ content, block }) - 1;
    out.push(`TYYOJHIDDEN${idx}TOKEN`);
  };

  while (i < n) {
    // 1. Fenced code block (``` or ~~~ at start of string/line)
    if ((i === 0 || src[i - 1] === '\n') && (src.startsWith('```', i) || src.startsWith('~~~', i))) {
      const fenceChar = src[i];
      let fenceLen = 0;
      while (i + fenceLen < n && src[i + fenceLen] === fenceChar) fenceLen += 1;
      const lineEnd = src.indexOf('\n', i);
      let closePos = -1;
      if (lineEnd !== -1) {
        let scan = lineEnd + 1;
        while (scan < n) {
          const nextNl = src.indexOf('\n', scan);
          const lineSlice = (nextNl === -1 ? src.slice(scan) : src.slice(scan, nextNl)).trim();
          if (lineSlice.startsWith(fenceChar.repeat(fenceLen)) && lineSlice.replace(new RegExp(`\\${fenceChar}`, 'g'), '') === '') {
            closePos = nextNl === -1 ? n : nextNl;
            break;
          }
          if (nextNl === -1) break;
          scan = nextNl + 1;
        }
      }
      if (closePos !== -1) {
        pushCode(src.slice(i, closePos));
        i = closePos;
        continue;
      }
    }

    // 1b. Block :::hidden ... ::: directive (line-level, optional space after :::)
    if (parseHidden && (i === 0 || src[i - 1] === '\n')) {
      const hiddenBlk = consumeHiddenBlockFromRaw(src, i);
      if (hiddenBlk) {
        const hasContentBefore = out.some((seg) => seg.trim().length > 0);
        if (!hasContentBefore) {
          out.length = 0;
        } else {
          while (out.length > 0 && /^[ \t\n]+$/.test(out[out.length - 1])) {
            out.pop();
          }
          out.push('\n\n');
        }
        pushHidden(hiddenBlk.content, true);
        let scanAfter = hiddenBlk.nextIdx;
        while (scanAfter < n && (src[scanAfter] === ' ' || src[scanAfter] === '\t' || src[scanAfter] === '\n')) {
          scanAfter += 1;
        }
        if (scanAfter < n) {
          out.push('\n\n');
        }
        i = scanAfter;
        continue;
      }
    }

    // 2. Inline code span (`...`)
    if (src[i] === '`' && !isEscaped(src, i)) {
      let ticks = 0;
      while (i + ticks < n && src[i + ticks] === '`') ticks += 1;
      const closeMarker = '`'.repeat(ticks);
      let searchFrom = i + ticks;
      let matchedClose = -1;
      while (searchFrom < n) {
        const pos = src.indexOf(closeMarker, searchFrom);
        if (pos === -1) break;
        const afterPos = pos + ticks;
        if (src[pos - 1] !== '`' && (afterPos >= n || src[afterPos] !== '`')) {
          matchedClose = afterPos;
          break;
        }
        searchFrom = pos + 1;
      }
      if (matchedClose !== -1) {
        pushCode(src.slice(i, matchedClose));
        i = matchedClose;
        continue;
      }
    }

    // 3. \[ ... \] display math
    if (src.startsWith('\\[', i) && !isEscaped(src, i)) {
      const endPos = src.indexOf('\\]', i + 2);
      if (endPos !== -1) {
        pushMath(src.slice(i + 2, endPos), true);
        i = endPos + 2;
        continue;
      }
    }

    // 4. \( ... \) inline math
    if (src.startsWith('\\(', i) && !isEscaped(src, i)) {
      const endPos = src.indexOf('\\)', i + 2);
      if (endPos !== -1) {
        pushMath(src.slice(i + 2, endPos), false);
        i = endPos + 2;
        continue;
      }
    }

    // 5. $$ ... $$ display math
    if (src.startsWith('$$', i) && !isEscaped(src, i)) {
      let searchFrom = i + 2;
      let endPos = -1;
      while (searchFrom < n) {
        const pos = src.indexOf('$$', searchFrom);
        if (pos === -1) break;
        if (!isEscaped(src, pos)) {
          endPos = pos;
          break;
        }
        searchFrom = pos + 2;
      }
      if (endPos !== -1) {
        pushMath(src.slice(i + 2, endPos), true);
        i = endPos + 2;
        continue;
      }
    }

    // 6. $ ... $ inline math (within paragraph bounds)
    if (src[i] === '$' && !isEscaped(src, i)) {
      let searchFrom = i + 1;
      let endPos = -1;
      while (searchFrom < n) {
        if (src[searchFrom] === '\n' && src[searchFrom + 1] === '\n') {
          break;
        }
        if (src[searchFrom] === '$' && !isEscaped(src, searchFrom) && src[searchFrom + 1] !== '$') {
          if (searchFrom > i + 1) {
            endPos = searchFrom;
          }
          break;
        }
        searchFrom += 1;
      }
      if (endPos !== -1) {
        pushMath(src.slice(i + 1, endPos), false);
        i = endPos + 1;
        continue;
      }
    }

    // 7. Inline hidden-but-copyable directive \hidden{...}
    if (parseHidden && src.startsWith('\\hidden{', i) && !isEscaped(src, i)) {
      const closeBrace = findBalancedBraceClose(src, i + 7);
      if (closeBrace !== -1) {
        pushHidden(src.slice(i + 8, closeBrace), false);
        i = closeBrace + 1;
        continue;
      }
    }

    // 8. Inline CP macro \t{...} in prose -> monospace chip
    if (src.startsWith('\\t{', i) && !isEscaped(src, i)) {
      const closeBrace = src.indexOf('}', i + 3);
      const newline = src.indexOf('\n', i + 3);
      if (closeBrace !== -1 && (newline === -1 || closeBrace < newline)) {
        const inner = src.slice(i + 3, closeBrace);
        pushCode(`\`${inner.replace(/`/g, '')}\``);
        i = closeBrace + 1;
        continue;
      }
    }

    out.push(src[i]);
    i += 1;
  }

  return { maskedText: out.join(''), mathEntries, codeEntries, hiddenEntries };
}

/**
 * Returns true when a Markdown segment contains exclusively hidden directives
 * (`:::hidden` / `\hidden{...}`) and optional whitespace.
 */
export function isHiddenOnlyMarkdown(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  const { maskedText, hiddenEntries } = extractMathAndProtectCode(raw);
  if (hiddenEntries.length === 0) return false;
  return maskedText.replace(/TYYOJHIDDEN\d+TOKEN/g, '').trim() === '';
}
