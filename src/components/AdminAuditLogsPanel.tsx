/**
 * @file Owner & Super-Admin immutable Audit Log viewer with multi-axis filtering,
 * portaled field-level diff inspection, and safe transactional Revert Preview modal.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { parseApiError, type ParsedApiError } from '../utils/apiError';
import { getActiveUserTimezone } from '../utils/format';
import { ApiErrorAlert } from './ApiErrorAlert';
import { ModalShell } from './ModalShell';

interface AuditFieldDiff {
  field: string;
  before: unknown;
  after: unknown;
}

interface AuditLogItem {
  id: number;
  audit_id: string;
  actor_user_id?: number | null;
  actor_username: string;
  actor_role: string;
  client_ip: string;
  action: 'create' | 'update' | 'delete' | 'revert' | string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  summary: string;
  changed_fields: string[];
  revertible: boolean;
  reverted_from_audit_id?: string | null;
  created_at: string;
}

interface AuditLogDetail extends AuditLogItem {
  before_snapshot?: unknown;
  after_snapshot?: unknown;
  diffs: AuditFieldDiff[];
  metadata_json?: Record<string, unknown>;
  child_reverts?: AuditLogItem[];
}

interface AuditLogsSummary {
  total: number;
  changes_24h: number;
  reverts_count: number;
  revertible_count: number;
}

interface RevertPreviewData {
  id: number;
  audit_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  can_revert: boolean;
  blocked_reason?: string | null;
  warnings: string[];
  current_snapshot?: unknown;
  target_snapshot?: unknown;
  diffs: AuditFieldDiff[];
}

interface AdminAuditLogsPanelProps {
  token: string;
  onToast: (msg: string, isError?: boolean) => void;
}

const ENTITY_OPTIONS = [
  'all',
  'problem',
  'problem_translation',
  'problem_checker',
  'problem_data',
  'contest',
  'user',
  'site_settings',
  'cloudflared',
  'judge',
  'language',
  'blog',
  'organization',
  'media',
] as const;

const ACTION_OPTIONS = ['all', 'create', 'update', 'delete', 'revert'] as const;

function formatAuditValue(val: unknown): string {
  if (val === undefined || val === null) return '—';
  if (typeof val === 'string') return val.length === 0 ? '""' : val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export const AdminAuditLogsPanel: React.FC<AdminAuditLogsPanelProps> = ({
  token,
  onToast,
}) => {
  const { t, lang } = useI18n();
  const { copiedKey, copy } = useCopyToClipboard(2000);

  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [summary, setSummary] = useState<AuditLogsSummary>({
    total: 0,
    changes_24h: 0,
    reverts_count: 0,
    revertible_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<ParsedApiError | null>(null);

  const [searchQ, setSearchQ] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [entityType, setEntityType] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Portaled Detail / Diff Inspection Modal state
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<AuditLogDetail | null>(null);
  const [detailError, setDetailError] = useState<ParsedApiError | null>(null);
  const [showRawSnapshots, setShowRawSnapshots] = useState(false);

  // Portaled Revert Preview & Confirmation Modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<RevertPreviewData | null>(null);
  const [previewError, setPreviewError] = useState<ParsedApiError | null>(null);
  const [revertNote, setRevertNote] = useState('');
  const [reverting, setReverting] = useState(false);

  const fetchAuditLogs = useCallback(
    async (isCancelled?: () => boolean) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('per_page', '25');
        if (searchQ.trim()) params.set('q', searchQ.trim());
        if (actorFilter.trim()) params.set('actor', actorFilter.trim());
        if (entityType !== 'all') params.set('entity_type', entityType);
        if (actionFilter !== 'all') params.set('action', actionFilter);
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);

        const res = await fetch(`/api/v2/admin/audit-logs?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (isCancelled?.()) return;

        if (!res.ok) {
          setApiError(parseApiError(data, t('audit.load_failed'), res.status));
          return;
        }
        setApiError(null);
        setItems(Array.isArray(data.data) ? data.data : []);
        if (data.summary) {
          setSummary({
            total: Number(data.summary.total ?? 0),
            changes_24h: Number(data.summary.changes_24h ?? 0),
            reverts_count: Number(data.summary.reverts_count ?? 0),
            revertible_count: Number(data.summary.revertible_count ?? 0),
          });
        }
        setTotalPages(Math.max(1, Number(data.pagination?.total_pages ?? 1)));
      } catch {
        if (!isCancelled?.()) {
          setApiError({ message: t('audit.load_failed') });
        }
      } finally {
        if (!isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    [actionFilter, actorFilter, entityType, fromDate, page, searchQ, t, toDate, token],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void fetchAuditLogs(() => cancelled);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAuditLogs]);

  const openDetailModal = async (refId: string) => {
    setDetailError(null);
    setShowRawSnapshots(false);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/v2/admin/audit-logs/${encodeURIComponent(refId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        const parsed = parseApiError(data, t('audit.detail_load_failed'), res.status);
        setDetailError(parsed);
        onToast(parsed.message, true);
        return;
      }
      setSelectedDetail(data.data ?? null);
    } catch {
      const msg = t('audit.detail_load_failed');
      setDetailError({ message: msg });
      onToast(msg, true);
    } finally {
      setDetailLoading(false);
    }
  };

  const openRevertPreview = async (refId: string) => {
    setPreviewOpen(true);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);
    setRevertNote('');
    try {
      const res = await fetch(
        `/api/v2/admin/audit-logs/${encodeURIComponent(refId)}/revert-preview`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setPreviewError(parseApiError(data, t('audit.preview_failed'), res.status));
        return;
      }
      setPreviewData(data.data ?? null);
    } catch {
      setPreviewError({ message: t('audit.preview_failed') });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmRevert = async () => {
    if (!previewData || !previewData.can_revert || reverting) return;
    setReverting(true);
    setPreviewError(null);
    try {
      const res = await fetch(
        `/api/v2/admin/audit-logs/${encodeURIComponent(previewData.audit_id)}/revert`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(revertNote.trim() ? { note: revertNote.trim() } : {}),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        const parsed = parseApiError(data, t('audit.revert_failed'), res.status);
        setPreviewError(parsed);
        onToast(parsed.message, true);
        return;
      }

      const revId = data.data?.revert_audit_id || '';
      const compileInfo = data.data?.checker_compile;
      let toastText = t('audit.revert_success').replace(
        '{id}',
        revId || previewData.audit_id,
      );
      if (compileInfo && typeof compileInfo.status === 'string') {
        toastText += ` (${t('audit.checker_compile_status')}: ${compileInfo.status})`;
      }
      onToast(toastText);
      setPreviewOpen(false);
      setPreviewData(null);
      setSelectedDetail(null);
      void fetchAuditLogs();
    } catch {
      const msg = t('audit.revert_failed');
      setPreviewError({ message: msg });
      onToast(msg, true);
    } finally {
      setReverting(false);
    }
  };

  const resetFilters = () => {
    setPage(1);
    setSearchQ('');
    setActorFilter('');
    setEntityType('all');
    setActionFilter('all');
    setFromDate('');
    setToDate('');
  };

  const hasActiveFilters = Boolean(
    searchQ.trim() ||
      actorFilter.trim() ||
      entityType !== 'all' ||
      actionFilter !== 'all' ||
      fromDate ||
      toDate,
  );

  const actionBadgeClass = (act: string) => {
    switch (act) {
      case 'create':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'delete':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      case 'revert':
        return 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30';
      default:
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
    }
  };

  const formatActionLabel = (act: string) => {
    switch (act) {
      case 'create':
        return t('audit.action_create');
      case 'update':
        return t('audit.action_update');
      case 'delete':
        return t('audit.action_delete');
      case 'revert':
        return t('audit.action_revert');
      default:
        return act;
    }
  };

  const formatEntityLabel = (et: string) => {
    const key = `audit.entity_${et}`;
    const translated = t(key);
    return translated === key ? et : translated;
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', {
        timeZone: getActiveUserTimezone(),
        year: 'numeric',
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
    <div data-testid="audit-logs-panel" className="space-y-5 min-w-0 max-w-full">
      {/* Header */}
      <div className="p-5 rounded-2xl tyyoj-glass shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 border border-violet-500/25 shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('audit.title')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('audit.subtitle')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void fetchAuditLogs()}
          disabled={loading}
          className="tyyoj-btn-secondary text-xs min-h-[36px] shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('audit.refresh')}</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-slate-500/12 text-slate-700 dark:text-slate-300 border border-slate-500/25">
            <History className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('audit.kpi_total')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.total}
            </div>
          </div>
        </div>

        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/25">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('audit.kpi_24h')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.changes_24h}
            </div>
          </div>
        </div>

        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 border border-violet-500/25">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('audit.kpi_reverts')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.reverts_count}
            </div>
          </div>
        </div>

        <div className="tyyoj-glass rounded-2xl p-4 flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('audit.kpi_revertible')}
            </div>
            <div className="text-xl font-bold text-slate-900 dark:text-white font-mono">
              {summary.revertible_count}
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="tyyoj-glass rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => {
                setPage(1);
                setSearchQ(e.target.value);
              }}
              placeholder={t('audit.search_placeholder')}
              className="tyyoj-input w-full pl-9 pr-3 py-2 text-xs rounded-lg"
            />
          </div>

          <input
            type="text"
            value={actorFilter}
            onChange={(e) => {
              setPage(1);
              setActorFilter(e.target.value);
            }}
            placeholder={t('audit.filter_actor')}
            aria-label={t('audit.filter_actor')}
            className="tyyoj-input w-full px-3 py-2 text-xs rounded-lg"
          />

          <select
            value={entityType}
            onChange={(e) => {
              setPage(1);
              setEntityType(e.target.value);
            }}
            aria-label={t('audit.filter_entity')}
            className="tyyoj-select w-full px-3 py-2 text-xs rounded-lg"
          >
            {ENTITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'all' ? t('audit.entity_all') : formatEntityLabel(opt)}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => {
              setPage(1);
              setActionFilter(e.target.value);
            }}
            aria-label={t('audit.filter_action')}
            className="tyyoj-select w-full px-3 py-2 text-xs rounded-lg"
          >
            {ACTION_OPTIONS.map((act) => (
              <option key={act} value={act}>
                {act === 'all' ? t('audit.action_all') : formatActionLabel(act)}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value);
              }}
              aria-label={t('audit.filter_from')}
              className="tyyoj-input w-full px-2 py-2 text-xs rounded-lg min-w-0"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
              aria-label={t('audit.filter_to')}
              className="tyyoj-input w-full px-2 py-2 text-xs rounded-lg min-w-0"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 dark:text-pink-400 hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{t('audit.clear_filters')}</span>
            </button>
          </div>
        )}
      </div>

      <ApiErrorAlert
        error={apiError || detailError}
        isAdmin
        onDismiss={() => {
          setApiError(null);
          setDetailError(null);
        }}
      />

      {/* Responsive Audit Table */}
      <div className="tyyoj-glass rounded-2xl overflow-hidden shadow-sm">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('common.loading')}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('audit.empty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">{t('audit.col_time_ref')}</th>
                  <th className="py-3 px-3 font-semibold">{t('audit.col_actor')}</th>
                  <th className="py-3 px-3 font-semibold">{t('audit.col_action')}</th>
                  <th className="py-3 px-3 font-semibold">{t('audit.col_entity')}</th>
                  <th className="py-3 px-3 font-semibold">{t('audit.col_fields')}</th>
                  <th className="py-3 px-3 font-semibold">{t('audit.col_summary')}</th>
                  <th className="py-3 px-4 text-right font-semibold">{t('audit.col_actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {items.map((item) => {
                  const previewFields = item.changed_fields.slice(0, 3);
                  const extraFieldCount = item.changed_fields.length - previewFields.length;
                  return (
                    <tr
                      key={item.id}
                      data-testid={`audit-log-row-${item.audit_id}`}
                      className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.025] transition-colors align-top"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                          {item.audit_id}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {formatTimestamp(item.created_at)}
                        </div>
                        {item.reverted_from_audit_id && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25 font-mono text-[10px]">
                              <RotateCcw className="w-2.5 h-2.5" />
                              {item.reverted_from_audit_id}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {item.actor_username}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-900/8 dark:bg-white/10 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                            {item.actor_role}
                          </span>
                          {item.client_ip && (
                            <span className="text-[10px] font-mono text-slate-400">
                              {item.client_ip}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${actionBadgeClass(item.action)}`}
                        >
                          {formatActionLabel(item.action)}
                        </span>
                      </td>

                      <td className="py-3 px-3 min-w-[160px]">
                        <div className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-900/7 dark:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          {formatEntityLabel(item.entity_type)}
                        </div>
                        <div className="font-semibold text-slate-800 dark:text-slate-100 mt-1 break-words">
                          {item.entity_label}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 break-all">
                          {item.entity_id}
                        </div>
                      </td>

                      <td className="py-3 px-3 max-w-[200px]">
                        {item.changed_fields.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {previewFields.map((field) => (
                              <span
                                key={field}
                                className="px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-800 dark:text-amber-200 border border-amber-500/25 font-mono text-[10px]"
                              >
                                {field}
                              </span>
                            ))}
                            {extraFieldCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-900/10 dark:bg-white/10 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                                +{extraFieldCount}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-[260px]">
                        <p className="text-slate-700 dark:text-slate-200 break-words">
                          {item.summary}
                        </p>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`audit-inspect-${item.audit_id}`}
                            disabled={detailLoading}
                            onClick={() => void openDetailModal(item.audit_id)}
                            className="tyyoj-btn-secondary px-2.5 py-1 min-h-[30px] text-[11px]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{t('audit.inspect_btn')}</span>
                          </button>

                          {item.revertible ? (
                            <button
                              type="button"
                              data-testid={`audit-revert-${item.audit_id}`}
                              onClick={() => void openRevertPreview(item.audit_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg border border-amber-500/35 bg-amber-500/12 hover:bg-amber-500/22 text-amber-800 dark:text-amber-200 text-[11px] font-semibold cursor-pointer transition"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{t('audit.revert_btn')}</span>
                            </button>
                          ) : (
                            <span
                              title={t('audit.non_revertible_hint')}
                              className="inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-lg border border-slate-500/20 bg-slate-500/8 text-slate-500 dark:text-slate-400 text-[10px] font-medium"
                            >
                              <Lock className="w-3 h-3" />
                              <span>{t('audit.protected_badge')}</span>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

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

      {/* PORTALED DETAIL & FIELD DIFF MODAL */}
      <ModalShell
        isOpen={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        icon={<History className="w-4 h-4 text-violet-500" />}
        title={
          selectedDetail
            ? `${selectedDetail.audit_id} — ${selectedDetail.entity_label}`
            : t('audit.detail_title')
        }
        maxWidthClass="max-w-5xl"
      >
        {selectedDetail && (
          <div data-testid="audit-detail-modal" className="p-6 space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/10 dark:border-white/10">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('audit.col_time_ref')}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {selectedDetail.audit_id}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copy(`detail-${selectedDetail.audit_id}`, selectedDetail.audit_id)
                    }
                    className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 cursor-pointer"
                    title={t('audit.copy_id')}
                  >
                    {copiedKey === `detail-${selectedDetail.audit_id}` ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400" />
                    )}
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatTimestamp(selectedDetail.created_at)}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('audit.col_actor')}
                </div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1">
                  {selectedDetail.actor_username} ({selectedDetail.actor_role})
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedDetail.client_ip || '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('audit.col_entity')}
                </div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1">
                  {formatEntityLabel(selectedDetail.entity_type)}
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                  {selectedDetail.entity_id}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('audit.col_action')}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${actionBadgeClass(selectedDetail.action)}`}
                  >
                    {formatActionLabel(selectedDetail.action)}
                  </span>
                  {selectedDetail.reverted_from_audit_id && (
                    <button
                      type="button"
                      onClick={() =>
                        void openDetailModal(selectedDetail.reverted_from_audit_id!)
                      }
                      className="px-2 py-0.5 rounded bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25 font-mono text-[10px] hover:underline cursor-pointer"
                    >
                      {t('audit.from_entry')}: {selectedDetail.reverted_from_audit_id}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/40 dark:bg-white/[0.02] text-slate-800 dark:text-slate-100">
              {selectedDetail.summary}
            </div>

            {/* Diff Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t('audit.field_diffs_heading')} ({selectedDetail.diffs.length})
              </h3>
              {selectedDetail.diffs.length === 0 ? (
                <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400">
                  {t('audit.no_field_diffs')}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900/[0.04] dark:bg-white/[0.04] border-b border-slate-900/10 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3 font-semibold w-44">{t('audit.diff_field')}</th>
                        <th className="py-2.5 px-3 font-semibold">{t('audit.diff_before')}</th>
                        <th className="py-2.5 px-3 font-semibold">{t('audit.diff_after')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                      {selectedDetail.diffs.map((diff) => (
                        <tr key={diff.field} className="align-top">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 dark:text-slate-100 break-all">
                            {diff.field}
                          </td>
                          <td className="py-2.5 px-3">
                            <pre className="p-2 rounded-lg bg-rose-500/8 border border-rose-500/20 text-rose-900 dark:text-rose-200 font-mono text-[11px] whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                              {formatAuditValue(diff.before)}
                            </pre>
                          </td>
                          <td className="py-2.5 px-3">
                            <pre className="p-2 rounded-lg bg-emerald-500/8 border border-emerald-500/20 text-emerald-900 dark:text-emerald-200 font-mono text-[11px] whitespace-pre-wrap break-words max-h-56 overflow-y-auto">
                              {formatAuditValue(diff.after)}
                            </pre>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {selectedDetail.metadata_json &&
              Object.keys(selectedDetail.metadata_json).length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('audit.metadata_heading')}
                  </div>
                  <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-words max-h-48">
                    {JSON.stringify(selectedDetail.metadata_json, null, 2)}
                  </pre>
                </div>
              )}

            {/* Toggle Raw Redacted Snapshots */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowRawSnapshots((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {showRawSnapshots ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
                <span>{t('audit.toggle_raw_snapshots')}</span>
              </button>

              {showRawSnapshots && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {t('audit.snapshot_before')}
                    </div>
                    <pre className="p-3 rounded-xl bg-slate-900 text-rose-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-words max-h-64">
                      {selectedDetail.before_snapshot
                        ? JSON.stringify(selectedDetail.before_snapshot, null, 2)
                        : 'null'}
                    </pre>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {t('audit.snapshot_after')}
                    </div>
                    <pre className="p-3 rounded-xl bg-slate-900 text-emerald-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-words max-h-64">
                      {selectedDetail.after_snapshot
                        ? JSON.stringify(selectedDetail.after_snapshot, null, 2)
                        : 'null'}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            {selectedDetail.child_reverts && selectedDetail.child_reverts.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('audit.child_reverts_heading')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedDetail.child_reverts.map((rev) => (
                    <button
                      key={rev.audit_id}
                      type="button"
                      onClick={() => void openDetailModal(rev.audit_id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25 font-mono text-[11px] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{rev.audit_id}</span>
                      <span>({rev.actor_username})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-900/10 dark:border-white/10">
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="tyyoj-btn-secondary px-4 min-h-[36px] text-xs"
              >
                {t('common.close')}
              </button>
              {selectedDetail.revertible && (
                <button
                  type="button"
                  onClick={() => void openRevertPreview(selectedDetail.audit_id)}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('audit.revert_to_before_btn')}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </ModalShell>

      {/* PORTALED REVERT PREVIEW & CONFIRMATION MODAL */}
      <ModalShell
        isOpen={previewOpen}
        onClose={() => {
          if (!reverting) setPreviewOpen(false);
        }}
        icon={<ShieldAlert className="w-4 h-4 text-amber-500" />}
        title={
          previewData
            ? `${t('audit.revert_preview_title')}: ${previewData.audit_id}`
            : t('audit.revert_preview_title')
        }
        maxWidthClass="max-w-4xl"
      >
        <div data-testid="audit-revert-preview-modal" className="p-6 space-y-4 text-xs">
          <ApiErrorAlert
            error={previewError}
            isAdmin
            onDismiss={() => setPreviewError(null)}
          />

          {previewLoading ? (
            <div className="py-10 text-center text-slate-500 dark:text-slate-400">
              {t('audit.loading_preview')}
            </div>
          ) : (
            previewData && (
              <>
                <div className="flex flex-wrap items-center gap-2 p-3.5 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.04] border border-slate-900/10 dark:border-white/10">
                  <span className="px-2 py-0.5 rounded bg-slate-900/10 dark:bg-white/10 font-semibold text-slate-700 dark:text-slate-200">
                    {formatEntityLabel(previewData.entity_type)}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {previewData.entity_label}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    ({previewData.entity_id})
                  </span>
                </div>

                {previewData.blocked_reason && (
                  <div className="p-4 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <div className="space-y-1">
                      <div className="font-bold">{t('audit.revert_blocked_title')}</div>
                      <p>{previewData.blocked_reason}</p>
                    </div>
                  </div>
                )}

                {previewData.warnings.length > 0 && (
                  <div className="space-y-2">
                    {previewData.warnings.map((w, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-100 flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <span>{t('audit.preview_current_label')}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('audit.preview_target_label')}</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      ({previewData.diffs.length})
                    </span>
                  </div>

                  {previewData.diffs.length === 0 ? (
                    <div className="p-4 rounded-xl border border-slate-900/10 dark:border-white/10 text-slate-500 dark:text-slate-400">
                      {t('audit.preview_no_diffs')}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900/[0.04] dark:bg-white/[0.04] border-b border-slate-900/10 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3 font-semibold w-44">
                              {t('audit.diff_field')}
                            </th>
                            <th className="py-2.5 px-3 font-semibold">
                              {t('audit.preview_current_label')}
                            </th>
                            <th className="py-2.5 px-3 font-semibold">
                              {t('audit.preview_target_label')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                          {previewData.diffs.map((diff) => (
                            <tr key={diff.field} className="align-top">
                              <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 dark:text-slate-100 break-all">
                                {diff.field}
                              </td>
                              <td className="py-2.5 px-3">
                                <pre className="p-2 rounded-lg bg-rose-500/8 border border-rose-500/20 text-rose-900 dark:text-rose-200 font-mono text-[11px] whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                                  {formatAuditValue(diff.before)}
                                </pre>
                              </td>
                              <td className="py-2.5 px-3">
                                <pre className="p-2 rounded-lg bg-emerald-500/8 border border-emerald-500/20 text-emerald-900 dark:text-emerald-200 font-mono text-[11px] whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                                  {formatAuditValue(diff.after)}
                                </pre>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {previewData.can_revert && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="audit-revert-note"
                      className="block font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {t('audit.revert_note_label')}
                    </label>
                    <input
                      id="audit-revert-note"
                      type="text"
                      maxLength={500}
                      value={revertNote}
                      onChange={(e) => setRevertNote(e.target.value)}
                      placeholder={t('audit.revert_note_placeholder')}
                      className="tyyoj-input w-full px-3 py-2 text-xs rounded-lg"
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-900/10 dark:border-white/10">
                  <button
                    type="button"
                    disabled={reverting}
                    onClick={() => setPreviewOpen(false)}
                    className="tyyoj-btn-secondary px-4 min-h-[36px] text-xs"
                  >
                    {t('admin.cancel')}
                  </button>
                  <button
                    type="button"
                    data-testid="audit-confirm-revert-btn"
                    disabled={!previewData.can_revert || reverting}
                    onClick={() => void handleConfirmRevert()}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${reverting ? 'animate-spin' : ''}`} />
                    <span>
                      {reverting ? t('audit.reverting_btn') : t('audit.confirm_revert_btn')}
                    </span>
                  </button>
                </div>
              </>
            )
          )}
        </div>
      </ModalShell>
    </div>
  );
};
