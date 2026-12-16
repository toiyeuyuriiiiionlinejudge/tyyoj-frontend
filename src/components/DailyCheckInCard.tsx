/**
 * @file Scenic Twilight Glass Daily Check-In streak card rendered at top of Home
 * exclusively for authenticated users who have not yet checked in today (UTC+7).
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2, Check, Flame, Gift, Loader2, Sparkles, Swords } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { ToastPortal } from './Portal';
import {
  DAILY_CHECKIN_UPDATED_EVENT,
  emitDailyCheckinUpdated,
} from '../utils/checkinSync';
import type { CheckinClaimResult, CheckinStatus } from '../utils/pvp';

export const DailyCheckInCard: React.FC = () => {
  const { token, user, updateUserLocal } = useAuth();
  const { t } = useI18n();
  const [status, setStatus] = useState<CheckinStatus | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [claimToast, setClaimToast] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !user) return undefined;
    let active = true;
    fetch('/api/v2/checkin/status', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (json?.data) {
          setStatus(json.data as CheckinStatus);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user]);

  useEffect(() => {
    if (!claimToast) return undefined;
    const timer = window.setTimeout(() => setClaimToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [claimToast]);

  useEffect(() => {
    const onUpdated = (ev: Event) => {
      const custom = ev as CustomEvent<Partial<CheckinStatus>>;
      if (custom.detail) {
        setStatus((prev) => (prev ? { ...prev, ...custom.detail } : prev));
      }
    };
    window.addEventListener(DAILY_CHECKIN_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(DAILY_CHECKIN_UPDATED_EVENT, onUpdated);
  }, []);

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
        setStatus((prev) => (prev ? { ...prev, checked_in_today: true } : prev));
        setClaimToast(t('checkin.already_claimed'));
        return;
      }
      if (!res.ok || !json?.data) {
        setErrorMsg(json?.error || t('auth.server_error'));
        return;
      }
      const data = json.data;
      const patch: Partial<CheckinStatus> = {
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
      setStatus((prev) => (prev ? { ...prev, ...patch } : prev));
      emitDailyCheckinUpdated(patch);
      setClaimToast(
        t('checkin.claim_success').replace('{points}', String(data.points_awarded))
      );
    } catch {
      setErrorMsg(t('auth.server_error'));
    } finally {
      setClaiming(false);
    }
  };

  const showCard = Boolean(
    token && user && status && status.checkin_enabled !== false && !status.checked_in_today
  );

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

      {showCard && status && (
        <section
          data-testid="daily-checkin-card"
          className="relative rounded-2xl tyyoj-glass border-t-2 border-t-amber-400/80 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <Gift className="w-3.5 h-3.5" />
                  <span>{t('checkin.badge')}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 tabular-nums-meta">
                  <Flame className="w-3.5 h-3.5" />
                  <span>
                    {t('checkin.streak_label')}: {status.effective_display_streak}{' '}
                    {t('checkin.days_unit')}
                  </span>
                </span>
                {status.best_streak > 0 && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tyyoj-glass-subtle text-slate-600 dark:text-slate-300 tabular-nums-meta">
                    {t('checkin.best_streak_label')}: {status.best_streak}{' '}
                    {t('checkin.days_unit')}
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {t('checkin.title')}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
                {t('checkin.subtitle')} <span className="opacity-80">{t('checkin.reset_note')}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link to="/pvp" className="tyyoj-btn-secondary px-3.5 py-2 text-xs min-h-[38px]">
                <Swords className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
                <span>{t('checkin.go_pvp')}</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleClaim()}
                disabled={claiming}
                data-testid="daily-checkin-claim-btn"
                className="tyyoj-btn-primary px-4 py-2 text-xs font-bold min-h-[38px]"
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
            </div>
          </div>

          {/* 7-day cycle strip */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {status.rewards_7d.map((reward, idx) => {
              const dayNum = idx + 1;
              const isTodayTarget = dayNum === status.next_cycle_day;
              const isCompleted = dayNum < status.next_cycle_day;
              return (
                <div
                  key={dayNum}
                  className={`rounded-xl px-2 py-2 text-center border transition ${
                    isTodayTarget
                      ? 'bg-pink-500/14 dark:bg-pink-500/20 border-pink-500/45 ring-1 ring-pink-500/35 text-pink-700 dark:text-pink-200'
                      : isCompleted
                        ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'tyyoj-glass-subtle border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wide flex items-center justify-center gap-0.5">
                    {isCompleted && <Check className="w-3 h-3 shrink-0" />}
                    <span>{t('checkin.day_short').replace('{day}', String(dayNum))}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold tabular-nums-meta mt-0.5">
                    +{reward}
                  </div>
                </div>
              );
            })}
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}
        </section>
      )}
    </>
  );
};
