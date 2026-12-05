/**
 * @file Admin Media Library manager supporting chunked uploads of arbitrary file
 * types, quota progress bars, owner-editable Base URLs, and 64-char asset links.
 */

import React, { useState, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Upload,
  Copy,
  Check,
  Trash2,
  Globe,
  HardDrive,
  FileText,
  Image as ImageIcon,
  FileArchive,
  File as FileIcon,
  ShieldCheck,
  Lock,
  ExternalLink,
  Search,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { useChunkedUpload } from '../utils/chunkedUpload';
import { ChunkedUploadProgress } from './ChunkedUploadProgress';
import { formatDateTime } from '../utils/format';
import { formatBytes, getTierBadgeClass } from '../utils/mediaHelpers';

interface MediaFileItem {
  id: string;
  uploader_id: number;
  uploader_username: string;
  original_filename: string;
  content_type: string;
  file_size: number;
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

export const AdminMediaPanel: React.FC<AdminMediaPanelProps> = ({ token, isOwner, onToast }) => {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [baseUrlDraft, setBaseUrlDraft] = useState<string | null>(null);
  const [savingBaseUrl, setSavingBaseUrl] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'images' | 'pdf'>('all');
  const { copiedKey, copy } = useCopyToClipboard(1800);
  const {
    uploads,
    hasActiveUploads,
    startUpload,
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
        qc.invalidateQueries({ queryKey: ['admin-media'] });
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
      await startUpload({
        file,
        purpose: 'media',
        token,
        onSuccess: (json) => {
          onToast(`${file.name} -> /media/${json.id}`);
          qc.invalidateQueries({ queryKey: ['admin-media'] });
          qc.invalidateQueries({ queryKey: ['admin-tab-sync'] });
        },
        onError: (msg) => {
          onToast(msg || `Failed to upload ${file.name}`, true);
        },
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return;
    if (!window.confirm(t('media.confirm_delete'))) return;
    try {
      const res = await fetch(`/api/v2/admin/media/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        onToast(t('media.deleted'));
        qc.invalidateQueries({ queryKey: ['admin-media'] });
      } else {
        onToast(json.error || 'Delete failed', true);
      }
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Network error', true);
    }
  };

  const handleCopy = (key: string, value: string) => {
    void copy(value, key);
  };

  const renderPreview = (f: MediaFileItem) => {
    const isRasterImage = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
    ].includes(f.content_type.toLowerCase());

    if (isRasterImage) {
      return (
        <a
          href={f.relative_url}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-12 h-12 rounded-xl overflow-hidden border border-slate-900/15 dark:border-white/15 bg-slate-100 dark:bg-zinc-950 shrink-0"
        >
          <img src={f.relative_url} alt={f.original_filename} className="w-full h-full object-cover" />
        </a>
      );
    }
    if (f.content_type === 'application/pdf') {
      return (
        <div className="w-12 h-12 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5" />
        </div>
      );
    }
    if (f.content_type.includes('zip') || f.content_type.includes('compressed') || f.content_type.includes('tar')) {
      return (
        <div className="w-12 h-12 rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
          <FileArchive className="w-5 h-5" />
        </div>
      );
    }
    if (f.content_type.startsWith('image/')) {
      return (
        <div className="w-12 h-12 rounded-xl border border-blue-500/20 bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
          <ImageIcon className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div className="w-12 h-12 rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-100 dark:bg-zinc-800 text-slate-500 flex items-center justify-center shrink-0">
        <FileIcon className="w-5 h-5" />
      </div>
    );
  };

  const quota = data?.quota;
  const files = data?.files || [];
  const filteredFiles = files.filter((f) => {
    const ct = (f.content_type || '').toLowerCase();
    const fname = (f.original_filename || '').toLowerCase();
    if (typeFilter === 'images' && !ct.startsWith('image/')) return false;
    if (typeFilter === 'pdf' && ct !== 'application/pdf' && !fname.endsWith('.pdf')) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q && !fname.includes(q) && !f.id.toLowerCase().includes(q) && !ct.includes(q)) return false;
    return true;
  });
  const usedBytes = quota?.used_bytes ?? 0;
  const quotaBytes = quota?.quota_bytes ?? null;
  const usagePct = quotaBytes && quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;

  return (
    <div className="space-y-6">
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
            handleUploadFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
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
              handleUploadFiles(e.target.files);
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
          <button
            type="button"
            disabled={hasActiveUploads}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{hasActiveUploads ? t('media.uploading') : t('media.select_files')}</span>
          </button>
        </div>
      </div>

      {/* Live Chunked Upload Progress Queue */}
      <ChunkedUploadProgress
        uploads={uploads}
        onCancel={cancelUpload}
        onRetry={retryUpload}
        onDismiss={dismissUpload}
      />

      {/* 4. Uploaded Files Table with Search, Filter, Relative/Absolute URLs & Markdown */}
      <div className="rounded-2xl tyyoj-glass overflow-x-auto shadow-xs">
        <div className="px-4 py-3 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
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
        {isLoading ? (
          <div className="py-10 text-center text-xs text-slate-400">Loading...</div>
        ) : filteredFiles.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">{t('media.empty')}</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">{t('media.col_file')}</th>
                <th className="py-3 px-4">{t('media.col_size')}</th>
                <th className="py-3 px-4">{t('media.col_uploader')}</th>
                <th className="py-3 px-4">{t('media.col_urls')}</th>
                <th className="py-3 px-4 text-right">{t('media.col_actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
              {filteredFiles.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 align-top">
                  <td className="py-3 px-4">
                    <div className="flex items-start gap-3">
                      {renderPreview(f)}
                      <div className="space-y-1 min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate max-w-[220px]" title={f.original_filename}>
                          {f.original_filename}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 bg-slate-100 dark:bg-zinc-950 px-1.5 py-0.5 rounded border border-slate-900/10 dark:border-white/10 break-all max-w-[240px]">
                          {f.id}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">{f.content_type}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatBytes(f.file_size)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{f.uploader_username}</span>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {formatDateTime(f.created_at)}
                    </div>
                  </td>
                  <td className="py-3 px-4 space-y-1.5 min-w-[280px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase text-slate-500 w-16 shrink-0">
                        {t('media.relative_url')}:
                      </span>
                      <code className="flex-1 text-[11px] font-mono bg-slate-100 dark:bg-zinc-950 px-2 py-1 rounded border border-slate-900/10 dark:border-white/10 truncate max-w-[220px]">
                        {f.relative_url}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(`rel-${f.id}`, f.relative_url)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-[10px] font-semibold cursor-pointer shrink-0"
                        title={t('media.copy')}
                      >
                        {copiedKey === `rel-${f.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === `rel-${f.id}` ? t('media.copied') : t('media.copy')}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase text-slate-500 w-16 shrink-0">
                        {t('media.absolute_url')}:
                      </span>
                      <code className="flex-1 text-[11px] font-mono bg-slate-100 dark:bg-zinc-950 px-2 py-1 rounded border border-slate-900/10 dark:border-white/10 truncate max-w-[220px]">
                        {f.absolute_url}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(`abs-${f.id}`, f.absolute_url)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-[10px] font-semibold cursor-pointer shrink-0"
                        title={t('media.copy')}
                      >
                        {copiedKey === `abs-${f.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === `abs-${f.id}` ? t('media.copied') : t('media.copy')}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase text-slate-500 w-16 shrink-0">
                        {t('media.markdown_snippet')}:
                      </span>
                      <code className="flex-1 text-[11px] font-mono bg-slate-100 dark:bg-zinc-950 px-2 py-1 rounded border border-slate-900/10 dark:border-white/10 truncate max-w-[220px]">
                        {(f.content_type || '').startsWith('image/')
                          ? `![${f.original_filename}](${f.relative_url})`
                          : `[${f.original_filename}](${f.relative_url})`}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            `md-${f.id}`,
                            (f.content_type || '').startsWith('image/')
                              ? `![${f.original_filename}](${f.relative_url})`
                              : `[${f.original_filename}](${f.relative_url})`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-900/15 dark:border-white/15 hover:bg-slate-900/5 dark:hover:bg-white/10 text-[10px] font-semibold cursor-pointer shrink-0"
                        title={t('media.copy_markdown')}
                      >
                        {copiedKey === `md-${f.id}` ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedKey === `md-${f.id}` ? t('media.copied') : t('media.copy')}</span>
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                    <a
                      href={f.relative_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center p-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 transition"
                      title="Open"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDelete(f.id)}
                      className="inline-flex items-center p-1.5 rounded-lg bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
