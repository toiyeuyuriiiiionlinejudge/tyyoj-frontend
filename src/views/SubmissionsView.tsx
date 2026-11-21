import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Clock, Radio } from 'lucide-react';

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
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // Initial fetch from backend
    fetch('/api/v2/submissions')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setSubmissions(d.data);
      })
      .catch(() => {});

    // Realtime Socket.IO connection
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

  const getVerdictBadge = (v: string) => {
    switch (v) {
      case 'AC':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">AC</span>;
      case 'WA':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">WA</span>;
      case 'TLE':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">TLE</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono">{v}</span>;
    }
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Clock className="w-6 h-6 text-rose-500" />
            Live Status
          </h1>
          <p className="text-sm text-slate-400">Real-time submission evaluation stream</p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <Radio className={`w-4 h-4 ${connected ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
          <span className={connected ? 'text-emerald-400' : 'text-slate-500'}>
            {connected ? 'Socket.IO Live' : 'Connecting...'}
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden">
        <table className="w-full text-left text-sm text-slate-300">
          <thead className="bg-slate-900/80 text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-6 py-3.5">#</th>
              <th className="px-6 py-3.5">User</th>
              <th className="px-6 py-3.5">Problem</th>
              <th className="px-6 py-3.5">Language</th>
              <th className="px-6 py-3.5">Verdict</th>
              <th className="px-6 py-3.5 text-center">Score</th>
              <th className="px-6 py-3.5 text-right">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
            {submissions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-slate-500 font-sans">
                  No submissions yet. Submit a solution to see live updates!
                </td>
              </tr>
            ) : (
              submissions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-6 py-3.5 text-slate-500">#{s.id}</td>
                  <td className="px-6 py-3.5 font-sans font-medium text-white">{s.username}</td>
                  <td className="px-6 py-3.5 text-rose-400">
                    <Link to={`/problem/${s.problem}`} className="hover:underline">
                      {s.problem}
                    </Link>
                  </td>
                  <td className="px-6 py-3.5 text-slate-400">{s.language}</td>
                  <td className="px-6 py-3.5">{getVerdictBadge(s.verdict)}</td>
                  <td className="px-6 py-3.5 text-center font-bold text-white">{s.points}</td>
                  <td className="px-6 py-3.5 text-right text-slate-400">{s.time_taken}s</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
