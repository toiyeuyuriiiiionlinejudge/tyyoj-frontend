/**
 * @file Reusable modal picker browsing the centralized Media Library (`/api/v2/admin/media`),
 * allowing problem editors and Markdown authors to select existing images or PDFs without
 * duplicated upload widgets outside `/admin?tab=media`.
 */

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Search,
  Image as ImageIcon,
  FileText,
  File as FileIcon,
  FolderOpen,
  ExternalLink,
  Check,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { formatBytes } from '../utils/mediaHelpers';
import { ModalOverlay } from './Portal';

export interface MediaLibraryPickerItem {
  id: string;
  original_filename: string;
  content_type: string;
  file_size: number;
  original_size_bytes?: number;
  size_bytes?: number;
  width?: number;
  height?: number;
  is_animated?: boolean;
  source_context?: string;
  relative_url: string;
  absolute_url: string;
  created_at: string;
}

export type MediaPickerFilter = 'all' | 'images' | 'pdf';

interface MediaLibraryPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (item: MediaLibraryPickerItem) => void;
  initialFilter?: MediaPickerFilter;
  title?: string;
}

export const MediaLibraryPickerModal: React.FC<MediaLibraryPickerModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  initialFilter = 'all',
  title,
}) => {
  const { token } = useAuth();
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MediaPickerFilter>(initialFilter);

  const { data, isLoading, isError, refetch } = useQuery<{ files: MediaLibraryPickerItem[] }>({
    queryKey: ['admin-media', Boolean(token)],
    enabled: isOpen && Boolean(token),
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
  });

  const filtered = useMemo(() => {
    const files = data?.files || [];
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      const ct = (f.content_type || '').toLowerCase();
      const name = (f.original_filename || '').toLowerCase();
      if (filter === 'images' && !ct.startsWith('image/')) {
        return false;
      }
      if (filter === 'pdf' && ct !== 'application/pdf' && !name.endsWith('.pdf')) {
        return false;
      }
      if (q && !name.includes(q) && !f.id.toLowerCase().includes(q) && !ct.includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, filter, search]);

  return (
    <ModalOverlay
      isOpen={isOpen}
      onClose={onClose}
      containerClassName="max-w-3xl"
      backdropClass="bg-slate-950/60 backdrop-blur-xs"
    >
      <div
        className="w-full max-h-[85vh] flex flex-col rounded-2xl tyyoj-glass border border-slate-900/15 dark:border-white/15 shadow-2xl overflow-hidden bg-white dark:bg-zinc-900"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {title || t('media.picker_title')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {t('media.picker_subtitle')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/admin?tab=media"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-xs transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t('media.open_library_upload')}</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
              aria-label={t('common.close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="px-5 py-3 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center gap-2.5 bg-slate-900/[0.02] dark:bg-white/[0.02]">
          <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white dark:bg-zinc-950 px-3 py-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  filter === tab.key
                    ? 'tyyoj-glass text-pink-600 dark:text-pink-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Media List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading...</div>
          ) : isError ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs text-rose-500">{t('media.load_failed')}</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="px-3 py-1.5 rounded-lg bg-slate-900/5 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t('logs.refresh')}
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-xs text-slate-400">{t('media.picker_empty')}</p>
              <Link
                to="/admin?tab=media"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-pink-500/10 text-pink-600 dark:text-pink-400 hover:bg-pink-500/20 text-xs font-semibold transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('media.open_library_upload')}</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filtered.map((item) => {
                const isImg = (item.content_type || '').startsWith('image/');
                const isPdf = item.content_type === 'application/pdf';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 hover:border-pink-500/50 hover:bg-pink-500/[0.04] text-left transition cursor-pointer group"
                  >
                    {isImg ? (
                      <img
                        src={item.relative_url}
                        alt={item.original_filename}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-900/10 dark:border-white/10 bg-slate-100 dark:bg-zinc-800 shrink-0"
                        loading="lazy"
                      />
                    ) : isPdf ? (
                      <div className="w-12 h-12 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-100 dark:bg-zinc-800 text-slate-500 flex items-center justify-center shrink-0">
                        <FileIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isImg && <ImageIcon className="w-3 h-3 text-pink-500 shrink-0" />}
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {item.original_filename}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                        {item.relative_url}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5 font-mono">
                        <span>{formatBytes(item.size_bytes ?? item.file_size)}</span>
                        {item.width && item.height ? (
                          <span>• {item.width}×{item.height}</span>
                        ) : null}
                        {item.is_animated ? (
                          <span className="px-1 rounded bg-pink-500/15 text-pink-600 dark:text-pink-300">
                            {t('media_vault.animated_badge')}
                          </span>
                        ) : null}
                        {item.source_context && (
                          <span className="px-1 rounded bg-slate-900/5 dark:bg-white/10">
                            {item.source_context}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-pink-500/10 text-pink-600 dark:text-pink-400 text-[10px] font-semibold opacity-80 group-hover:opacity-100 shrink-0">
                      <Check className="w-3 h-3" />
                      <span>{t('media.select_item')}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
};
