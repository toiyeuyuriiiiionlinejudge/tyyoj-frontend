/**
 * @file Visual upload queue monitor displaying real-time chunk progress, speed, and ETA.
 */

import React from 'react';
import {
  CheckCircle2,
  XCircle,
  Ban,
  RotateCcw,
  X,
  Loader2,
  FileUp,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import {
  ChunkUploadItem,
  formatTransferBytes,
  formatTransferEta,
} from '../utils/chunkedUpload';

interface ChunkedUploadProgressProps {
  uploads: ChunkUploadItem[];
  onCancel: (localId: string) => void;
  onRetry: (localId: string) => void;
  onDismiss: (localId: string) => void;
}

export const ChunkedUploadProgress: React.FC<ChunkedUploadProgressProps> = ({
  uploads,
  onCancel,
  onRetry,
  onDismiss,
}) => {
  const { t } = useI18n();

  if (!uploads || uploads.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2.5" data-testid="chunked-upload-progress-list">
      {uploads.map((item) => {
        const isActive =
          item.status === 'preparing' ||
          item.status === 'uploading' ||
          item.status === 'assembling';
        const isDone = item.status === 'completed';
        const isError = item.status === 'error';
        const isCancelled = item.status === 'cancelled';

        const barColor = isDone
          ? 'bg-emerald-500'
          : isError
          ? 'bg-red-500'
          : isCancelled
          ? 'bg-slate-400 dark:bg-zinc-600'
          : 'bg-rose-600';

        const statusLabel =
          item.status === 'preparing'
            ? t('upload.status_preparing')
            : item.status === 'uploading'
            ? t('upload.status_uploading')
            : item.status === 'assembling'
            ? t('upload.status_assembling')
            : item.status === 'completed'
            ? t('upload.status_completed')
            : item.status === 'cancelled'
            ? t('upload.status_cancelled')
            : t('upload.status_error');

        return (
          <div
            key={item.localId}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-950/90 p-3.5 shadow-xs space-y-2"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="shrink-0">
                  {isActive && <Loader2 className="w-4 h-4 text-rose-500 animate-spin" />}
                  {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                  {isError && <XCircle className="w-4 h-4 text-red-500" />}
                  {isCancelled && <Ban className="w-4 h-4 text-slate-400" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <FileUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                      {item.filename}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                    <span className="font-semibold text-slate-700 dark:text-zinc-300">
                      {statusLabel}
                    </span>
                    <span className="font-mono">
                      {formatTransferBytes(item.uploadedBytes)} / {formatTransferBytes(item.totalBytes)}
                    </span>
                    <span>
                      {t('upload.chunk_progress')} {item.completedChunks} / {item.totalChunks}
                    </span>
                    {isActive && item.speedBytesPerSec > 0 && (
                      <span className="font-mono text-rose-600 dark:text-rose-400">
                        {formatTransferBytes(item.speedBytesPerSec)}/s • {t('upload.eta')}{' '}
                        {formatTransferEta(item.etaSeconds)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold font-mono text-slate-800 dark:text-zinc-200 w-10 text-right">
                  {item.percentage}%
                </span>
                {isActive && (
                  <button
                    type="button"
                    onClick={() => onCancel(item.localId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>{t('upload.cancel')}</span>
                  </button>
                )}
                {(isError || isCancelled) && (
                  <button
                    type="button"
                    onClick={() => onRetry(item.localId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t('upload.retry')}</span>
                  </button>
                )}
                {!isActive && (
                  <button
                    type="button"
                    onClick={() => onDismiss(item.localId)}
                    title={t('upload.dismiss')}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${barColor}`}
                style={{ width: `${item.percentage}%` }}
              />
            </div>

            {isError && item.error && (
              <p className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                {item.error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};
