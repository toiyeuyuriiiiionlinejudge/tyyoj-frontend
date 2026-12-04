/**
 * @file Filterable dropdown selector for problem archive input/output/checker files.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

interface SearchableFileSelectProps {
  value: string;
  options: string[];
  disabled?: boolean;
  placeholder: string;
  filterPlaceholder: string;
  onChange: (val: string) => void;
}

export const SearchableFileSelect: React.FC<SearchableFileSelectProps> = ({
  value,
  options,
  disabled = false,
  placeholder,
  filterPlaceholder,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (disabled) {
    return (
      <div className="px-2.5 py-1.5 rounded-lg border border-slate-900/10 dark:border-white/10 bg-slate-100/70 dark:bg-zinc-900/50 text-slate-400 dark:text-zinc-600 text-xs font-mono select-none">
        ---
      </div>
    );
  }

  const filtered = options.filter((o) =>
    o.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div ref={containerRef} className="relative min-w-[180px]">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setOpen((prev) => !prev);
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 text-left text-xs font-mono text-slate-900 dark:text-white hover:border-rose-500 transition cursor-pointer"
        >
          <span className={`truncate ${!value ? 'text-slate-400 dark:text-slate-400 italic' : ''}`}>
            {value || placeholder}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {value && (
              <X
                className="w-3 h-3 text-slate-400 hover:text-rose-500"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
              />
            )}
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </span>
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass shadow-xl z-40 overflow-hidden min-w-[260px]">
          <div className="p-2 border-b border-slate-900/10 dark:border-white/10 flex items-center gap-1.5 bg-slate-900/[0.03] dark:bg-white/[0.03]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={filterPlaceholder}
              className="w-full bg-transparent text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-900/10 dark:divide-white/10/60">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 italic">No matching files</div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    onChange(item);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs font-mono hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer truncate ${
                    item === value
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
