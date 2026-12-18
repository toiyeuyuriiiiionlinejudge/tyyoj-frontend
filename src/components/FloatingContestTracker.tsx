/**
 * @file Collapsible bottom-left Scenic Twilight Glass floating contest tracker showing
 * live registered & pinned priority contests ordered Official > Priority > Soonest ending.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, Clock, Pin, ShieldAlert, Star, Trophy } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { usePageVisibility } from '../hooks/usePageVisibility';

export interface TrackedContestItem {
  id: number;
  key: string;
  name: string;
  is_official: boolean;
  is_priority: boolean;
  is_registered: boolean;
  is_virtual: boolean;
  start_time: string;
  end_time: string;
  ends_at: string;
  status: 'active' | 'upcoming';
  solved_count: number;
  total_problems: number;
}

const EXPANDED_STORAGE_KEY = 'tyyoj_contest_tracker_expanded';

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export const FloatingContestTracker: React.FC = () => {
  const { token, user, updateUserLocal } = useAuth();
  const { t } = useI18n();
  const isVisible = usePageVisibility();
  const [contests, setContests] = useState<TrackedContestItem[]>([]);
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(EXPANDED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pvpActiveOffset, setPvpActiveOffset] = useState(false);

  const loadTracker = useCallback(async () => {
    if (!token || !user) return;
    try {
      const res = await fetch('/api/v2/user/active-contests-tracker', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      const list = Array.isArray(json?.data?.contests) ? json.data.contests : [];
      setContests(list);
    } catch {
      // Transient background failure
    }
  }, [token, user]);

  useEffect(() => {
    if (!token || !user || !isVisible) return;
    const initId = window.setTimeout(() => {
      void loadTracker();
    }, 0);
    const pollId = window.setInterval(() => {
      void loadTracker();
    }, 30_000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(pollId);
    };
  }, [token, user, isVisible, loadTracker]);

  useEffect(() => {
    const onRefresh = () => {
      void loadTracker();
    };
    window.addEventListener('tyyoj:tracker-refresh', onRefresh);
    return () => window.removeEventListener('tyyoj:tracker-refresh', onRefresh);
  }, [loadTracker]);

  useEffect(() => {
    if (!isVisible || contests.length === 0) return;
    const tickId = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tickId);
  }, [isVisible, contests.length]);

  useEffect(() => {
    const syncOffset = () => {
      setPvpActiveOffset(Boolean(document.querySelector('[data-testid="active-pvp-floating-card"]')));
    };
    syncOffset();
    const obs = new MutationObserver(syncOffset);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  const toggleExpanded = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        sessionStorage.setItem(EXPANDED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const handleTogglePriority = async (item: TrackedContestItem) => {
    if (!token) return;
    const nextId = item.is_priority ? null : item.id;
    const res = await fetch('/api/v2/user/priority-contest', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ contest_id: nextId }),
    });
    if (res.ok) {
      updateUserLocal({ priority_contest_id: nextId });
      await loadTracker();
      window.dispatchEvent(new CustomEvent('tyyoj:tracker-refresh'));
    }
  };

  if (!token || !user || contests.length === 0) return null;

  const primary = contests[0];
  const primaryTargetMs =
    primary.status === 'upcoming'
      ? new Date(primary.start_time).getTime()
      : new Date(primary.ends_at).getTime();

  return (
    <div
      data-testid="floating-contest-tracker"
      className={`fixed left-4 sm:left-6 z-[63] transition-all ${
        pvpActiveOffset ? 'bottom-20' : 'bottom-4'
      }`}
    >
      {!expanded ? (
        <button
          type="button"
          data-testid="contest-tracker-pill"
          onClick={toggleExpanded}
          className="tyyoj-glass rounded-full border border-slate-900/12 dark:border-white/15 px-3.5 py-2 shadow-xl flex items-center gap-2.5 hover:border-pink-500/45 transition cursor-pointer max-w-[290px]"
        >
          {primary.is_official && primary.is_registered && !primary.is_virtual ? (
            <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
          ) : primary.is_priority ? (
            <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
          ) : (
            <Trophy className="w-4 h-4 text-pink-500 shrink-0" />
          )}
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {primary.name}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-300 shrink-0">
            {formatTimer(primaryTargetMs - nowMs)}
          </span>
          {contests.length > 1 && (
            <span className="px-1.5 py-0.5 rounded-full bg-pink-500/18 text-pink-600 dark:text-pink-300 text-[10px] font-bold">
              +{contests.length - 1}
            </span>
          )}
          <ChevronUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        </button>
      ) : (
        <div
          data-testid="contest-tracker-panel"
          className="tyyoj-glass rounded-2xl border border-slate-900/12 dark:border-white/15 shadow-2xl w-[310px] sm:w-[340px] max-h-[360px] flex flex-col overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {t('tracker.title')}
              </span>
            </div>
            <button
              type="button"
              data-testid="contest-tracker-collapse"
              onClick={toggleExpanded}
              className="p-1 rounded-lg hover:bg-slate-900/8 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 cursor-pointer"
              aria-label={t('tracker.collapse')}
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="p-2.5 space-y-2 overflow-y-auto">
            {contests.map((item) => {
              const targetMs =
                item.status === 'upcoming'
                  ? new Date(item.start_time).getTime()
                  : new Date(item.ends_at).getTime();
              const isOfficialLive =
                item.is_official && item.is_registered && !item.is_virtual && item.status === 'active';
              return (
                <div
                  key={item.id}
                  data-testid={`tracker-contest-row-${item.key}`}
                  className="tyyoj-glass-subtle rounded-xl p-2.5 border border-slate-900/10 dark:border-white/10 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/contest/${item.key}`}
                      className="text-xs font-bold text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition line-clamp-1"
                    >
                      {item.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleTogglePriority(item)}
                      className={`p-1 rounded transition cursor-pointer shrink-0 ${
                        item.is_priority
                          ? 'text-amber-500 bg-amber-500/12'
                          : 'text-slate-400 hover:text-amber-500'
                      }`}
                      title={
                        item.is_priority ? t('tracker.unpin_priority') : t('tracker.pin_priority')
                      }
                    >
                      {item.is_priority ? (
                        <Star className="w-3.5 h-3.5 fill-amber-500" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isOfficialLive && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold text-[10px]">
                          {t('tracker.official_badge')}
                        </span>
                      )}
                      {item.is_priority && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                          {t('tracker.priority_badge')}
                        </span>
                      )}
                      {item.is_virtual && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px]">
                          Virtual
                        </span>
                      )}
                      <span className="text-slate-600 dark:text-slate-300">
                        {item.solved_count}/{item.total_problems} AC
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-300 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {item.status === 'upcoming' ? `${t('contests.starts_in')} ` : ''}
                      {formatTimer(targetMs - nowMs)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default FloatingContestTracker;
