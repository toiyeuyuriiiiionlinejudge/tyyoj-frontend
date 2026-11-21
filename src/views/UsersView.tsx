import React, { useEffect, useState } from 'react';
import { Users, Award } from 'lucide-react';

interface UserItem {
  id: number;
  username: string;
  display_rank: string;
  points: number;
  rating: number;
}

export const UsersView: React.FC = () => {
  const [users, setUsers] = useState<UserItem[]>([]);

  useEffect(() => {
    fetch('/api/v2/users')
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setUsers(d.data);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Users className="w-6 h-6 text-rose-500" />
          Global Leaderboard
        </h1>
        <p className="text-sm text-slate-400">User ratings, points, and global competitive standing</p>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden">
        <table className="w-full text-left text-sm text-slate-300">
          <thead className="bg-slate-900/80 text-xs uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-6 py-3.5 w-16 text-center">#</th>
              <th className="px-6 py-3.5">User</th>
              <th className="px-6 py-3.5">Rank Class</th>
              <th className="px-6 py-3.5 text-center">Rating</th>
              <th className="px-6 py-3.5 text-right">Points</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-medium">
            {users.map((u, idx) => (
              <tr key={u.id} className="hover:bg-slate-800/40 transition">
                <td className="px-6 py-4 text-center font-mono text-slate-500">{idx + 1}</td>
                <td className="px-6 py-4 font-semibold text-white">{u.username}</td>
                <td className="px-6 py-4">
                  <span className="capitalize text-xs font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {u.display_rank}
                  </span>
                </td>
                <td className="px-6 py-4 text-center font-mono font-bold text-rose-400 flex items-center justify-center gap-1">
                  <Award className="w-4 h-4 text-amber-400" />
                  {u.rating}
                </td>
                <td className="px-6 py-4 text-right font-mono text-slate-400">{u.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
