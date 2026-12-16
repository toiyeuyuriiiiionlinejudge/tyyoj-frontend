/**
 * @file Global real-time submissions feed with live verdict updates and Scenic Twilight Glass source modal.
 */

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Code2, RotateCcw, XCircle } from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { ModalShell } from '../components/ModalShell';
import { SubmissionHashBadge } from '../components/SubmissionHashBadge';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { getSubmissionPath, getSubmissionShortHash } from '../utils/submissionUrl';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { hasEffectivePermission } from '../utils/permissions';
import { getCodeMirrorTheme } from '../utils/editorThemes';

interface Submission {
  id: number;
  public_id?: string;
  short_id?: string;
  username: string;
  avatar_url?: string;
  problem: string;
  problem_code?: string;
  language: string;
  verdict: string;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  is_virtual?: boolean | null;
  points: number;
  max_points?: number;
  case_points?: number;
  case_total?: number;
  total_cases?: number;
  passed_cases?: number;
  time_taken: number;
  memory_taken: number;
  submitted_at: string;
  is_owner?: boolean;
  can_rejudge?: boolean;
  can_abort?: boolean;
}

function formatScore(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export const SubmissionsView: React.FC = () => {
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [activeSourceModal, setActiveSourceModal] = useState<{
    id: number;
    label?: string;
    code?: string;
    language?: string;
    error?: string;
  } | null>(null);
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
          public_id: typeof raw.public_id === 'string' ? raw.public_id : undefined,
          short_id: typeof raw.short_id === 'string' ? raw.short_id : undefined,
          username: String(raw.username || raw.user || ''),
          avatar_url: typeof raw.avatar_url === 'string' ? raw.avatar_url : undefined,
          problem: String(raw.problem || raw.problem_code || ''),
          problem_code: typeof raw.problem_code === 'string' ? raw.problem_code : undefined,
          language: String(raw.language || ''),
          verdict: String(raw.verdict || 'QU'),
          points: Number(raw.points ?? 0),
          max_points: typeof raw.max_points === 'number' ? raw.max_points : undefined,
          case_points: typeof raw.case_points === 'number' ? raw.case_points : undefined,
          case_total: typeof raw.case_total === 'number' ? raw.case_total : undefined,
          total_cases: typeof raw.total_cases === 'number' ? raw.total_cases : undefined,
          passed_cases: typeof raw.passed_cases === 'number' ? raw.passed_cases : undefined,
          time_taken: Number(raw.time_taken ?? 0),
          memory_taken: Number(raw.memory_taken ?? 0),
          submitted_at: String(raw.submitted_at || new Date().toISOString()),
        };
        qc.setQueryData<Submission[]>(['submissions', Boolean(token)], (prev = []) => [
          normalized,
          ...prev.filter((s) => s.id !== normalized.id),
        ]);
      },
    },
    [['submissions']],
  );

  const handleViewSource = async (sub: Submission) => {
    setLoadingSource(true);
    const label = getSubmissionShortHash(sub);
    setActiveSourceModal({ id: sub.id, label });

    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const lookupKey = sub.public_id || sub.id;
      const res = await fetch(
        `/api/v2/submission/${encodeURIComponent(String(lookupKey))}/source`,
        { headers },
      );
      if (res.status === 403 || res.status === 401) {
        setActiveSourceModal({ id: sub.id, label, error: t('submissions.forbidden_source') });
        return;
      }
      if (!res.ok) {
        setActiveSourceModal({ id: sub.id, label, error: t('submissions.not_found_source') });
        return;
      }
      const json = await res.json();
      setActiveSourceModal({
        id: sub.id,
        label,
        code: json.data?.source_code || '',
        language: json.data?.language || 'CPP20',
      });
    } catch (e: unknown) {
      setActiveSourceModal({
        id: sub.id,
        label,
        error: e instanceof Error ? e.message : t('submissions.not_found_source'),
      });
    } finally {
      setLoadingSource(false);
    }
  };

  const handleRejudge = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/v2/submission/${id}/rejudge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        qc.setQueryData<Submission[]>(['submissions'], (prev = []) =>
          prev.map((s) =>
            s.id === id ? { ...s, verdict: 'QU', points: 0, time_taken: 0, memory_taken: 0 } : s,
          ),
        );
        qc.invalidateQueries({ queryKey: ['submissions'] });
      }
    } catch {
      // ignore network error
    }
  };

  const handleAbort = async (id: number) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/v2/submission/${id}/abort`, {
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
    <div className="space-y-6 py-4 sm:py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
            <Clock className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
            <span>{t('submissions.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('submissions.subtitle')}</p>
        </div>
      </div>

      <div className="rounded-2xl tyyoj-glass overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm font-mono tabular-nums-meta">
            <thead className="bg-white/50 dark:bg-black/25 border-b border-slate-900/10 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.id')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.user')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.problem')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.language')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider whitespace-nowrap">{t('submissions.verdict')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-center whitespace-nowrap">{t('submissions.score')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-right whitespace-nowrap">{t('submissions.time')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-right whitespace-nowrap">{t('submissions.memory')}</th>
                <th className="px-5 py-3.5 font-bold uppercase tracking-wider text-right whitespace-nowrap">{t('submissions.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 font-sans">
                    {t('submissions.empty')}
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => (
                  <tr
                    key={sub.id}
                    data-submission-row-id={sub.public_id || sub.id}
                    onClick={() => navigate(getSubmissionPath(sub))}
                    className="hover:bg-white/50 dark:hover:bg-white/5 transition cursor-pointer"
                  >
                    <td
                      className="px-5 py-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <SubmissionHashBadge submission={sub} showCopy />
                    </td>
                    <td className="px-5 py-3.5 font-sans font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      <Link
                        to={`/user/${sub.username}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-2 hover:underline hover:text-pink-600 dark:hover:text-pink-300 transition"
                      >
                        <UserAvatar username={sub.username} avatarUrl={sub.avatar_url} size="xs" />
                        <span>{sub.username}</span>
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-pink-600 dark:text-pink-300 font-bold whitespace-nowrap">
                      <Link
                        to={`/problem/${sub.problem}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:underline"
                      >
                        {sub.problem}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">{sub.language}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <VerdictBadge
                        verdict={sub.verdict}
                        gradingPhase={sub.grading_phase}
                        pretestPassed={sub.pretest_passed}
                        includePretestPoints={sub.include_pretest_points}
                        showPretestScorePolicy
                        variant="table"
                      />
                    </td>
                    <td className="px-5 py-3.5 text-center font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {sub.max_points && sub.max_points > 0
                        ? `${formatScore(sub.points)} / ${formatScore(sub.max_points)}`
                        : formatScore(sub.points)}
                    </td>
                    <td className="px-5 py-3.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">{sub.time_taken.toFixed(2)}s</td>
                    <td className="px-5 py-3.5 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {sub.memory_taken > 0
                        ? sub.memory_taken >= 1024
                          ? `${(sub.memory_taken / 1024).toFixed(1)} MB`
                          : `${sub.memory_taken} KB`
                        : '-'}
                    </td>
                    <td
                      className="px-5 py-3.5 text-right space-x-2 font-sans whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleViewSource(sub)}
                        className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                        title={t('submissions.view_source')}
                      >
                        <Code2 className="w-4 h-4" />
                      </button>
                      {(sub.can_rejudge ?? canRejudge) && (
                        <button
                          type="button"
                          onClick={() => handleRejudge(sub.id)}
                          className="inline-flex items-center text-amber-500 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300 transition cursor-pointer"
                          title={t('submissions.rejudge')}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {(sub.can_abort ?? canAbort) && (sub.verdict === 'QU' || sub.verdict === 'CI') && (
                        <button
                          type="button"
                          onClick={() => handleAbort(sub.id)}
                          className="inline-flex items-center text-rose-500 dark:text-rose-400 hover:text-rose-600 dark:hover:text-rose-300 transition cursor-pointer"
                          title={t('submissions.abort')}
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
        icon={<Code2 className="w-5 h-5 text-pink-500" />}
        title={
          activeSourceModal
            ? `${t('submissions.source_title_prefix')}${activeSourceModal.label || activeSourceModal.id}`
            : ''
        }
      >
        {activeSourceModal && (
          <div className="p-6 max-h-[80vh] overflow-y-auto">
            {loadingSource ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                {t('submissions.loading_source')}
              </div>
            ) : activeSourceModal.error ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300 leading-relaxed">
                {activeSourceModal.error}
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-slate-900/10 dark:border-white/10 text-sm">
                <CodeMirror
                  value={activeSourceModal.code || ''}
                  height="360px"
                  theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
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
