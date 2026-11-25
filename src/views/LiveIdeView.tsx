import React, { useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { Play, RotateCcw, Copy, Check, Clock, Cpu, Terminal, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';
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

  const initialLang = user?.default_language && DEFAULT_CODE_TEMPLATES[user.default_language]
    ? user.default_language
    : 'CPP14';
  const [language, setLanguage] = useState<string>(initialLang);
  const [code, setCode] = useState<string>(DEFAULT_CODE_TEMPLATES[initialLang] || DEFAULT_CODE_TEMPLATES.CPP14);
  const [stdin, setStdin] = useState<string>('12 30');
  const [timeLimit, setTimeLimit] = useState<number>(2.0);
  const [memoryLimit, setMemoryLimit] = useState<number>(256);

  useEffect(() => {
    const def = user?.default_language;
    if (def && DEFAULT_CODE_TEMPLATES[def] && Object.values(DEFAULT_CODE_TEMPLATES).includes(code)) {
      setLanguage(def);
      setCode(DEFAULT_CODE_TEMPLATES[def]);
    }
  }, [user?.default_language]);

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

  const [copied, setCopied] = useState<boolean>(false);

  const handleLanguageChange = (newLang: string) => {
    setLanguage(newLang);
    if (!code || Object.values(DEFAULT_CODE_TEMPLATES).includes(code)) {
      setCode(DEFAULT_CODE_TEMPLATES[newLang] || '');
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
        setErrorMsg(data.error || 'Failed to run code');
      } else {
        setResult(data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Network error occurred');
    } finally {
      setRunning(false);
    }
  };

  const handleCopyOutput = () => {
    if (!result?.stdout) return;
    navigator.clipboard.writeText(result.stdout);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getVerdictBadge = (verdict: string) => {
    switch (verdict) {
      case 'OK':
      case 'AC':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            OK (Accepted)
          </span>
        );
      case 'CE':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            CE (Compile Error)
          </span>
        );
      case 'TLE':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
            TLE (Time Limit Exceeded)
          </span>
        );
      case 'MLE':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
            MLE (Memory Limit Exceeded)
          </span>
        );
      case 'RTE':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            RTE (Runtime Error)
          </span>
        );
      case 'OLE':
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
            OLE (Output Limit Exceeded)
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">
            {verdict}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              <Terminal className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">{t('ide.title')}</h1>
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('ide.subtitle')}</p>
            </div>
          </div>
        </div>

        {/* Language selector & run button */}
        <div className="flex items-center gap-3">
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-semibold text-slate-800 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
          >
            <option value="CPP14">C++14 (GCC 14)</option>
            <option value="C11">C11 (GCC 14)</option>
            <option value="PAS">Free Pascal (.pas)</option>
            <option value="PP">Free Pascal (.pp)</option>
            <option value="PY3">Python 3 (3.12)</option>
            <option value="JAVA">Java 21 (OpenJDK)</option>
          </select>

          <button
            onClick={handleRun}
            disabled={running || !code.trim() || !token}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-semibold text-sm shadow-md shadow-rose-600/20 transition active:scale-[0.98] cursor-pointer"
          >
            <Play className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
            <span>{running ? t('ide.running') : !token ? t('auth.signin') : t('ide.run')}</span>
          </button>
        </div>
      </div>

      {!token && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{t('auth.signin')} to execute code with the isolated Live IDE container runner.</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Grid: Code Editor on Left, Stdin/Stdout on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editor Area (8 cols) */}
        <div className="lg:col-span-7 flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {language} Source Code
            </span>
            <button
              onClick={() => setCode(DEFAULT_CODE_TEMPLATES[language] || '')}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 transition cursor-pointer"
              title="Reset template"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
            <CodeMirror
              value={code}
              height="520px"
              theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
              extensions={getLanguageExtension()}
              onChange={(val) => setCode(val)}
            />
          </div>

          {/* Limits Controls */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                {t('ide.time_limit')}: <span className="text-rose-600 dark:text-rose-400 font-bold">{timeLimit}s</span>
              </label>
              <input
                type="range"
                min="0.5"
                max="5.0"
                step="0.5"
                value={timeLimit}
                onChange={(e) => setTimeLimit(parseFloat(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                {t('ide.memory_limit')}: <span className="text-rose-600 dark:text-rose-400 font-bold">{memoryLimit} MB</span>
              </label>
              <input
                type="range"
                min="16"
                max="512"
                step="16"
                value={memoryLimit}
                onChange={(e) => setMemoryLimit(parseInt(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>
          </div>
        </div>

        {/* Stdin & Stdout Panels (5 cols) */}
        <div className="lg:col-span-5 flex flex-col space-y-4">
          {/* Stdin */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {t('ide.stdin')}
            </label>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={4}
              placeholder="Provide standard input here..."
              className="w-full rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 font-mono text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500 resize-y"
            />
          </div>

          {/* Execution Result & Stdout */}
          <div className="flex-1 flex flex-col space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                {t('ide.stdout')}
              </label>
              {result && (
                <button
                  onClick={handleCopyOutput}
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 transition cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            {result ? (
              <div className="space-y-3">
                {/* Metrics header */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{t('ide.verdict')}:</span>
                    {getVerdictBadge(result.status)}
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono text-slate-600 dark:text-zinc-300">
                    <span className="flex items-center gap-1" title={t('ide.runtime')}>
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {result.time_used.toFixed(2)}s / {result.applied_time_limit}s
                    </span>
                    <span className="flex items-center gap-1" title={t('ide.memory')}>
                      <Cpu className="w-3.5 h-3.5 text-slate-400" />
                      {(result.memory_used / 1024).toFixed(1)}MB / {result.applied_memory_limit}MB
                    </span>
                  </div>
                </div>

                {/* Stdout display */}
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 font-mono text-xs overflow-x-auto min-h-[140px] max-h-[220px]">
                  {result.stdout ? (
                    <pre className="text-slate-900 dark:text-zinc-100 whitespace-pre-wrap">{result.stdout}</pre>
                  ) : (
                    <span className="text-slate-400 italic">(stdout empty)</span>
                  )}
                </div>

                {/* Stderr display (if any) */}
                {result.stderr && (
                  <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3.5 font-mono text-xs overflow-x-auto max-h-[180px]">
                    <div className="text-[11px] font-bold uppercase text-rose-500 mb-1">{t('ide.stderr')}</div>
                    <pre className="text-rose-600 dark:text-rose-400 whitespace-pre-wrap">{result.stderr}</pre>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/50 text-slate-400 text-sm">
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
