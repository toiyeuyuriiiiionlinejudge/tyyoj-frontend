/**
 * @file Competitive programming templates, line-by-line Expected vs Actual diff helper,
 * sample extractor, unified `/api/v2/ide/run` client helpers, and compiler diagnostic parser.
 */

import { parseMarkdownBlocks } from './markdownDirectives.ts';

export const MAX_IDE_TESTCASES = 10;

export interface IdeTestCase {
  id: string;
  name: string;
  input: string;
  expected: string;
  isSample?: boolean;
}

export interface CaseExecutionResult {
  status: string;
  stdout: string;
  stderr: string;
  compile_output: string;
  time_used?: number;
  memory_used?: number;
  time_ms: number;
  memory_kb: number;
  exit_code: number;
  applied_time_limit: number;
  applied_memory_limit: number;
  matched?: boolean;
}

export interface LiveIdeHandoffPayload {
  input?: string;
  expected?: string;
  problem_code?: string;
  language?: string;
  code?: string;
  testcases?: IdeTestCase[];
  activeTestId?: string;
}

export interface QuickTemplateItem {
  id: string;
  labelKey: string;
  language: string;
  defaultFilename: string;
  code: string;
}

export const IDE_LANGUAGE_OPTIONS = [
  { value: 'CPP14', label: 'C++14 (GCC 14)', ext: 'cpp' },
  { value: 'cpp_themis', label: 'C++ Themis (C++14)', ext: 'cpp' },
  { value: 'C11', label: 'C11 (GCC 14)', ext: 'c' },
  { value: 'PY3', label: 'Python 3 (3.13)', ext: 'py' },
  { value: 'JAVA', label: 'Java 21 (OpenJDK)', ext: 'java' },
  { value: 'PAS', label: 'Free Pascal (.pas)', ext: 'pas' },
  { value: 'PP', label: 'Free Pascal (.pp)', ext: 'pp' },
] as const;

/** Normalizes any C++ Themis case variant to canonical `cpp_themis` while keeping uppercase legacy keys. */
export function normalizeIdeLanguageKey(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'CPP14';
  if (trimmed.toLowerCase() === 'cpp_themis') return 'cpp_themis';
  return trimmed.toUpperCase();
}

/** Returns `true` when `lang` uses C/C++ syntax highlighting in CodeMirror. */
export function isCppSyntaxLanguage(lang?: string | null): boolean {
  const up = String(lang || '').trim().toUpperCase();
  return up.startsWith('CPP') || up === 'C11' || up === 'C';
}

export const DEFAULT_CODE_TEMPLATES: Record<string, string> = {
  CPP14: `#include <iostream>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << "\\n";
    }
    return 0;
}
`,
  cpp_themis: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << "\\n";
    }
    return 0;
}
`,
  C11: `#include <stdio.h>

int main(void) {
    long long a, b;
    if (scanf("%lld %lld", &a, &b) == 2) {
        printf("%lld\\n", a + b);
    }
    return 0;
}
`,
  PY3: `import sys


def main():
    tokens = sys.stdin.buffer.read().split()
    if len(tokens) >= 2:
        a = int(tokens[0])
        b = int(tokens[1])
        print(a + b)


if __name__ == "__main__":
    main()
`,
  JAVA: `import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.StringTokenizer;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        String line = br.readLine();
        if (line == null) return;
        StringTokenizer st = new StringTokenizer(line);
        if (st.hasMoreTokens()) {
            long a = Long.parseLong(st.nextToken());
            long b = st.hasMoreTokens() ? Long.parseLong(st.nextToken()) : 0;
            System.out.println(a + b);
        }
    }
}
`,
  PAS: `program Solution;
var
    a, b: int64;
begin
    if not eof then
    begin
        readln(a, b);
        writeln(a + b);
    end;
end.
`,
  PP: `program Solution;
var
    a, b: int64;
begin
    if not eof then
    begin
        readln(a, b);
        writeln(a + b);
    end;
end.
`,
};

export const QUICK_TEMPLATES: QuickTemplateItem[] = [
  {
    id: 'cpp-cp',
    labelKey: 'ide.tpl_cpp_cp',
    language: 'CPP14',
    defaultFilename: 'main.cpp',
    code: `#include <bits/stdc++.h>
using namespace std;

using ll = long long;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);

    int t = 1;
    // cin >> t;
    while (t--) {
        ll a, b;
        if (cin >> a >> b) {
            cout << (a + b) << '\\n';
        }
    }
    return 0;
}
`,
  },
  {
    id: 'py-fast',
    labelKey: 'ide.tpl_py_fast',
    language: 'PY3',
    defaultFilename: 'main.py',
    code: DEFAULT_CODE_TEMPLATES.PY3,
  },
  {
    id: 'java-br',
    labelKey: 'ide.tpl_java_br',
    language: 'JAVA',
    defaultFilename: 'Main.java',
    code: DEFAULT_CODE_TEMPLATES.JAVA,
  },
  {
    id: 'c11-std',
    labelKey: 'ide.tpl_c11',
    language: 'C11',
    defaultFilename: 'main.c',
    code: DEFAULT_CODE_TEMPLATES.C11,
  },
  {
    id: 'pascal-std',
    labelKey: 'ide.tpl_pascal',
    language: 'PAS',
    defaultFilename: 'main.pas',
    code: DEFAULT_CODE_TEMPLATES.PAS,
  },
];

export function defaultFilenameForLanguage(lang: string): string {
  const upper = lang.toUpperCase();
  if (upper === 'JAVA') return 'Main.java';
  if (upper.startsWith('PY')) return 'main.py';
  if (upper === 'C11' || upper === 'C') return 'main.c';
  if (upper === 'PAS') return 'main.pas';
  if (upper === 'PP') return 'main.pp';
  return 'main.cpp';
}

export function detectLanguageFromFilename(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.py')) return 'PY3';
  if (lower.endsWith('.java')) return 'JAVA';
  if (lower.endsWith('.pas')) return 'PAS';
  if (lower.endsWith('.pp')) return 'PP';
  if (lower.endsWith('.c')) return 'C11';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx')) return 'CPP14';
  return null;
}

export interface DiffLineRow {
  lineNo: number;
  expectedLine: string | null;
  actualLine: string | null;
  expectedRawLine: string | null;
  actualRawLine: string | null;
  kind: 'equal' | 'changed' | 'missing' | 'extra';
  trailingWhitespaceChanged: boolean;
}

export function normalizeLinesForDiff(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/g, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

export function computeLineDiff(expected: string, actual: string): {
  exactMatch: boolean;
  trailingWhitespaceDiff: boolean;
  rows: DiffLineRow[];
} {
  const rawExpLines = expected.replace(/\r\n/g, '\n').split('\n');
  const rawActLines = actual.replace(/\r\n/g, '\n').split('\n');
  const expLines = normalizeLinesForDiff(expected);
  const actLines = normalizeLinesForDiff(actual);
  const maxLen = Math.max(expLines.length, actLines.length);
  const rows: DiffLineRow[] = [];
  let exactMatch = expLines.length === actLines.length;
  let trailingWhitespaceDiff = false;

  for (let i = 0; i < maxLen; i++) {
    const eLine = i < expLines.length ? expLines[i] : null;
    const aLine = i < actLines.length ? actLines[i] : null;
    const eRaw = i < rawExpLines.length ? rawExpLines[i] : null;
    const aRaw = i < rawActLines.length ? rawActLines[i] : null;
    let kind: DiffLineRow['kind'] = 'equal';
    if (eLine === null && aLine !== null) {
      kind = 'extra';
      exactMatch = false;
    } else if (eLine !== null && aLine === null) {
      kind = 'missing';
      exactMatch = false;
    } else if (eLine !== aLine) {
      kind = 'changed';
      exactMatch = false;
    }
    const trailingWhitespaceChanged = kind === 'equal' && eRaw !== null && aRaw !== null && eRaw !== aRaw;
    if (trailingWhitespaceChanged) {
      trailingWhitespaceDiff = true;
    }
    rows.push({
      lineNo: i + 1,
      expectedLine: eLine,
      actualLine: aLine,
      expectedRawLine: eRaw,
      actualRawLine: aRaw,
      kind,
      trailingWhitespaceChanged,
    });
  }

  return { exactMatch, trailingWhitespaceDiff, rows };
}

/**
 * Extracts real sample testcases from problem metadata or fallback `:::sample` / paired
 * ```` ```input ```` + ```` ```output ```` blocks inside markdown sections.
 */
export function extractProblemSampleTestCases(
  problem: {
    samples?: { input: string; output: string }[];
    description?: string;
    input_format?: string;
    output_format?: string;
    notes?: string;
  } | null,
  testPrefix = 'Test',
): IdeTestCase[] {
  if (!problem) {
    return [{ id: 'tc-1', name: `${testPrefix} 1`, input: '', expected: '', isSample: false }];
  }

  const collected: { input: string; output: string }[] = [];
  const seen = new Set<string>();
  const pushUnique = (input: string, output: string) => {
    const key = `${input}\u0000${output}`;
    if (seen.has(key)) return;
    seen.add(key);
    collected.push({ input, output });
  };

  if (Array.isArray(problem.samples)) {
    for (const s of problem.samples) {
      pushUnique(String(s.input ?? ''), String(s.output ?? ''));
    }
  }

  if (collected.length === 0) {
    const markdownSources = [
      problem.description || '',
      problem.input_format || '',
      problem.output_format || '',
      problem.notes || '',
    ];
    for (const src of markdownSources) {
      if (!src) continue;
      for (const blk of parseMarkdownBlocks(src)) {
        if (blk.type === 'sample') {
          pushUnique(blk.input, blk.output);
        }
      }
    }
  }

  if (collected.length === 0) {
    return [{ id: 'tc-1', name: `${testPrefix} 1`, input: '', expected: '', isSample: false }];
  }

  return collected.slice(0, MAX_IDE_TESTCASES).map((s, idx) => ({
    id: `sample-${idx + 1}`,
    name: `${testPrefix} ${idx + 1}`,
    input: s.input,
    expected: s.output,
    isSample: true,
  }));
}

export async function executeSingleIdeRun(params: {
  token: string;
  language: string;
  code: string;
  activeTest: IdeTestCase;
  problemCode?: string;
  timeLimit?: number;
  memoryLimit?: number;
}): Promise<{ ok: true; result: CaseExecutionResult } | { ok: false; error: string }> {
  const payload: Record<string, unknown> = {
    language: params.language,
    code: params.code,
    input: params.activeTest.input,
  };
  if (params.problemCode) {
    payload.problem_code = params.problemCode;
  } else {
    if (typeof params.timeLimit === 'number') payload.time_limit = params.timeLimit;
    if (typeof params.memoryLimit === 'number') payload.memory_limit = params.memoryLimit;
  }

  const res = await fetch('/api/v2/ide/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: typeof data.error === 'string' ? data.error : 'Execution failed' };
  }

  const timeMs =
    typeof data.time_ms === 'number'
      ? data.time_ms
      : Math.round((Number(data.time_used) || 0) * 1000);
  const memoryKb =
    typeof data.memory_kb === 'number'
      ? data.memory_kb
      : Number(data.memory_used) || 0;
  const stdout = String(data.stdout ?? '');
  const matched =
    params.activeTest.expected.trim().length > 0
      ? computeLineDiff(params.activeTest.expected, stdout).exactMatch
      : undefined;

  return {
    ok: true,
    result: {
      status: String(data.status || 'OK'),
      stdout,
      stderr: String(data.stderr ?? ''),
      compile_output: String(data.compile_output ?? ''),
      time_used: Number(data.time_used) || timeMs / 1000,
      memory_used: Number(data.memory_used) || memoryKb,
      time_ms: timeMs,
      memory_kb: memoryKb,
      exit_code: typeof data.exit_code === 'number' ? data.exit_code : 0,
      applied_time_limit: Number(data.applied_time_limit) || params.timeLimit || 2,
      applied_memory_limit: Number(data.applied_memory_limit) || params.memoryLimit || 256,
      matched,
    },
  };
}

export async function executeBatchIdeRun(params: {
  token: string;
  language: string;
  code: string;
  testcases: IdeTestCase[];
  problemCode?: string;
  timeLimit?: number;
  memoryLimit?: number;
}): Promise<
  { ok: true; results: Record<string, CaseExecutionResult>; batchStatus: string } | { ok: false; error: string }
> {
  const payload: Record<string, unknown> = {
    language: params.language,
    code: params.code,
    tests: params.testcases.slice(0, MAX_IDE_TESTCASES).map((tc) => ({
      id: tc.id,
      input: tc.input,
      expected: tc.expected.length > 0 ? tc.expected : undefined,
    })),
  };
  if (params.problemCode) {
    payload.problem_code = params.problemCode;
  } else {
    if (typeof params.timeLimit === 'number') payload.time_limit = params.timeLimit;
    if (typeof params.memoryLimit === 'number') payload.memory_limit = params.memoryLimit;
  }

  const res = await fetch('/api/v2/ide/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    return { ok: false, error: typeof data.error === 'string' ? data.error : 'Execution failed' };
  }

  const resultsMap: Record<string, CaseExecutionResult> = {};
  if (Array.isArray(data.results)) {
    data.results.forEach((rawItem: unknown, idx: number) => {
      const item = (rawItem || {}) as Record<string, unknown>;
      const tc = params.testcases[idx];
      const tcId = String(item.id || tc?.id || `tc-${idx}`);
      const timeMs =
        typeof item.time_ms === 'number'
          ? item.time_ms
          : Math.round((Number(item.time_used) || 0) * 1000);
      const memoryKb =
        typeof item.memory_kb === 'number'
          ? item.memory_kb
          : Number(item.memory_used) || 0;
      const stdout = String(item.stdout ?? '');
      const computedMatched =
        typeof item.matched === 'boolean'
          ? item.matched
          : tc && tc.expected.trim().length > 0
            ? computeLineDiff(tc.expected, stdout).exactMatch
            : undefined;

      resultsMap[tcId] = {
        status: String(item.status || 'OK'),
        stdout,
        stderr: String(item.stderr ?? ''),
        compile_output: String(item.compile_output ?? data.compile_output ?? ''),
        time_used: Number(item.time_used) || timeMs / 1000,
        memory_used: Number(item.memory_used) || memoryKb,
        time_ms: timeMs,
        memory_kb: memoryKb,
        exit_code: typeof item.exit_code === 'number' ? item.exit_code : 0,
        applied_time_limit: Number(data.applied_time_limit) || params.timeLimit || 2,
        applied_memory_limit: Number(data.applied_memory_limit) || params.memoryLimit || 256,
        matched: computedMatched,
      };
    });
  }

  return {
    ok: true,
    results: resultsMap,
    batchStatus: String(data.status || 'OK'),
  };
}

export interface DiagnosticLocation {
  line: number;
  col?: number;
  severity: 'error' | 'warning';
  rawLine: string;
}

const GCC_OR_JAVA_DIAG_RE = /^(?:code\.cpp|code\.c|Main\.java|[A-Za-z0-9_.-]+\.(?:cpp|c|java)):(\d+)(?::(\d+))?:\s*(fatal error|error|warning|note)?/i;
const PYTHON_DIAG_RE = /File\s+"[^"]+",\s+line\s+(\d+)/i;
const PASCAL_DIAG_RE = /^[A-Za-z0-9_.-]+\.(?:pas|pp)\((\d+),(\d+)\)\s*(Fatal|Error|Warning|Note)?/i;

export function parseDiagnosticLocations(outputText: string): DiagnosticLocation[] {
  if (!outputText) return [];
  const results: DiagnosticLocation[] = [];
  const seen = new Set<string>();

  for (const rawLine of outputText.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    let line: number | undefined;
    let col: number | undefined;
    let severity: 'error' | 'warning' = 'error';

    const gMatch = trimmed.match(GCC_OR_JAVA_DIAG_RE);
    if (gMatch) {
      line = Number(gMatch[1]);
      col = gMatch[2] ? Number(gMatch[2]) : undefined;
      if (gMatch[3] && /warning|note/i.test(gMatch[3])) severity = 'warning';
    } else {
      const pMatch = trimmed.match(PYTHON_DIAG_RE);
      if (pMatch) {
        line = Number(pMatch[1]);
      } else {
        const fpcMatch = trimmed.match(PASCAL_DIAG_RE);
        if (fpcMatch) {
          line = Number(fpcMatch[1]);
          col = Number(fpcMatch[2]);
          if (fpcMatch[3] && /warning|note/i.test(fpcMatch[3])) severity = 'warning';
        }
      }
    }

    if (line && Number.isFinite(line) && line >= 1) {
      const key = `${line}:${col ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ line, col, severity, rawLine: trimmed });
      }
    }
  }

  return results;
}
