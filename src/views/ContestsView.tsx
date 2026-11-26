import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trophy, Calendar, Lock, Users, BarChart3, AlertCircle, X, CheckCircle, Globe } from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { TranslationModal } from '../components/TranslationModal';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';

interface Contest {
  key: string;
  name: string;
  description: string;
  start_time: string;
  end_time: string;
  format: string;
  is_rated: boolean;
  is_frozen: boolean;
  is_private: boolean;
}

interface Standing {
  user: string;
  org_short_name?: string;
  problem: string;
  points: number;
  verdict: string;
  submitted_at: string;
}

export const ContestsView: React.FC = () => {
  const { token, user, hasPermission } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const qc = useQueryClient();
  const [editingContestKey, setEditingContestKey] = useState<string | null>(null);
  const [selectedContest, setSelectedContest] = useState<string | null>(null);
  const [activeEngine, setActiveEngine] = useState<string>('TYYOJ');
  const [registeringKey, setRegisteringKey] = useState<string | null>(null);
  const [accessCode, setAccessCode] = useState('');
  const [isVirtual, setIsVirtual] = useState(false);
  const [regMsg, setRegMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const canRate = hasPermission('rate_contest') || (user && user.is_superuser);
  const canTranslate = user && (user.is_superuser || user.is_staff || hasPermission('edit_all_contest') || hasPermission('edit_own_contest'));

  const { data: contests = [] } = useQuery<Contest[]>({
    queryKey: ['contests', globalLang],
    queryFn: async () => {
      const r = await fetch(`/api/v2/contests?lang=${globalLang}`);
      const d = await r.json();
      return d.data || [];
    },
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  const { data: scoreboardData = null } = useQuery<{
    format: string;
    is_currently_frozen: boolean;
    standings: Standing[];
  } | null>({
    queryKey: ['contest-scoreboard', selectedContest],
    enabled: Boolean(selectedContest),
    queryFn: async () => {
      if (!selectedContest) return null;
      const res = await fetch(`/api/v2/contest/${selectedContest}/scoreboard`);
      const data = await res.json();
      return data.data || null;
    },
    refetchInterval: selectedContest ? 15_000 : false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  useSocketRoom(
    'contests_feed',
    token,
    {
      contest_update: () => {
        qc.invalidateQueries({ queryKey: ['contests'] });
      },
      scoreboard_update: (rawPayload: unknown) => {
        const payload = rawPayload as { contest_key?: string } | null;
        if (payload?.contest_key && payload.contest_key === selectedContest) {
          qc.invalidateQueries({ queryKey: ['contest-scoreboard', selectedContest] });
        }
      },
    },
    [['contests']]
  );

  useSocketRoom(
    selectedContest ? `contest:${selectedContest}` : null,
    token,
    {
      scoreboard_update: () => {
        if (selectedContest) {
          qc.invalidateQueries({ queryKey: ['contest-scoreboard', selectedContest] });
        }
      },
      submission_update: () => {
        if (selectedContest) {
          qc.invalidateQueries({ queryKey: ['contest-scoreboard', selectedContest] });
        }
      },
      contest_update: () => {
        qc.invalidateQueries({ queryKey: ['contests'] });
        if (selectedContest) {
          qc.invalidateQueries({ queryKey: ['contest-scoreboard', selectedContest] });
        }
      },
    },
    selectedContest ? [['contest-scoreboard', selectedContest]] : undefined
  );

  const handleOpenScoreboard = (key: string) => {
    setSelectedContest(key);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !registeringKey) return;
    setRegMsg(null);

    try {
      const res = await fetch(`/api/v2/contest/${registeringKey}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          access_code: accessCode || undefined,
          is_virtual: isVirtual,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setRegMsg({ text: 'Registration confirmed successfully!', isError: false });
        setTimeout(() => {
          setRegisteringKey(null);
          setRegMsg(null);
          setAccessCode('');
          setIsVirtual(false);
        }, 1200);
      } else {
        setRegMsg({ text: data.error || 'Failed to register', isError: true });
      }
    } catch (e: unknown) {
      setRegMsg({
        text: e instanceof Error ? e.message : 'Registration request failed',
        isError: true,
      });
    }
  };

  const handleRecalculateRatings = async (key: string) => {
    if (!token) return;
    if (!window.confirm(`Are you sure you want to recalculate and apply Bayesian ratings for contest "${key}"?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/v2/contest/${key}/rate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        alert('Ratings successfully calculated and updated!');
      } else {
        alert(data.error || 'Failed to recalculate ratings');
      }
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Failed to recalculate ratings');
    }
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-500" />
            {t('contests.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">{t('contests.subtitle')}</p>
        </div>
      </div>

      {/* Contest Rules & Information Guide */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-rose-600 dark:text-rose-400 font-semibold block">Live Rated Rounds</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Scheduled rounds test contestants under strict time constraints. Solve problems to earn rating points and qualify for division titles.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-amber-600 dark:text-amber-400 font-semibold block">Virtual Participation</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Missed a contest? Enter in virtual mode to experience the exact original timer, problem unlocking, and freeze dynamics for personal training.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-blue-600 dark:text-blue-400 font-semibold block">Scoreboard &amp; Freeze</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Standings update in real time. During the final hour of rated rounds, the scoreboard freezes to heighten suspense before final results.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-emerald-600 dark:text-emerald-400 font-semibold block">Rating Math</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Participant ratings are recomputed after rated rounds using Bayesian performance estimation, factoring in seed ratings and rank distribution.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {contests.map((c) => (
          <div key={c.key} className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 space-y-4 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 mb-2">
                  {c.format} Format
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  {c.name}
                  {c.is_private && <span title="Private Contest"><Lock className="w-4 h-4 text-amber-500 dark:text-amber-400" /></span>}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                {c.is_rated && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Rated
                  </span>
                )}
                {c.is_frozen && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    Frozen
                  </span>
                )}
              </div>
            </div>

            <div className="text-sm text-slate-600 dark:text-zinc-400">
              <MathMarkdown content={c.description} />
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span className="flex items-center gap-1 font-mono">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(c.start_time).toLocaleDateString()}
              </span>
              <div className="flex items-center gap-2">
                {canTranslate && (
                  <button
                    onClick={() => setEditingContestKey(c.key)}
                    className="bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 px-2.5 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1 cursor-pointer"
                    title={t('translations.manage')}
                  >
                    <Globe className="w-3.5 h-3.5 text-rose-500" />
                    {t('translations.edit')}
                  </button>
                )}
                <button
                  onClick={() => setRegisteringKey(c.key)}
                  className="bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 px-3 py-1.5 rounded-lg text-xs font-semibold transition active:scale-[0.97] cursor-pointer"
                >
                  {t('contests.register')}
                </button>
                <button
                  onClick={() => handleOpenScoreboard(c.key)}
                  className="bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition active:scale-[0.97] flex items-center gap-1 cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" /> {t('contests.scoreboard')}
                </button>
                {canRate && (
                  <button
                    onClick={() => handleRecalculateRatings(c.key)}
                    className="bg-amber-600/20 border border-amber-500/40 hover:bg-amber-600/30 text-amber-700 dark:text-amber-300 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                    title="Recalculate Elo/MMR Ratings"
                  >
                    Rate
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Scoreboard Modal */}
      {selectedContest && scoreboardData && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-4xl max-w-[calc(100vw-2rem)] max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Scoreboard: {selectedContest}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Live leaderboard and participant submissions</p>
              </div>
              <button
                onClick={() => setSelectedContest(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Freeze Notice */}
            {scoreboardData.is_currently_frozen && (
              <div className="px-6 py-2.5 bg-blue-500/10 border-b border-blue-500/20 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 text-blue-500 dark:text-blue-400 shrink-0" />
                Scoreboard is currently frozen. Submissions during the freeze period are masked with &quot;?&quot;.
              </div>
            )}

            {/* Engine Tabs */}
            <div className="px-6 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex items-center gap-2 overflow-x-auto text-xs">
              <span className="text-slate-500 dark:text-zinc-500 uppercase font-semibold text-[11px] mr-2">Scoring Engine:</span>
              {['TYYOJ', 'ICPC', 'IOI', 'LEGACY IOI', 'ATCODER', 'ECOO'].map((eng) => (
                <button
                  key={eng}
                  onClick={() => setActiveEngine(eng)}
                  className={`px-3 py-1 rounded-lg font-mono font-medium transition cursor-pointer ${
                    activeEngine === eng
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  {eng}
                </button>
              ))}
            </div>

            <div className="p-6 flex-1 min-h-0 overflow-y-auto">
              {scoreboardData.standings.length === 0 ? (
                <div className="py-12 text-center text-slate-400 dark:text-zinc-500">No submissions recorded for this contest.</div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-slate-50 dark:bg-zinc-950/60 text-slate-500 dark:text-zinc-400 uppercase border-b border-slate-200 dark:border-zinc-800">
                      <tr>
                        <th className="px-4 py-2.5 whitespace-nowrap">Participant</th>
                        <th className="px-4 py-2.5 whitespace-nowrap">Problem</th>
                        <th className="px-4 py-2.5 text-center whitespace-nowrap">Verdict</th>
                        <th className="px-4 py-2.5 text-right whitespace-nowrap">Points</th>
                        <th className="px-4 py-2.5 text-right whitespace-nowrap">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-zinc-800/60 text-slate-700 dark:text-zinc-300">
                      {scoreboardData.standings.map((s, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-zinc-800/20">
                          <td className="px-4 py-3 font-sans font-medium text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                            <Link to={`/user/${s.user}`} className="hover:underline hover:text-rose-600 dark:hover:text-rose-400 font-semibold">
                              {s.user}
                            </Link>
                            {s.org_short_name && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-mono text-[10px] font-bold">
                                [{s.org_short_name}]
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-rose-600 dark:text-rose-400 font-bold whitespace-nowrap">{s.problem}</td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                s.verdict === 'AC'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                  : s.verdict === '?'
                                  ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                              }`}
                            >
                              {s.verdict}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">{s.points}</td>
                          <td className="px-4 py-3 text-right text-slate-400 dark:text-zinc-500 whitespace-nowrap">{new Date(s.submitted_at).toLocaleTimeString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Registration Modal */}
      {registeringKey && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-md max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <h3 className="font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Users className="w-5 h-5 text-rose-500" />
                Register for {registeringKey}
              </h3>
              <button
                onClick={() => setRegisteringKey(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
              {regMsg && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                    regMsg.isError
                      ? 'bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300'
                      : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                  }`}
                >
                  {regMsg.isError ? <AlertCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                  {regMsg.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">Access Code (Optional)</label>
                <input
                  type="text"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Enter code if required"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="virtual-toggle"
                  checked={isVirtual}
                  onChange={(e) => setIsVirtual(e.target.checked)}
                  className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
                />
                <label htmlFor="virtual-toggle" className="text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                  Virtual Participation (Start personalized contest timer now)
                </label>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold py-2.5 text-sm transition shadow-lg shadow-rose-600/20 cursor-pointer"
              >
                Confirm Registration
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Translation Modal */}
      {editingContestKey && (
        <TranslationModal
          isOpen={!!editingContestKey}
          onClose={() => setEditingContestKey(null)}
          entityType="contest"
          entityId={editingContestKey}
          initialLang={globalLang}
          onSuccess={() => qc.invalidateQueries({ queryKey: ['contests'] })}
        />
      )}
    </div>
  );
};
