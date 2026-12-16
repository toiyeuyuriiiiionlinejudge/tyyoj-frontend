/**
 * @file Searchable chip-based multi-user autocomplete selector for admin forms.
 */

import React, { useRef, useState } from 'react';
import { Search, X, Plus } from 'lucide-react';
import { useDebounce } from '../hooks/useDebounce';
import { FloatingPopover } from './Portal';

export interface LookupUser {
  id: number;
  username: string;
  email?: string;
}

interface SearchableUserMultiSelectProps {
  label: string;
  selected: string[];
  onChange: (next: string[]) => void;
  availableUsers: LookupUser[];
  placeholder?: string;
  chipTone?: 'blue' | 'purple' | 'emerald' | 'rose';
}

const TONE_MAP = {
  blue: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  purple: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25',
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  rose: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
};

export const SearchableUserMultiSelect: React.FC<SearchableUserMultiSelectProps> = ({
  label,
  selected,
  onChange,
  availableUsers,
  placeholder = 'Search user by username...',
  chipTone = 'blue',
}) => {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 120);
  const [isOpen, setIsOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const normalizedQuery = debouncedQuery.toLowerCase();
  const filtered = availableUsers.filter(
    (u) =>
      !selected.includes(u.username) &&
      (u.username.toLowerCase().includes(normalizedQuery) ||
        (u.email || '').toLowerCase().includes(normalizedQuery))
  );

  const addUser = (username: string) => {
    const clean = username.trim();
    if (!clean || selected.includes(clean)) return;
    onChange([...selected, clean]);
    setQuery('');
  };

  const removeUser = (username: string) => {
    onChange(selected.filter((u) => u !== username));
  };

  return (
    <div className="space-y-1.5 relative">
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
        {label}
      </label>

      {/* Selected User Chips */}
      <div
        ref={boxRef}
        className="min-h-[38px] p-1.5 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 flex flex-wrap items-center gap-1.5"
      >
        {selected.map((uname) => (
          <span
            key={uname}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-xs font-mono font-semibold ${TONE_MAP[chipTone]}`}
          >
            {uname}
            <button
              type="button"
              onClick={() => removeUser(uname)}
              className="hover:opacity-75 cursor-pointer"
              aria-label={`Remove ${uname}`}
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}

        <div className="flex-1 min-w-[140px] flex items-center gap-1 px-1.5">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                e.preventDefault();
                if (filtered.length > 0) {
                  addUser(filtered[0].username);
                } else if (availableUsers.some((u) => u.username === query.trim())) {
                  addUser(query.trim());
                }
              }
            }}
            placeholder={placeholder}
            className="w-full bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none py-1"
          />
        </div>
      </div>

      {/* Portaled Dropdown Options */}
      <FloatingPopover
        isOpen={isOpen && filtered.length > 0}
        anchorRef={boxRef}
        onClose={() => setIsOpen(false)}
        align="left"
        matchWidth
        className="max-h-44 overflow-y-auto rounded-xl border border-slate-900/15 dark:border-white/15 tyyoj-glass-modal shadow-xl divide-y divide-slate-900/10 dark:divide-white/10"
      >
          {filtered.slice(0, 12).map((u) => (
            <button
              key={u.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addUser(u.username);
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {u.username}
              </span>
              <span className="flex items-center gap-1 text-[11px] text-slate-400">
                {u.email && <span className="hidden sm:inline">{u.email}</span>}
                <Plus className="w-3.5 h-3.5 text-rose-500" />
              </span>
            </button>
          ))}
      </FloatingPopover>
    </div>
  );
};
