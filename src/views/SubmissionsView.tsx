import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Clock, Radio, Code2, RefreshCw, XCircle, X } from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { useAuth } from '../context/AuthContext';

interface Submission {
  id: number;
  username: string;
  problem: string;
  language: string;
  verdict: string;
  points: number;
  time_taken: number;
  memory_taken: number;
  submitted_at: string;
}

export const SubmissionsView: React.FC = () => {
  const { token, hasPermission, user } = useAuth();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [connected, setConnected] = useState(false);
  const [activeSourceModal, setActiveSourceModal] = useState<{ id: number; code?: string; language?: string; error?: string } | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);

  const canRejudge = hasPermission('rejudge_submission') || (user && user.is_superuser);
  const canAbort = hasPermission('abort_submission') || (user && user.is_superuser);

  const fetchSubmissions = () => {
    fetch('/api/v2/submissions')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setSubmissions(d.data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchSubmissions();

    const socket = io({
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join_room', 'submissions_feed');
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('submission_update', (sub: Submission) => {
      setSubmissions((prev) => [sub, ...prev.filter((s) => s.id !== sub.id)]);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleViewSource = async (id: number) => {
    setLoadingSource(true);
    setActiveSourceModal({ id });

    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/v2/submission/${id}/source`, { headers });
      if (res.status === 403) {
        setActiveSourceModal({
          id,
          error: 'Access Denied: Submission source code is restricted. You must be the author, have AC on this problem, or hold view_all_submission permission.',
        });
        return;
      }
      if (!res.ok) {
        setActiveSourceModal({ id, error: 'Failed to retrieve source code' });
        return;
      }
      const json = await res.json();
      setActiveSourceModal({
        id,
        code: json.data?.source_code || '',
        language: json.data?.language || 'CPP20',
      });
    } catch (e: any) {
      setActiveSourceModal({ id, error: e.message });
    } finally {
      setLoadingSource(false);
    }
  };

  const handleRejudge = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/rejudge/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchSubmissions();
      }
    } catch (_) {}
  };

  const handleAbort = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/abort/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchSubmissions();
      }
    } catch (_) {}
  };

  const getVerdictBadge = (v: string) => {
    switch (v) {
      case 'AC':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">AC</span>;
      case 'WA':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">WA</span>;
      case 'TLE':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">TLE</span>;
      case 'QU':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono animate-pulse">QU</span>;
      case 'AB':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-zinc-500/10 text-zinc-400 border border-zinc-500/20 font-mono">AB</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 font-mono">{v}</span>;
    }
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100 flex items-center gap-2">
            <Clock className="w-6 h-6 text-rose-500" />
            Live Status
          </h1>
          <p className="text-sm text-zinc-400">Real-time submission evaluation stream via Socket.IO</p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <Radio className={`w-4 h-4 ${connected ? 'text-emerald-400 animate-pulse' : 'text-zinc-500'}`} />
          <span className={connected ? 'text-emerald-400' : 'text-zinc-500'}>
            {connected ? 'Socket.IO Gateway Connected' : 'Connecting...'}
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
        <table className="w-full text-left text-sm text-zinc-300">
          <thead className="bg-zinc-900/80 text-xs uppercase text-zinc-400 border-b border-zinc-800">
            <tr>
              <th className="px-6 py-3.5">#</th>
              <th className="px-6 py-3.5">User</th>
              <th className="px-6 py-3.5">Problem</th>
              <th className="px-6 py-3.5">Language</th>
              <th className="px-6 py-3.5">Verdict</th>
              <th className="px-6 py-3.5 text-center">Score</th>
              <th className="px-6 py-3.5 text-right">Time</th>
              <th className="px-6 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
            {submissions.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-8 text-center text-zinc-500 font-sans">
                  No submissions recorded yet.
                </td>
              </tr>
            ) : (
              submissions.map((sub) => (
                <tr key={sub.id} className="hover:bg-zinc-800/30 transition">
                  <td className="px-6 py-4 text-zinc-400">#{sub.id}</td>
                  <td className="px-6 py-4 font-sans font-medium text-zinc-100">
                    <Link to={`/user/${sub.username}`} className="hover:underline">
                      {sub.username}
                    </Link>
                  </td>
                  <td className="px-6 py-4 text-rose-400 font-bold">
                    <Link to={`/problem/${sub.problem}`} className="hover:underline">
                      {sub.problem}
                    </Link>
                  </td>
                  <td className="px-6 py-4 text-zinc-400">{sub.language}</td>
                  <td className="px-6 py-4">{getVerdictBadge(sub.verdict)}</td>
                  <td className="px-6 py-4 text-center font-bold text-zinc-100">{sub.points}</td>
                  <td className="px-6 py-4 text-right text-zinc-400">{sub.time_taken.toFixed(2)}s</td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button
                      onClick={() => handleViewSource(sub.id)}
                      className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition"
                      title="View Source Code"
                    >
                      <Code2 className="w-4 h-4" />
                    </button>
                    {canRejudge && (
                      <button
                        onClick={() => handleRejudge(sub.id)}
                        className="inline-flex items-center text-amber-400 hover:text-amber-300 transition"
                        title="Rejudge Submission"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canAbort && sub.verdict === 'QU' && (
                      <button
                        onClick={() => handleAbort(sub.id)}
                        className="inline-flex items-center text-rose-400 hover:text-rose-300 transition"
                        title="Abort Submission"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Source Code Modal */}
      {activeSourceModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950">
              <h3 className="font-bold text-zinc-100 flex items-center gap-2">
                <Code2 className="w-5 h-5 text-rose-500" />
                Submission #{activeSourceModal.id} Source
              </h3>
              <button
                onClick={() => setActiveSourceModal(null)}
                className="text-zinc-400 hover:text-zinc-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              {loadingSource ? (
                <div className="py-12 text-center text-zinc-400">Loading source code...</div>
              ) : activeSourceModal.error ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300 leading-relaxed">
                  {activeSourceModal.error}
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden border border-zinc-800 text-sm">
                  <CodeMirror
                    value={activeSourceModal.code || ''}
                    height="350px"
                    theme={oneDark}
                    extensions={activeSourceModal.language?.startsWith('PY') ? [python()] : [cpp()]}
                    editable={false}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
