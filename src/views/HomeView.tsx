import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, Trophy, Terminal, ShieldCheck, ArrowRight, BookOpen, CheckCircle, Sparkles, Flame } from 'lucide-react';

interface ProblemPreview {
  code: string;
  name: string;
  points: number;
  time_limit: number;
}

export const HomeView: React.FC = () => {
  const [stats, setStats] = useState({ problems: 2, users: 2, submissions: 0 });
  const [featured, setFeatured] = useState<ProblemPreview[]>([]);

  useEffect(() => {
    fetch('/api/v2/problems')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) {
          setStats((s) => ({ ...s, problems: d.data.length }));
          setFeatured(d.data.slice(0, 3));
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-16 py-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-slate-100 via-white to-slate-50 dark:from-slate-800/40 dark:via-slate-900/60 dark:to-slate-950 p-8 sm:p-14 shadow-sm">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-600 dark:text-rose-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Competitive Programming &amp; Informatics Olympiad Training</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
            Master Algorithms. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 dark:from-rose-400 dark:via-pink-400 dark:to-amber-300">
              Compete on TYYOJ.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong>Toi Yêu Yuriiiii Online Judge (TYYOJ)</strong> is an automated competitive programming
            platform built for students, competitive programmers, and olympiad competitors to practice problem solving,
            train for ICPC and International Olympiads in Informatics (IOI), and compete in live rated rounds.
          </p>

          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              to="/problems"
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-600/30 hover:bg-rose-500 transition active:scale-[0.97]"
            >
              <span>Explore Problems</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/contests"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80 shadow-sm transition active:scale-[0.97]"
            >
              <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              <span>Rated Contests</span>
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <BookOpen className="w-4 h-4" />
              <span>Rules &amp; Guide</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick-Start Guide */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Terminal className="w-6 h-6 text-rose-500" />
            Quick-Start Guide for Contestants
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">Follow these four simple steps to begin your journey on TYYOJ</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold flex items-center justify-center font-mono">
              1
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">Create an Account</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Register your handle to track solved problems, submit solutions, earn rating points, and join organizations.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center font-mono">
              2
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">Choose a Problem</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Browse the archive filtered by difficulty, topic tags, and points. Read statements formatted with clear mathematical equations.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center font-mono">
              3
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">Code &amp; Submit</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Write your algorithm in C++, Python, or other standard languages. Submit directly and observe real-time evaluation per testcase.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center font-mono">
              4
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">Compete in Contests</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Register for scheduled rated rounds, solve problems under time pressure, and climb the national and international leaderboards.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Problems & Active Competitions */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-rose-500" />
              Featured Challenges
            </h3>
            <Link to="/problems" className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-500 font-medium">
              View All &rarr;
            </Link>
          </div>
          <div className="space-y-3">
            {featured.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 text-xs text-slate-500 dark:text-slate-400 text-center shadow-sm">
                Loading problem archive...
              </div>
            ) : (
              featured.map((p) => (
                <Link
                  key={p.code}
                  to={`/problem/${p.code}`}
                  className="block p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 transition shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-slate-200 text-sm">{p.name}</h4>
                      <span className="font-mono text-xs text-slate-500">{p.code}</span>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      {p.points} pts
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              Contest Formats
            </h3>
            <Link to="/contests" className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-500 font-medium">
              Browse Rounds &rarr;
            </Link>
          </div>
          <div className="space-y-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-200">ICPC Collegiate Rules</span>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">Binary + Penalty</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">Solve problems in any order with time elapsed and 20-minute penalties per incorrect attempt.</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-200">IOI Olympiad Rules</span>
                <span className="text-xs font-mono text-blue-600 dark:text-blue-400">Subtask Bundles</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">Score partial credit across grouped subtasks with minimum testcase aggregation and no time penalty.</p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-200">TYYOJ Standard &amp; AtCoder</span>
                <span className="text-xs font-mono text-rose-600 dark:text-rose-400">Dynamic Elo</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">Rated rounds with Bayesian MMR rating adjustments and frozen leaderboards during the final hour.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <CheckCircle className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Automated Judging</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Strictly controlled execution environment measuring execution time to the millisecond and peak memory consumption accurately.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Trophy className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Live Real-Time Standings</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Interactive leaderboards with instant submission status, testcase progress indicators, and automatic score re-evaluations.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 space-y-3 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Academic Integrity</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Fair play policies, automated plagiarism checks, and sandboxed test execution ensuring an honest competitive environment.
          </p>
        </div>
      </section>
    </div>
  );
};
