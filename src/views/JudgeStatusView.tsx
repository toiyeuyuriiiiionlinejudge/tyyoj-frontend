import React, { useEffect, useState } from 'react';
import { Server, Activity, ShieldAlert, Cpu, HardDrive, CheckCircle2, XCircle, Info, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';

interface JudgeInfo {
  name: string;
  online: boolean;
  languages: string[];
  // Telemetry (staff/admin only)
  ping_ms?: number;
  load?: number;
  start_time?: string;
  is_blocked?: boolean;
  description?: string;
  storage_roots?: string;
  grading_slots?: number;
}

export const JudgeStatusView: React.FC = () => {
  const { token, user } = useAuth();
  const { t } = useI18n();

  const [judges, setJudges] = useState<JudgeInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchJudges = async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/v2/status', { headers });
      if (!res.ok) throw new Error('Failed to load judge status');
      const json = await res.json();
      if (json && json.data) {
        setJudges(json.data);
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching status');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchJudges();
    const interval = setInterval(fetchJudges, 15000);
    return () => clearInterval(interval);
  }, [token]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    fetchJudges();
  };

  const isAdmin = user && (user.is_staff || user.is_superuser);

  return (
    <div className="space-y-6 py-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Server className="w-6 h-6 text-rose-500" />
            {t('status.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            {t('status.subtitle')}
          </p>
        </div>
        <button
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-50 dark:hover:bg-zinc-800/80 transition cursor-pointer shadow-sm self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-rose-500' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Role-based Notice */}
      {!isAdmin ? (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300 text-xs leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-500" />
          <span>{t('status.public_notice')}</span>
        </div>
      ) : (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 text-purple-700 dark:text-purple-300 text-xs leading-relaxed">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-purple-500" />
          <span>{t('status.telemetry')} &bull; Authenticated administrator telemetry view active.</span>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl border border-rose-200 dark:border-rose-950 bg-rose-50/50 dark:bg-rose-950/20 text-rose-600 text-center text-sm">
          {error}
        </div>
      ) : judges.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 text-slate-500 text-sm">
          No judge servers connected currently.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {judges.map((j) => (
            <div
              key={j.name}
              className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 shadow-sm transition hover:shadow-md"
            >
              {/* Judge Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/80">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    j.online
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                  }`}>
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                      <span>{j.name}</span>
                      {j.description && isAdmin && (
                        <span className="text-xs font-normal text-slate-400 dark:text-zinc-500">
                          ({j.description})
                        </span>
                      )}
                    </h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${
                        j.online
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}>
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
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          j.is_blocked
                            ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400'
                            : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                        }`}>
                          {j.is_blocked ? t('status.is_blocked') : t('status.not_blocked')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Admin Telemetry Quick Stats */}
                {isAdmin && j.ping_ms !== undefined && (
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <div className="text-right">
                      <div className="text-slate-400 dark:text-zinc-500">{t('status.ping')}</div>
                      <div className="font-semibold text-emerald-600 dark:text-emerald-400">{j.ping_ms} ms</div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-400 dark:text-zinc-500">{t('status.load')}</div>
                      <div className="font-semibold text-slate-800 dark:text-zinc-200">{j.load}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Supported Languages */}
              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-2">
                  {t('status.languages')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.isArray(j.languages) && j.languages.map((lang) => (
                    <span
                      key={lang}
                      className="px-2 py-1 rounded-md text-xs font-mono font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200/60 dark:border-zinc-700/60"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              </div>

              {/* Extended Admin Telemetry Block */}
              {isAdmin && j.storage_roots && (
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800/60 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
                    <div className="flex items-center gap-1.5 text-slate-400 dark:text-zinc-500 mb-1">
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>{t('status.storage')}</span>
                    </div>
                    <div className="font-mono text-slate-800 dark:text-zinc-200 truncate" title={j.storage_roots}>
                      {j.storage_roots}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
                    <div className="flex items-center gap-1.5 text-slate-400 dark:text-zinc-500 mb-1">
                      <Cpu className="w-3.5 h-3.5" />
                      <span>{t('status.slots')}</span>
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-zinc-200">
                      {j.grading_slots} concurrency slots
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
                    <div className="flex items-center gap-1.5 text-slate-400 dark:text-zinc-500 mb-1">
                      <Activity className="w-3.5 h-3.5" />
                      <span>{t('status.uptime')}</span>
                    </div>
                    <div className="font-mono text-slate-800 dark:text-zinc-200">
                      {j.start_time ? new Date(j.start_time).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
