import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, Trophy, Zap, Terminal, ShieldCheck, ArrowRight } from 'lucide-react';

export const HomeView: React.FC = () => {
  const [stats, setStats] = useState({ problems: 2, users: 2, submissions: 0 });

  useEffect(() => {
    fetch('/api/v2/problems')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setStats((s) => ({ ...s, problems: d.data.length }));
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-16 py-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-b from-slate-800/40 via-slate-900/60 to-slate-950 p-8 sm:p-14">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-400">
            <Zap className="w-3.5 h-3.5" />
            <span>Next-Gen Online Judge Architecture</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Toi Yêu Yuriiiii <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300">
              Online Judge (TYYOJ)
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
            A high-performance, full-stack multi-repository competitive programming platform written in
            Rust, React 19, Socket.IO, and Linux seccomp sandboxing. Rewritten from the Vietnam Online Judge
            and DMOJ codebase.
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
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-700/80 transition active:scale-[0.97]"
            >
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Active Contests</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
            <Terminal className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-white">Sub-Millisecond Rust Engine</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            High-throughput Axum backend combined with a dedicated Linux ptrace and seccomp-bpf sandbox executing untrusted code safely.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <Zap className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-white">Live Socket.IO Streaming</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Real-time testcase verdict streaming, instantaneous judge status updates, and interactive live scoreboards with freeze support.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-bold text-white">100% Offline &amp; Zero CDN</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Completely self-contained frontend with bundled fonts, KaTeX styles, icons, and CodeMirror 6 editor without relying on any external CDNs.
          </p>
        </div>
      </section>
    </div>
  );
};
