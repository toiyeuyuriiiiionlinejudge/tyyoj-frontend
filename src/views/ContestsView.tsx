import React, { useEffect, useState } from 'react';
import { Trophy, Calendar } from 'lucide-react';

interface Contest {
  key: string;
  name: string;
  description: string;
  start_time: string;
  end_time: string;
  format: string;
  is_rated: boolean;
}

export const ContestsView: React.FC = () => {
  const [contests, setContests] = useState<Contest[]>([]);

  useEffect(() => {
    fetch('/api/v2/contests')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setContests(d.data);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Trophy className="w-6 h-6 text-amber-500" />
          Contests &amp; Competitions
        </h1>
        <p className="text-sm text-slate-400">Participate in scheduled rounds and rated challenges</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {contests.map((c) => (
          <div key={c.key} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-400 border border-rose-500/20 mb-2">
                  {c.format} Format
                </span>
                <h3 className="text-lg font-bold text-white">{c.name}</h3>
              </div>
              {c.is_rated && (
                <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Rated
                </span>
              )}
            </div>

            <p className="text-sm text-slate-400">{c.description}</p>

            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(c.start_time).toLocaleDateString()}
              </span>
              <button className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition active:scale-[0.97]">
                Enter Contest &rarr;
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
