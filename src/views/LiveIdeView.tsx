/**
 * @file Standalone sandboxed Live IDE workbench with Scenic Twilight Glass split panes,
 * custom stdin, compiler picker, configurable limits, and real-time output metrics.
 */

import React, { useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { Play, RotateCcw, Copy, Check, Clock, Cpu, Terminal, AlertCircle } from 'lucide-react';
import { VerdictBadge } from '../components/VerdictBadge';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { getCodeMirrorTheme } from '../utils/editorThemes';

const DEFAULT_CODE_TEMPLATES: Record<string, string> = {
  CPP14: `#include <iostream>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
    
    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << "\\n";
    }
    return 0;
}
`,
  C11: `#include <stdio.h>

int main() {
    long long a, b;
    if (scanf("%lld %lld", &a, &b) == 2) {
        printf("%lld\\n", a + b);
    }
    return 0;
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
  PY3: `import sys

def main():
    lines = sys.stdin.read().split()
    if len(lines) >= 2:
        a = int(lines[0])
        b = int(lines[1])
        print(a + b)

if __name__ == "__main__":
    main()
`,
  JAVA: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        if (sc.hasNextLong()) {
            long a = sc.nextLong();
            long b = sc.nextLong();
            System.out.println(a + b);
        }
    }
}
`,
};

export const LiveIdeView: React.FC = () => {
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();

  const preferredLang =
    user?.default_language && DEFAULT_CODE_TEMPLATES[user.default_language]
      ? user.default_language
      : 'CPP14';
  const [selectedLang, setSelectedLang] = useState<string | null>(null);
  const [customCode, setCustomCode] = useState<string | null>(null);
  const language = selectedLang ?? preferredLang;
  const code = customCode ?? (DEFAULT_CODE_TEMPLATES[language] || DEFAULT_CODE_TEMPLATES.CPP14);
  const setCode = (next: string) => setCustomCode(next);
  const [stdin, setStdin] = useState<string>('12 30');
  const [timeLimit, setTimeLimit] = useState<number>(2.0);
  const [memoryLimit, setMemoryLimit] = useState<number>(256);

  const [running, setRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    status: string;
    stdout: string;
    stderr: string;
    time_used: number;
    memory_used: number;
    applied_time_limit: number;
    applied_memory_limit: number;
  } | null>(null);

  const { isCopied, copy } = useCopyToClipboard(2000);
  const copied = isCopied('stdout');

  const handleLanguageChange = (newLang: string) => {
    setSelectedLang(newLang);
    if (customCode === null || Object.values(DEFAULT_CODE_TEMPLATES).includes(customCode)) {
      setCustomCode(DEFAULT_CODE_TEMPLATES[newLang] || '');
    }
  };

  const getLanguageExtension = () => {
    if (language.startsWith('CPP') || language.startsWith('C')) {
      return [cpp()];
    }
    if (language.startsWith('PY')) {
      return [python()];
    }
    return [];
  };

  const handleRun = async () => {
    if (!code.trim()) return;
    setRunning(true);
    setErrorMsg(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch('/api/v2/ide/run', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language,
          code,
          input: stdin,
          time_limit: Number(timeLimit),
          memory_limit: Number(memoryLimit),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || t('auth.invalid_request'));
      } else {
        setResult(data);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.server_error'));
    } finally {
      setRunning(false);
    }
  };

  const handleCopyOutput = () => {
    if (!result?.stdout) return;
    void copy(result.stdout, 'stdout');
  };

  return (
    <div className="space-y-6 py-4 sm:py-6">
      {/* Frosted IDE Header Bar */}
      <div className="rounded-2xl tyyoj-glass p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-pink-500/12 text-pink-600 dark:text-pink-300 border border-pink-500/25 shrink-0">
            <Terminal className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {t('ide.title')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">{t('ide.subtitle')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="tyyoj-select font-semibold"
          >
            <option value="CPP14">C++14 (GCC 14)</option>
            <option value="C11">C11 (GCC 14)</option>
            <option value="PAS">Free Pascal (.pas)</option>
            <option value="PP">Free Pascal (.pp)</option>
            <option value="PY3">Python 3 (3.13)</option>
            <option value="JAVA">Java 21 (OpenJDK)</option>
          </select>

          <button
            type="button"
            onClick={handleRun}
            disabled={running || !code.trim() || !token}
            className="tyyoj-btn-primary px-5"
          >
            <Play className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
            <span>{running ? t('ide.running') : !token ? t('auth.signin') : t('ide.run')}</span>
          </button>
        </div>
      </div>

      {!token && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-xs sm:text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {t('auth.signin')} {t('ide.signin_notice')}
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: CodeMirror Editor & Resource Sliders */}
        <div className="lg:col-span-7 min-w-0 flex flex-col space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {language} · {t('ide.source_label')}
            </span>
            <button
              type="button"
              onClick={() => setCode(DEFAULT_CODE_TEMPLATES[language] || '')}
              className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
              title={t('ide.reset')}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('ide.reset')}</span>
            </button>
          </div>

          <div className="rounded-2xl overflow-hidden tyyoj-glass">
            <CodeMirror
              value={code}
              height="520px"
              theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
              extensions={getLanguageExtension()}
              onChange={(val) => setCode(val)}
            />
          </div>

          <div className="p-4 rounded-2xl tyyoj-glass grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t('ide.time_limit')}:{' '}
                <span className="text-pink-600 dark:text-pink-300 font-bold tabular-nums-meta">
                  {timeLimit}s
                </span>
              </label>
              <input
                type="range"
                min="0.5"
                max="5.0"
                step="0.5"
                value={timeLimit}
                onChange={(e) => setTimeLimit(parseFloat(e.target.value))}
                className="w-full accent-pink-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {t('ide.memory_limit')}:{' '}
                <span className="text-pink-600 dark:text-pink-300 font-bold tabular-nums-meta">
                  {memoryLimit} MB
                </span>
              </label>
              <input
                type="range"
                min="16"
                max="512"
                step="16"
                value={memoryLimit}
                onChange={(e) => setMemoryLimit(parseInt(e.target.value, 10))}
                className="w-full accent-pink-500"
              />
            </div>
          </div>
        </div>

        {/* Right: Stdin & Stdout Panels */}
        <div className="lg:col-span-5 min-w-0 flex flex-col space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 px-1">
              {t('ide.stdin')}
            </label>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={5}
              placeholder={t('ide.stdin_placeholder')}
              className="w-full tyyoj-textarea font-mono text-sm resize-y rounded-2xl"
            />
          </div>

          <div className="flex-1 min-w-0 flex flex-col space-y-2">
            <div className="flex items-center justify-between px-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t('ide.stdout')}
              </label>
              {result && (
                <button
                  type="button"
                  onClick={handleCopyOutput}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? t('ide.copied') : t('ide.copy')}</span>
                </button>
              )}
            </div>

            {result ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl tyyoj-glass flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t('ide.verdict')}:
                    </span>
                    <VerdictBadge verdict={result.status} variant="pill" />
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums-meta text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1" title={t('ide.runtime')}>
                      <Clock className="w-3.5 h-3.5 text-sky-500" />
                      {result.time_used.toFixed(2)}s / {result.applied_time_limit}s
                    </span>
                    <span className="flex items-center gap-1" title={t('ide.memory')}>
                      <Cpu className="w-3.5 h-3.5 text-purple-500" />
                      {(result.memory_used / 1024).toFixed(1)}MB / {result.applied_memory_limit}MB
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl tyyoj-glass p-3.5 font-mono text-xs overflow-x-auto min-h-[160px] max-h-[260px]">
                  {result.stdout ? (
                    <pre className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap">{result.stdout}</pre>
                  ) : (
                    <span className="text-slate-400 italic">{t('ide.stdout_empty')}</span>
                  )}
                </div>

                {result.stderr && (
                  <div className="rounded-2xl border border-rose-500/25 bg-rose-500/8 p-3.5 font-mono text-xs overflow-x-auto max-h-[200px]">
                    <div className="text-[11px] font-bold uppercase text-rose-500 mb-1">
                      {t('ide.stderr')}
                    </div>
                    <pre className="text-rose-700 dark:text-rose-300 whitespace-pre-wrap">{result.stderr}</pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center rounded-2xl tyyoj-glass-subtle border-dashed text-slate-500 dark:text-slate-400 text-sm">
                <Terminal className="w-8 h-8 mb-2 opacity-50" />
                <span>{t('ide.empty_output')}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LiveIdeView;
