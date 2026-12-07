/**
 * @file Collapsible Scenic Twilight Glass Cloud Code Storage sidebar (`Kho Cloud`)
 * for `/liveide`: file search, folder filters, quota bar, open/pin/rename/move/duplicate/delete,
 * and authenticated sign-in prompt for guests.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Cloud,
  CopyPlus,
  ExternalLink,
  Folder,
  FolderInput,
  Lock,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { Portal } from './Portal';

export interface CloudQuota {
  used_files: number;
  max_files: number | null;
  used_bytes: number;
  max_bytes: number | null;
  max_file_bytes: number | null;
  is_unlimited: boolean;
}

export interface CloudFileSummary {
  id: number;
  folder: string;
  filename: string;
  language: string;
  is_pinned: boolean;
  size_bytes: number;
  testcases_count: number;
  created_at: string;
  updated_at: string;
}

export interface CloudFileDetail {
  id: number;
  folder: string;
  filename: string;
  language: string;
  source_code: string;
  testcases: { id?: string; name: string; stdin: string; expected: string }[];
  is_pinned: boolean;
  size_bytes: number;
  created_at: string;
  updated_at: string;
  quota?: CloudQuota;
}

export interface IdeCloudDrawerProps {
  isAuthenticated: boolean;
  loading: boolean;
  errorMsg: string | null;
  files: CloudFileSummary[];
  folders: string[];
  quota: CloudQuota | null;
  activeCloudId?: number | null;
  nowTick: number;
  onClose: () => void;
  onCreateNew: () => void;
  onOpenFile: (id: number) => void;
  onTogglePin: (file: CloudFileSummary) => void;
  onRenameMove: (file: CloudFileSummary) => void;
  onDuplicate: (file: CloudFileSummary) => void;
  onDelete: (id: number) => void;
}

function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatRelativeTime(iso: string, nowMs: number, lang: 'vi' | 'en'): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return lang === 'vi' ? 'vừa xong' : 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'vi' ? `${diffMin} phút trước` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'vi' ? `${diffHr} giờ trước` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return lang === 'vi' ? `${diffDays} ngày trước` : `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
}

export const IdeCloudDrawer: React.FC<IdeCloudDrawerProps> = ({
  isAuthenticated,
  loading,
  errorMsg,
  files,
  folders,
  quota,
  activeCloudId,
  nowTick,
  onClose,
  onCreateNew,
  onOpenFile,
  onTogglePin,
  onRenameMove,
  onDuplicate,
  onDelete,
}) => {
  const { t, lang } = useI18n();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null); // null = all, '' = root
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const hasRootFiles = useMemo(() => files.some((f) => f.folder === ''), [files]);

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return files.filter((f) => {
      if (selectedFolder !== null && f.folder !== selectedFolder) return false;
      if (q) {
        const matchName = f.filename.toLowerCase().includes(q);
        const matchFolder = f.folder.toLowerCase().includes(q);
        const matchLang = f.language.toLowerCase().includes(q);
        if (!matchName && !matchFolder && !matchLang) return false;
      }
      return true;
    });
  }, [files, searchTerm, selectedFolder]);

  const filePct = useMemo(() => {
    if (!quota || quota.is_unlimited || !quota.max_files) return 0;
    return Math.min(100, Math.round((quota.used_files / quota.max_files) * 100));
  }, [quota]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('ide.cloud_drawer_btn')}
        className="fixed inset-0 z-[60] flex justify-start p-2 sm:p-4"
      >
        <div
          aria-hidden="true"
          onMouseDown={onClose}
          className="absolute inset-0 z-0 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
        />
        <aside className="relative z-10 w-full max-w-[360px] h-full tyyoj-glass-modal rounded-2xl overflow-hidden flex flex-col min-h-0 shadow-2xl">
      {/* Drawer Header */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-slate-900/[0.03] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10 shrink-0">
        <div className="inline-flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-300 shrink-0">
            <Cloud className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
            {t('ide.cloud_title')}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          title={t('ide.close_tab')}
          aria-label={t('ide.close_tab')}
          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!isAuthenticated ? (
        <div className="flex-1 p-5 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-pink-500/12 border border-pink-500/25 flex items-center justify-center text-pink-600 dark:text-pink-300">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('ide.cloud_guest_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('ide.cloud_guest_desc')}
            </p>
          </div>
          <Link to="/login" className="tyyoj-btn-primary h-8 min-h-[32px] px-4 py-0 text-xs">
            {t('auth.signin')}
          </Link>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Quota Bar & + New Cloud File */}
          <div className="p-3 space-y-2.5 border-b border-slate-900/10 dark:border-white/10 shrink-0">
            {quota && (
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300 font-medium tabular-nums-meta">
                  <span>
                    {t('ide.cloud_quota_label')}:{' '}
                    <strong className="text-slate-900 dark:text-white font-mono">
                      {quota.used_files} / {quota.max_files ?? '∞'}
                    </strong>{' '}
                    {t('ide.cloud_quota_files')}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {formatBytesCompact(quota.used_bytes)}
                    {quota.max_bytes
                      ? ` / ${formatBytesCompact(quota.max_bytes)}`
                      : ` · ${t('ide.cloud_unlimited')}`}
                  </span>
                </div>
                {!quota.is_unlimited && (
                  <div className="w-full h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-pink-500 via-rose-500 to-purple-500 transition-all duration-300"
                      style={{ width: `${filePct}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onCreateNew}
              className="w-full tyyoj-btn-primary h-8 min-h-[32px] px-3 py-0 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('ide.cloud_new_file').replace(/^\+\s*/, '')}</span>
            </button>

            {/* Search Box */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('ide.cloud_search_placeholder')}
                className="w-full h-8 pl-8 pr-7 rounded-lg text-xs bg-white/65 dark:bg-white/6 border border-slate-300/80 dark:border-white/12 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-pink-400"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Folder Filter Pills */}
            {(folders.length > 0 || hasRootFiles) && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedFolder(null)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 transition cursor-pointer ${
                    selectedFolder === null
                      ? 'bg-pink-600 text-white dark:bg-pink-400 dark:text-[#070b14]'
                      : 'bg-slate-900/5 dark:bg-white/6 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                  }`}
                >
                  {t('ide.cloud_all_folders')}
                </button>
                {hasRootFiles && folders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedFolder('')}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 transition cursor-pointer ${
                      selectedFolder === ''
                        ? 'bg-pink-600 text-white dark:bg-pink-400 dark:text-[#070b14]'
                        : 'bg-slate-900/5 dark:bg-white/6 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                    }`}
                  >
                    {t('ide.cloud_root_folder')}
                  </button>
                )}
                {folders.map((folder) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setSelectedFolder(folder)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 transition cursor-pointer ${
                      selectedFolder === folder
                        ? 'bg-pink-600 text-white dark:bg-pink-400 dark:text-[#070b14]'
                        : 'bg-slate-900/5 dark:bg-white/6 text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/12'
                    }`}
                  >
                    <Folder className="w-2.5 h-2.5" />
                    <span className="max-w-[110px] truncate">{folder}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="mx-3 mt-2 px-2.5 py-1.5 rounded-lg bg-rose-500/12 border border-rose-500/25 text-[11px] text-rose-700 dark:text-rose-300 shrink-0">
              {errorMsg}
            </div>
          )}

          {/* File List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
            {loading && files.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                ...
              </div>
            ) : filteredFiles.length === 0 ? (
              <div className="py-10 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('ide.cloud_empty')}
              </div>
            ) : (
              filteredFiles.map((file) => {
                const isOpenActive = activeCloudId === file.id;
                const isConfirmingDel = confirmDeleteId === file.id;
                return (
                  <div
                    key={file.id}
                    className={`rounded-xl p-2.5 border transition space-y-1.5 ${
                      isOpenActive
                        ? 'bg-pink-500/10 dark:bg-pink-400/12 border-pink-500/35'
                        : 'bg-white/50 dark:bg-white/[0.04] border-slate-900/8 dark:border-white/10 hover:border-pink-400/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenFile(file.id)}
                        className="flex-1 min-w-0 text-left group cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {file.is_pinned && (
                            <Pin className="w-3 h-3 text-amber-500 shrink-0" />
                          )}
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white group-hover:text-pink-600 dark:group-hover:text-pink-300 truncate">
                            {file.filename}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-mono tabular-nums-meta text-slate-500 dark:text-slate-400">
                          <span className="px-1.5 py-0.5 rounded bg-slate-900/6 dark:bg-white/10 font-bold text-slate-700 dark:text-slate-200">
                            {file.language}
                          </span>
                          {file.folder && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-pink-500/10 text-pink-700 dark:text-pink-300 max-w-[110px] truncate">
                              <Folder className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{file.folder}</span>
                            </span>
                          )}
                          <span>{formatBytesCompact(file.size_bytes)}</span>
                          <span>·</span>
                          <span>{formatRelativeTime(file.updated_at, nowTick, lang)}</span>
                        </div>
                      </button>
                    </div>

                    {/* Row Quick Actions */}
                    <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-900/6 dark:border-white/6">
                      <button
                        type="button"
                        onClick={() => onOpenFile(file.id)}
                        title={t('ide.cloud_open_tab')}
                        aria-label={t('ide.cloud_open_tab')}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 hover:bg-pink-500/10 transition cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePin(file)}
                        title={file.is_pinned ? t('ide.cloud_unpin') : t('ide.cloud_pin')}
                        aria-label={file.is_pinned ? t('ide.cloud_unpin') : t('ide.cloud_pin')}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          file.is_pinned
                            ? 'text-amber-500 hover:bg-amber-500/12'
                            : 'text-slate-500 dark:text-slate-400 hover:text-amber-500 hover:bg-amber-500/10'
                        }`}
                      >
                        {file.is_pinned ? (
                          <PinOff className="w-3.5 h-3.5" />
                        ) : (
                          <Pin className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRenameMove(file)}
                        title={t('ide.cloud_rename_move')}
                        aria-label={t('ide.cloud_rename_move')}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 hover:bg-sky-500/10 transition cursor-pointer"
                      >
                        <FolderInput className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(file)}
                        title={t('ide.cloud_duplicate')}
                        aria-label={t('ide.cloud_duplicate')}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-500/10 transition cursor-pointer"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                      </button>
                      {isConfirmingDel ? (
                        <div className="inline-flex items-center gap-1 ml-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDelete(file.id);
                            }}
                            title={t('ide.cloud_delete')}
                            aria-label={t('ide.cloud_delete')}
                            className="p-1.5 rounded-lg bg-rose-500 text-white hover:bg-rose-600 transition cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(file.id)}
                          title={t('ide.cloud_delete')}
                          aria-label={t('ide.cloud_delete')}
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
        </aside>
      </div>
    </Portal>
  );
};

export default IdeCloudDrawer;
