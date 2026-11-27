/**
 * @file Reusable modal dialog overlay with backdrop dismiss and Escape key handling.
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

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
 * Accessible modal frame sharing consistent dark/light blur backdrop and close semantics.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  icon,
  title,
  maxWidthClass = 'max-w-3xl',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-zinc-100 min-w-0">
            {icon}
            <span className="truncate">{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
