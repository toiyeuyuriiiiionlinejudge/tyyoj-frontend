/**
 * @file Lightweight global event helpers synchronizing Daily Check-In modal,
 * Navbar badge, Home banner, and PvP Hub state without external state libraries.
 */

import type { CheckinStatus } from './pvp';

export const DAILY_CHECKIN_OPEN_EVENT = 'tyyoj:open-daily-checkin';
export const DAILY_CHECKIN_UPDATED_EVENT = 'tyyoj:daily-checkin-updated';
export const PVP_READY_CHECK_SYNC_EVENT = 'tyyoj:pvp-ready-check-sync';
export const PVP_STATE_REFRESH_EVENT = 'tyyoj:pvp-state-refresh';

export function openDailyCheckinModal(): void {
  window.dispatchEvent(new CustomEvent(DAILY_CHECKIN_OPEN_EVENT));
}

export function emitDailyCheckinUpdated(status: Partial<CheckinStatus>): void {
  window.dispatchEvent(new CustomEvent(DAILY_CHECKIN_UPDATED_EVENT, { detail: status }));
}

export function dispatchPvpReadyCheckSync(readyCheck: unknown): void {
  window.dispatchEvent(new CustomEvent(PVP_READY_CHECK_SYNC_EVENT, { detail: readyCheck }));
}

export function emitPvpStateRefresh(): void {
  window.dispatchEvent(new CustomEvent(PVP_STATE_REFRESH_EVENT));
}
