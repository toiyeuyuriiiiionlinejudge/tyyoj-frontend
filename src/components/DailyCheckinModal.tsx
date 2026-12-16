/**
 * @file Global portaled Daily Check-In modal (z-[60] via ModalShell) accessible
 * site-wide from the Navbar and PvP Hub with live 7-day cycle preview.
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  Check,
  Flame,
  Gift,
  Loader2,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { ModalShell } from './ModalShell';
import { ToastPortal } from './Portal';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { emitDailyCheckinUpdated } from '../utils/checkinSync';
import type { CheckinClaimResult, CheckinStatus } from '../utils/pvp';

interface DailyCheckinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClaimed?: (result: CheckinClaimResult) => void;
}

export const DailyCheckinModal: React.FC<DailyCheckinModalProps> = ({
  isOpen,
  onClose,
  onClaimed,
}) => {
  const { token, user, updateUserLocal } = useAuth();
  const { t } = useI18n();
  const [status, setStatus] = useState<CheckinStatus | null>(null);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [claimToast, setClaimToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !token || !user) return undefined;
    let active = true;
    fetch('/api/v2/checkin/status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) {
          if (active && !json?.data) setFetchFailed(true);
          return;
        }
        const d = json.data as CheckinStatus;
        setStatus(d);
        setFetchFailed(false);
        updateUserLocal({
          checked_in_today: d.checked_in_today,
          checkin_enabled: d.checkin_enabled !== false,
          checkin_streak: d.effective_display_streak,
          checkin_best_streak: d.best_streak,
          pvp_points: d.pvp_points,
        });
      })
      .catch(() => {
        if (active) setFetchFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isOpen, token, user, updateUserLocal]);

  const loading = isOpen && !status && !fetchFailed;

  useEffect(() => {
    if (!claimToast) return undefined;
    const timer = window.setTimeout(() => setClaimToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [claimToast]);

  const handleClaim = async () => {
    if (!token || claiming || !status || status.checked_in_today) return;
    setClaiming(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v2/checkin/claim', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      const json = (await res.json().catch(() => null)) as {
        data?: CheckinClaimResult;
        error?: string;
      } | null;
      if (res.status === 409) {
        const next: Partial<CheckinStatus> = { checked_in_today: true };
        setStatus((prev) => (prev ? { ...prev, ...next } : prev));
        updateUserLocal({ checked_in_today: true });
        emitDailyCheckinUpdated(next);
        setClaimToast(t('checkin.already_claimed'));
        return;
      }
      if (!res.ok || !json?.data) {
        setErrorMsg(json?.error || t('auth.server_error'));
        return;
      }
      const data = json.data;
      const updatedPatch: Partial<CheckinStatus> = {
        checked_in_today: true,
        current_streak: data.new_streak,
        effective_display_streak: data.new_streak,
        best_streak: data.new_best_streak,
        pvp_points: data.new_pvp_points,
      };
      updateUserLocal({
        checked_in_today: true,
        pvp_points: data.new_pvp_points,
        checkin_streak: data.new_streak,
        checkin_best_streak: data.new_best_streak,
      });
      setStatus((prev) => (prev ? { ...prev, ...updatedPatch } : prev));
      emitDailyCheckinUpdated(updatedPatch);
      onClaimed?.(data);
      setClaimToast(
        t('checkin.claim_success').replace('{points}', String(data.points_awarded))
      );
    } catch {
      setErrorMsg(t('auth.server_error'));
    } finally {
      setClaiming(false);
    }
  };

  return (
    <>
      {claimToast && (
        <ToastPortal>
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border bg-emerald-600 text-white border-emerald-500 text-sm font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{claimToast}</span>
          </div>
        </ToastPortal>
      )}

      <ModalShell
        isOpen={isOpen}
        onClose={onClose}
        icon={<Gift className="w-4 h-4 text-amber-500" />}
        title={t('checkin.modal_title')}
        maxWidthClass="max-w-lg"
      >
        <div data-testid="daily-checkin-modal" className="p-5 sm:p-6 space-y-5">
          {loading && !status ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
              {t('common.loading')}
            </div>
          ) : !status ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('auth.server_error')}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 tabular-nums-meta">
                    <Flame className="w-3.5 h-3.5" />
                    <span>
                      {t('checkin.streak_label')}:{' '}
                      {status.checked_in_today
                        ? status.current_streak
                        : status.effective_display_streak}{' '}
                      {t('checkin.days_unit')}
                    </span>
                  </span>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold tyyoj-glass-subtle text-slate-700 dark:text-slate-200 tabular-nums-meta">
                    {t('checkin.best_streak_label')}: {status.best_streak} {t('checkin.days_unit')}
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-pink-600 dark:text-pink-300 tabular-nums-meta">
                  {t('pvp.stat_points')}: {status.pvp_points}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('checkin.subtitle')} <span className="opacity-80">{t('checkin.reset_note')}</span>
              </p>

              {status.checkin_enabled === false && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {t('checkin.disabled_notice')}
                </div>
              )}

              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {status.rewards_7d.map((reward, idx) => {
                  const dayNum = idx + 1;
                  const completedThreshold = status.checked_in_today
                    ? ((Math.max(1, status.current_streak) - 1) % 7) + 1
                    : status.next_cycle_day - 1;
                  const isTodayTarget = !status.checked_in_today && dayNum === status.next_cycle_day;
                  const isCompleted = dayNum <= completedThreshold;
                  return (
                    <div
                      key={dayNum}
                      className={`rounded-xl px-1.5 py-2.5 text-center border transition ${
                        isTodayTarget
                          ? 'bg-pink-500/15 dark:bg-pink-500/20 border-pink-500/50 ring-1 ring-pink-500/35 text-pink-700 dark:text-pink-200'
                          : isCompleted
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'tyyoj-glass-subtle border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide flex items-center justify-center gap-0.5">
                        {isCompleted && <Check className="w-3 h-3 shrink-0" />}
                        <span>{t('checkin.day_short').replace('{day}', String(dayNum))}</span>
                      </div>
                      <div className="text-xs sm:text-sm font-bold tabular-nums-meta mt-1">
                        +{reward}
                      </div>
                    </div>
                  );
                })}
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-900/10 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/rankings?tab=streak"
                    onClick={onClose}
                    className="tyyoj-btn-secondary px-3 py-2 text-xs"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('checkin.view_streak_ranks')}</span>
                  </Link>
                  <Link
                    to="/pvp"
                    onClick={onClose}
                    className="tyyoj-btn-secondary px-3 py-2 text-xs"
                  >
                    <Swords className="w-3.5 h-3.5 text-pink-500" />
                    <span>{t('checkin.go_pvp')}</span>
                  </Link>
                </div>

                {status.checked_in_today ? (
                  <span
                    data-testid="daily-checkin-claimed-badge"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                  >
                    <Check className="w-4 h-4" />
                    <span>{t('checkin.claimed_today_badge')}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={claiming || status.checkin_enabled === false}
                    onClick={() => void handleClaim()}
                    data-testid="daily-checkin-modal-claim-btn"
                    className="tyyoj-btn-primary px-4 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    {claiming ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CalendarCheck2 className="w-4 h-4" />
                    )}
                    <span>
                      {claiming
                        ? t('checkin.claiming')
                        : t('checkin.claim_btn').replace('{points}', String(status.today_reward))}
                    </span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </ModalShell>
    </>
  );
};
