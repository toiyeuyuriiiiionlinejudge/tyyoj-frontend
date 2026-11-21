import React from 'react';
import { Info, GitFork, Shield, Sparkles } from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';

export const AboutView: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto py-8 space-y-8">
      <div className="space-y-3">
        <h1 className="text-3xl font-extrabold text-zinc-100 flex items-center gap-2">
          <Info className="w-8 h-8 text-rose-500" />
          About TYYOJ &amp; Upstream Credits
        </h1>
        <p className="text-zinc-400 text-sm">
          Architecture, governance, licensing, and mandatory upstream credits.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-4">
        <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
          <GitFork className="w-5 h-5 text-rose-400" />
          Upstream Attribution &amp; Lineage
        </h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          <strong>Toi Yêu Yuriiiii Online Judge (TYYOJ)</strong> is an enterprise-grade competitive programming judge
          platform engineered from the ground up as a modern multi-repository Rust + React 19 rewrite of:
        </p>
        <ul className="list-disc pl-5 text-sm text-zinc-400 space-y-2">
          <li>
            <strong className="text-zinc-100">Vietnam Online Judge (VNOJ)</strong> — Developed by VNOI-Admin and the Vietnam
            Olympiad in Informatics Community (<a href="https://github.com/vnoi-admin/oj" className="text-rose-400 underline">vnoi-admin/oj</a>).
          </li>
          <li>
            <strong className="text-zinc-100">DMOJ Online Judge &amp; Judge Server</strong> — Developed by DMOJ Contributors
            (<a href="https://github.com/DMOJ/online-judge" className="text-rose-400 underline">DMOJ/online-judge</a>).
          </li>
        </ul>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-4">
        <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-400" />
          Offline LaTeX &amp; Mathematical Typography
        </h2>
        <p className="text-sm text-zinc-400">
          TYYOJ renders complex mathematical formulas completely offline with zero external CDNs:
        </p>
        <div className="bg-zinc-950/60 p-4 rounded-xl border border-zinc-800/80">
          <MathMarkdown content={"Inline equation: $a^2 + b^2 = c^2$, and display formula:\n\n$$\\sum_{i=1}^n i = \\frac{n(n+1)}{2}$$\n\n$$\\lim_{x \\to \\infty} \\left(1 + \\frac{1}{x}\\right)^x = e$$"} />
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-4">
        <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-400" />
          Licensing &amp; Legal Notice
        </h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          TYYOJ is licensed under the <strong>GNU Affero General Public License v3.0 (AGPL-3.0)</strong>.<br />
          Copyright &copy; 2026 toiyeuyuriiiiionlinejudge (<code className="text-rose-300">toiyeuyuriiiii</code> &amp; <code className="text-rose-300">nmkdeveloper</code>).
        </p>
      </div>
    </div>
  );
};
