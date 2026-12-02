/**
 * @file Competitive programming templates, line-by-line Expected vs Actual diff helper,
 * and GCC/Python/Java/Pascal compiler diagnostic line parser for Live IDE.
 */

export interface QuickTemplateItem {
  id: string;
  labelKey: string;
  language: string;
  defaultFilename: string;
  code: string;
}

export const IDE_LANGUAGE_OPTIONS = [
  { value: 'CPP14', label: 'C++14 (GCC 14)', ext: 'cpp' },
  { value: 'C11', label: 'C11 (GCC 14)', ext: 'c' },
  { value: 'PY3', label: 'Python 3 (3.13)', ext: 'py' },
  { value: 'JAVA', label: 'Java 21 (OpenJDK)', ext: 'java' },
  { value: 'PAS', label: 'Free Pascal (.pas)', ext: 'pas' },
  { value: 'PP', label: 'Free Pascal (.pp)', ext: 'pp' },
] as const;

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
  kind: 'equal' | 'changed' | 'missing' | 'extra';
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
  rows: DiffLineRow[];
} {
  const expLines = normalizeLinesForDiff(expected);
  const actLines = normalizeLinesForDiff(actual);
  const maxLen = Math.max(expLines.length, actLines.length);
  const rows: DiffLineRow[] = [];
  let exactMatch = expLines.length === actLines.length;

  for (let i = 0; i < maxLen; i++) {
    const eLine = i < expLines.length ? expLines[i] : null;
    const aLine = i < actLines.length ? actLines[i] : null;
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
    rows.push({
      lineNo: i + 1,
      expectedLine: eLine,
      actualLine: aLine,
      kind,
    });
  }

  return { exactMatch, rows };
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
