/**
 * @file Managed 1-to-1 Live Code IDE Runners management console for AdminView.
 */

import React, { useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Ban,
  Check,
  Copy,
  Cpu,
  Edit,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import { ModalShell } from './ModalShell';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';

export interface IdeRunnerItem {
  id: number;
  name: string;
  description: string;
  token_prefix?: string;
  container_name: string;
  endpoint_url: string;
  concurrency: number;
  memory_limit_mb: number;
  cpu_limit: number;
  pids_limit: number;
  auto_start: boolean;
  desired_state: 'running' | 'stopped' | string;
  is_blocked: boolean;
  is_online: boolean;
  active_jobs: number;
  last_heartbeat_at?: string | null;
  last_ping_ms?: number | null;
  last_autostart_attempt_at?: string | null;
  autostart_crash_error_id?: string | null;
  autostart_crash_reason?: string | null;
  autostart_crashed_at?: string | null;
  image_ref?: string;
  container_runtime?: {
    exists?: boolean;
    running?: boolean;
    status?: string;
    oom_killed?: boolean;
    exit_code?: number | null;
    image?: string;
  };
}

interface AdminIdeRunnersSectionProps {
  runners: IdeRunnerItem[];
  loading: boolean;
  token: string;
  onRefresh: () => void;
  onToast: (msg: string, isError?: boolean) => void;
  onInspectErrorLog: (errorId: string) => void;
}

export const AdminIdeRunnersSection: React.FC<AdminIdeRunnersSectionProps> = ({
  runners,
  loading,
  token,
  onRefresh,
  onToast,
  onInspectErrorLog,
}) => {
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IdeRunnerItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    description: 'Isolated Live Code IDE Runner',
    concurrency: 2,
    memory_limit_mb: 1024,
    cpu_limit: 1.0,
    pids_limit: 128,
    auto_start: true,
    start_immediately: true,
    is_blocked: false,
  });

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  });

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      name: `runner-${runners.length + 1}`,
      description: 'Isolated Live Code IDE Runner',
      concurrency: 2,
      memory_limit_mb: 1024,
      cpu_limit: 1.0,
      pids_limit: 128,
      auto_start: true,
      start_immediately: true,
      is_blocked: false,
    });
    setModalOpen(true);
  };

  const openEditModal = (r: IdeRunnerItem) => {
    setEditing(r);
    setForm({
      name: r.name,
      description: r.description || '',
      concurrency: r.concurrency || 2,
      memory_limit_mb: r.memory_limit_mb || 1024,
      cpu_limit: r.cpu_limit || 1.0,
      pids_limit: r.pids_limit || 128,
      auto_start: Boolean(r.auto_start),
      start_immediately: r.desired_state === 'running',
      is_blocked: Boolean(r.is_blocked),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const url = editing
        ? `/api/v2/admin/ide-runners/${editing.id}`
        : '/api/v2/admin/ide-runners';
      const payload = editing
        ? {
            description: form.description,
            concurrency: Number(form.concurrency) || 2,
            memory_limit_mb: Number(form.memory_limit_mb) || 1024,
            cpu_limit: Number(form.cpu_limit) || 1.0,
            pids_limit: Number(form.pids_limit) || 128,
            auto_start: form.auto_start,
            is_blocked: form.is_blocked,
          }
        : {
            name: form.name.trim(),
            description: form.description,
            concurrency: Number(form.concurrency) || 2,
            memory_limit_mb: Number(form.memory_limit_mb) || 1024,
            cpu_limit: Number(form.cpu_limit) || 1.0,
            pids_limit: Number(form.pids_limit) || 128,
            auto_start: form.auto_start,
            start_immediately: form.start_immediately,
          };

      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const d = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        container_error?: string | null;
      };
      if (!res.ok) {
        onToast(d.error || t('admin.worker_save_err'), true);
        return;
      }
      if (d.container_error) {
        onToast(`${d.message || t('admin.worker_save_ok')}: ${d.container_error}`, true);
      } else {
        onToast(d.message || t('admin.worker_save_ok'));
      }
      setModalOpen(false);
      onRefresh();
    } catch {
      onToast(t('admin.judge_network_err'), true);
    } finally {
      setSubmitting(false);
    }
  };

  const runLifecycle = async (
    id: number,
    action: 'start' | 'stop' | 'restart' | 'recreate' | 'toggle-block',
  ) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/v2/admin/ide-runners/${id}/${action}`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const d = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        onToast(d.error || t('admin.worker_action_err'), true);
      } else {
        onToast(d.message || t('admin.worker_action_ok'));
      }
      onRefresh();
    } catch {
      onToast(t('admin.judge_network_err'), true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (r: IdeRunnerItem) => {
    if (!confirm(`${t('admin.worker_confirm_delete')} (${r.name})?`)) return;
    setBusyId(r.id);
    try {
      const res = await fetch(`/api/v2/admin/ide-runners/${r.id}?force=true`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const d = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        onToast(d.error || t('admin.worker_action_err'), true);
      } else {
        onToast(d.message || t('admin.worker_delete_ok'));
      }
      onRefresh();
    } catch {
      onToast(t('admin.judge_network_err'), true);
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyError = async (errId: string) => {
    try {
      await navigator.clipboard.writeText(errId);
      setCopiedId(errId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onToast(t('admin.clipboard_err'), true);
    }
  };

  const onlineCount = runners.filter((r) => r.is_online && !r.is_blocked).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-500" />
            <span>{t('admin.ide_runners_title')}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono tyyoj-glass-subtle text-slate-700 dark:text-slate-200">
              {onlineCount}/{runners.length} {t('admin.online')}
            </span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            {t('admin.ide_runners_desc')}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t('admin.create_ide_runner_btn')}</span>
        </button>
      </div>

      {runners.length === 0 && !loading && (
        <div className="tyyoj-glass rounded-2xl p-6 text-center space-y-3 border border-dashed border-sky-400/35">
          <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center bg-sky-500/12 text-sky-500">
            <Terminal className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('admin.ide_runners_empty_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('admin.ide_runners_empty_desc')}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('admin.create_ide_runner_btn')}</span>
          </button>
        </div>
      )}

      <div className="space-y-4">
        {runners.map((r) => {
          const isBusy = busyId === r.id;
          return (
            <div
              key={r.id}
              className="tyyoj-glass rounded-2xl p-5 space-y-3.5 transition hover:border-sky-400/35"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                      r.is_online && !r.is_blocked
                        ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                        : 'bg-slate-500/12 text-slate-600 dark:text-slate-300 border-slate-500/20'
                    }`}
                  >
                    <Cpu className="w-5 h-5" />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        {r.name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.is_online && !r.is_blocked
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {r.is_online && !r.is_blocked ? t('admin.online') : t('admin.offline')}
                      </span>
                      {r.is_blocked && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-600 dark:text-rose-400">
                          {t('admin.blocked_badge')}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono tyyoj-glass-subtle text-slate-700 dark:text-slate-300">
                        {r.container_name} ({r.container_runtime?.status || 'unknown'})
                      </span>
                      {r.auto_start && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
                          {t('admin.judge_autostart_enabled')}
                        </span>
                      )}
                    </div>

                    {r.description && (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {r.description}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums-meta text-slate-500 dark:text-slate-400">
                      <span>
                        {t('admin.worker_active_jobs')}: {r.active_jobs}/{r.concurrency}
                      </span>
                      <span>
                        {t('admin.col_ping')}:{' '}
                        {typeof r.last_ping_ms === 'number' ? `${r.last_ping_ms.toFixed(1)}ms` : '—'}
                      </span>
                      <span>
                        {r.memory_limit_mb} MB · {Number(r.cpu_limit).toFixed(1)} vCPU · {r.pids_limit} PIDs
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {(!r.is_online || r.desired_state === 'stopped') && !r.is_blocked && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runLifecycle(r.id, 'start')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>{t('admin.worker_start_btn')}</span>
                    </button>
                  )}
                  {(r.is_online || r.desired_state === 'running') && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runLifecycle(r.id, 'stop')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>{t('admin.worker_stop_btn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy || r.is_blocked}
                    onClick={() => void runLifecycle(r.id, 'restart')}
                    className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t('admin.worker_restart_btn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || r.is_blocked}
                    onClick={() => void runLifecycle(r.id, 'recreate')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>{t('admin.worker_recreate_btn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(r)}
                    className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    <Edit className="w-3 h-3" />
                    <span>{t('admin.judge_edit_btn')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void runLifecycle(r.id, 'toggle-block')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-500/12 text-slate-700 dark:text-slate-200 hover:bg-slate-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <Ban className="w-3 h-3" />
                    <span>{r.is_blocked ? t('admin.unblock_judge') : t('admin.block_judge')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(r)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-500/12 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{t('admin.worker_delete_btn')}</span>
                  </button>
                </div>
              </div>

              {r.autostart_crash_reason && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-rose-700 dark:text-rose-200 font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertOctagon className="w-4 h-4 shrink-0" />
                      <span>{t('admin.judge_start_crash_manual_title')}</span>
                    </span>
                    {r.autostart_crashed_at && (
                      <span className="font-mono text-[11px]">
                        {formatDateTime(r.autostart_crashed_at)}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-rose-900 dark:text-rose-100 break-words">
                    {r.autostart_crash_reason}
                  </div>
                  {r.autostart_crash_error_id && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5">
                        <code className="px-2 py-0.5 rounded bg-rose-500/15 font-mono font-bold text-rose-800 dark:text-rose-100">
                          {r.autostart_crash_error_id}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyError(r.autostart_crash_error_id || '')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/70 dark:bg-slate-900/60 text-[11px] font-semibold cursor-pointer"
                        >
                          {copiedId === r.autostart_crash_error_id ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{t('admin.judge_copy')}</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectErrorLog(r.autostart_crash_error_id || '')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <span>{t('admin.judge_view_error_details')}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Create / Edit IDE Runner Modal */}
      <ModalShell
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        icon={<Terminal className="w-4 h-4 text-sky-500" />}
        title={editing ? `${t('admin.edit_ide_runner_title')} — ${editing.name}` : t('admin.create_ide_runner_btn')}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('admin.worker_name_label')}
            </label>
            <input
              type="text"
              required
              disabled={Boolean(editing)}
              pattern="[A-Za-z0-9][A-Za-z0-9_-]{1,48}"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="runner-1"
              className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('admin.judge_desc_label')}
            </label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.worker_concurrency_label')}
              </label>
              <input
                type="number"
                min={1}
                max={32}
                value={form.concurrency}
                onChange={(e) => setForm({ ...form, concurrency: Number(e.target.value) || 2 })}
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.worker_memory_label')}
              </label>
              <input
                type="number"
                min={256}
                max={32768}
                step={128}
                value={form.memory_limit_mb}
                onChange={(e) =>
                  setForm({ ...form, memory_limit_mb: Number(e.target.value) || 1024 })
                }
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.worker_cpu_label')}
              </label>
              <input
                type="number"
                min={0.5}
                max={32}
                step={0.5}
                value={form.cpu_limit}
                onChange={(e) => setForm({ ...form, cpu_limit: Number(e.target.value) || 1.0 })}
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.worker_pids_label')}
              </label>
              <input
                type="number"
                min={64}
                max={2048}
                step={16}
                value={form.pids_limit}
                onChange={(e) => setForm({ ...form, pids_limit: Number(e.target.value) || 128 })}
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.auto_start}
                onChange={(e) => setForm({ ...form, auto_start: e.target.checked })}
                className="rounded accent-emerald-600"
              />
              <span>{t('admin.judge_autostart_toggle')}</span>
            </label>
            {!editing && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.start_immediately}
                  onChange={(e) => setForm({ ...form, start_immediately: e.target.checked })}
                  className="rounded accent-sky-600"
                />
                <span>{t('admin.judge_auto_start_container')}</span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className="tyyoj-btn-secondary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
            >
              {t('admin.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
            >
              {t('admin.judge_save_btn')}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
