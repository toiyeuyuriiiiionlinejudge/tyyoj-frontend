/**
 * @file Global Ctrl+K / Cmd+K quick command palette for instant route and problem navigation.
 *
 * Intentionally omits open/close animations for instant response on frequent keyboard invocation.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Award,
  BookOpen,
  Building2,
  Code2,
  FileText,
  Home,
  Info,
  LayoutDashboard,
  ListChecks,
  Search,
  Settings,
  Terminal,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { DifficultyRatingBadge } from './DifficultyRatingBadge';
import { useDebounce } from '../hooks/useDebounce';
import { canAccessAdminPanel } from '../utils/permissions';

interface PaletteAction {
  id: string;
  label: string;
  subtitle?: string;
  difficultyRating?: number | null;
  path: string;
  kind: 'nav' | 'problem';
  icon: React.ReactNode;
}

interface ProblemHit {
  code: string;
  name: string;
  difficulty_rating?: number | null;
  difficulty_tier?: string;
  points?: number;
}

/** Custom browser event name dispatched by Navbar triggers to open the command palette. */
export const OPEN_COMMAND_PALETTE_EVENT = 'tyyoj:open-command-palette';

/**
 * Instant-response global command palette bound to Ctrl+K / Cmd+K.
 */
export const CommandPalette: React.FC = () => {
  const { user, token } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const debouncedQuery = useDebounce(query.trim(), 180);

  const openPalette = () => {
    setQuery('');
    setActiveIndex(0);
    setOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => {
          if (!prev) {
            setQuery('');
            setActiveIndex(0);
            return true;
          }
          return false;
        });
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onCustomOpen = () => openPalette();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [open]);

  const { data: problemHits = [] } = useQuery<ProblemHit[]>({
    queryKey: ['palette-problems', debouncedQuery, lang, Boolean(token)],
    enabled: open && debouncedQuery.length >= 1,
    staleTime: 15_000,
    queryFn: async () => {
      const qs = new URLSearchParams({
        search: debouncedQuery,
        limit: '8',
        lang,
      });
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/v2/problems?${qs.toString()}`, { headers });
      const json = await res.json().catch(() => null);
      return Array.isArray(json?.data) ? json.data : [];
    },
  });

  const navActions: PaletteAction[] = useMemo(() => {
    const base: PaletteAction[] = [
      { id: 'home', label: t('palette.home'), path: '/', kind: 'nav', icon: <Home className="w-4 h-4" /> },
      { id: 'problems', label: t('nav.problems'), path: '/problems', kind: 'nav', icon: <ListChecks className="w-4 h-4" /> },
      { id: 'liveide', label: t('nav.liveide'), path: '/liveide', kind: 'nav', icon: <Terminal className="w-4 h-4" /> },
      { id: 'submissions', label: t('nav.submissions'), path: '/submissions', kind: 'nav', icon: <FileText className="w-4 h-4" /> },
      { id: 'status', label: t('nav.status'), path: '/status', kind: 'nav', icon: <Activity className="w-4 h-4" /> },
      { id: 'contests', label: t('nav.contests'), path: '/contests', kind: 'nav', icon: <Trophy className="w-4 h-4" /> },
      { id: 'rankings', label: t('nav.rankings'), path: '/rankings', kind: 'nav', icon: <Award className="w-4 h-4" /> },
      { id: 'organizations', label: t('nav.organizations'), path: '/organizations', kind: 'nav', icon: <Building2 className="w-4 h-4" /> },
      { id: 'blog', label: t('nav.blog'), path: '/blog', kind: 'nav', icon: <BookOpen className="w-4 h-4" /> },
      { id: 'about', label: t('nav.about'), path: '/about', kind: 'nav', icon: <Info className="w-4 h-4" /> },
    ];
    if (token && user) {
      base.push({
        id: 'settings',
        label: t('nav.settings'),
        path: '/settings',
        kind: 'nav',
        icon: <Settings className="w-4 h-4" />,
      });
      if (canAccessAdminPanel(user)) {
        base.push({
          id: 'admin',
          label: t('nav.admin'),
          path: '/admin',
          kind: 'nav',
          icon: <LayoutDashboard className="w-4 h-4" />,
        });
      }
    }
    return base;
  }, [t, token, user]);

  const items: PaletteAction[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filteredNav = q
      ? navActions.filter(
          (a) => a.label.toLowerCase().includes(q) || a.path.toLowerCase().includes(q)
        )
      : navActions.slice(0, 6);

    const probItems: PaletteAction[] = problemHits.map((p) => ({
      id: `prob-${p.code}`,
      label: `${p.code} — ${p.name}`,
      subtitle: `${p.points ?? 100} pts`,
      difficultyRating: p.difficulty_rating,
      path: `/problem/${encodeURIComponent(p.code)}`,
      kind: 'problem',
      icon: <Code2 className="w-4 h-4 text-rose-500" />,
    }));

    return [...probItems, ...filteredNav];
  }, [navActions, problemHits, query]);

  const safeActiveIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;

  const handleSelect = (action: PaletteAction) => {
    setOpen(false);
    navigate(action.path);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('palette.title')}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-xl rounded-2xl tyyoj-glass-modal overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-900/10 dark:border-white/10">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  items.length > 0 ? (prev - 1 + items.length) % items.length : 0
                );
              } else if (e.key === 'Enter' && items[safeActiveIndex]) {
                e.preventDefault();
                handleSelect(items[safeActiveIndex]);
              }
            }}
            placeholder={t('palette.placeholder')}
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('palette.close')}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5 divide-y divide-slate-900/5 dark:divide-white/5">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('palette.noResults')}
            </div>
          ) : (
            <ul role="listbox" className="px-2 space-y-0.5">
              {items.map((item, idx) => {
                const selected = idx === safeActiveIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(item)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-sm cursor-pointer active:scale-[0.99] ${
                        selected
                          ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-200'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0">{item.icon}</span>
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {item.kind === 'problem' && (
                          <DifficultyRatingBadge rating={item.difficultyRating ?? null} size="sm" />
                        )}
                        <span className="text-[11px] font-mono tabular-nums-meta text-slate-400 dark:text-slate-400">
                          {item.subtitle || item.path}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-slate-900/10 dark:border-white/10 bg-slate-100/60 dark:bg-black/25 text-[11px] text-slate-500 dark:text-slate-400">
          <span>{t('palette.hint')}</span>
          <span className="font-mono">Esc</span>
        </div>
      </div>
    </div>
  );
};
