/**
 * @file Global contestant rankings leaderboard (/rankings).
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Award } from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';

interface UserItem {
  id: number;
  username: string;
  avatar_url?: string;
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
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-6 h-6 text-rose-500" />
          Global Competitive Rankings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Official contestant ratings, problem points, and competitive standing</p>
      </div>

      {/* Rankings & Rating System Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 shadow-sm space-y-1">
          <strong className="text-rose-600 dark:text-rose-400 font-semibold block">Contest Rating (Elo/MMR)</strong>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Ratings represent competitive strength in live contests. Updated after each rated round using Bayesian expected performance against fellow contestants.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 shadow-sm space-y-1">
          <strong className="text-amber-600 dark:text-amber-400 font-semibold block">Problem Points &amp; Decay</strong>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Archive points reward breadth of practice. Solved problems are ordered by point value and aggregated using geometric decay to reward hard problem mastery.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 shadow-sm space-y-1">
          <strong className="text-emerald-600 dark:text-emerald-400 font-semibold block">Rank Titles</strong>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Contestants advance through color-coded rank tiers based on rating thresholds, showcasing skill progression from newcomer to grandmaster.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-900/80 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-6 py-3.5 w-16 text-center whitespace-nowrap">#</th>
                <th className="px-6 py-3.5 whitespace-nowrap">User</th>
                <th className="px-6 py-3.5 whitespace-nowrap">Rank Class</th>
                <th className="px-6 py-3.5 text-center whitespace-nowrap">Rating</th>
                <th className="px-6 py-3.5 text-right whitespace-nowrap">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 font-medium">
              {users.map((u, idx) => (
                <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                  <td className="px-6 py-4 text-center font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap">{idx + 1}</td>
                  <td className="px-6 py-4 font-semibold whitespace-nowrap">
                    <Link
                      to={`/user/${u.username}`}
                      className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-rose-600 dark:hover:text-rose-400 transition"
                    >
                      <UserAvatar username={u.username} avatarUrl={u.avatar_url} size="sm" />
                      <span>{u.username}</span>
                    </Link>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="capitalize text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {u.display_rank}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    <span className="inline-flex items-center justify-center gap-1">
                      <Award className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                      {u.rating}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{u.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
