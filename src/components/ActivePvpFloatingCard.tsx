/**
 * @file Global portaled floating PvP active-match card (`z-[65]`) shown outside the match arena
 * with live 5-minute disconnect forfeit countdown, 1-hour timer, Rejoin CTA, and Surrender confirm.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, Flag, LogIn, Swords } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { usePageVisibility } from '../hooks/usePageVisibility';
import { ModalOverlay, Portal } from './Portal';
import {
  computeRemainingSecs,
  formatDurationClock,
  shouldShowActivePvpCard,
  type PvpActiveMatchSummary,
} from '../utils/pvp';

export const ActivePvpFloatingCard: React.FC = () => {
  const { token, user, refreshUser } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const isPageVisible = usePageVisibility();

  const [activeMatch, setActiveMatch] = useState<PvpActiveMatchSummary | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [confirmSurrenderOpen, setConfirmSurrenderOpen] = useState(false);
  const [surrendering, setSurrendering] = useState(false);

  const refreshActiveMatch = useCallback(async () => {
    if (!token || !user) return;
    try {
      const res = await fetch('/api/v2/pvp/active', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: { active_match?: PvpActiveMatchSummary | null } };
      setActiveMatch(json?.data?.active_match ?? null);
      setNowMs(Date.now());
    } catch {
      // Ignore transient network errors during background polling
    }
  }, [token, user]);

  useEffect(() => {
    if (!token || !user) return undefined;
    let active = true;
    fetch('/api/v2/pvp/active', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        setActiveMatch(
          (json as { data?: { active_match?: PvpActiveMatchSummary | null } } | null)?.data
            ?.active_match ?? null
        );
        setNowMs(Date.now());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user, location.pathname]);

  useSocketRoom(
    token && user ? `pvp:user:${user.id}` : null,
    token,
    {
      pvp_match_found: () => {
        void refreshActiveMatch();
      },
      pvp_match_update: () => {
        void refreshActiveMatch();
      },
      pvp_match_finished: () => {
        setActiveMatch(null);
        setConfirmSurrenderOpen(false);
        void refreshUser();
      },
    }
  );

  const visible = shouldShowActivePvpCard(activeMatch, location.pathname);

  useEffect(() => {
    if (!token || !user || (!visible && !activeMatch) || !isPageVisible) return undefined;
    const poll = window.setInterval(() => {
      void refreshActiveMatch();
    }, 5000);
    return () => window.clearInterval(poll);
  }, [token, user, visible, activeMatch, isPageVisible, refreshActiveMatch]);

  useEffect(() => {
    if (!visible || !isPageVisible) return undefined;
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [visible, isPageVisible]);

  const handleConfirmSurrender = async () => {
    if (!token || !activeMatch || surrendering) return;
    setSurrendering(true);
    try {
      const res = await fetch(
        `/api/v2/pvp/match/${encodeURIComponent(activeMatch.match_id)}/surrender`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        }
      );
      if (res.ok) {
        setConfirmSurrenderOpen(false);
        setActiveMatch(null);
        void refreshUser();
      }
    } finally {
      setSurrendering(false);
    }
  };

  if (!token || !user || !visible || !activeMatch) {
    return null;
  }

  const forfeitSecs = activeMatch.my_forfeit_deadline
    ? computeRemainingSecs(activeMatch.my_forfeit_deadline, nowMs)
    : null;
  const matchSecs = computeRemainingSecs(activeMatch.expires_at, nowMs);
  const inDanger = forfeitSecs !== null && forfeitSecs > 0;

  return (
    <>
      <Portal>
        <div
          data-testid="active-pvp-floating-card"
          className={`fixed bottom-5 right-4 sm:right-6 z-[65] w-[calc(100vw-2rem)] max-w-sm rounded-2xl tyyoj-glass-modal p-4 shadow-2xl border ${
            inDanger
              ? 'border-rose-500/45 ring-1 ring-rose-500/30'
              : 'border-pink-500/35'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  inDanger
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'bg-pink-500/15 text-pink-600 dark:text-pink-400'
                }`}
              >
                {inDanger ? (
                  <AlertTriangle className="w-4 h-4 animate-pulse" />
                ) : (
                  <Swords className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {inDanger ? t('pvp.floating_warning') : t('pvp.floating_safe')}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {t('pvp.vs_opponent')}{' '}
                  <span className="font-semibold text-pink-600 dark:text-pink-300">
                    {activeMatch.opponent_username}
                  </span>{' '}
                  · <span className="font-mono">{activeMatch.problem_code}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl tyyoj-glass-subtle px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 tabular-nums-meta">
              <Clock className="w-3.5 h-3.5 text-sky-500" />
              <span>
                {t('pvp.match_time_left')}:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {formatDurationClock(matchSecs)}
                </strong>
              </span>
            </span>
            {forfeitSecs !== null && (
              <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400 tabular-nums-meta">
                {t('pvp.floating_forfeit_in')}:{' '}
                <span className="font-mono">{formatDurationClock(forfeitSecs)}</span>
              </span>
            )}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/pvp/match/${encodeURIComponent(activeMatch.match_id)}`)}
              data-testid="floating-rejoin-pvp-btn"
              className="flex-1 tyyoj-btn-primary py-2 text-xs font-bold justify-center"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('pvp.rejoin_match')}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmSurrenderOpen(true)}
              data-testid="floating-surrender-pvp-btn"
              className="tyyoj-btn-secondary py-2 px-3 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border-rose-500/25"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{t('pvp.surrender')}</span>
            </button>
          </div>
        </div>
      </Portal>

      <ModalOverlay
        isOpen={confirmSurrenderOpen}
        onClose={() => !surrendering && setConfirmSurrenderOpen(false)}
        role="alertdialog"
        ariaLabel={t('pvp.surrender_confirm_title')}
        zClass="z-[75]"
        containerClassName="max-w-md w-full"
      >
        <div className="tyyoj-glass-modal rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <Flag className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('pvp.surrender_confirm_title')}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('pvp.surrender_confirm_desc').replace('{stake}', 'PvP')}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmSurrenderOpen(false)}
              disabled={surrendering}
              className="tyyoj-btn-secondary px-4 py-2 text-xs"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmSurrender()}
              disabled={surrendering}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
            >
              {t('pvp.surrender_confirm_btn')}
            </button>
          </div>
        </div>
      </ModalOverlay>
    </>
  );
};
