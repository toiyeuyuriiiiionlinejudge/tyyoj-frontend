/**
 * @file Live judge cluster status monitor (/status) with Scenic Twilight Glass cards and real-time telemetry.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Server,
  Activity,
  Cpu,
  HardDrive,
  CheckCircle2,
  XCircle,
  AlertOctagon,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { formatDateTime } from '../utils/format';
import { canManageJudgeContainers, canViewJudgeTelemetry } from '../utils/permissions';
import { getJudgeCrashBannerKind } from '../utils/judgeCrash';

interface JudgeInfo {
  id?: number;
  name: string;
  online: boolean;
  languages: string[];
  ping_ms?: number;
  load?: number;
  start_time?: string;
  is_blocked?: boolean;
  description?: string;
  storage_roots?: string;
  grading_slots?: number;
  auto_start?: boolean;
  container_name?: string;
  effective_container_name?: string;
  auto_start_disabled_by_crash?: boolean;
  last_auto_start_at?: string | null;
  last_crash_at?: string | null;
  last_crash_reason?: string;
  last_crash_error_id?: string;
}

export const JudgeStatusView: React.FC = () => {
  const { token, user } = useAuth();
  const { t } = useI18n();
  const qc = useQueryClient();

  const isAdmin = canViewJudgeTelemetry(token, user);
  const canControlContainers = canManageJudgeContainers(user);
  const queryKey = ['judge-status', isAdmin, token || 'guest'] as const;

  const {
    data: judges = [],
    isLoading: loading,
    error: queryError,
  } = useQuery<JudgeInfo[]>({
    queryKey,
    queryFn: async () => {
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/v2/status', { headers });
      if (!res.ok) throw new Error(t('status.load_error'));
      const json = await res.json();
      return (json && json.data) || [];
    },
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  const error = queryError instanceof Error ? queryError.message : null;

  useSocketRoom(
    isAdmin ? 'judge_status_admin' : 'judge_status_public',
    token,
    {
      judge_status_update: (rawPayload: unknown) => {
        const payload = rawPayload as { judges?: JudgeInfo[] } | null;
        if (Array.isArray(payload?.judges)) {
          qc.setQueryData<JudgeInfo[]>(queryKey, payload.judges);
        } else {
          qc.invalidateQueries({ queryKey: ['judge-status'] });
        }
      },
    },
    [['judge-status']],
  );

  return (
    <div className="space-y-6 py-4 sm:py-6 max-w-6xl mx-auto">
      <div>
        <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
          <Server className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
          <span>{t('status.title')}</span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('status.subtitle')}</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-pink-500" />
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-center text-sm">
          {error}
        </div>
      ) : judges.length === 0 ? (
        <div className="p-12 text-center rounded-2xl tyyoj-glass text-slate-500 dark:text-slate-400 text-sm">
          {t('status.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {judges.map((j) => (
            <div key={j.name} className="rounded-2xl tyyoj-glass p-6 transition hover:border-pink-400/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-900/10 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                      j.online
                        ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25'
                    }`}
                  >
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{j.name}</span>
                      {j.description && isAdmin && (
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({j.description})
                        </span>
                      )}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          j.online
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {j.online ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            {t('status.online')}
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-rose-500" />
                            {t('status.offline')}
                          </>
                        )}
                      </span>

                      {isAdmin && j.is_blocked !== undefined && (
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                            j.is_blocked
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'tyyoj-glass-subtle text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {j.is_blocked ? t('status.is_blocked') : t('status.not_blocked')}
                        </span>
                      )}
                      {canControlContainers && j.auto_start !== undefined && (
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                            j.auto_start
                              ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                              : 'tyyoj-glass-subtle text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {j.auto_start
                            ? t('admin.judge_autostart_enabled')
                            : t('admin.judge_autostart_disabled')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isAdmin && j.ping_ms !== undefined && (
                  <div className="flex items-center gap-5 text-xs font-mono tabular-nums-meta">
                    <div className="text-right">
                      <div className="text-slate-500 dark:text-slate-400">{t('status.ping')}</div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">{j.ping_ms} ms</div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-500 dark:text-slate-400">{t('status.load')}</div>
                      <div className="font-bold text-slate-900 dark:text-white">{j.load}</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                  {t('status.languages')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.isArray(j.languages) &&
                    j.languages.map((lang) => (
                      <span
                        key={lang}
                        className="px-2.5 py-1 rounded-lg text-xs font-mono font-medium tyyoj-glass-subtle text-slate-700 dark:text-slate-200"
                      >
                        {lang}
                      </span>
                    ))}
                </div>
              </div>

              {isAdmin && j.storage_roots && (
                <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>{t('status.storage')}</span>
                    </div>
                    <div className="font-mono text-slate-900 dark:text-slate-100 truncate" title={j.storage_roots}>
                      {j.storage_roots}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
                      <Cpu className="w-3.5 h-3.5" />
                      <span>{t('status.slots')}</span>
                    </div>
                    <div className="font-semibold tabular-nums-meta text-slate-900 dark:text-slate-100">
                      {j.grading_slots} {t('status.slots_unit')}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mb-1">
                      <Activity className="w-3.5 h-3.5" />
                      <span>{t('status.uptime')}</span>
                    </div>
                    <div className="font-mono tabular-nums-meta text-slate-900 dark:text-slate-100">
                      {j.start_time ? formatDateTime(j.start_time) : '—'}
                    </div>
                  </div>
                </div>
              )}

              {canControlContainers &&
                (() => {
                  const crashKind = getJudgeCrashBannerKind(j);
                  if (crashKind === 'none') return null;
                  const bannerTitle =
                    crashKind === 'autostart_disabled'
                      ? t('admin.judge_crash_banner_title')
                      : t('admin.judge_start_crash_manual_title');
                  return (
                    <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 dark:bg-rose-500/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-200">
                          <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span>{bannerTitle}</span>
                          {j.last_crash_at && (
                            <span className="font-mono font-normal opacity-80">
                              ({formatDateTime(j.last_crash_at)})
                            </span>
                          )}
                        </div>
                        {j.last_crash_reason && (
                          <div className="text-xs font-mono text-rose-900 dark:text-rose-100 break-words">
                            {j.last_crash_reason}
                          </div>
                        )}
                        {j.last_crash_error_id && (
                          <div className="text-[11px] font-mono text-rose-800 dark:text-rose-200">
                            {t('admin.judge_error_code_label')}: {j.last_crash_error_id}
                          </div>
                        )}
                      </div>
                      {j.last_crash_error_id && (
                        <Link
                          to={`/admin?tab=logs&q=${encodeURIComponent(j.last_crash_error_id)}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shrink-0 transition"
                        >
                          <span>{t('admin.judge_view_error_details')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  );
                })()}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
