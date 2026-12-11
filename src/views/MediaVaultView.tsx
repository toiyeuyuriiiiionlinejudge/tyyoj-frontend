/**
 * @file Personal Lossless WebP Media Vault (/media) with 50 MB Verified User quota meter,
 * SMTP verification placeholder notice, drag-and-drop image compressor, gallery, and lightbox.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Lock,
  Mail,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { formatBytes } from '../utils/mediaHelpers';
import { formatDateTime } from '../utils/format';
import {
  calcCompressionSavedPct,
  type MediaQuotaSummary,
  type VaultMediaItem,
} from '../utils/chat';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { ImageLightboxModal, type LightboxImageInfo } from '../components/ImageLightboxModal';

type VaultSourceFilter = 'all' | 'public_vault' | 'chat';

export const MediaVaultView: React.FC = () => {
  const { token, user, refreshUser } = useAuth();
  const { t } = useI18n();
  const { copiedKey, copy } = useCopyToClipboard(1800);

  const [quota, setQuota] = useState<MediaQuotaSummary | null>(null);
  const [items, setItems] = useState<VaultMediaItem[]>([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [sourceFilter, setSourceFilter] = useState<VaultSourceFilter>('all');
  const [search, setSearch] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState<{ text: string; isError: boolean } | null>(null);
  const [smtpNotice, setSmtpNotice] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageInfo | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const requestKey = `${token || ''}|${sourceFilter}|${search.trim()}`;
  const loading = loadedKey !== requestKey;

  const fetchVault = useCallback(async () => {
    if (!token) return;
    try {
      const qs = new URLSearchParams({ limit: '60' });
      if (sourceFilter !== 'all') qs.set('source', sourceFilter);
      if (search.trim()) qs.set('q', search.trim());
      const res = await fetch(`/api/v2/media/me?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      const d = json?.data || json;
      setQuota({
        is_verified: Boolean(d.is_verified),
        verified_at: d.verified_at ?? null,
        verified_method: d.verified_method ?? '',
        smtp_status: d.smtp_status ?? 'in_development',
        is_unlimited: Boolean(d.is_unlimited),
        can_upload: Boolean(d.can_upload),
        used_bytes: Number(d.used_bytes ?? 0),
        quota_bytes: d.quota_bytes === null || d.quota_bytes === undefined ? null : Number(d.quota_bytes),
        remaining_bytes:
          d.remaining_bytes === null || d.remaining_bytes === undefined
            ? null
            : Number(d.remaining_bytes),
      });
      setItems(Array.isArray(d.items) ? (d.items as VaultMediaItem[]) : []);
    } finally {
      setLoadedKey(requestKey);
    }
  }, [requestKey, search, sourceFilter, token]);

  useEffect(() => {
    if (token) {
      void fetchVault();
    }
  }, [fetchVault, token]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!token || files.length === 0) return;
    setUploading(true);
    setBanner(null);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/v2/media/me/upload?source_context=public_vault', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setBanner({
            text: typeof json?.error === 'string' ? json.error : `Failed uploading ${file.name}`,
            isError: true,
          });
        } else {
          const orig = Number(json.original_size_bytes ?? file.size);
          const comp = Number(json.size_bytes ?? file.size);
          const pct = calcCompressionSavedPct(orig, comp);
          setBanner({
            text: `${json.original_filename || file.name}: ${formatBytes(orig)} → ${formatBytes(comp)} (${t('media_vault.saved_pct', { pct })})`,
            isError: false,
          });
        }
      }
      await fetchVault();
      void refreshUser();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || !window.confirm(t('media_vault.confirm_delete'))) return;
    const res = await fetch(`/api/v2/media/me/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setItems((prev) => prev.filter((item) => item.id !== id));
      await fetchVault();
      void refreshUser();
    }
  };

  const handleRequestSmtp = async () => {
    if (!token) return;
    const res = await fetch('/api/v2/auth/verification/smtp/request', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json().catch(() => ({}));
    setSmtpNotice(
      typeof json?.message === 'string' ? json.message : t('smtp_dev.in_dev_toast')
    );
  };

  const canUpload = Boolean(quota?.can_upload);
  const usedBytes = quota?.used_bytes ?? 0;
  const quotaBytes = quota?.quota_bytes ?? null;
  const usagePct = useMemo(() => {
    if (!quotaBytes || quotaBytes <= 0) return 0;
    return Math.min(100, Math.round((usedBytes / quotaBytes) * 100));
  }, [quotaBytes, usedBytes]);

  return (
    <div data-testid="media-vault-page" className="space-y-6 py-2 max-w-6xl mx-auto">
      {/* Header */}
      <div className="tyyoj-glass rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300 shrink-0">
            <ImageIcon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display-section text-slate-900 dark:text-white truncate">
                {t('media_vault.title')}
              </h1>
              <VerifiedBadge isVerified={Boolean(quota?.is_verified ?? user?.is_verified)} />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {t('media_vault.subtitle')}
            </p>
          </div>
        </div>
      </div>

      {/* Quota + Verification Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="tyyoj-glass rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <HardDrive className="w-4 h-4 text-pink-500" />
              <span>{t('media_vault.quota_card')}</span>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                quota?.is_verified
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                  : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
              }`}
            >
              {quota?.is_verified ? t('verified.status_verified') : t('verified.status_unverified')}
            </span>
          </div>

          {quota?.is_unlimited ? (
            <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                {t('media_vault.quota_unlimited')}
              </span>
              <span className="font-mono">{formatBytes(usedBytes)}</span>
            </div>
          ) : canUpload ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums-meta">
                <span>
                  {t('media_vault.quota_used_of', {
                    used: formatBytes(usedBytes),
                    total: formatBytes(quotaBytes ?? 0),
                  })}
                </span>
                <span>{usagePct}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${usagePct}%` }}
                  className={`h-full rounded-full transition-all ${
                    usagePct >= 95
                      ? 'bg-rose-500'
                      : usagePct >= 80
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                />
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/25 text-xs space-y-1">
              <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>{t('media_vault.quota_locked_title')}</span>
              </div>
              <p className="text-amber-700 dark:text-amber-300 leading-relaxed">
                {t('media_vault.quota_locked_desc')}
              </p>
            </div>
          )}
        </div>

        {/* Email Verification Placeholder Card */}
        <div
          data-testid="smtp-in-development-card"
          className="tyyoj-glass rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Mail className="w-4 h-4 text-sky-500" />
              <span>{t('smtp_dev.card_title')}</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              {t('smtp_dev.badge')}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('smtp_dev.card_desc')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRequestSmtp()}
              className="tyyoj-btn-secondary px-3 py-1.5 text-xs"
            >
              <Mail className="w-3.5 h-3.5 text-sky-500" />
              <span>{t('smtp_dev.try_btn')}</span>
            </button>
            {smtpNotice && (
              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {smtpNotice}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Banner */}
      {banner && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold ${
            banner.isError
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-200'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Upload Zone */}
      {canUpload && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files?.length) void handleUploadFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-7 text-center transition ${
            dragOver
              ? 'border-pink-500 bg-pink-500/10'
              : 'border-slate-900/15 dark:border-white/15 tyyoj-glass'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="flex flex-col items-center gap-2.5">
            <div className="p-3 rounded-2xl bg-pink-500/15 text-pink-600 dark:text-pink-300">
              {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-lg">
              {uploading ? t('media_vault.compressing') : t('media_vault.drop_hint')}
            </p>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              data-testid="vault-upload-btn"
              className="tyyoj-btn-primary px-4 py-2 text-xs font-bold"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? t('media_vault.compressing') : t('media_vault.upload_btn')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="tyyoj-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: t('media_vault.source_all') },
              { key: 'public_vault', label: t('media_vault.source_public_vault') },
              { key: 'chat', label: t('media_vault.source_chat') },
            ] as const
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setSourceFilter(pill.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                sourceFilter === pill.key
                  ? 'bg-pink-600 text-white border-pink-600'
                  : 'tyyoj-glass-subtle text-slate-700 dark:text-slate-300'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('media.search_placeholder')}
            className="tyyoj-input w-full pl-8 pr-3 min-h-[36px] rounded-xl text-xs"
          />
        </div>
      </div>

      {/* Gallery Grid */}
      {loading && items.length === 0 ? (
        <div className="tyyoj-glass rounded-2xl p-10 text-center text-xs text-slate-500">
          {t('common.loading')}
        </div>
      ) : items.length === 0 ? (
        <div className="tyyoj-glass rounded-2xl p-10 text-center text-xs text-slate-500">
          {t('media_vault.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => {
            const savedPct = calcCompressionSavedPct(item.original_size_bytes, item.size_bytes);
            return (
              <div
                key={item.id}
                data-testid={`vault-item-${item.id}`}
                className="tyyoj-glass rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() =>
                    setLightboxImage({
                      url: item.relative_url,
                      filename: item.original_filename,
                      width: item.width,
                      height: item.height,
                      sizeBytes: item.size_bytes,
                      originalSizeBytes: item.original_size_bytes,
                      isAnimated: item.is_animated,
                    })
                  }
                  className="relative aspect-video w-full bg-slate-900/10 dark:bg-black/30 overflow-hidden cursor-zoom-in group"
                >
                  <img
                    src={item.relative_url}
                    alt={item.original_filename}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition"
                  />
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    {savedPct > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-600/90 text-white text-[10px] font-bold shadow">
                        <Sparkles className="w-2.5 h-2.5" />
                        {t('media_vault.saved_pct', { pct: savedPct })}
                      </span>
                    )}
                    {item.is_animated && (
                      <span className="px-2 py-0.5 rounded-full bg-pink-600/90 text-white text-[10px] font-bold shadow">
                        {t('media_vault.animated_badge')}
                      </span>
                    )}
                  </div>
                </button>

                <div className="p-3.5 space-y-2.5 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      {item.original_filename}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5 tabular-nums-meta">
                      {item.width > 0 && item.height > 0 && (
                        <span>{t('media_vault.lightbox_dims', { w: item.width, h: item.height })}</span>
                      )}
                      <span>
                        {item.original_size_bytes > item.size_bytes
                          ? `${formatBytes(item.original_size_bytes)} → ${formatBytes(item.size_bytes)}`
                          : formatBytes(item.size_bytes)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {formatDateTime(item.created_at)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-900/8 dark:border-white/8">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copy(item.relative_url, `url-${item.id}`)}
                        title={t('media_vault.copy_link')}
                        className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-[11px]"
                      >
                        {copiedKey === `url-${item.id}` ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{t('media.relative_url')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void copy(`![${item.original_filename}](${item.relative_url})`, `md-${item.id}`)
                        }
                        title={t('media_vault.copy_markdown')}
                        className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-[11px]"
                      >
                        {copiedKey === `md-${item.id}` ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Code2 className="w-3 h-3" />
                        )}
                        <span>MD</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      title={t('media_vault.delete_btn')}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
};

export default MediaVaultView;
