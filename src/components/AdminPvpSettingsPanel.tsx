/**
 * @file Global-admin configuration card for PvP Arena stakes, timers, draw penalties, and 7-day check-in rewards.
 */

import React, { useEffect, useState } from 'react';
import { Loader2, Save, Swords } from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { validateAdminPvpSettings, type PvpSettings } from '../utils/pvp';

interface AdminPvpSettingsPanelProps {
  token: string;
  onToast: (message: string, isError?: boolean) => void;
}

const DEFAULT_PVP_SETTINGS: PvpSettings = {
  enabled: true,
  stake_points: 20,
  draw_penalty_points: 5,
  duration_secs: 3600,
  disconnect_grace_secs: 300,
  wrong_sub_penalty_secs: 300,
  daily_checkin_rewards: [10, 15, 20, 25, 30, 40, 60],
};

export const AdminPvpSettingsPanel: React.FC<AdminPvpSettingsPanelProps> = ({
  token,
  onToast,
}) => {
  const { t } = useI18n();
  const [settings, setSettings] = useState<PvpSettings>(DEFAULT_PVP_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/v2/admin/pvp/settings', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        setSettings(json.data as PvpSettings);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleRewardChange = (idx: number, raw: string) => {
    const parsed = parseInt(raw, 10);
    setSettings((prev) => {
      const nextRewards = [...prev.daily_checkin_rewards];
      nextRewards[idx] = Number.isFinite(parsed) ? parsed : 0;
      return { ...prev, daily_checkin_rewards: nextRewards };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateAdminPvpSettings(settings);
    if (validationErr) {
      onToast(t(validationErr), true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/v2/admin/pvp/settings', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(settings),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: PvpSettings;
        error?: string;
      } | null;
      if (!res.ok) {
        onToast(json?.error || t('admin.config_save_err'), true);
        return;
      }
      if (json?.data) {
        setSettings(json.data);
      }
      onToast(t('admin.pvp_saved'));
    } catch {
      onToast(t('admin.config_save_err'), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="tyyoj-glass p-5 rounded-2xl space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="p-2 rounded-xl bg-pink-500/12 text-pink-600 dark:text-pink-400 border border-pink-500/25">
          <Swords className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t('admin.pvp_title')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('admin.pvp_subtitle')}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-6 flex items-center justify-center text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          <span>{t('common.loading')}</span>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
              className="rounded accent-pink-600"
            />
            <span>{t('admin.pvp_enabled')}</span>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.pvp_stake')}
              </label>
              <input
                type="number"
                min={1}
                value={settings.stake_points}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    stake_points: parseInt(e.target.value, 10) || 0,
                  })
                }
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs tabular-nums-meta"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.pvp_draw_penalty')}
              </label>
              <input
                type="number"
                min={0}
                value={settings.draw_penalty_points}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    draw_penalty_points: parseInt(e.target.value, 10) || 0,
                  })
                }
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs tabular-nums-meta"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.pvp_duration')}
              </label>
              <input
                type="number"
                min={60}
                value={settings.duration_secs}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    duration_secs: parseInt(e.target.value, 10) || 60,
                  })
                }
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs tabular-nums-meta"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.pvp_disconnect_grace')}
              </label>
              <input
                type="number"
                min={10}
                value={settings.disconnect_grace_secs}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    disconnect_grace_secs: parseInt(e.target.value, 10) || 10,
                  })
                }
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs tabular-nums-meta"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.pvp_wrong_penalty')}
              </label>
              <input
                type="number"
                min={0}
                value={settings.wrong_sub_penalty_secs}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    wrong_sub_penalty_secs: parseInt(e.target.value, 10) || 0,
                  })
                }
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs tabular-nums-meta"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.pvp_rewards_label')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {settings.daily_checkin_rewards.map((val, idx) => (
                <div key={idx} className="space-y-1">
                  <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t('checkin.day_n').replace('{day}', String(idx + 1))}
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={val}
                    onChange={(e) => handleRewardChange(idx, e.target.value)}
                    className="tyyoj-input w-full min-h-[34px] rounded-lg px-2.5 text-xs text-center tabular-nums-meta"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={saving}
              className="tyyoj-btn-primary px-5 min-h-[38px] rounded-lg font-semibold text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{t('admin.pvp_save')}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
