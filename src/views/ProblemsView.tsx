import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Code2, Search, Plus, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface Problem {
  code: string;
  name: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  is_public?: boolean;
}

export const ProblemsView: React.FC = () => {
  const { token, hasPermission, user } = useAuth();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPublic, setNewPublic] = useState(true);
  const [createMsg, setCreateMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const canCreate = hasPermission('edit_own_problem') || hasPermission('edit_all_problem') || (user && user.is_superuser);

  const fetchProblems = () => {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch('/api/v2/problems', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setProblems(d.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchProblems();
  }, [token]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newCode || !newName) return;
    setCreateMsg(null);

    try {
      const res = await fetch('/api/v2/problems', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: newCode,
          name: newName,
          description: newDesc,
          is_public: newPublic,
        }),
      });

      const d = await res.json();
      if (res.ok) {
        setCreateMsg({ text: 'Problem created successfully!', isError: false });
        setTimeout(() => {
          setShowCreateModal(false);
          setCreateMsg(null);
          setNewCode('');
          setNewName('');
          setNewDesc('');
          fetchProblems();
        }, 1200);
      } else {
        setCreateMsg({ text: d.error || 'Failed to create problem', isError: true });
      }
    } catch (e: any) {
      setCreateMsg({ text: e.message || 'Network error', isError: true });
    }
  };

  const filtered = problems.filter(
    (p) =>
      p.code.toLowerCase().includes(search.toLowerCase()) ||
      p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100 flex items-center gap-2">
            <Code2 className="w-6 h-6 text-rose-500" />
            Problems Archive
          </h1>
          <p className="text-sm text-zinc-400">Browse and solve algorithmic challenges</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
            <input
              type="text"
              placeholder="Search problems..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:w-64 bg-zinc-900 border border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-sm text-zinc-200 focus:outline-none focus:border-rose-500"
            />
          </div>

          {canCreate && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Problem
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
        <table className="w-full text-left text-sm text-zinc-300">
          <thead className="bg-zinc-900/80 text-xs uppercase text-zinc-400 border-b border-zinc-800">
            <tr>
              <th className="px-6 py-3.5">Code</th>
              <th className="px-6 py-3.5">Problem Name</th>
              <th className="px-6 py-3.5 text-center">Points</th>
              <th className="px-6 py-3.5 text-right">Limits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-zinc-500">
                  Loading problems...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-zinc-500">
                  No problems found.
                </td>
              </tr>
            ) : (
              filtered.map((prob) => (
                <tr key={prob.code} className="hover:bg-zinc-800/40 transition">
                  <td className="px-6 py-4 font-mono font-semibold text-rose-400 flex items-center gap-2">
                    <Link to={`/problem/${prob.code}`} className="hover:underline">
                      {prob.code}
                    </Link>
                    {prob.is_public === false && (
                      <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-rose-500/10 text-rose-400 border border-rose-500/30">
                        <Lock className="w-2.5 h-2.5" /> Private
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-medium text-zinc-100">
                    <Link to={`/problem/${prob.code}`} className="hover:text-rose-400 transition">
                      {prob.name}
                    </Link>
                  </td>
                  <td className="px-6 py-4 text-center font-mono font-bold text-amber-400">
                    {prob.points}
                  </td>
                  <td className="px-6 py-4 text-right text-xs font-mono text-zinc-400">
                    {prob.time_limit}s / {Math.round(prob.memory_limit / 1024)}MB
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Problem Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950">
              <h3 className="font-bold text-zinc-100 flex items-center gap-2">
                <Plus className="w-5 h-5 text-rose-500" />
                Create New Problem
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-zinc-400 hover:text-zinc-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {createMsg && (
                <div
                  className={`p-3 rounded-xl text-xs ${
                    createMsg.isError
                      ? 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                      : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  {createMsg.text}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Problem Code</label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="e.g. sum2"
                    required
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-rose-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Problem Name</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Sum of Two"
                    required
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Description (Markdown / LaTeX supported)</label>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={5}
                  placeholder="Problem statement with math: $a + b$"
                  required
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-rose-500 font-mono text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="public-check"
                  checked={newPublic}
                  onChange={(e) => setNewPublic(e.target.checked)}
                  className="rounded border-zinc-700 text-rose-600 focus:ring-rose-500"
                />
                <label htmlFor="public-check" className="text-xs text-zinc-300 cursor-pointer">
                  Make problem public immediately
                </label>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold py-2.5 text-sm transition shadow-lg shadow-rose-600/20 cursor-pointer"
              >
                Create Problem Statement
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
