/**
 * @file Shared pagination bar for directory and scoreboard tables.
 */

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PaginationBarProps {
  /** Current 1-based page number. */
  page: number;
  /** Whether a next page of items is available. */
  hasNext: boolean;
  /** Handler invoked with the newly selected page index. */
  onPageChange: (nextPage: number) => void;
  /** Localized previous-page button text. */
  prevLabel?: string;
  /** Localized next-page button text. */
  nextLabel?: string;
}

/**
 * Compact responsive pagination bar with disabled-boundary guards.
 */
export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  hasNext,
  onPageChange,
  prevLabel = 'Previous',
  nextLabel = 'Next',
}) => {
  if (page <= 1 && !hasNext) return null;

  return (
    <div className="flex items-center justify-between gap-3 pt-2 text-xs">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 font-semibold text-slate-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        {prevLabel}
      </button>
      <span className="font-mono text-slate-500 dark:text-zinc-400">Page {page}</span>
      <button
        type="button"
        disabled={!hasNext}
        onClick={() => onPageChange(page + 1)}
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 font-semibold text-slate-700 dark:text-zinc-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
      >
        {nextLabel}
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
