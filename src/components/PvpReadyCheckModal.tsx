/**
 * @file Global portaled PvP 15-second Ready-Check confirmation modal (`z-[68]`)
 * mounted at the application root so matched players can accept/decline from any route.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, Clock, Loader2, ShieldCheck, Swords, X } from 'lucide-react';
import { Portal, ToastPortal } from './Portal';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import {
  PVP_READY_CHECK_SYNC_EVENT,
  emitPvpStateRefresh,
} from '../utils/checkinSync';
import {
  computeRemainingSecs,
  type PvpReadyCheckSummary,
} from '../utils/pvp';

interface CancelledEventPayload {
  ready_check_id?: string;
  reason?: string;
  requeued?: boolean;
  penalty_secs?: number;
  daily_miss_count?: number;
}

export const PvpReadyCheckModal: React.FC = () => {
  const { token, user, refreshUser } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const [readyCheck, setReadyCheck] = useState<PvpReadyCheckSummary | null>(null);
  const [submitting, setSubmitting] = useState<'accept' | 'decline' | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);

  const syncFromServer = useCallback(async () => {
    if (!token || !user) return;
    try {
      const res = await fetch('/api/v2/pvp/active', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: { pending_ready_check?: PvpReadyCheckSummary | null };
      };
      const rc = json?.data?.pending_ready_check ?? null;
      if (rc && rc.status === 'pending') {
        setReadyCheck(rc);
        setNowMs(Date.now());
      } else {
        setReadyCheck(null);
      }
    } catch {
      // Transient fetch failure ignored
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
        const rc =
          (json as { data?: { pending_ready_check?: PvpReadyCheckSummary | null } } | null)
            ?.data?.pending_ready_check ?? null;
        if (rc && rc.status === 'pending') {
          setReadyCheck(rc);
          setNowMs(Date.now());
        } else {
          setReadyCheck(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user, location.pathname]);

  useEffect(() => {
    const onSync = (ev: Event) => {
      const custom = ev as CustomEvent<PvpReadyCheckSummary | null>;
      const rc = custom.detail;
      if (rc && rc.status === 'pending') {
        setReadyCheck(rc);
        setNowMs(Date.now());
      } else {
        setReadyCheck(null);
      }
    };
    window.addEventListener(PVP_READY_CHECK_SYNC_EVENT, onSync);
    return () => window.removeEventListener(PVP_READY_CHECK_SYNC_EVENT, onSync);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const applyReadyCheckEvent = (payload: unknown) => {
    const rc = payload as PvpReadyCheckSummary | null;
    if (!rc) return;
    if (rc.status === 'accepted' && rc.match_id) {
      setReadyCheck(null);
      setSubmitting(null);
      void refreshUser();
      emitPvpStateRefresh();
      navigate(`/pvp/match/${encodeURIComponent(rc.match_id)}`);
      return;
    }
    setReadyCheck(rc);
    setNowMs(Date.now());
  };

  useSocketRoom(token && user ? `pvp:user:${user.id}` : null, token, {
    pvp_ready_check_created: applyReadyCheckEvent,
    pvp_ready_check_update: applyReadyCheckEvent,
    pvp_ready_check_cancelled: (payload: unknown) => {
      const data = (payload as CancelledEventPayload | null) ?? {};
      setReadyCheck(null);
      setSubmitting(null);
      void refreshUser();
      emitPvpStateRefresh();
      if (data.reason === 'opponent_declined' || data.reason === 'opponent_timeout') {
        setToast({
          text: t('pvp.ready_requeued_toast'),
          isError: false,
        });
      } else if (data.reason === 'you_declined' || data.reason === 'you_timeout') {
        const secs = data.penalty_secs ?? 15;
        const misses = data.daily_miss_count ?? 1;
        setToast({
          text: t('pvp.ready_penalty_toast')
            .replace('{secs}', String(secs))
            .replace('{count}', String(misses)),
          isError: true,
        });
      } else {
        setToast({ text: t('pvp.ready_cancelled_generic'), isError: true });
      }
    },
    pvp_match_found: (payload: unknown) => {
      const data = payload as { match_id?: string } | null;
      setReadyCheck(null);
      setSubmitting(null);
      void refreshUser();
      emitPvpStateRefresh();
      if (data?.match_id) {
        navigate(`/pvp/match/${encodeURIComponent(data.match_id)}`);
      }
    },
  });

  useEffect(() => {
    if (!token || !user || !readyCheck) return undefined;
    const poll = window.setInterval(() => {
      void syncFromServer();
    }, 1500);
    return () => window.clearInterval(poll);
  }, [token, user, readyCheck, syncFromServer]);

  useEffect(() => {
    if (!readyCheck) return undefined;
    const tick = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(tick);
  }, [readyCheck]);

  const handleRespond = async (action: 'accept' | 'decline') => {
    if (!token || !readyCheck || submitting) return;
    setSubmitting(action);
    try {
      const res = await fetch(
        `/api/v2/pvp/ready-check/${encodeURIComponent(readyCheck.ready_check_id)}/respond`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action }),
        }
      );
      const json = (await res.json().catch(() => null)) as {
        data?: {
          state?: string;
          match_id?: string;
          ready_check?: PvpReadyCheckSummary;
          penalty_secs?: number;
          daily_miss_count?: number;
        };
      } | null;
      if (json?.data?.state === 'matched' && json.data.match_id) {
        setReadyCheck(null);
        void refreshUser();
        emitPvpStateRefresh();
        navigate(`/pvp/match/${encodeURIComponent(json.data.match_id)}`);
        return;
      }
      if (action === 'decline') {
        setReadyCheck(null);
        void refreshUser();
        emitPvpStateRefresh();
        const secs = json?.data?.penalty_secs ?? 15;
        const misses = json?.data?.daily_miss_count ?? 1;
        setToast({
          text: t('pvp.ready_penalty_toast')
            .replace('{secs}', String(secs))
            .replace('{count}', String(misses)),
          isError: true,
        });
        return;
      }
      if (json?.data?.ready_check) {
        setReadyCheck(json.data.ready_check);
      } else {
        await syncFromServer();
      }
    } catch {
      await syncFromServer();
    } finally {
      setSubmitting(null);
    }
  };

  const remainingSecs = readyCheck ? computeRemainingSecs(readyCheck.expires_at, nowMs) : 0;
  const createdMs = readyCheck ? Date.parse(readyCheck.created_at) : 0;
  const expiresMs = readyCheck ? Date.parse(readyCheck.expires_at) : 0;
  const remainingMs = readyCheck && Number.isFinite(expiresMs) ? Math.max(0, expiresMs - nowMs) : 0;
  const totalMs =
    readyCheck && Number.isFinite(createdMs) && Number.isFinite(expiresMs) && expiresMs > createdMs
      ? expiresMs - createdMs
      : 15_000;
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));
  const myReady = readyCheck?.my_status === 'ready';

  return (
    <>
      {toast && (
        <ToastPortal>
          <div
            className={`flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold ${
              toast.isError
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-sky-600 text-white border-sky-500'
            }`}
          >
            {toast.isError ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </ToastPortal>
      )}

      {token && user && readyCheck && readyCheck.status === 'pending' && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('pvp.ready_modal_title')}
            data-testid="pvp-ready-check-modal"
            className="fixed inset-0 z-[68] flex items-center justify-center p-4"
          >
            <div
              aria-hidden="true"
              className="fixed inset-0 z-0 bg-slate-950/65 dark:bg-black/75 backdrop-blur-sm"
            />
            <div className="relative z-10 w-full max-w-md tyyoj-glass-modal rounded-2xl border-t-2 border-t-pink-500 p-6 shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300 border border-pink-500/30 animate-pulse">
                    <Swords className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {t('pvp.ready_modal_title')}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {t('pvp.ready_modal_subtitle')}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-pink-500/12 border border-pink-500/30 text-pink-700 dark:text-pink-300 font-mono text-xs font-bold tabular-nums-meta shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{remainingSecs}s</span>
                </span>
              </div>

              {/* Countdown progress bar */}
              <div className="h-2 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-pink-500 via-fuchsia-500 to-rose-500 transition-[width] duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Readiness indicators */}
              <div className="grid grid-cols-2 gap-3">
                <div
                  className={`rounded-xl p-3 border text-xs flex items-center justify-between gap-2 ${
                    myReady
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : 'tyyoj-glass-subtle border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="font-bold">{t('pvp.ready_you')}</span>
                  {myReady ? (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Check className="w-3.5 h-3.5" />
                      {t('pvp.ready_confirmed')}
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('pvp.ready_waiting')}
                    </span>
                  )}
                </div>

                <div
                  className={`rounded-xl p-3 border text-xs flex items-center justify-between gap-2 ${
                    readyCheck.opponent_ready
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : 'tyyoj-glass-subtle border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="font-bold">{t('pvp.ready_opponent')}</span>
                  {readyCheck.opponent_ready ? (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Check className="w-3.5 h-3.5" />
                      {t('pvp.ready_confirmed')}
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('pvp.ready_waiting')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={Boolean(submitting)}
                  onClick={() => void handleRespond('decline')}
                  data-testid="pvp-ready-decline-btn"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {submitting === 'decline' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <X className="w-4 h-4" />
                  )}
                  <span>{t('pvp.ready_decline_btn')}</span>
                </button>
                <button
                  type="button"
                  disabled={myReady || Boolean(submitting)}
                  onClick={() => void handleRespond('accept')}
                  data-testid="pvp-ready-accept-btn"
                  className="flex-1 tyyoj-btn-primary px-4 py-2.5 text-xs font-bold disabled:opacity-60"
                >
                  {submitting === 'accept' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>
                    {myReady ? t('pvp.ready_waiting_opponent_btn') : t('pvp.ready_accept_btn')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
};
