/**
 * @file Modernized Scenic Twilight Glass Admin Media Library manager supporting chunked
 * multi-file uploads, optional lossless WebP optimization for images, compression/dimension
 * badges, source filters (admin / public_vault / chat), gallery cards, and portaled lightbox.
 */

import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  File as FileIcon,
  FileArchive,
  FileText,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { useChunkedUpload } from '../utils/chunkedUpload';
import { ChunkedUploadProgress } from './ChunkedUploadProgress';
import { formatDateTime } from '../utils/format';
import { formatBytes, getTierBadgeClass } from '../utils/mediaHelpers';
import { calcCompressionSavedPct } from '../utils/chat';
import { ImageLightboxModal, type LightboxImageInfo } from './ImageLightboxModal';

interface MediaFileItem {
  id: string;
  uploader_id: number;
  uploader_username: string;
  owner_user_id?: number;
  owner_username?: string;
  source_context?: string;
  original_filename: string;
  content_type: string;
  mime_type?: string;
  file_size: number;
  original_size_bytes?: number;
  size_bytes?: number;
  compression_saved_bytes?: number;
  width?: number;
  height?: number;
  is_animated?: boolean;
  sha256_hash: string;
  created_at: string;
  relative_url: string;
  absolute_url: string;
}

interface MediaQuotaInfo {
  admin_tier: string;
  is_owner: boolean;
  unlimited: boolean;
  quota_bytes: number | null;
  used_bytes: number;
  total_used_bytes: number;
  remaining_bytes: number | null;
}

interface MediaLibraryResponse {
  files: MediaFileItem[];
  quota: MediaQuotaInfo;
  media_base_url: string;
  effective_base_url: string;
}

interface AdminMediaPanelProps {
  token: string | null;
  isOwner: boolean;
  onToast: (text: string, isError?: boolean) => void;
}

type SourceFilter = 'all' | 'admin' | 'public_vault' | 'chat';

const RASTER_EXT_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;

export const AdminMediaPanel: React.FC<AdminMediaPanelProps> = ({ token, isOwner, onToast }) => {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [baseUrlDraft, setBaseUrlDraft] = useState<string | null>(null);
  const [savingBaseUrl, setSavingBaseUrl] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'images' | 'pdf'>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [optimizeWebp, setOptimizeWebp] = useState(true);
  const [optimizingUpload, setOptimizingUpload] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageInfo | null>(null);

  const { copiedKey, copy } = useCopyToClipboard(1800);
  const {
    uploads,
    hasActiveUploads,
    startUpload,
    pauseUpload,
    resumeUpload,
    cancelUpload,
    retryUpload,
    dismissUpload,
  } = useChunkedUpload();

  const { data, isLoading } = useQuery<MediaLibraryResponse>({
    queryKey: ['admin-media', Boolean(token)],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await fetch('/api/v2/admin/media', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load media library');
      }
      const json = await res.json();
      return json.data;
    },
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  const baseUrlInput = baseUrlDraft ?? (data?.media_base_url ?? '');

  const handleSaveBaseUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !isOwner) return;
    setSavingBaseUrl(true);
    try {
      const res = await fetch('/api/v2/admin/media/base-url', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ media_base_url: baseUrlInput }),
      });
      const json = await res.json();
      if (res.ok) {
        onToast(t('media.base_url_saved'));
        setBaseUrlDraft(null);
        void qc.invalidateQueries({ queryKey: ['admin-media'] });
      } else {
        onToast(json.error || 'Failed to save Media Base URL', true);
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Network error', true);
    } finally {
      setSavingBaseUrl(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    if (!token || !fileList || fileList.length === 0) return;
    const items = Array.from(fileList);

    for (const file of items) {
      const isRasterEligible =
        optimizeWebp &&
        file.size <= 20 * 1024 * 1024 &&
        (RASTER_EXT_RE.test(file.name) ||
          ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'].includes(
            file.type.toLowerCase()
          ));

      if (isRasterEligible) {
        setOptimizingUpload(true);
        try {
          const buf = await file.arrayBuffer();
          const res = await fetch('/api/v2/admin/media/upload', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': file.type || 'application/octet-stream',
              'x-filename': file.name,
              'x-tyyoj-compress-webp': 'true',
            },
            body: buf,
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok) {
            const orig = Number(json.original_size_bytes ?? file.size);
            const finalSz = Number(json.file_size ?? file.size);
            const pct = calcCompressionSavedPct(orig, finalSz);
            onToast(
              pct > 0
                ? `${file.name} → ${formatBytes(finalSz)} (${t('media_vault.saved_pct', { pct })})`
                : `${file.name} → ${json.relative_url || `/media/${json.id}`}`
            );
            void qc.invalidateQueries({ queryKey: ['admin-media'] });
            void qc.invalidateQueries({ queryKey: ['admin-tab-sync'] });
          } else {
            onToast(json.error || `Failed uploading ${file.name}`, true);
          }
        } catch (err: unknown) {
          onToast(err instanceof Error ? err.message : `Failed uploading ${file.name}`, true);
        } finally {
          setOptimizingUpload(false);
        }
      } else {
        await startUpload({
          file,
          purpose: 'media',
          token,
          onSuccess: (json) => {
            onToast(`${file.name} -> /media/${json.id}`);
            void qc.invalidateQueries({ queryKey: ['admin-media'] });
            void qc.invalidateQueries({ queryKey: ['admin-tab-sync'] });
          },
          onError: (msg) => {
            onToast(msg || `Failed to upload ${file.name}`, true);
          },
        });
      }
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || !window.confirm(t('media.confirm_delete'))) return;
    try {
      const res = await fetch(`/api/v2/admin/media/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        onToast(t('media.deleted'));
        void qc.invalidateQueries({ queryKey: ['admin-media'] });
      } else {
        onToast(json.error || 'Delete failed', true);
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Network error', true);
    }
  };

  const renderCardPreview = (f: MediaFileItem) => {
    const ct = (f.content_type || '').toLowerCase();
    const isRasterImage = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'].includes(ct);
    const origBytes = f.original_size_bytes ?? f.file_size;
    const finalBytes = f.size_bytes ?? f.file_size;
    const savedPct = calcCompressionSavedPct(origBytes, finalBytes);

    if (isRasterImage) {
      return (
        <button
          type="button"
          onClick={() =>
            setLightboxImage({
              url: f.relative_url,
              filename: f.original_filename,
              width: f.width,
              height: f.height,
              sizeBytes: finalBytes,
              originalSizeBytes: origBytes,
              isAnimated: f.is_animated,
            })
          }
          className="relative aspect-video w-full bg-slate-900/10 dark:bg-black/30 overflow-hidden cursor-zoom-in group block"
        >
          <img
            src={f.relative_url}
            alt={f.original_filename}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition"
            loading="lazy"
          />
          <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
            {savedPct > 0 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-600/90 text-white text-[10px] font-bold shadow">
                <Sparkles className="w-2.5 h-2.5" />
                {t('media_vault.saved_pct', { pct: savedPct })}
              </span>
            )}
            {f.is_animated && (
              <span className="px-2 py-0.5 rounded-full bg-pink-600/90 text-white text-[10px] font-bold shadow">
                {t('media_vault.animated_badge')}
              </span>
            )}
          </div>
        </button>
      );
    }

    const icon =
      ct === 'application/pdf' ? (
        <FileText className="w-10 h-10 text-rose-500" />
      ) : ct.includes('zip') || ct.includes('compressed') || ct.includes('tar') ? (
        <FileArchive className="w-10 h-10 text-amber-500" />
      ) : ct.startsWith('image/') ? (
        <ImageIcon className="w-10 h-10 text-sky-500" />
      ) : (
        <FileIcon className="w-10 h-10 text-slate-400" />
      );

    return (
      <div className="aspect-video w-full bg-slate-900/5 dark:bg-black/25 flex flex-col items-center justify-center gap-1.5 border-b border-slate-900/8 dark:border-white/8">
        {icon}
        <span className="text-[10px] font-mono text-slate-500">{f.content_type}</span>
      </div>
    );
  };

  const quota = data?.quota;
  const files = data?.files || [];
  const filteredFiles = files.filter((f) => {
    const ct = (f.content_type || '').toLowerCase();
    const fname = (f.original_filename || '').toLowerCase();
    const src = (f.source_context || 'admin').toLowerCase();
    if (sourceFilter !== 'all' && src !== sourceFilter) return false;
    if (typeFilter === 'images' && !ct.startsWith('image/')) return false;
    if (typeFilter === 'pdf' && ct !== 'application/pdf' && !fname.endsWith('.pdf')) return false;
    const q = searchQuery.trim().toLowerCase();
    if (
      q &&
      !fname.includes(q) &&
      !f.id.toLowerCase().includes(q) &&
      !ct.includes(q) &&
      !(f.owner_username || f.uploader_username || '').toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const usedBytes = quota?.used_bytes ?? 0;
  const quotaBytes = quota?.quota_bytes ?? null;
  const usagePct = quotaBytes && quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;

  return (
    <div data-testid="admin-media-panel" className="space-y-6">
      {/* 1. Storage Quota & Tier Header */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl tyyoj-glass space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-rose-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('media.quota_title')}</h3>
            </div>
            {quota && (
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${getTierBadgeClass(quota.admin_tier)}`}>
                {quota.admin_tier}
              </span>
            )}
          </div>

          {quota?.unlimited ? (
            <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>{t('media.unlimited')}</span>
              </div>
              <span className="font-mono text-emerald-700 dark:text-emerald-300">
                {t('media.used')}: {formatBytes(quota.total_used_bytes)}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-400">
                <span>
                  {formatBytes(usedBytes)} / {quotaBytes !== null ? formatBytes(quotaBytes) : '—'} ({usagePct}%)
                </span>
                <span>
                  {t('media.remaining')}: {quota?.remaining_bytes !== null && quota?.remaining_bytes !== undefined ? formatBytes(quota.remaining_bytes) : '—'}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    usagePct >= 95 ? 'bg-rose-500' : usagePct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${usagePct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 2. Customizable Media Base URL Panel */}
        <div className="p-5 rounded-2xl tyyoj-glass space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-blue-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('media.base_url_title')}</h3>
            </div>
            {!isOwner && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-[10px] font-semibold text-slate-500">
                <Lock className="w-3 h-3" />
                {t('media.owner_only')}
              </span>
            )}
          </div>

          {isOwner ? (
            <form onSubmit={handleSaveBaseUrl} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={baseUrlInput}
                onChange={(e) => setBaseUrlDraft(e.target.value)}
                placeholder={t('admin.media_base_ph')}
                className="flex-1 min-w-[200px] rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-900/[0.03] dark:bg-white/[0.03] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-pink-500"
              />
              <button
                type="submit"
                disabled={savingBaseUrl}
                className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {savingBaseUrl ? '...' : t('media.save_base_url')}
              </button>
            </form>
          ) : (
            <div className="px-3 py-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] text-xs font-mono text-slate-700 dark:text-slate-300">
              {data?.effective_base_url || 'http://localhost:7729'}
            </div>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('media.active_origin')}: <span className="font-mono font-semibold">{data?.effective_base_url || '—'}</span>
          </p>
        </div>
      </div>

      {/* 3. Universal Drag-and-Drop Multi-File Uploader */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            void handleUploadFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-2xl border-2 border-dashed p-7 text-center transition ${
          dragOver
            ? 'border-rose-500 bg-rose-500/5'
            : 'border-slate-900/15 dark:border-white/15 tyyoj-glass/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="*/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleUploadFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <div className="flex flex-col items-center gap-3">
          <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-500">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">{t('media.drop_title')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('media.drop_subtitle')}</p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl tyyoj-glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={optimizeWebp}
              onChange={(e) => setOptimizeWebp(e.target.checked)}
              className="rounded accent-pink-600"
            />
            <span>{t('media_vault.optimize_toggle')}</span>
          </label>
          <button
            type="button"
            disabled={hasActiveUploads || optimizingUpload}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {optimizingUpload
                ? t('media_vault.compressing')
                : hasActiveUploads
                  ? t('media.uploading')
                  : t('media.select_files')}
            </span>
          </button>
        </div>
      </div>

      {/* Live Chunked Upload Progress Queue */}
      <ChunkedUploadProgress
        uploads={uploads}
        onPause={pauseUpload}
        onResume={resumeUpload}
        onCancel={cancelUpload}
        onRetry={retryUpload}
        onDismiss={dismissUpload}
      />

      {/* 4. Modern Gallery Library with Search, Type & Source Filters */}
      <div className="tyyoj-glass rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t('media.library_title')} ({filteredFiles.length}/{files.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-900/[0.03] dark:bg-white/[0.03] px-2.5 py-1.5 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('media.search_placeholder')}
                className="w-full bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <div className="inline-flex rounded-xl p-0.5 bg-slate-900/5 dark:bg-white/10">
              {([
                { key: 'all', label: t('media.filter_all') },
                { key: 'images', label: t('media.filter_images') },
                { key: 'pdf', label: t('media.filter_pdf') },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTypeFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    typeFilter === tab.key
                      ? 'tyyoj-glass text-pink-600 dark:text-pink-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Source Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: t('media_vault.source_all') },
              { key: 'admin', label: t('media_vault.source_admin') },
              { key: 'public_vault', label: t('media_vault.source_public_vault') },
              { key: 'chat', label: t('media_vault.source_chat') },
            ] as const
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setSourceFilter(pill.key)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                sourceFilter === pill.key
                  ? 'bg-pink-600 text-white border-pink-600'
                  : 'tyyoj-glass-subtle text-slate-600 dark:text-slate-300'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-xs text-slate-400">{t('common.loading')}</div>
        ) : filteredFiles.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">{t('media.empty')}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFiles.map((f) => {
              const origBytes = f.original_size_bytes ?? f.file_size;
              const finalBytes = f.size_bytes ?? f.file_size;
              const isImg = (f.content_type || '').startsWith('image/');
              const mdSnippet = isImg
                ? `![${f.original_filename}](${f.relative_url})`
                : `[${f.original_filename}](${f.relative_url})`;

              return (
                <div
                  key={f.id}
                  data-testid={`admin-media-card-${f.id}`}
                  className="rounded-2xl tyyoj-glass-subtle overflow-hidden flex flex-col justify-between border border-slate-900/10 dark:border-white/10"
                >
                  {renderCardPreview(f)}

                  <div className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate" title={f.original_filename}>
                          {f.original_filename}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums-meta">
                          {f.width && f.height ? `${f.width}×${f.height} · ` : ''}
                          {origBytes > finalBytes
                            ? `${formatBytes(origBytes)} → ${formatBytes(finalBytes)}`
                            : formatBytes(finalBytes)}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 shrink-0">
                        {f.source_context || 'admin'}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        @{f.owner_username || f.uploader_username}
                      </span>
                      <span className="font-mono text-[10px]">{formatDateTime(f.created_at)}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-900/8 dark:border-white/8">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void copy(f.relative_url, `rel-${f.id}`)}
                          className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-[10px]"
                          title={t('media.relative_url')}
                        >
                          {copiedKey === `rel-${f.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          <span>{t('media.relative_url')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void copy(f.absolute_url, `abs-${f.id}`)}
                          className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-[10px]"
                          title={t('media.absolute_url')}
                        >
                          {copiedKey === `abs-${f.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Globe className="w-3 h-3" />}
                          <span>URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void copy(mdSnippet, `md-${f.id}`)}
                          className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-[10px]"
                          title={t('media.copy_markdown')}
                        >
                          {copiedKey === `md-${f.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Code2 className="w-3 h-3" />}
                          <span>MD</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <a
                          href={f.relative_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tyyoj-btn-secondary p-1.5 rounded-lg"
                          title={t('media.open_raw')}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDelete(f.id)}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition cursor-pointer"
                          title={t('media.confirm_delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
};
