/**
 * @file Global real-time submissions feed with live verdict updates and source modal.
 */

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Code2, RotateCcw, XCircle } from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { ModalShell } from '../components/ModalShell';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { hasEffectivePermission } from '../utils/permissions';

interface Submission {
  id: number;
  username: string;
  avatar_url?: string;
  problem: string;
  language: string;
  verdict: string;
  points: number;
  time_taken: number;
  memory_taken: number;
  submitted_at: string;
  is_owner?: boolean;
  can_rejudge?: boolean;
  can_abort?: boolean;
}

export const SubmissionsView: React.FC = () => {
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();
  const qc = useQueryClient();

  const [activeSourceModal, setActiveSourceModal] = useState<{ id: number; code?: string; language?: string; error?: string } | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);

  const canRejudge = Boolean(token && user && hasEffectivePermission(user, 'rejudge_submission'));
  const canAbort = Boolean(token && user && hasEffectivePermission(user, 'abort_submission'));

  const { data: submissions = [] } = useQuery<Submission[]>({
    queryKey: ['submissions', Boolean(token)],
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const r = await fetch('/api/v2/submissions', { headers });
      const d = await r.json();
      return d.data || [];
    },
    refetchInterval: (query) => {
      const rows = query.state.data || [];
      const hasPending = rows.some((s) => s.verdict === 'QU' || s.verdict === 'P' || s.verdict === 'G');
      return hasPending ? 5_000 : false;
    },
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  useSocketRoom(
    'submissions_feed',
    token,
    {
      submission_update: (rawPayload: unknown) => {
        const raw = rawPayload as Record<string, unknown> | null;
        if (!raw || typeof raw.id !== 'number') return;
        const normalized: Submission = {
          id: raw.id,
          username: String(raw.username || raw.user || ''),
          avatar_url: typeof raw.avatar_url === 'string' ? raw.avatar_url : undefined,
          problem: String(raw.problem || raw.problem_code || ''),
          language: String(raw.language || ''),
          verdict: String(raw.verdict || 'QU'),
          points: Number(raw.points ?? 0),
          time_taken: Number(raw.time_taken ?? 0),
          memory_taken: Number(raw.memory_taken ?? 0),
          submitted_at: String(raw.submitted_at || new Date().toISOString()),
        };
        qc.setQueryData<Submission[]>(['submissions'], (prev = []) => [
          normalized,
          ...prev.filter((s) => s.id !== normalized.id),
        ]);
      },
    },
    [['submissions']]
  );

  const handleViewSource = async (id: number) => {
    setLoadingSource(true);
    setActiveSourceModal({ id });

    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/v2/submission/${id}/source`, { headers });
      if (res.status === 403 || res.status === 401) {
        setActiveSourceModal({
          id,
          error: 'You do not have permission to view this submission source code.',
        });
        return;
      }
      if (!res.ok) {
        setActiveSourceModal({ id, error: 'The requested resource could not be found.' });
        return;
      }
      const json = await res.json();
      setActiveSourceModal({
        id,
        code: json.data?.source_code || '',
        language: json.data?.language || 'CPP20',
      });
    } catch (e: unknown) {
      setActiveSourceModal({ id, error: e instanceof Error ? e.message : 'Failed to load source' });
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
        qc.invalidateQueries({ queryKey: ['submissions'] });
      }
    } catch {
      // ignore network error
    }
  };

  const handleAbort = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/abort/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ['submissions'] });
      }
    } catch {
      // ignore network error
    }
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Clock className="w-6 h-6 text-rose-500" />
            {t('submissions.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('submissions.subtitle')}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm font-mono">
            <thead className="bg-slate-50/75 dark:bg-zinc-900/75 border-b border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
              <tr>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.id')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.user')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.problem')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.language')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.verdict')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider text-center whitespace-nowrap">{t('submissions.score')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider text-right whitespace-nowrap">{t('submissions.time')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider text-right whitespace-nowrap">{t('submissions.memory')}</th>
                <th className="px-6 py-3.5 font-bold uppercase tracking-wider text-right whitespace-nowrap">{t('submissions.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-zinc-800/60">
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-slate-400 dark:text-zinc-500">
                    {t('submissions.empty')}
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/30 transition">
                    <td className="px-6 py-4 text-slate-500 dark:text-zinc-400 whitespace-nowrap">#{sub.id}</td>
                    <td className="px-6 py-4 font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                      <Link
                        to={`/user/${sub.username}`}
                        className="inline-flex items-center gap-2 hover:underline hover:text-rose-600 dark:hover:text-rose-400 transition"
                      >
                        <UserAvatar username={sub.username} avatarUrl={sub.avatar_url} size="xs" />
                        <span>{sub.username}</span>
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-rose-600 dark:text-rose-400 font-bold whitespace-nowrap">
                      <Link to={`/problem/${sub.problem}`} className="hover:underline">
                        {sub.problem}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-zinc-400 whitespace-nowrap">{sub.language}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <VerdictBadge verdict={sub.verdict} variant="table" />
                    </td>
                    <td className="px-6 py-4 text-center font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">{sub.points}</td>
                    <td className="px-6 py-4 text-right text-slate-600 dark:text-zinc-400 whitespace-nowrap">{sub.time_taken.toFixed(2)}s</td>
                    <td className="px-6 py-4 text-right text-slate-600 dark:text-zinc-400 font-mono whitespace-nowrap">
                      {sub.memory_taken > 0 ? (sub.memory_taken >= 1024 ? `${(sub.memory_taken / 1024).toFixed(1)} MB` : `${sub.memory_taken} KB`) : '-'}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2 font-sans whitespace-nowrap">
                      <button
                        onClick={() => handleViewSource(sub.id)}
                        className="inline-flex items-center gap-1 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
                        title={t('submissions.view_source')}
                      >
                        <Code2 className="w-4 h-4" />
                      </button>
                      {(sub.can_rejudge ?? canRejudge) && (
                        <button
                          onClick={() => handleRejudge(sub.id)}
                          className="inline-flex items-center text-amber-500 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300 transition cursor-pointer"
                          title={t('submissions.rejudge')}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {(sub.can_abort ?? canAbort) && (sub.verdict === 'QU' || sub.verdict === 'CI') && (
                        <button
                          onClick={() => handleAbort(sub.id)}
                          className="inline-flex items-center text-rose-500 dark:text-rose-400 hover:text-rose-600 dark:hover:text-rose-300 transition cursor-pointer"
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
      </div>

      {/* Source Code Modal */}
      <ModalShell
        isOpen={Boolean(activeSourceModal)}
        onClose={() => setActiveSourceModal(null)}
        icon={<Code2 className="w-5 h-5 text-rose-500" />}
        title={activeSourceModal ? `Submission #${activeSourceModal.id} Source` : ''}
      >
        {activeSourceModal && (
          <div className="p-6 max-h-[80vh] overflow-y-auto">
            {loadingSource ? (
              <div className="py-12 text-center text-slate-400 dark:text-zinc-400">Loading source code...</div>
            ) : activeSourceModal.error ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-600 dark:text-rose-300 leading-relaxed">
                {activeSourceModal.error}
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-800 text-sm">
                <CodeMirror
                  value={activeSourceModal.code || ''}
                  height="350px"
                  theme={resolvedTheme === 'dark' ? oneDark : 'light'}
                  extensions={activeSourceModal.language?.startsWith('PY') ? [python()] : [cpp()]}
                  editable={false}
                />
              </div>
            )}
          </div>
        )}
      </ModalShell>
    </div>
  );
};
