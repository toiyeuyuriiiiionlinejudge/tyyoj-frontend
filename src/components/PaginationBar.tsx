/**
 * @file Shared Scenic Twilight Glass pagination bar for directory and scoreboard tables.
 */

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../context/useI18n';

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
  prevLabel,
  nextLabel,
}) => {
  const { t } = useI18n();
  if (page <= 1 && !hasNext) return null;

  return (
    <div className="flex items-center justify-between gap-3 pt-2 text-xs">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
        className="tyyoj-btn-secondary px-3 py-1.5 min-h-[34px] text-xs disabled:cursor-not-allowed"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
        {prevLabel || t('contests.prev')}
      </button>
      <span className="font-mono tabular-nums-meta text-slate-600 dark:text-slate-300 px-3 py-1 rounded-full tyyoj-glass-subtle">
        {t('common.page')} {page}
      </span>
      <button
        type="button"
        disabled={!hasNext}
        onClick={() => onPageChange(page + 1)}
        className="tyyoj-btn-secondary px-3 py-1.5 min-h-[34px] text-xs disabled:cursor-not-allowed"
      >
        {nextLabel || t('contests.next')}
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
