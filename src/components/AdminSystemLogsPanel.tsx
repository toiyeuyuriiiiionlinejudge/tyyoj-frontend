/**
 * @file Privileged administrator System Logs & Error Diagnostics panel (`/admin` tab).
 * Strictly accessible to `owner` and `super_admin` accounts; supports multi-axis
 * filtering, expandable technical trace inspection, 1-click resolution, and pruning.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileWarning,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { parseApiError, type ParsedApiError } from '../utils/apiError';
import { getActiveUserTimezone } from '../utils/format';
import { ApiErrorAlert } from './ApiErrorAlert';

interface SystemErrorLogItem {
  id: number;
  error_id: string;
  severity: 'warning' | 'error' | 'critical' | string;
  subsystem: string;
  http_method: string;
  request_path: string;
  status_code: number;
  user_id?: number | null;
  username: string;
  client_ip: string;
  user_message: string;
  admin_detail: string;
  diagnostics_json: Record<string, unknown>;
  is_resolved: boolean;
  resolved_by?: number | null;
  resolved_by_username?: string | null;
  resolved_at?: string | null;
  created_at: string;
}

interface LogsSummary {
  total_open: number;
  critical_24h: number;
  errors_24h: number;
}

interface AdminSystemLogsPanelProps {
  token: string;
  onToast: (msg: string, isError?: boolean) => void;
  initialQuery?: string;
}

const SUBSYSTEM_OPTIONS = [
  'all',
  'cloudflared',
  'auth',
  'judge',
  'submission',
  'problem',
  'contest',
  'media',
  'ide',
  'admin',
  'database',
  'http',
  'system',
] as const;

export const AdminSystemLogsPanel: React.FC<AdminSystemLogsPanelProps> = ({
  token,
  onToast,
  initialQuery = '',
}) => {
  const { t, lang } = useI18n();
  const { copiedKey, copy } = useCopyToClipboard(2000);

  const [logs, setLogs] = useState<SystemErrorLogItem[]>([]);
  const [summary, setSummary] = useState<LogsSummary>({
    total_open: 0,
    critical_24h: 0,
    errors_24h: 0,
  });
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<ParsedApiError | null>(null);

  const [searchQ, setSearchQ] = useState(initialQuery);
  const [subsystem, setSubsystem] = useState<string>('all');
  const [severity, setSeverity] = useState<string>('all');
  const [resolvedFilter, setResolvedFilter] = useState<'open' | 'resolved' | 'all'>(
    initialQuery.trim() ? 'all' : 'open',
  );
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [pruning, setPruning] = useState(false);

  const fetchLogs = useCallback(
    async (isCancelled?: () => boolean) => {
      setLoading(true);
      setApiError(null);
      try {
        const qs = new URLSearchParams();
        if (searchQ.trim()) qs.set('q', searchQ.trim());
        if (subsystem !== 'all') qs.set('subsystem', subsystem);
        if (severity !== 'all') qs.set('severity', severity);
        qs.set('resolved', resolvedFilter);
        qs.set('page', String(page));
        qs.set('per_page', '25');

        const res = await fetch(`/api/v2/admin/logs?${qs.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (isCancelled?.()) return;
        const data = await res.json();
        if (isCancelled?.()) return;
        if (!res.ok) {
          setApiError(parseApiError(data, t('logs.load_failed'), res.status));
          return;
        }
        const nextLogs = (data.data || []) as SystemErrorLogItem[];
        setLogs(nextLogs);
        if (nextLogs.length === 1 && searchQ.trim() && nextLogs[0].error_id === searchQ.trim()) {
          setExpandedId(nextLogs[0].id);
        }
        if (data.summary) setSummary(data.summary as LogsSummary);
        if (data.pagination) {
          setTotalPages(Math.max(1, Number(data.pagination.total_pages) || 1));
        }
      } catch {
        if (!isCancelled?.()) {
          setApiError({ message: t('logs.load_failed') });
        }
      } finally {
        if (!isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    [page, resolvedFilter, searchQ, severity, subsystem, t, token],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void fetchLogs(() => cancelled);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchLogs]);

  const handleToggleResolve = async (item: SystemErrorLogItem) => {
    try {
      const res = await fetch(`/api/v2/admin/logs/${item.id}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_resolved: !item.is_resolved }),
      });
      const data = await res.json();
      if (!res.ok) {
        const parsed = parseApiError(data, t('logs.resolve_failed'), res.status);
        setApiError(parsed);
        onToast(parsed.message, true);
        return;
      }
      onToast(
        !item.is_resolved ? t('logs.marked_resolved') : t('logs.marked_reopened'),
      );
      void fetchLogs();
    } catch {
      onToast(t('logs.resolve_failed'), true);
    }
  };

  const handlePruneOld = async () => {
    setPruning(true);
    try {
      const res = await fetch('/api/v2/admin/logs/prune?older_than_days=30', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        const parsed = parseApiError(data, t('logs.prune_failed'), res.status);
        setApiError(parsed);
        onToast(parsed.message, true);
        return;
      }
      const deleted = Number(data.deleted_count ?? 0);
      onToast(t('logs.pruned_ok').replace('{count}', String(deleted)));
      void fetchLogs();
    } catch {
      onToast(t('logs.prune_failed'), true);
    } finally {
      setPruning(false);
    }
  };

  const severityBadge = (sev: string) => {
    switch (sev) {
      case 'critical':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      case 'warning':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      default:
        return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30';
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', {
        timeZone: getActiveUserTimezone(),
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Header Banner */}
      <div className="p-5 rounded-2xl tyyoj-glass shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25 shrink-0">
            <FileWarning className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('logs.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('logs.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchLogs()}
            disabled={loading}
            className="tyyoj-btn-secondary text-xs min-h-[36px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('logs.refresh')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePruneOld()}
            disabled={pruning}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('logs.prune_old')}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/25">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('logs.kpi_open')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.total_open}
            </div>
          </div>
        </div>

        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25">
            <AlertOctagon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('logs.kpi_critical_24h')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.critical_24h}
            </div>
          </div>
        </div>

        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/25">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('logs.kpi_total_24h')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.errors_24h}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="tyyoj-glass rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => {
              setPage(1);
              setSearchQ(e.target.value);
            }}
            placeholder={t('logs.search_placeholder')}
            className="tyyoj-input w-full pl-8 pr-3 py-2 text-xs rounded-xl"
          />
        </div>

        <select
          value={subsystem}
          onChange={(e) => {
            setPage(1);
            setSubsystem(e.target.value);
          }}
          aria-label={t('logs.filter_subsystem')}
          className="tyyoj-input px-3 py-2 text-xs rounded-xl"
        >
          {SUBSYSTEM_OPTIONS.map((sub) => (
            <option key={sub} value={sub}>
              {sub === 'all' ? t('logs.subsystem_all') : `${t('logs.subsystem_prefix')}: ${sub}`}
            </option>
          ))}
        </select>

        <select
          value={severity}
          onChange={(e) => {
            setPage(1);
            setSeverity(e.target.value);
          }}
          aria-label={t('logs.filter_severity')}
          className="tyyoj-input px-3 py-2 text-xs rounded-xl"
        >
          <option value="all">{t('logs.severity_all')}</option>
          <option value="warning">{t('logs.severity_warning')}</option>
          <option value="error">{t('logs.severity_error')}</option>
          <option value="critical">{t('logs.severity_critical')}</option>
        </select>

        <select
          value={resolvedFilter}
          onChange={(e) => {
            setPage(1);
            setResolvedFilter(e.target.value as 'open' | 'resolved' | 'all');
          }}
          aria-label={t('logs.filter_status')}
          className="tyyoj-input px-3 py-2 text-xs rounded-xl"
        >
          <option value="open">{t('logs.status_open')}</option>
          <option value="resolved">{t('logs.status_resolved')}</option>
          <option value="all">{t('logs.status_all')}</option>
        </select>
      </div>

      <ApiErrorAlert error={apiError} isAdmin onDismiss={() => setApiError(null)} />

      {/* Log Table */}
      <div className="tyyoj-glass rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('common.loading')}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('logs.empty')}
          </div>
        ) : (
          <div className="w-full min-w-0 overflow-x-auto [container-type:inline-size]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-900/10 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-900/[0.03] dark:bg-white/[0.03]">
                  <th className="py-3 px-2.5 whitespace-nowrap">{t('logs.col_time')}</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">{t('logs.col_error_id')}</th>
                  <th className="py-3 px-2 whitespace-nowrap">{t('logs.col_severity')}</th>
                  <th className="py-3 px-2 whitespace-nowrap">{t('logs.col_subsystem')}</th>
                  <th className="py-3 px-2 whitespace-nowrap">{t('logs.col_http')}</th>
                  <th className="py-3 px-2 whitespace-nowrap">{t('logs.col_user')}</th>
                  <th className="py-3 px-2.5">{t('logs.col_summary')}</th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">{t('logs.col_status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                {logs.map((item) => {
                  const isExpanded = expandedId === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatTimestamp(item.created_at)}
                        </td>
                        <td className="py-3 px-2.5 font-mono font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                          {item.error_id}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${severityBadge(
                              item.severity,
                            )}`}
                          >
                            {item.severity}
                          </span>
                        </td>
                        <td className="py-3 px-2 font-mono text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {item.subsystem}
                        </td>
                        <td className="py-3 px-2 font-mono whitespace-nowrap">
                          <span className="font-bold">{item.status_code}</span>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.http_method}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {item.username || (
                            <span className="text-slate-400 italic">{t('logs.guest')}</span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 max-w-[180px] xl:max-w-xs truncate text-slate-800 dark:text-slate-200">
                          {item.admin_detail || item.user_message}
                        </td>
                        <td className="py-3 px-2.5 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            {item.is_resolved ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                {t('logs.resolved_badge')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                                {t('logs.open_badge')}
                              </span>
                            )}
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-900/[0.02] dark:bg-zinc-950/40">
                          <td colSpan={8} className="p-0 max-w-0 w-full overflow-hidden">
                            <div className="sticky left-0 w-full max-w-[100cqi] min-w-0 p-4 space-y-3 box-border overflow-hidden">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs min-w-0">
                                <div className="space-y-1 min-w-0">
                                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    {t('logs.request_path_ip')}
                                  </div>
                                  <div className="font-mono text-slate-800 dark:text-slate-200 break-all">
                                    {item.http_method} {item.request_path} ({item.client_ip || '127.0.0.1'})
                                  </div>
                                </div>
                                <div className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                      {t('logs.user_message_label')}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void copy(`umsg-${item.id}`, item.user_message || '');
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-900/10 dark:border-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
                                      title={t('logs.copy_user_msg')}
                                    >
                                      {copiedKey === `umsg-${item.id}` ? <Check className="w-2.5 h-2.5 text-emerald-500" /> : <Copy className="w-2.5 h-2.5" />}
                                      <span>{t('media.copy')}</span>
                                    </button>
                                  </div>
                                  <div className="text-slate-800 dark:text-slate-200 break-words rounded-lg bg-white/50 dark:bg-zinc-900/50 border border-slate-900/10 dark:border-white/10 p-2.5">
                                    {item.user_message}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                                    {t('logs.admin_detail_label')}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2 max-w-full">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void copy(`adet-${item.id}`, item.admin_detail || '');
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/70 dark:bg-zinc-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      {copiedKey === `adet-${item.id}` ? (
                                        <Check className="w-3 h-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                      <span>{t('logs.copy_admin_detail')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void copy(
                                          `log-${item.id}`,
                                          JSON.stringify(item, null, 2),
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/70 dark:bg-zinc-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      {copiedKey === `log-${item.id}` ? (
                                        <Check className="w-3 h-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                      <span>{t('logs.copy_json')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleToggleResolve(item);
                                      }}
                                      className="tyyoj-btn-primary px-3 py-1 min-h-[28px] text-[11px] whitespace-nowrap shrink-0"
                                    >
                                      {item.is_resolved
                                        ? t('logs.reopen_btn')
                                        : t('logs.resolve_btn')}
                                    </button>
                                  </div>
                                </div>
                                <pre className="w-full max-w-full p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all sm:break-words max-h-48 box-border">
                                  {item.admin_detail}
                                </pre>
                              </div>

                              {item.diagnostics_json &&
                                Object.keys(item.diagnostics_json).length > 0 && (
                                  <div className="space-y-1 min-w-0">
                                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                      {t('logs.diagnostics_label')}
                                    </div>
                                    <pre className="w-full max-w-full p-3 rounded-xl bg-slate-900 text-amber-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all sm:break-words max-h-56 box-border">
                                      {JSON.stringify(item.diagnostics_json, null, 2)}
                                    </pre>
                                  </div>
                                )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-mono">
              {t('logs.page_indicator')
                .replace('{page}', String(page))
                .replace('{total}', String(totalPages))}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="tyyoj-btn-secondary px-3 py-1 min-h-[30px] text-xs"
              >
                {t('pagination.prev')}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="tyyoj-btn-secondary px-3 py-1 min-h-[30px] text-xs"
              >
                {t('pagination.next')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
