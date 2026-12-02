/**
 * @file Custom Markdown directive tokenizer (`:::sample`, `:::input`, `:::output`,
 * `:::note`, `:::warning`, `:::tip`, `:::spoiler`, paired fenced input/output)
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
      if (/^:::(sample|input|output|explain|note|warning|tip|spoiler)\b/i.test(trimmed)) {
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
    const dirMatch = trimmed.match(/^:::(input|output|explain)\b/i);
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
    const sampleOpen = trimmed.match(/^:::sample\b(.*)$/i);
    if (sampleOpen) {
      flushMarkdown();
      const title = stripOptionalBrackets(sampleOpen[1] || '');
      const { bodyLines, nextIdx } = consumeDirectiveLines(lines, i + 1);
      blocks.push(parseSampleInnerLines(bodyLines, title));
      i = nextIdx;
      continue;
    }

    // 4. Standalone :::input auto-paired with immediately following :::output (+ optional :::explain)
    if (/^:::input\b/i.test(trimmed)) {
      flushMarkdown();
      const { bodyLines: inLines, nextIdx: afterIn } = consumeDirectiveLines(lines, i + 1);
      const nextNonBlank = skipBlankLines(lines, afterIn);
      if (nextNonBlank < lines.length && /^:::output\b/i.test(lines[nextNonBlank].trim())) {
        const { bodyLines: outLines, nextIdx: afterOut } = consumeDirectiveLines(
          lines,
          nextNonBlank + 1,
        );
        let finalIdx = afterOut;
        let explain: string | undefined;
        const maybeExplainIdx = skipBlankLines(lines, afterOut);
        if (
          maybeExplainIdx < lines.length &&
          /^:::explain\b/i.test(lines[maybeExplainIdx].trim())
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
    if (/^:::output\b/i.test(trimmed)) {
      flushMarkdown();
      const { bodyLines: outLines, nextIdx } = consumeDirectiveLines(lines, i + 1);
      blocks.push({ type: 'io_single', kind: 'output', content: outLines.join('\n') });
      i = nextIdx;
      continue;
    }

    // 6. Callouts (:::note, :::warning, :::tip)
    const calloutMatch = trimmed.match(/^:::(note|warning|tip)\b(.*)$/i);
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
    const spoilerMatch = trimmed.match(/^:::spoiler\b(.*)$/i);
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

/**
 * Masks code spans, fenced blocks, `\[...\]`, `\(...\)`, `$$...$$`, and `$...$`
 * into pure alphanumeric placeholders BEFORE CommonMark/DOMPurify parsing so math
 * underscores (`$a_1, a_2$`) are never corrupted into `<em>` tags.
 * Also translates standalone `\t{...}` macros in prose into clean inline monospace chips.
 */
export function extractMathAndProtectCode(raw: string): {
  maskedText: string;
  mathEntries: MathEntry[];
  codeEntries: string[];
} {
  const mathEntries: MathEntry[] = [];
  const codeEntries: string[] = [];
  const out: string[] = [];
  let i = 0;
  const n = raw.length;

  const pushMath = (tex: string, display: boolean) => {
    const idx = mathEntries.push({ tex: normalizeTexSubscripts(tex.trim()), display }) - 1;
    out.push(`TYYOJMATH${idx}TOKEN`);
  };

  const pushCode = (seg: string) => {
    const idx = codeEntries.push(seg) - 1;
    out.push(`TYYOJCODE${idx}TOKEN`);
  };

  while (i < n) {
    // 1. Fenced code block (``` or ~~~ at start of string/line)
    if ((i === 0 || raw[i - 1] === '\n') && (raw.startsWith('```', i) || raw.startsWith('~~~', i))) {
      const fenceChar = raw[i];
      let fenceLen = 0;
      while (i + fenceLen < n && raw[i + fenceLen] === fenceChar) fenceLen += 1;
      const lineEnd = raw.indexOf('\n', i);
      let closePos = -1;
      if (lineEnd !== -1) {
        let scan = lineEnd + 1;
        while (scan < n) {
          const nextNl = raw.indexOf('\n', scan);
          const lineSlice = (nextNl === -1 ? raw.slice(scan) : raw.slice(scan, nextNl)).trim();
          if (lineSlice.startsWith(fenceChar.repeat(fenceLen)) && lineSlice.replace(new RegExp(`\\${fenceChar}`, 'g'), '') === '') {
            closePos = nextNl === -1 ? n : nextNl;
            break;
          }
          if (nextNl === -1) break;
          scan = nextNl + 1;
        }
      }
      if (closePos !== -1) {
        pushCode(raw.slice(i, closePos));
        i = closePos;
        continue;
      }
    }

    // 2. Inline code span (`...`)
    if (raw[i] === '`' && !isEscaped(raw, i)) {
      let ticks = 0;
      while (i + ticks < n && raw[i + ticks] === '`') ticks += 1;
      const closeMarker = '`'.repeat(ticks);
      let searchFrom = i + ticks;
      let matchedClose = -1;
      while (searchFrom < n) {
        const pos = raw.indexOf(closeMarker, searchFrom);
        if (pos === -1) break;
        const afterPos = pos + ticks;
        if (raw[pos - 1] !== '`' && (afterPos >= n || raw[afterPos] !== '`')) {
          matchedClose = afterPos;
          break;
        }
        searchFrom = pos + 1;
      }
      if (matchedClose !== -1) {
        pushCode(raw.slice(i, matchedClose));
        i = matchedClose;
        continue;
      }
    }

    // 3. \[ ... \] display math
    if (raw.startsWith('\\[', i) && !isEscaped(raw, i)) {
      const endPos = raw.indexOf('\\]', i + 2);
      if (endPos !== -1) {
        pushMath(raw.slice(i + 2, endPos), true);
        i = endPos + 2;
        continue;
      }
    }

    // 4. \( ... \) inline math
    if (raw.startsWith('\\(', i) && !isEscaped(raw, i)) {
      const endPos = raw.indexOf('\\)', i + 2);
      if (endPos !== -1) {
        pushMath(raw.slice(i + 2, endPos), false);
        i = endPos + 2;
        continue;
      }
    }

    // 5. $$ ... $$ display math
    if (raw.startsWith('$$', i) && !isEscaped(raw, i)) {
      let searchFrom = i + 2;
      let endPos = -1;
      while (searchFrom < n) {
        const pos = raw.indexOf('$$', searchFrom);
        if (pos === -1) break;
        if (!isEscaped(raw, pos)) {
          endPos = pos;
          break;
        }
        searchFrom = pos + 2;
      }
      if (endPos !== -1) {
        pushMath(raw.slice(i + 2, endPos), true);
        i = endPos + 2;
        continue;
      }
    }

    // 6. $ ... $ inline math (within paragraph bounds)
    if (raw[i] === '$' && !isEscaped(raw, i)) {
      let searchFrom = i + 1;
      let endPos = -1;
      while (searchFrom < n) {
        if (raw[searchFrom] === '\n' && raw[searchFrom + 1] === '\n') {
          break;
        }
        if (raw[searchFrom] === '$' && !isEscaped(raw, searchFrom) && raw[searchFrom + 1] !== '$') {
          if (searchFrom > i + 1) {
            endPos = searchFrom;
          }
          break;
        }
        searchFrom += 1;
      }
      if (endPos !== -1) {
        pushMath(raw.slice(i + 1, endPos), false);
        i = endPos + 1;
        continue;
      }
    }

    // 7. Inline CP macro \t{...} in prose -> monospace chip
    if (raw.startsWith('\\t{', i) && !isEscaped(raw, i)) {
      const closeBrace = raw.indexOf('}', i + 3);
      const newline = raw.indexOf('\n', i + 3);
      if (closeBrace !== -1 && (newline === -1 || closeBrace < newline)) {
        const inner = raw.slice(i + 3, closeBrace);
        pushCode(`\`${inner.replace(/`/g, '')}\``);
        i = closeBrace + 1;
        continue;
      }
    }

    out.push(raw[i]);
    i += 1;
  }

  return { maskedText: out.join(''), mathEntries, codeEntries };
}
