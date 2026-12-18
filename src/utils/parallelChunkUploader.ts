/**
 * @file Multi-file adaptive parallel chunked upload queue supporting O(chunkSize)
 * streaming SHA-256, per-chunk `X-Chunk-SHA256` verification, adaptive concurrency
 * ramping (3-4 -> min(6, serverMax)), 429/5xx throttle-down, and Pause/Resume.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export const SINGLE_REQUEST_THRESHOLD_BYTES = 8 * 1024 * 1024; // 8 MiB
export const CHUNK_4MB = 4 * 1024 * 1024;
export const CHUNK_8MB = 8 * 1024 * 1024;

export type UploadStatus =
  | 'hashing'
  | 'uploading'
  | 'paused'
  | 'assembling'
  | 'done'
  | 'error'
  | 'canceled';

export interface ChunkedUploadTask {
  clientId: string;
  fileName: string;
  totalBytes: number;
  bytesUploaded: number;
  percent: number;
  speedBps: number;
  etaSeconds: number | null;
  completedChunks: number;
  totalChunks: number;
  concurrency: number;
  maxConcurrency: number;
  resumedFromChunks: number;
  status: UploadStatus;
  errorMessage?: string;
}

export interface StartChunkedUploadOptions {
  file: File;
  purpose: 'media' | 'problem_data' | 'problem_testdata' | 'generic';
  token: string;
  targetCode?: string;
  targetUid?: string;
  archiveFormat?: string;
  autoPopulate?: boolean;
  onSuccess?: (result: Record<string, unknown>) => void;
  onError?: (message: string) => void;
}

interface StoredResumeSession {
  uploadId: string;
  chunkSize: number;
  totalChunks: number;
  maxConcurrency: number;
  expiresAt: string;
}

interface TaskRuntime {
  options: StartChunkedUploadOptions;
  uploadId: string | null;
  storageKey: string;
  pauseRequested: boolean;
  cancelRequested: boolean;
  xhrs: Set<XMLHttpRequest>;
}

const RESUME_KEY_PREFIX = 'tyyoj_upload_resume:v2:';

function resumeStorageKey(opts: Pick<StartChunkedUploadOptions, 'file' | 'purpose' | 'targetCode'>): string {
  return `${RESUME_KEY_PREFIX}${opts.purpose}:${opts.targetCode || ''}:${opts.file.name}:${opts.file.size}:${opts.file.lastModified}`;
}

export function chooseAdaptiveChunkSize(totalBytes: number): number {
  if (totalBytes <= SINGLE_REQUEST_THRESHOLD_BYTES) {
    return Math.max(totalBytes, 65_536);
  }
  if (totalBytes <= 64 * 1024 * 1024) {
    return CHUNK_4MB;
  }
  return CHUNK_8MB;
}

export function nextAdaptiveConcurrency(
  current: number,
  maxAllowed: number,
  outcome: 'success' | 'throttle',
): number {
  const cap = Math.max(1, Math.min(8, maxAllowed));
  if (outcome === 'throttle') {
    return Math.max(1, current - 2);
  }
  return Math.min(cap, current + 1);
}

/**
 * Pure TypeScript incremental SHA-256 implementation so arbitrarily large files
 * can be hashed strictly chunk-by-chunk in O(chunkSize) memory.
 */
export class IncrementalSha256 {
  private static readonly K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  private state = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  private buffer = new Uint8Array(64);
  private bufferLen = 0;
  private totalBytes = 0;
  private w = new Uint32Array(64);

  update(chunk: Uint8Array): this {
    this.totalBytes += chunk.length;
    let offset = 0;

    if (this.bufferLen > 0) {
      const needed = 64 - this.bufferLen;
      const take = Math.min(needed, chunk.length);
      this.buffer.set(chunk.subarray(0, take), this.bufferLen);
      this.bufferLen += take;
      offset += take;
      if (this.bufferLen === 64) {
        this.processBlock(this.buffer, 0);
        this.bufferLen = 0;
      }
    }

    while (offset + 64 <= chunk.length) {
      this.processBlock(chunk, offset);
      offset += 64;
    }

    if (offset < chunk.length) {
      const rem = chunk.length - offset;
      this.buffer.set(chunk.subarray(offset), 0);
      this.bufferLen = rem;
    }
    return this;
  }

  digestHex(): string {
    const bitLen = this.totalBytes * 8;
    const padLen = this.bufferLen < 56 ? 56 - this.bufferLen : 120 - this.bufferLen;
    const tail = new Uint8Array(padLen + 8);
    tail[0] = 0x80;
    const dv = new DataView(tail.buffer);
    dv.setUint32(padLen, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen + 4, bitLen >>> 0, false);

    let pos = 0;
    if (this.bufferLen > 0) {
      const take = 64 - this.bufferLen;
      this.buffer.set(tail.subarray(0, take), this.bufferLen);
      this.processBlock(this.buffer, 0);
      pos = take;
    }
    while (pos < tail.length) {
      this.processBlock(tail, pos);
      pos += 64;
    }

    let out = '';
    for (let i = 0; i < 8; i++) {
      out += this.state[i].toString(16).padStart(8, '0');
    }
    return out;
  }

  private processBlock(data: Uint8Array, offset: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] =
        ((data[j] << 24) | (data[j + 1] << 16) | (data[j + 2] << 8) | data[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = this.state;
    const K = IncrementalSha256.K;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    this.state[0] = (this.state[0] + a) >>> 0;
    this.state[1] = (this.state[1] + b) >>> 0;
    this.state[2] = (this.state[2] + c) >>> 0;
    this.state[3] = (this.state[3] + d) >>> 0;
    this.state[4] = (this.state[4] + e) >>> 0;
    this.state[5] = (this.state[5] + f) >>> 0;
    this.state[6] = (this.state[6] + g) >>> 0;
    this.state[7] = (this.state[7] + h) >>> 0;
  }
}

export async function sha256HexBuffer(buf: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return new IncrementalSha256().update(new Uint8Array(buf)).digestHex();
}

function readStoredSession(key: string): StoredResumeSession | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredResumeSession;
    if (!parsed?.uploadId || !parsed.expiresAt) return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now() + 60_000) {
      sessionStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(key: string, session: StoredResumeSession): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(session));
  } catch {
    // Ignore storage quota limits
  }
}

function removeStoredSession(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function useParallelChunkUploader() {
  const [uploads, setUploads] = useState<ChunkedUploadTask[]>([]);
  const runtimesRef = useRef<Map<string, TaskRuntime>>(new Map());
  const seqRef = useRef(0);

  const patchTask = useCallback((clientId: string, patch: Partial<ChunkedUploadTask>) => {
    setUploads((prev) => prev.map((u) => (u.clientId === clientId ? { ...u, ...patch } : u)));
  }, []);

  const abortRuntimeXhrs = useCallback((rt: TaskRuntime) => {
    for (const xhr of rt.xhrs) {
      try {
        xhr.abort();
      } catch {
        // Ignore
      }
    }
    rt.xhrs.clear();
  }, []);

  const uploadSingleChunk = useCallback(
    (
      rt: TaskRuntime,
      uploadId: string,
      chunkIndex: number,
      chunkBuffer: ArrayBuffer,
      chunkSha256: string,
      token: string,
      onProgress: (loadedBytes: number) => void,
    ): Promise<{ ok: boolean; status: number; errorMessage?: string }> =>
      new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        rt.xhrs.add(xhr);
        xhr.open('PUT', `/api/v2/uploads/sessions/${uploadId}/chunks/${chunkIndex}`, true);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('X-Chunk-SHA256', chunkSha256);

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) onProgress(ev.loaded);
        };
        xhr.onload = () => {
          rt.xhrs.delete(xhr);
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress(chunkBuffer.byteLength);
            resolve({ ok: true, status: xhr.status });
            return;
          }
          let msg = `Chunk ${chunkIndex} failed (${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (parsed?.message || parsed?.error) {
              msg = String(parsed.message || parsed.error);
            }
          } catch {
            // Keep default
          }
          resolve({ ok: false, status: xhr.status, errorMessage: msg });
        };
        xhr.onerror = () => {
          rt.xhrs.delete(xhr);
          resolve({ ok: false, status: 0, errorMessage: `Network error on chunk ${chunkIndex}` });
        };
        xhr.onabort = () => {
          rt.xhrs.delete(xhr);
          resolve({ ok: false, status: -1, errorMessage: 'ABORTED' });
        };
        xhr.send(chunkBuffer);
      }),
    [],
  );

  const executeTask = useCallback(
    async (clientId: string, opts: StartChunkedUploadOptions): Promise<Record<string, unknown> | null> => {
      const storageKey = resumeStorageKey(opts);
      const rt: TaskRuntime = {
        options: opts,
        uploadId: null,
        storageKey,
        pauseRequested: false,
        cancelRequested: false,
        xhrs: new Set(),
      };
      runtimesRef.current.set(clientId, rt);

      const { file, purpose, token } = opts;
      const initialConcurrency =
        typeof navigator !== 'undefined' && navigator.hardwareConcurrency
          ? Math.min(4, Math.max(3, Math.floor(navigator.hardwareConcurrency / 2)))
          : 3;

      let uploadId: string | null = null;
      let chunkSize = chooseAdaptiveChunkSize(file.size);
      let totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
      let maxConcurrency = 6;
      let receivedSet = new Set<number>();

      const stored = readStoredSession(storageKey);
      if (stored) {
        try {
          const checkRes = await fetch(`/api/v2/uploads/sessions/${stored.uploadId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (checkRes.ok) {
            const checkJson = await checkRes.json();
            const d = checkJson?.data;
            if (
              d?.session_status === 'uploading' &&
              Number(d.total_size) === file.size &&
              new Date(d.expires_at).getTime() > Date.now()
            ) {
              uploadId = stored.uploadId;
              chunkSize = Number(d.chunk_size || stored.chunkSize);
              totalChunks = Number(d.total_chunks || stored.totalChunks);
              maxConcurrency = Math.max(1, Math.min(8, Number(d.max_concurrency || 6)));
              const prevChunks: number[] = Array.isArray(d.received_chunks) ? d.received_chunks : [];
              receivedSet = new Set(prevChunks);
            }
          }
        } catch {
          // Fall back to new session
        }
      }

      const resumedCount = receivedSet.size;
      patchTask(clientId, {
        status: 'hashing',
        totalChunks,
        maxConcurrency,
        concurrency: Math.min(initialConcurrency, maxConcurrency),
        completedChunks: resumedCount,
        bytesUploaded: Math.min(file.size, resumedCount * chunkSize),
        percent: file.size > 0 ? Math.min(99, Math.round((resumedCount / totalChunks) * 100)) : 0,
        resumedFromChunks: resumedCount,
        errorMessage: undefined,
      });

      if (!uploadId) {
        try {
          const initRes = await fetch('/api/v2/uploads/sessions', {
            method: 'POST',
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
              target_code: opts.targetCode,
              target_uid: opts.targetUid,
              archive_format: opts.archiveFormat || 'auto',
              auto_populate: opts.autoPopulate ?? true,
            }),
          });
          const initJson = await initRes.json().catch(() => ({}));
          if (!initRes.ok) {
            const msg = initJson?.error || initJson?.message || `Upload init failed (${initRes.status})`;
            patchTask(clientId, { status: 'error', errorMessage: msg });
            opts.onError?.(msg);
            return null;
          }
          uploadId = String(initJson.upload_id || initJson.data?.upload_id);
          chunkSize = Number(initJson.chunk_size || initJson.data?.chunk_size || chunkSize);
          totalChunks = Number(initJson.total_chunks || initJson.data?.total_chunks || totalChunks);
          maxConcurrency = Math.max(1, Math.min(8, Number(initJson.max_concurrency || 6)));
          writeStoredSession(storageKey, {
            uploadId,
            chunkSize,
            totalChunks,
            maxConcurrency,
            expiresAt: String(initJson.expires_at || initJson.data?.expires_at || ''),
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Network error initializing upload.';
          patchTask(clientId, { status: 'error', errorMessage: msg });
          opts.onError?.(msg);
          return null;
        }
      }

      rt.uploadId = uploadId;

      const pendingIndices: number[] = [];
      for (let idx = 0; idx < totalChunks; idx++) {
        if (!receivedSet.has(idx)) {
          pendingIndices.push(idx);
        }
      }

      const fullHasher = new IncrementalSha256();
      const chunkDigests = new Map<number, string>();
      const startTime = performance.now();
      let currentConcurrency = Math.min(initialConcurrency, maxConcurrency);
      let consecutiveSuccesses = 0;
      const inFlightProgress = new Map<number, number>();
      let completedBytes = 0;
      for (const doneIdx of receivedSet) {
        const start = doneIdx * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        completedBytes += end - start;
      }

      const refreshProgress = () => {
        if (rt.pauseRequested || rt.cancelRequested) return;
        let inflight = 0;
        for (const v of inFlightProgress.values()) inflight += v;
        const totalDone = Math.min(file.size, completedBytes + inflight);
        const elapsed = Math.max(0.05, (performance.now() - startTime) / 1000);
        const sessionBytes = Math.max(0, totalDone - resumedCount * chunkSize);
        const speedBps = sessionBytes / elapsed;
        const remaining = Math.max(0, file.size - totalDone);
        const etaSeconds = speedBps > 1 ? Math.ceil(remaining / speedBps) : null;
        patchTask(clientId, {
          bytesUploaded: totalDone,
          percent: file.size > 0 ? Math.min(99, Math.round((totalDone / file.size) * 100)) : 99,
          speedBps,
          etaSeconds,
          completedChunks: receivedSet.size,
          totalChunks,
          concurrency: currentConcurrency,
          maxConcurrency,
        });
      };

      let expectedFileSha256: string;
      try {
        for (let idx = 0; idx < totalChunks; idx++) {
          if (rt.pauseRequested || rt.cancelRequested) break;
          const start = idx * chunkSize;
          const end = Math.min(file.size, start + chunkSize);
          const buf = await file.slice(start, end).arrayBuffer();
          fullHasher.update(new Uint8Array(buf));
          if (!receivedSet.has(idx)) {
            chunkDigests.set(idx, await sha256HexBuffer(buf));
          }
        }
        if (rt.cancelRequested) return null;
        if (rt.pauseRequested) {
          patchTask(clientId, { status: 'paused', speedBps: 0, etaSeconds: null });
          return null;
        }
        expectedFileSha256 = fullHasher.digestHex();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed computing file SHA-256';
        patchTask(clientId, { status: 'error', errorMessage: msg });
        opts.onError?.(msg);
        return null;
      }

      patchTask(clientId, { status: 'uploading' });

      let cursor = 0;
      let fatalError: string | null = null;
      const inFlightPromises = new Set<Promise<void>>();

      const launchChunkTask = (idx: number): Promise<void> =>
        (async () => {
          const start = idx * chunkSize;
          const end = Math.min(file.size, start + chunkSize);
          const sliceLen = end - start;

          for (let attempt = 0; attempt <= 4; attempt++) {
            if (rt.pauseRequested || rt.cancelRequested || fatalError) {
              inFlightProgress.delete(idx);
              return;
            }
            const chunkBuf = await file.slice(start, end).arrayBuffer();
            const digest = chunkDigests.get(idx) || (await sha256HexBuffer(chunkBuf));

            const res = await uploadSingleChunk(
              rt,
              uploadId!,
              idx,
              chunkBuf,
              digest,
              token,
              (loaded) => {
                inFlightProgress.set(idx, loaded);
                refreshProgress();
              },
            );

            if (res.ok) {
              inFlightProgress.delete(idx);
              receivedSet.add(idx);
              completedBytes += sliceLen;
              consecutiveSuccesses += 1;
              if (consecutiveSuccesses >= 2 && currentConcurrency < maxConcurrency) {
                currentConcurrency = nextAdaptiveConcurrency(currentConcurrency, maxConcurrency, 'success');
                consecutiveSuccesses = 0;
              }
              refreshProgress();
              return;
            }

            if (res.status === -1 && (rt.pauseRequested || rt.cancelRequested)) {
              inFlightProgress.delete(idx);
              return;
            }

            if (res.status === 429 || res.status >= 500 || res.status === 0 || res.status === 422) {
              consecutiveSuccesses = 0;
              currentConcurrency = nextAdaptiveConcurrency(currentConcurrency, maxConcurrency, 'throttle');
              refreshProgress();
              if (attempt < 4) {
                const delayMs = 450 * 2 ** attempt + Math.floor(Math.random() * 250);
                await new Promise((r) => setTimeout(r, delayMs));
                continue;
              }
            }

            fatalError = res.errorMessage || `Chunk ${idx} upload failed`;
            inFlightProgress.delete(idx);
            return;
          }
        })();

      while ((cursor < pendingIndices.length || inFlightPromises.size > 0) && !fatalError) {
        if (rt.pauseRequested || rt.cancelRequested) break;
        while (
          cursor < pendingIndices.length &&
          inFlightPromises.size < currentConcurrency &&
          !fatalError &&
          !rt.pauseRequested &&
          !rt.cancelRequested
        ) {
          const nextIdx = pendingIndices[cursor++];
          const p = launchChunkTask(nextIdx);
          inFlightPromises.add(p);
          void p.finally(() => {
            inFlightPromises.delete(p);
          });
        }
        if (inFlightPromises.size > 0) {
          await Promise.race(inFlightPromises);
        }
      }

      if (rt.cancelRequested) return null;
      if (rt.pauseRequested) {
        patchTask(clientId, {
          status: 'paused',
          speedBps: 0,
          etaSeconds: null,
          completedChunks: receivedSet.size,
        });
        return null;
      }
      if (fatalError) {
        patchTask(clientId, { status: 'error', errorMessage: fatalError });
        opts.onError?.(fatalError);
        return null;
      }

      patchTask(clientId, {
        status: 'assembling',
        percent: 99,
        bytesUploaded: file.size,
        completedChunks: totalChunks,
        etaSeconds: 0,
      });

      try {
        const finRes = await fetch(`/api/v2/uploads/sessions/${uploadId}/finalize`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ expected_file_sha256: expectedFileSha256 }),
        });
        const finJson = await finRes.json().catch(() => ({}));
        if (!finRes.ok) {
          const msg = finJson?.message || finJson?.error || `Finalize failed (${finRes.status})`;
          patchTask(clientId, { status: 'error', errorMessage: msg });
          opts.onError?.(msg);
          return null;
        }
        removeStoredSession(storageKey);
        rt.uploadId = null;
        patchTask(clientId, {
          status: 'done',
          percent: 100,
          bytesUploaded: file.size,
          completedChunks: totalChunks,
          etaSeconds: 0,
        });
        opts.onSuccess?.(finJson);
        return finJson;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Network error finalizing upload.';
        patchTask(clientId, { status: 'error', errorMessage: msg });
        opts.onError?.(msg);
        return null;
      }
    },
    [patchTask, uploadSingleChunk],
  );

  const startUpload = useCallback(
    async (opts: StartChunkedUploadOptions): Promise<Record<string, unknown> | null> => {
      seqRef.current += 1;
      const clientId = `upl-${Date.now()}-${seqRef.current}`;
      const chunkSize = chooseAdaptiveChunkSize(opts.file.size);
      const totalChunks = Math.max(1, Math.ceil(opts.file.size / chunkSize));
      setUploads((prev) => [
        ...prev,
        {
          clientId,
          fileName: opts.file.name,
          totalBytes: opts.file.size,
          bytesUploaded: 0,
          percent: 0,
          speedBps: 0,
          etaSeconds: null,
          completedChunks: 0,
          totalChunks,
          concurrency: 3,
          maxConcurrency: 6,
          resumedFromChunks: 0,
          status: 'hashing',
        },
      ]);
      return executeTask(clientId, opts);
    },
    [executeTask],
  );

  const pauseUpload = useCallback(
    (clientId: string) => {
      const rt = runtimesRef.current.get(clientId);
      if (!rt) return;
      rt.pauseRequested = true;
      abortRuntimeXhrs(rt);
      patchTask(clientId, { status: 'paused', speedBps: 0, etaSeconds: null });
    },
    [abortRuntimeXhrs, patchTask],
  );

  const resumeUpload = useCallback(
    async (clientId: string) => {
      const rt = runtimesRef.current.get(clientId);
      if (!rt) return;
      await executeTask(clientId, rt.options);
    },
    [executeTask],
  );

  const retryUpload = useCallback(
    async (clientId: string) => {
      const rt = runtimesRef.current.get(clientId);
      if (!rt) return;
      await executeTask(clientId, rt.options);
    },
    [executeTask],
  );

  const cancelUpload = useCallback(
    async (clientId: string) => {
      const rt = runtimesRef.current.get(clientId);
      if (rt) {
        rt.cancelRequested = true;
        abortRuntimeXhrs(rt);
        removeStoredSession(rt.storageKey);
        if (rt.uploadId) {
          try {
            await fetch(`/api/v2/uploads/sessions/${rt.uploadId}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${rt.options.token}` },
            });
          } catch {
            // Ignore cleanup failure
          }
        }
      }
      patchTask(clientId, { status: 'canceled', speedBps: 0, etaSeconds: null });
    },
    [abortRuntimeXhrs, patchTask],
  );

  const dismissUpload = useCallback((clientId: string) => {
    const rt = runtimesRef.current.get(clientId);
    if (rt) {
      rt.cancelRequested = true;
      abortRuntimeXhrs(rt);
      runtimesRef.current.delete(clientId);
    }
    setUploads((prev) => prev.filter((u) => u.clientId !== clientId));
  }, [abortRuntimeXhrs]);

  const hasActiveUploads = useMemo(
    () => uploads.some((u) => u.status === 'hashing' || u.status === 'uploading' || u.status === 'assembling'),
    [uploads],
  );

  useEffect(() => {
    const runtimes = runtimesRef.current;
    return () => {
      for (const rt of runtimes.values()) {
        for (const xhr of rt.xhrs) {
          try {
            xhr.abort();
          } catch {
            // Ignore
          }
        }
      }
    };
  }, []);

  return {
    uploads,
    hasActiveUploads,
    startUpload,
    pauseUpload,
    resumeUpload,
    cancelUpload,
    retryUpload,
    dismissUpload,
  };
}
