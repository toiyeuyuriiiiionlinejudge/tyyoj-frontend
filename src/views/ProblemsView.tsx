import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, Search } from 'lucide-react';

interface Problem {
  code: string;
  name: string;
  points: number;
  time_limit: number;
  memory_limit: number;
}

export const ProblemsView: React.FC = () => {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v2/problems')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setProblems(d.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const filtered = problems.filter(
    (p) =>
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Code2 className="w-6 h-6 text-rose-500" />
            Problems Archive
          </h1>
          <p className="text-sm text-slate-400">Browse and solve algorithmic challenges</p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
          <input
            type="text"
            placeholder="Search problems..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64 bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden">
        <table className="w-full text-left text-sm text-slate-300">
          <thead className="bg-slate-900/80 text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-6 py-3.5">Code</th>
              <th className="px-6 py-3.5">Problem Name</th>
              <th className="px-6 py-3.5 text-center">Points</th>
              <th className="px-6 py-3.5 text-right">Limits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                  Loading problems...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                  No problems found.
                </td>
              </tr>
            ) : (
              filtered.map((prob) => (
                <tr key={prob.code} className="hover:bg-slate-800/40 transition">
                  <td className="px-6 py-4 font-mono font-semibold text-rose-400">
                    <Link to={`/problem/${prob.code}`} className="hover:underline">
                      {prob.code}
                    </Link>
                  </td>
                  <td className="px-6 py-4 font-medium text-white">
                    <Link to={`/problem/${prob.code}`} className="hover:text-rose-400 transition">
                      {prob.name}
                    </Link>
                  </td>
                  <td className="px-6 py-4 text-center font-mono font-bold text-amber-400">
                    {prob.points}
                  </td>
                  <td className="px-6 py-4 text-right text-xs font-mono text-slate-400">
                    {prob.time_limit}s / {Math.round(prob.memory_limit / 1024)}MB
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
