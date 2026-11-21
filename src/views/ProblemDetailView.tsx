import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Send, ArrowLeft, Clock, HardDrive, Award, Copy, Check, ShieldAlert } from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { MathMarkdown } from '../components/MathMarkdown';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

interface ProblemDetail {
  code: string;
  name: string;
  description: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  is_public: boolean;
}

export const ProblemDetailView: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const { token } = useAuth();
  const { resolvedTheme } = useTheme();

  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [sourceCode, setSourceCode] = useState('// Enter your solution here\n#include <iostream>\nusing namespace std;\n\nint main() {\n    int a, b;\n    if (cin >> a >> b) {\n        cout << a + b << endl;\n    }\n    return 0;\n}\n');
  const [language, setLanguage] = useState('CPP14');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [copiedSample, setCopiedSample] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    setIsForbidden(false);
    setErrorMsg(null);

    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch(`/api/v2/problem/${code}`, { headers })
      .then(async (res) => {
        if (res.status === 403 || res.status === 401) {
          setIsForbidden(true);
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (d && d.data) {
          setProblem(d.data);
        }
      })
      .catch(() => {
        setErrorMsg('Failed to load problem statement');
      });
  }, [code, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setErrorMsg('Please sign in to access this feature.');
      return;
    }
    if (!sourceCode.trim() || !code) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      const res = await fetch('/api/v2/submissions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          problem_code: code,
          language,
          source_code: sourceCode,
        }),
      });

      const data = await res.json();
      if (res.ok && data.submission_id) {
        setSubmittedId(data.submission_id);
      } else {
        setErrorMsg(data.error || 'Invalid request. Please check your input and try again.');
      }
    } catch (_) {
      setErrorMsg('An unexpected server error occurred. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySample = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSample(id);
    setTimeout(() => setCopiedSample(null), 2000);
  };

  if (isForbidden) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-zinc-100 mb-3">
          403 Forbidden — Private Problem
        </h1>
        <p className="text-slate-600 dark:text-zinc-400 mb-8 max-w-md mx-auto">
          This problem is private. You do not have permission to view this problem statement.
        </p>
        <Link
          to="/problems"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Return to Problems
        </Link>
      </div>
    );
  }

  if (!problem) {
    return (
      <div className="py-12 text-center text-slate-500 dark:text-zinc-400">
        Loading problem details for <span className="font-mono text-slate-700 dark:text-zinc-200">{code}</span>...
      </div>
    );
  }

  const getLanguageExtension = () => {
    if (language.startsWith('PY')) return [python()];
    return [cpp()];
  };

  return (
    <div className="space-y-6 py-6">
      <Link to="/problems" className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition">
        <ArrowLeft className="w-4 h-4" />
        Back to Problems
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Statement with Offline KaTeX MathMarkdown */}
        <div className="lg:col-span-2 space-y-6">
          <div className="border-b border-slate-200 dark:border-zinc-800 pb-4">
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-zinc-100 tracking-tight">{problem.name}</h1>
            <div className="flex items-center gap-4 mt-2 text-xs font-mono text-slate-500 dark:text-zinc-400">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                {problem.time_limit}s
              </span>
              <span className="flex items-center gap-1">
                <HardDrive className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                {Math.round(problem.memory_limit / 1024)}MB
              </span>
              <span className="flex items-center gap-1 text-amber-500 dark:text-amber-400 font-semibold">
                <Award className="w-3.5 h-3.5" />
                {problem.points} pts
              </span>
              {!problem.is_public && (
                <span className="px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-sans font-medium text-[11px]">
                  Private
                </span>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800 rounded-xl p-6 shadow-sm">
            <MathMarkdown content={problem.description} />
          </div>

          {/* Sample test cases section */}
          <div className="space-y-4 pt-2">
            <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100">Sample Tests</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">Sample Input</span>
                  <button
                    onClick={() => handleCopySample("1 2", "sample-in-1")}
                    className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition cursor-pointer"
                    title="Copy input"
                  >
                    {copiedSample === 'sample-in-1' ? <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <pre className="font-mono text-sm text-slate-900 dark:text-zinc-200 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-900 p-2.5 rounded-lg overflow-x-auto">1 2</pre>
              </div>

              <div className="border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">Sample Output</span>
                  <button
                    onClick={() => handleCopySample("3", "sample-out-1")}
                    className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 transition cursor-pointer"
                    title="Copy output"
                  >
                    {copiedSample === 'sample-out-1' ? <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <pre className="font-mono text-sm text-slate-900 dark:text-zinc-200 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-900 p-2.5 rounded-lg overflow-x-auto">3</pre>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Code Editor & Submission Box */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 space-y-4 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Send className="w-4 h-4 text-rose-500" />
              Submit Solution
            </h3>

            {submittedId && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
                Submission registered! ID: #{submittedId}.
                <Link to="/submissions" className="block mt-1 font-semibold underline">
                  View Live Status &rarr;
                </Link>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-400">
                {errorMsg}
              </div>
            )}

            {!token && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
                You are currently browsing as a guest. Please <Link to="/login" className="underline font-bold">sign in</Link> to submit your solution.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">Programming Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
                >
                  <option value="CPP14">C++14 (GCC 14)</option>
                  <option value="C11">C11 (GCC 14)</option>
                  <option value="PAS">Free Pascal (.pas)</option>
                  <option value="PP">Free Pascal (.pp)</option>
                  <option value="PY3">Python 3 (3.13)</option>
                  <option value="JAVA">Java 21 (OpenJDK)</option>
                  <option value="CPP20">C++20 (GCC 14)</option>
                  <option value="C">C (GCC 14)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">Source Code</label>
                <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-zinc-800 text-sm">
                  <CodeMirror
                    value={sourceCode}
                    height="280px"
                    theme={resolvedTheme === 'dark' ? oneDark : 'light'}
                    extensions={getLanguageExtension()}
                    onChange={(val) => setSourceCode(val)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !sourceCode.trim() || !token}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-600/20 transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Evaluating Code...' : !token ? 'Sign In to Submit' : 'Submit Code'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
