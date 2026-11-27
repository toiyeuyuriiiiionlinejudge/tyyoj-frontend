/**
 * @file Platform overview, verdict legend, compiler matrix, and open-source attribution page.
 */

import React from 'react';
import { Info, GitFork, Trophy, CheckCircle, HelpCircle, AlertTriangle } from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';

export const AboutView: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto py-8 space-y-10">
      {/* Page Title */}
      <div className="space-y-3">
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <Info className="w-8 h-8 text-rose-500" />
          About Toi Yêu Yuri Online Judge (TYYOJ)
        </h1>
        <p className="text-slate-500 dark:text-zinc-400 text-sm">
          Platform mission, contest formats, judging standards, academic integrity, and FAQ.
        </p>
      </div>

      {/* Mission & Purpose */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-6 space-y-4 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <Trophy className="w-5 h-5 text-rose-500 dark:text-rose-400" />
          Platform Mission &amp; Learning Philosophy
        </h2>
        <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
          <strong>Toi Yêu Yuri Online Judge (TYYOJ)</strong> is an automated online judge and competitive
          programming platform designed to empower students, problem setters, and olympiad competitors.
          Our goal is to cultivate deep analytical thinking, algorithmic problem-solving abilities, and computational
          efficiency through rigorous practice and fair competition.
        </p>
        <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
          The platform provides an extensive archive of programming challenges ranging from introductory logic
          puzzles to advanced graph theory, dynamic programming, and computational geometry, preparing contestants
          for premier events such as the International Collegiate Programming Contest (ICPC) and the International
          Olympiad in Informatics (IOI).
        </p>
      </div>

      {/* Supported Contest Formats */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-6 space-y-4 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <CheckCircle className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          Supported Contest Formats
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-950/60 p-4 space-y-2">
            <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">TYYOJ Standard Format</h3>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              Problems assign partial credit per testcase or subtask. Scores reflect the maximum points achieved across
              all valid submissions, with tiebreaks broken by submission timestamp.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-950/60 p-4 space-y-2">
            <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400">ICPC Collegiate Format</h3>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              Binary scoring: a problem is either fully solved (1 point) or unsolved (0 points). Total score is solved
              problems; ties are broken by cumulative penalty minutes (submission minute plus 20 minutes per rejected attempt).
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-950/60 p-4 space-y-2">
            <h3 className="text-sm font-bold text-blue-600 dark:text-blue-400">IOI Olympiad Format</h3>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              Testcases are grouped into subtasks with specific constraints. To receive credit for a subtask, your code
              must pass every testcase within that subtask. Your score is the sum of your highest scores per subtask.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-950/60 p-4 space-y-2">
            <h3 className="text-sm font-bold text-purple-600 dark:text-purple-400">AtCoder Grand / Regular Format</h3>
            <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              Each problem has a predefined point value. Rank is determined by total points minus a 5-minute penalty per
              incorrect submission on solved problems.
            </p>
          </div>
        </div>
      </div>

      {/* Submission Verdict Guide */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-6 space-y-4 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-blue-500 dark:text-blue-400" />
          Submission Verdict Guide
        </h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">When your solution is evaluated by our automated judging environment, one of the following verdicts is assigned:</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 flex items-start gap-3">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">AC</span>
            <div>
              <strong className="text-slate-800 dark:text-zinc-200">Accepted:</strong> Your solution produced the correct answer on all testcases within resource limits.
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 flex items-start gap-3">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">WA</span>
            <div>
              <strong className="text-slate-800 dark:text-zinc-200">Wrong Answer:</strong> Your output did not match the expected answer for one or more testcases.
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 flex items-start gap-3">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">TLE</span>
            <div>
              <strong className="text-slate-800 dark:text-zinc-200">Time Limit Exceeded:</strong> Your program ran longer than the allowed CPU execution time.
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 flex items-start gap-3">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">MLE</span>
            <div>
              <strong className="text-slate-800 dark:text-zinc-200">Memory Limit Exceeded:</strong> Your program consumed more RAM than permitted by the problem limit.
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 flex items-start gap-3">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">RTE</span>
            <div>
              <strong className="text-slate-800 dark:text-zinc-200">Runtime Error:</strong> The program crashed during execution (e.g., out-of-bounds array access, null pointer, division by zero).
            </div>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 flex items-start gap-3">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/20">CE</span>
            <div>
              <strong className="text-slate-800 dark:text-zinc-200">Compilation Error:</strong> The compiler was unable to build your source code. Check syntax and includes.
            </div>
          </div>
        </div>
      </div>

      {/* Academic Integrity & Fair Play */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-6 space-y-4 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          Academic Integrity &amp; Fair Play Rules
        </h2>
        <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-zinc-300 space-y-2 leading-relaxed">
          <li><strong>Individual Competition:</strong> In individual rated rounds, all submissions must represent your own personal work. Sharing code, discussing active problems, or collaborating before the contest ends is strictly forbidden.</li>
          <li><strong>Zero Multi-Accounting:</strong> Each contestant is permitted exactly one account. Registering duplicate accounts to manipulate ratings or probe testcases results in an immediate permanent ban.</li>
          <li><strong>Automated Plagiarism Detection:</strong> All submissions in rated rounds are scanned by similarity detection systems. Submissions exhibiting unauthorized duplication will be disqualified and ratings revoked.</li>
          <li><strong>Respectful Conduct:</strong> Forum discussions, comments, and support tickets must remain constructive, courteous, and professional.</li>
        </ul>
      </div>

      {/* Frequently Asked Questions */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-6 space-y-4 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
          Frequently Asked Questions (FAQ)
        </h2>
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 space-y-1">
            <h4 className="font-bold text-slate-800 dark:text-zinc-200">How is user rating calculated?</h4>
            <p className="text-slate-500 dark:text-zinc-400 leading-relaxed">
              TYYOJ uses an enhanced Bayesian Elo/MMR rating algorithm. After each rated round, your rating is updated
              based on your rank relative to the expected performance of other participants. Consistency and outperforming
              higher-rated contestants yields greater rating gains.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 space-y-1">
            <h4 className="font-bold text-slate-800 dark:text-zinc-200">What is virtual contest mode?</h4>
            <p className="text-slate-500 dark:text-zinc-400 leading-relaxed">
              If you missed a live contest, you can participate virtually at any time. Virtual mode mirrors the exact time limit,
              problem unveiling, and freeze dynamics of the original contest, comparing your performance against the historical standings.
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 space-y-1">
            <h4 className="font-bold text-slate-800 dark:text-zinc-200">How do mathematical expressions render?</h4>
            <p className="text-slate-500 dark:text-zinc-400 leading-relaxed">
              Problem statements and comments support full LaTeX mathematical notation rendered completely within your browser,
              ensuring clear presentation of formulas, summations, matrices, and asymptotic notations:
            </p>
            <div className="pt-2">
              <MathMarkdown content={"$$\\sum_{i=1}^n i = \\frac{n(n+1)}{2}, \\quad \\mathcal{O}(n \\log n)$$"} />
            </div>
          </div>
        </div>
      </div>

      {/* Attribution & Legal Notice */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 p-6 space-y-4 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <GitFork className="w-5 h-5 text-rose-500 dark:text-rose-400" />
          Attribution &amp; Legal Notice
        </h2>
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
          <strong>Toi Yêu Yuri Online Judge (TYYOJ)</strong> is an independent open-source competitive
          programming platform licensed under the <strong>GNU Affero General Public License v3.0 (AGPL-3.0)</strong>.
        </p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
          Derived and adapted from VNOI Online Judge (VNOJ) and DMOJ Online Judge. Complete third-party license notices,
          credits, and component attributions are maintained in the project source repository.
        </p>
        <p className="text-xs text-slate-400 dark:text-zinc-500">
          Copyright &copy; 2026 Toi Yêu Yuri Online Judge Contributors.
        </p>
      </div>
    </div>
  );
};
