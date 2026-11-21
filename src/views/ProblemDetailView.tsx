import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Send, ArrowLeft, Clock, HardDrive, Award } from 'lucide-react';

interface ProblemDetail {
  code: string;
  name: string;
  description: string;
  points: number;
  time_limit: number;
  memory_limit: number;
}

export const ProblemDetailView: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const [sourceCode, setSourceCode] = useState('');
  const [language, setLanguage] = useState('CPP20');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);

  useEffect(() => {
    if (!code) return;
    fetch(`/api/v2/problem/${code}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setProblem(d.data);
      });
  }, [code]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceCode.trim()) return;
    setSubmitting(true);

    // Simulate submission
    setTimeout(() => {
      setSubmitting(false);
      setSubmittedId(Math.floor(Math.random() * 1000) + 1);
    }, 600);
  };

  if (!problem) {
    return (
      <div className="py-12 text-center text-slate-400">
        Loading problem details for <span className="font-mono text-white">{code}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6 py-6">
      <Link to="/problems" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition">
        <ArrowLeft className="w-4 h-4" />
        Back to Problems
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Statement */}
        <div className="lg:col-span-2 space-y-6">
          <div className="border-b border-slate-800 pb-4">
            <h1 className="text-3xl font-extrabold text-white tracking-tight">{problem.name}</h1>
            <div className="flex items-center gap-4 mt-2 text-xs font-mono text-slate-400">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                {problem.time_limit}s
              </span>
              <span className="flex items-center gap-1">
                <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                {Math.round(problem.memory_limit / 1024)}MB
              </span>
              <span className="flex items-center gap-1 text-amber-400 font-semibold">
                <Award className="w-3.5 h-3.5" />
                {problem.points} pts
              </span>
            </div>
          </div>

          <div className="prose prose-invert max-w-none text-slate-300 whitespace-pre-wrap leading-relaxed text-sm">
            {problem.description}
          </div>
        </div>

        {/* Right: Submit Box */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-rose-500" />
              Submit Solution
            </h3>

            {submittedId && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-400">
                Submission registered! ID: #{submittedId}.
                <Link to="/submissions" className="block mt-1 font-semibold underline">
                  View Live Status &rarr;
                </Link>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
                >
                  <option value="CPP20">C++20 (GCC 13)</option>
                  <option value="PY3">Python 3.12</option>
                  <option value="RUST">Rust 1.100.0</option>
                  <option value="JAVA">Java 21</option>
                  <option value="C">C (GCC 13)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Source Code
                </label>
                <textarea
                  rows={10}
                  value={sourceCode}
                  onChange={(e) => setSourceCode(e.target.value)}
                  placeholder="// Write your solution here..."
                  className="w-full font-mono text-xs bg-slate-950 border border-slate-800 rounded-lg p-3 text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-semibold transition active:scale-[0.97]"
              >
                {submitting ? 'Submitting...' : 'Submit to Judge'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
