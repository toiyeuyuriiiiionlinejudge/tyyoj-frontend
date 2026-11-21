import React from 'react';
import { Info, GitFork, Shield, Heart } from 'lucide-react';

export const AboutView: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto py-8 space-y-8">
      <div className="space-y-3">
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
          <Info className="w-8 h-8 text-rose-500" />
          About TYYOJ &amp; Upstream Credits
        </h1>
        <p className="text-slate-400 text-sm">
          Architecture, governance, licensing, and mandatory upstream credits.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <GitFork className="w-5 h-5 text-rose-400" />
          Upstream Attribution &amp; Lineage
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          <strong>Toi Yêu Yuriiiii Online Judge (TYYOJ)</strong> is an enterprise-grade competitive programming judge
          platform engineered from the ground up as a modern multi-repository Rust + React 19 rewrite of:
        </p>
        <ul className="list-disc pl-5 text-sm text-slate-400 space-y-2">
          <li>
            <strong className="text-white">Vietnam Online Judge (VNOJ)</strong> — Developed by VNOI-Admin and the Vietnam
            Olympiad in Informatics Community (<a href="https://github.com/vnoi-admin/oj" className="text-rose-400 underline">vnoi-admin/oj</a>).
          </li>
          <li>
            <strong className="text-white">DMOJ Online Judge &amp; Judge Server</strong> — Developed by DMOJ Contributors
            (<a href="https://github.com/DMOJ/online-judge" className="text-rose-400 underline">DMOJ/online-judge</a>).
          </li>
        </ul>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-emerald-400" />
          Licensing &amp; Legal Notice
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          TYYOJ is licensed under the <strong>GNU Affero General Public License v3.0 (AGPL-3.0)</strong>.<br />
          Copyright &copy; 2026 toiyeuyuriiiiionlinejudge (<code className="text-rose-300">toiyeuyuriiiii</code> &amp; <code className="text-rose-300">nmkdeveloper</code>).
        </p>
      </div>
    </div>
  );
};
