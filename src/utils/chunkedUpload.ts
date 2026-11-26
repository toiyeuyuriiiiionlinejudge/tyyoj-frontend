import { useCallback, useRef, useState } from 'react';

export const DEFAULT_CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB
const MAX_CHUNK_RETRIES = 3;

export type ChunkUploadStatus =
  | 'preparing'
  | 'uploading'
  | 'assembling'
  | 'completed'
  | 'error'
  | 'cancelled';

export type ChunkUploadResponse = Record<string, unknown>;

export interface ChunkUploadItem {
  localId: string;
  uploadId?: string;
  file: File;
  filename: string;
  purpose: 'media' | 'problem_data';
  targetCode?: string;
  archiveFormat?: 'auto' | 'themis' | 'codeforces';
  autoPopulate?: boolean;
  totalBytes: number;
  uploadedBytes: number;
  completedChunks: number;
  totalChunks: number;
  percentage: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  status: ChunkUploadStatus;
  error?: string;
  result?: ChunkUploadResponse;
}

export interface StartChunkUploadOptions {
  file: File;
  purpose: 'media' | 'problem_data';
  token: string;
  targetCode?: string;
  archiveFormat?: 'auto' | 'themis' | 'codeforces';
  autoPopulate?: boolean;
  chunkSize?: number;
  onSuccess?: (result: ChunkUploadResponse, file: File) => void;
  onError?: (message: string, file: File) => void;
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string | undefined> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return undefined;
  }
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sendChunkXhr(params: {
  url: string;
  token: string;
  chunkBytes: Blob;
  chunkSha256?: string;
  signal: AbortSignal;
  onProgress: (loaded: number) => void;
}): Promise<{ ok: boolean; status: number; body: ChunkUploadResponse }> {
  const { url, token, chunkBytes, chunkSha256, signal, onProgress } = params;
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    if (chunkSha256) {
      xhr.setRequestHeader('X-Chunk-SHA256', chunkSha256);
    }

    const onAbort = () => xhr.abort();
    signal.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      signal.removeEventListener('abort', onAbort);
      let parsed: ChunkUploadResponse;
      try {
        parsed = JSON.parse(xhr.responseText || '{}') as ChunkUploadResponse;
      } catch {
        parsed = {};
      }
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        body: parsed,
      });
    };

    xhr.onerror = () => {
      signal.removeEventListener('abort', onAbort);
      reject(new Error('Network connection dropped while uploading chunk.'));
    };

    xhr.onabort = () => {
      signal.removeEventListener('abort', onAbort);
      reject(new DOMException('Aborted', 'AbortError'));
    };

    xhr.send(chunkBytes);
  });
}

export function formatTransferBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(val >= 100 || idx === 0 ? 0 : 1) : val.toFixed(2)} ${units[idx]}`;
}

export function formatTransferEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 1) return '< 1s';
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

export function useChunkedUpload() {
  const [uploads, setUploads] = useState<ChunkUploadItem[]>([]);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const optionsMapRef = useRef<Map<string, StartChunkUploadOptions>>(new Map());

  const patchItem = useCallback((localId: string, updater: (prev: ChunkUploadItem) => ChunkUploadItem) => {
    setUploads((prev) => prev.map((item) => (item.localId === localId ? updater(item) : item)));
  }, []);

  const executeUpload = useCallback(
    async (localId: string, opts: StartChunkUploadOptions) => {
      const {
        file,
        purpose,
        token,
        targetCode,
        archiveFormat = 'auto',
        autoPopulate = true,
        chunkSize = DEFAULT_CHUNK_SIZE,
        onSuccess,
        onError,
      } = opts;

      const controller = new AbortController();
      controllersRef.current.set(localId, controller);
      let activeSessionId: string | undefined;

      const failUpload = (msg: string) => {
        patchItem(localId, (item) => ({
          ...item,
          status: 'error',
          error: msg,
          speedBytesPerSec: 0,
          etaSeconds: null,
        }));
        onError?.(msg, file);
      };

      try {
        // Compute optional full-file SHA-256 (up to 128 MB in WebCrypto)
        let expectedSha256: string | undefined;
        if (file.size > 0 && file.size <= 128 * 1024 * 1024 && typeof window !== 'undefined' && window.crypto?.subtle) {
          const fullBuf = await file.arrayBuffer();
          expectedSha256 = await sha256Hex(fullBuf);
        }

        if (controller.signal.aborted) {
          return;
        }

        const initRes = await fetch('/api/v2/uploads/init', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            purpose,
            filename: file.name,
            content_type: file.type || 'application/octet-stream',
            total_size: file.size,
            chunk_size: chunkSize,
            expected_sha256: expectedSha256,
            target_code: purpose === 'problem_data' ? targetCode : undefined,
            archive_format: purpose === 'problem_data' ? archiveFormat : undefined,
            auto_populate: purpose === 'problem_data' ? autoPopulate : undefined,
          }),
        });

        const initJson = await initRes.json().catch(() => ({}));
        if (!initRes.ok) {
          failUpload(initJson.error || `Upload initialization failed (${initRes.status})`);
          return;
        }

        activeSessionId = initJson.upload_id as string;
        const effectiveChunkSize: number = Number(initJson.chunk_size) || chunkSize;
        const totalChunks: number = Number(initJson.total_chunks) || Math.max(1, Math.ceil(file.size / effectiveChunkSize));

        patchItem(localId, (item) => ({
          ...item,
          uploadId: activeSessionId,
          totalChunks,
          status: 'uploading',
          error: undefined,
        }));

        const startedAt = performance.now();
        let confirmedBytes = 0;

        for (let idx = 0; idx < totalChunks; idx += 1) {
          if (controller.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }

          const start = idx * effectiveChunkSize;
          const end = Math.min(start + effectiveChunkSize, file.size);
          const sliceBlob = file.slice(start, end);
          const sliceBuf = await sliceBlob.arrayBuffer();
          const chunkSha = await sha256Hex(sliceBuf);

          let chunkUploaded = false;
          let lastChunkErr = 'Chunk transfer failed';

          for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt += 1) {
            try {
              const res = await sendChunkXhr({
                url: `/api/v2/uploads/${activeSessionId}/chunk/${idx}`,
                token,
                chunkBytes: sliceBlob,
                chunkSha256: chunkSha,
                signal: controller.signal,
                onProgress: (loaded) => {
                  const totalLoaded = Math.min(file.size, confirmedBytes + loaded);
                  const elapsedSecs = Math.max(0.05, (performance.now() - startedAt) / 1000);
                  const speed = totalLoaded / elapsedSecs;
                  const remaining = Math.max(0, file.size - totalLoaded);
                  const eta = speed > 0 ? remaining / speed : null;
                  const pct = Math.min(99, Math.round((totalLoaded / Math.max(1, file.size)) * 100));

                  patchItem(localId, (item) => ({
                    ...item,
                    uploadedBytes: totalLoaded,
                    percentage: pct,
                    speedBytesPerSec: speed,
                    etaSeconds: eta,
                  }));
                },
              });

              if (res.ok) {
                chunkUploaded = true;
                break;
              }
              const errField = res.body?.error;
              lastChunkErr =
                typeof errField === 'string' && errField
                  ? errField
                  : `Chunk ${idx + 1} rejected (${res.status})`;
              if (res.status >= 400 && res.status < 500 && res.status !== 429) {
                break;
              }
            } catch (err: unknown) {
              if (err instanceof DOMException && err.name === 'AbortError') {
                throw err;
              }
              lastChunkErr = err instanceof Error ? err.message : lastChunkErr;
            }

            if (attempt < MAX_CHUNK_RETRIES) {
              await new Promise((r) => setTimeout(r, 400 * attempt));
            }
          }

          if (!chunkUploaded) {
            if (activeSessionId) {
              fetch(`/api/v2/uploads/${activeSessionId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
              }).catch(() => {});
            }
            failUpload(lastChunkErr);
            return;
          }

          confirmedBytes += end - start;
          const elapsedSecs = Math.max(0.05, (performance.now() - startedAt) / 1000);
          const speed = confirmedBytes / elapsedSecs;
          const remaining = Math.max(0, file.size - confirmedBytes);
          const eta = speed > 0 ? remaining / speed : null;
          const pct = Math.min(99, Math.round((confirmedBytes / Math.max(1, file.size)) * 100));

          patchItem(localId, (item) => ({
            ...item,
            uploadedBytes: confirmedBytes,
            completedChunks: idx + 1,
            percentage: pct,
            speedBytesPerSec: speed,
            etaSeconds: eta,
          }));
        }

        patchItem(localId, (item) => ({
          ...item,
          status: 'assembling',
          percentage: 99,
          etaSeconds: 0,
        }));

        const completeRes = await fetch(`/api/v2/uploads/${activeSessionId}/complete`, {
          method: 'POST',
          signal: controller.signal,
          headers: { Authorization: `Bearer ${token}` },
        });
        const completeJson = await completeRes.json().catch(() => ({}));
        if (!completeRes.ok) {
          failUpload(completeJson.error || `Assembly failed (${completeRes.status})`);
          return;
        }

        patchItem(localId, (item) => ({
          ...item,
          status: 'completed',
          uploadedBytes: file.size,
          completedChunks: item.totalChunks,
          percentage: 100,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          result: completeJson,
        }));
        onSuccess?.(completeJson as ChunkUploadResponse, file);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          if (activeSessionId) {
            fetch(`/api/v2/uploads/${activeSessionId}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            }).catch(() => {});
          }
          patchItem(localId, (item) => ({
            ...item,
            status: 'cancelled',
            speedBytesPerSec: 0,
            etaSeconds: null,
          }));
          return;
        }
        failUpload(
          err instanceof Error ? err.message : 'Unexpected error during chunked upload.'
        );
      } finally {
        controllersRef.current.delete(localId);
      }
    },
    [patchItem]
  );

  const startUpload = useCallback(
    async (opts: StartChunkUploadOptions) => {
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const chunkSize = opts.chunkSize || DEFAULT_CHUNK_SIZE;
      const totalChunks = Math.max(1, Math.ceil(opts.file.size / chunkSize));

      const initialItem: ChunkUploadItem = {
        localId,
        file: opts.file,
        filename: opts.file.name,
        purpose: opts.purpose,
        targetCode: opts.targetCode,
        archiveFormat: opts.archiveFormat,
        autoPopulate: opts.autoPopulate,
        totalBytes: opts.file.size,
        uploadedBytes: 0,
        completedChunks: 0,
        totalChunks,
        percentage: 0,
        speedBytesPerSec: 0,
        etaSeconds: null,
        status: 'preparing',
      };

      optionsMapRef.current.set(localId, opts);
      setUploads((prev) => [initialItem, ...prev.slice(0, 14)]);
      await executeUpload(localId, opts);
      return localId;
    },
    [executeUpload]
  );

  const cancelUpload = useCallback((localId: string) => {
    const ctrl = controllersRef.current.get(localId);
    if (ctrl) {
      ctrl.abort();
    }
  }, []);

  const retryUpload = useCallback(
    async (localId: string) => {
      const opts = optionsMapRef.current.get(localId);
      if (!opts) return;
      patchItem(localId, (item) => ({
        ...item,
        status: 'preparing',
        error: undefined,
        uploadedBytes: 0,
        completedChunks: 0,
        percentage: 0,
        speedBytesPerSec: 0,
        etaSeconds: null,
      }));
      await executeUpload(localId, opts);
    },
    [executeUpload, patchItem]
  );

  const dismissUpload = useCallback((localId: string) => {
    const ctrl = controllersRef.current.get(localId);
    if (ctrl) ctrl.abort();
    optionsMapRef.current.delete(localId);
    setUploads((prev) => prev.filter((item) => item.localId !== localId));
  }, []);

  const hasActiveUploads = uploads.some((u) =>
    ['preparing', 'uploading', 'assembling'].includes(u.status)
  );

  return {
    uploads,
    hasActiveUploads,
    startUpload,
    cancelUpload,
    retryUpload,
    dismissUpload,
  };
}
