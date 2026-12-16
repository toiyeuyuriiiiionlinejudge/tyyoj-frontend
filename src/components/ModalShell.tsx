/**
 * @file Reusable modal dialog overlay with backdrop dismiss and Escape key handling.
 */

import React from 'react';
import { X } from 'lucide-react';
import { ModalOverlay } from './Portal';

export interface ModalShellProps {
  /** Controls visibility; unmounts cleanly when `false`. */
  isOpen: boolean;
  /** Callback invoked on backdrop click, Escape press, or close-button click. */
  onClose: () => void;
  /** Optional header icon element rendered beside `title`. */
  icon?: React.ReactNode;
  /** Primary dialog heading. */
  title: React.ReactNode;
  /** Tailwind max-width utility overriding default `max-w-3xl`. */
  maxWidthClass?: string;
  /** Modal body contents. */
  children: React.ReactNode;
}

/**
 * Accessible portaled modal frame sharing consistent dark/light blur backdrop and close semantics.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  icon,
  title,
  maxWidthClass = 'max-w-3xl',
  children,
}) => (
  <ModalOverlay isOpen={isOpen} onClose={onClose} containerClassName={maxWidthClass}>
    <div className="w-full rounded-2xl tyyoj-glass-modal overflow-hidden max-h-[90vh] flex flex-col">
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10 shrink-0">
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white min-w-0">
          {icon}
          <span className="truncate">{title}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="overflow-y-auto flex-1 min-h-0">{children}</div>
    </div>
  </ModalOverlay>
);
