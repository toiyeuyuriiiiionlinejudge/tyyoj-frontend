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
      className="fixed inset-0 z-50 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl tyyoj-glass-modal overflow-hidden`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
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
        {children}
      </div>
    </div>
  );
};
