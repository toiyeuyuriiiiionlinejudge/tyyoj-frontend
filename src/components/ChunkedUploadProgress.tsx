/**
 * @file Resumable parallel chunked upload queue card displaying speed, ETA,
 * adaptive concurrency streams, and Pause / Resume / Cancel / Retry actions.
 */

import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import type { ChunkedUploadTask } from '../utils/parallelChunkUploader';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatEta(secs: number | null): string {
  if (secs === null || !Number.isFinite(secs) || secs < 0) return '--';
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${s}s`;
}

interface Props {
  uploads: ChunkedUploadTask[];
  onPause?: (clientId: string) => void;
  onResume?: (clientId: string) => void;
  onCancel?: (clientId: string) => void;
  onRetry?: (clientId: string) => void;
  onDismiss?: (clientId: string) => void;
}

export const ChunkedUploadProgress: React.FC<Props> = ({
  uploads,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onDismiss,
}) => {
  const { t } = useI18n();
  if (!uploads || uploads.length === 0) return null;

  return (
    <div className="space-y-2.5" data-testid="chunked-upload-progress-list">
      {uploads.map((state) => {
        const isActive =
          state.status === 'hashing' || state.status === 'uploading' || state.status === 'assembling';
        const isPaused = state.status === 'paused';
        const isDone = state.status === 'done';
        const isError = state.status === 'error' || state.status === 'canceled';

        return (
          <div
            key={state.clientId}
            data-testid="chunked-upload-progress"
            className="tyyoj-glass-subtle rounded-xl border border-slate-900/10 dark:border-white/15 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {state.status === 'hashing' && (
                  <ShieldCheck className="w-4 h-4 text-sky-500 animate-pulse shrink-0" />
                )}
                {(state.status === 'uploading' || state.status === 'assembling') && (
                  <Loader2 className="w-4 h-4 text-pink-500 animate-spin shrink-0" />
                )}
                {isPaused && <Pause className="w-4 h-4 text-amber-500 shrink-0" />}
                {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                {isError && <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />}
                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {state.fileName}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  {state.percent}%
                </span>
                {(state.status === 'uploading' || state.status === 'hashing') && onPause && (
                  <button
                    type="button"
                    onClick={() => onPause(state.clientId)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                    title={t('upload.pause_btn')}
                  >
                    <Pause className="w-3 h-3" />
                    <span>{t('upload.pause_btn')}</span>
                  </button>
                )}
                {isPaused && onResume && (
                  <button
                    type="button"
                    onClick={() => onResume(state.clientId)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                    title={t('upload.resume_btn')}
                  >
                    <Play className="w-3 h-3" />
                    <span>{t('upload.resume_btn')}</span>
                  </button>
                )}
                {(isActive || isPaused) && onCancel && (
                  <button
                    type="button"
                    onClick={() => onCancel(state.clientId)}
                    className="p-1 rounded hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 transition cursor-pointer"
                    title={t('upload.cancel_btn')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {state.status === 'error' && onRetry && (
                  <button
                    type="button"
                    onClick={() => onRetry(state.clientId)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t('upload.retry_btn')}
                  </button>
                )}
                {(isDone || isError) && onDismiss && (
                  <button
                    type="button"
                    onClick={() => onDismiss(state.clientId)}
                    className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 cursor-pointer"
                    title={t('upload.dismiss_btn')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 rounded-full ${
                  isDone
                    ? 'bg-emerald-500'
                    : isError
                      ? 'bg-rose-500'
                      : isPaused
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-pink-500 via-purple-500 to-sky-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, state.percent))}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
              <span>
                {formatBytes(state.bytesUploaded)} / {formatBytes(state.totalBytes)}
                {state.totalChunks > 1
                  ? ` • ${t('upload.chunks_progress', {
                      done: state.completedChunks,
                      total: state.totalChunks,
                    })}`
                  : ''}
              </span>
              {state.status === 'hashing' && <span>{t('upload.status_preparing')}</span>}
              {state.status === 'uploading' && (
                <span>
                  {formatBytes(state.speedBps)}/s • ETA {formatEta(state.etaSeconds)} • {state.concurrency}x
                  {state.resumedFromChunks > 0 ? ` • ${t('upload.resumed_badge')}` : ''}
                </span>
              )}
              {isPaused && <span>{t('upload.paused_status')}</span>}
              {state.status === 'assembling' && <span>{t('upload.status_assembling')}</span>}
              {isDone && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  {t('upload.status_completed')}
                </span>
              )}
              {state.status === 'canceled' && (
                <span className="text-amber-600 dark:text-amber-400">
                  {t('upload.status_cancelled')}
                </span>
              )}
            </div>

            {state.errorMessage && (
              <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
                {state.errorMessage}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
