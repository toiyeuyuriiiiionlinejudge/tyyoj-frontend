/**
 * @file Admin Chat Operations & Moderation panel (/admin?tab=chat) supporting live channel
 * toggles, rate limits, mute management, and searchable cross-channel message moderation.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  MessageSquare,
  Pin,
  PinOff,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  VolumeX,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';
import { type ChatSettingsDto } from '../utils/chat';
import { VerifiedBadge } from './VerifiedBadge';

interface AdminChatPanelProps {
  token: string;
  onToast: (msg: string, isError?: boolean) => void;
}

interface AdminChatKpis {
  messages_24h: number;
  total_messages: number;
  active_mutes: number;
  active_channels: number;
  online_users: number;
}

interface AdminChatMuteItem {
  id: number;
  user_id: number;
  username: string;
  is_verified?: boolean;
  channel_id?: string | null;
  channel_key?: string | null;
  muted_by_username?: string;
  reason: string;
  expires_at?: string | null;
  lifted_at?: string | null;
  is_active: boolean;
  created_at: string;
}

interface AdminChatMessageItem {
  id: number;
  channel_id: string;
  channel_type: string;
  channel_key: string;
  channel_title: string;
  sender_username: string;
  sender_is_verified?: boolean;
  visibility: string;
  content: string;
  attachment_url?: string | null;
  is_pinned: boolean;
  is_deleted: boolean;
  created_at: string;
}

export const AdminChatPanel: React.FC<AdminChatPanelProps> = ({ token, onToast }) => {
  const { t } = useI18n();

  const [kpis, setKpis] = useState<AdminChatKpis | null>(null);
  const [settings, setSettings] = useState<ChatSettingsDto>({
    chat_enabled: true,
    chat_global_enabled: true,
    chat_dm_enabled: true,
    chat_org_enabled: true,
    chat_pvp_enabled: true,
    chat_contest_enabled: true,
    chat_max_message_len: 2000,
    chat_rate_limit_count: 5,
    chat_rate_limit_window_secs: 10,
  });
  const [mutes, setMutes] = useState<AdminChatMuteItem[]>([]);
  const [messages, setMessages] = useState<AdminChatMessageItem[]>([]);

  const [searchQ, setSearchQ] = useState('');
  const [channelTypeFilter, setChannelTypeFilter] = useState('all');
  const [muteUsername, setMuteUsername] = useState('');
  const [muteDurationMins, setMuteDurationMins] = useState('60');
  const [muteReason, setMuteReason] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [muting, setMuting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token) return;
    const hdrs = { Authorization: `Bearer ${token}` };
    try {
      const qs = new URLSearchParams({ limit: '50' });
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      if (channelTypeFilter !== 'all') qs.set('channel_type', channelTypeFilter);

      const [ovRes, muteRes, msgRes] = await Promise.all([
        fetch('/api/v2/admin/chat/overview', { headers: hdrs }),
        fetch('/api/v2/admin/chat/mutes', { headers: hdrs }),
        fetch(`/api/v2/admin/chat/messages?${qs.toString()}`, { headers: hdrs }),
      ]);

      if (ovRes.ok) {
        const j = await ovRes.json();
        if (j?.data?.kpis) setKpis(j.data.kpis);
        if (j?.data?.settings) setSettings(j.data.settings);
      }
      if (muteRes.ok) {
        const j = await muteRes.json();
        setMutes(Array.isArray(j?.data) ? j.data : []);
      }
      if (msgRes.ok) {
        const j = await msgRes.json();
        setMessages(Array.isArray(j?.data) ? j.data : []);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [channelTypeFilter, searchQ, token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const hdrs = { Authorization: `Bearer ${token}` };
    const qs = new URLSearchParams({ limit: '50' });
    if (searchQ.trim()) qs.set('q', searchQ.trim());
    if (channelTypeFilter !== 'all') qs.set('channel_type', channelTypeFilter);

    Promise.all([
      fetch('/api/v2/admin/chat/overview', { headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/v2/admin/chat/mutes', { headers: hdrs }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/v2/admin/chat/messages?${qs.toString()}`, { headers: hdrs }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([ovJson, muteJson, msgJson]) => {
        if (!active) return;
        if (ovJson?.data?.kpis) setKpis(ovJson.data.kpis);
        if (ovJson?.data?.settings) setSettings(ovJson.data.settings);
        if (muteJson) setMutes(Array.isArray(muteJson?.data) ? muteJson.data : []);
        if (msgJson) setMessages(Array.isArray(msgJson?.data) ? msgJson.data : []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [channelTypeFilter, searchQ, token]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/v2/admin/chat/settings', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(settings),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        onToast(t('admin.chat_settings_saved'));
        if (j?.data?.settings) setSettings(j.data.settings);
      } else {
        onToast(j?.error || 'Failed saving chat settings', true);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateMute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !muteUsername.trim()) return;
    setMuting(true);
    try {
      const mins = Number(muteDurationMins);
      const durationSecs = Number.isFinite(mins) && mins > 0 ? Math.round(mins * 60) : null;
      const res = await fetch('/api/v2/admin/chat/mutes', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: muteUsername.trim(),
          duration_secs: durationSecs,
          reason: muteReason.trim(),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        onToast(t('admin.chat_mute_ok'));
        setMuteUsername('');
        setMuteReason('');
        void loadAll();
      } else {
        onToast(j?.error || 'Failed muting user', true);
      }
    } finally {
      setMuting(false);
    }
  };

  const handleLiftMute = async (muteId: number) => {
    if (!token) return;
    const res = await fetch(`/api/v2/admin/chat/mutes/${muteId}/lift`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast(t('admin.chat_mute_ok'));
      void loadAll();
    }
  };

  const handleTogglePin = async (msgId: number) => {
    if (!token) return;
    const res = await fetch(`/api/v2/chat/messages/${msgId}/pin`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      void loadAll();
    }
  };

  const handleDeleteMsg = async (msgId: number) => {
    if (!token || !window.confirm(t('chat.confirm_delete_msg'))) return;
    const res = await fetch(`/api/v2/chat/messages/${msgId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      void loadAll();
    }
  };

  return (
    <div data-testid="admin-chat-panel" className="space-y-6">
      <div className="tyyoj-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('admin.chat_tab_title')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('admin.chat_tab_desc')}
            </p>
          </div>
        </div>

        {kpis && (
          <div className="flex flex-wrap gap-3 text-xs font-mono tabular-nums-meta">
            <span className="px-3 py-1.5 rounded-xl tyyoj-glass-subtle">
              24h: <strong>{kpis.messages_24h}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl tyyoj-glass-subtle">
              Total: <strong>{kpis.total_messages}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl tyyoj-glass-subtle text-emerald-600 dark:text-emerald-300">
              Online: <strong>{kpis.online_users}</strong>
            </span>
            <span className="px-3 py-1.5 rounded-xl tyyoj-glass-subtle text-rose-600 dark:text-rose-300">
              Mutes: <strong>{kpis.active_mutes}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Settings Form */}
        <form onSubmit={handleSaveSettings} className="tyyoj-glass rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-pink-500" />
            <span>{t('admin.chat_tab_title')}</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                { key: 'chat_enabled', label: t('admin.chat_enabled') },
                { key: 'chat_global_enabled', label: t('admin.chat_global_enabled') },
                { key: 'chat_dm_enabled', label: t('admin.chat_dm_enabled') },
                { key: 'chat_org_enabled', label: t('admin.chat_org_enabled') },
                { key: 'chat_pvp_enabled', label: t('admin.chat_pvp_enabled') },
                { key: 'chat_contest_enabled', label: t('admin.chat_contest_enabled') },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2 p-2.5 rounded-xl tyyoj-glass-subtle text-xs font-semibold cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="rounded accent-pink-600"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.chat_rate_count')}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={settings.chat_rate_limit_count}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    chat_rate_limit_count: Math.max(1, Number(e.target.value) || 5),
                  }))
                }
                className="tyyoj-input w-full px-3 min-h-[36px] rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.chat_rate_window')}
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={settings.chat_rate_limit_window_secs}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    chat_rate_limit_window_secs: Math.max(1, Number(e.target.value) || 10),
                  }))
                }
                className="tyyoj-input w-full px-3 min-h-[36px] rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {t('admin.chat_max_len')}
              </label>
              <input
                type="number"
                min={100}
                max={16000}
                value={settings.chat_max_message_len}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    chat_max_message_len: Math.max(100, Number(e.target.value) || 2000),
                  }))
                }
                className="tyyoj-input w-full px-3 min-h-[36px] rounded-xl text-xs font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="tyyoj-btn-primary px-4 py-2 text-xs font-bold"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t('admin.chat_save_settings')}</span>
          </button>
        </form>

        {/* Mute User Form + Active Mutes */}
        <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <VolumeX className="w-4 h-4 text-rose-500" />
            <span>{t('admin.chat_mute_user_title')}</span>
          </h3>

          <form onSubmit={handleCreateMute} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={muteUsername}
              onChange={(e) => setMuteUsername(e.target.value)}
              placeholder={t('chat.new_dm_placeholder')}
              className="tyyoj-input px-3 min-h-[36px] rounded-xl text-xs"
            />
            <input
              type="number"
              min={0}
              value={muteDurationMins}
              onChange={(e) => setMuteDurationMins(e.target.value)}
              placeholder={t('admin.chat_mute_duration')}
              className="tyyoj-input px-3 min-h-[36px] rounded-xl text-xs font-mono"
            />
            <input
              type="text"
              value={muteReason}
              onChange={(e) => setMuteReason(e.target.value)}
              placeholder={t('admin.chat_mute_reason')}
              className="tyyoj-input px-3 min-h-[36px] rounded-xl text-xs"
            />
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={muting || !muteUsername.trim()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {t('admin.chat_mute_btn')}
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-52 overflow-y-auto">
            {mutes.length === 0 ? (
              <p className="text-xs text-slate-500">{t('admin.chat_no_mutes')}</p>
            ) : (
              mutes.map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-xl tyyoj-glass-subtle flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                      <span>@{m.username}</span>
                      <VerifiedBadge isVerified={Boolean(m.is_verified)} size="xs" />
                      {m.is_active ? (
                        <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10px]">
                          Active
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded bg-slate-500/15 text-slate-500 text-[10px]">
                          Ended
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {m.reason || '—'} ·{' '}
                      {m.expires_at ? formatDateTime(m.expires_at) : t('admin.chat_permanent')}
                    </div>
                  </div>
                  {m.is_active && (
                    <button
                      type="button"
                      onClick={() => void handleLiftMute(m.id)}
                      className="tyyoj-btn-secondary px-2.5 py-1 rounded-lg text-[11px] text-emerald-600 dark:text-emerald-300 shrink-0"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>{t('admin.chat_unmute_btn')}</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Messages Moderation Table */}
      <div className="tyyoj-glass rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t('admin.chat_messages_title')}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={channelTypeFilter}
              onChange={(e) => setChannelTypeFilter(e.target.value)}
              className="tyyoj-select px-2.5 min-h-[34px] rounded-lg text-xs"
            >
              <option value="all">{t('media.filter_all')}</option>
              <option value="global">Global</option>
              <option value="dm">DM</option>
              <option value="org">Org</option>
              <option value="pvp">PvP</option>
              <option value="contest">Contest</option>
            </select>
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t('admin.chat_search_ph')}
                className="tyyoj-input w-full pl-8 pr-2.5 min-h-[34px] rounded-lg text-xs"
              />
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 uppercase border-b border-slate-900/10 dark:border-white/10">
              <tr>
                <th className="py-2.5 px-4">{t('admin.col_user')}</th>
                <th className="py-2.5 px-4">Channel</th>
                <th className="py-2.5 px-4">Message</th>
                <th className="py-2.5 px-4">{t('admin.date_col')}</th>
                <th className="py-2.5 px-4 text-right">{t('admin.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
              {messages.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    {t('admin.chat_no_messages')}
                  </td>
                </tr>
              ) : (
                messages.map((m) => (
                  <tr key={m.id} className={m.is_deleted ? 'opacity-50' : ''}>
                    <td className="py-2.5 px-4 font-bold whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        @{m.sender_username || 'system'}
                        <VerifiedBadge isVerified={Boolean(m.sender_is_verified)} size="xs" />
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap">
                      {m.channel_type} · {m.channel_title || m.channel_key}
                    </td>
                    <td className="py-2.5 px-4 max-w-md truncate">
                      {m.is_deleted ? t('chat.deleted_placeholder') : m.content || (m.attachment_url ? '[Image]' : '—')}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap text-slate-500">
                      {formatDateTime(m.created_at)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1">
                      {!m.is_deleted && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTogglePin(m.id)}
                            className="tyyoj-btn-secondary p-1.5 rounded-lg"
                            title={m.is_pinned ? t('chat.unpin_btn') : t('chat.pin_btn')}
                          >
                            {m.is_pinned ? (
                              <PinOff className="w-3.5 h-3.5 text-amber-500" />
                            ) : (
                              <Pin className="w-3.5 h-3.5 text-amber-500" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMsg(m.id)}
                            className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                            title={t('chat.delete_msg_btn')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
