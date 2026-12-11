/**
 * @file Unified 5-channel realtime Chat workspace supporting Full Page (/chat),
 * Floating Widget, Embedded PvP Match Chat, and Contest Clarification/Open Discussion.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Bell,
  Check,
  CheckCheck,
  Edit3,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Smile,
  Swords,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { formatDateTime } from '../utils/format';
import { formatBytes } from '../utils/mediaHelpers';
import {
  dispatchUnreadTotal,
  type ChatBootstrapResponse,
  type ChatChannelSummary,
  type ChatLockStatus,
  type ChatMessageItem,
  type ChatReactionSummary,
  type ChatUserBrief,
  type VaultMediaItem,
} from '../utils/chat';
import { UserAvatar } from './UserAvatar';
import { VerifiedBadge } from './VerifiedBadge';
import { MathMarkdown } from './MathMarkdown';
import { ImageLightboxModal, type LightboxImageInfo } from './ImageLightboxModal';
import { EmojiPickerPopover } from './EmojiPickerPopover';
import { ModalOverlay } from './Portal';

export interface ChatPanelProps {
  mode: 'full' | 'widget' | 'embedded';
  fixedChannelId?: string | null;
  embeddedTitle?: string;
  onMinimize?: () => void;
  onOpenFullChat?: () => void;
  onLockChange?: (lock: ChatLockStatus) => void;
}

const CHANNEL_GROUP_ORDER = ['global', 'pvp', 'contest', 'org', 'dm'] as const;

function channelIcon(channelType: string) {
  switch (channelType) {
    case 'pvp':
      return Swords;
    case 'contest':
      return Trophy;
    case 'org':
      return Users;
    case 'dm':
      return MessageSquare;
    default:
      return Globe;
  }
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  mode,
  fixedChannelId = null,
  embeddedTitle,
  onMinimize,
  onOpenFullChat,
  onLockChange,
}) => {
  const { token, user } = useAuth();
  const { t } = useI18n();

  const [bootstrap, setBootstrap] = useState<ChatBootstrapResponse | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(fixedChannelId);
  const [activeChannelMeta, setActiveChannelMeta] = useState<ChatChannelSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessageItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBeforeId, setNextBeforeId] = useState<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [onlineIds, setOnlineIds] = useState<Set<number>>(() => new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [typingUsers, setTypingUsers] = useState<Record<number, { username: string; expiresAt: number }>>({});
  const [peerLastReadId, setPeerLastReadId] = useState<number>(0);

  const [showPinned, setShowPinned] = useState(false);
  const [channelSidebarOpen, setChannelSidebarOpen] = useState(mode === 'full');
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [dmSearchTerm, setDmSearchTerm] = useState('');
  const [dmCandidates, setDmCandidates] = useState<ChatUserBrief[]>([]);
  const [searchingDmUsers, setSearchingDmUsers] = useState(false);

  const [draft, setDraft] = useState('');
  const [postAnnouncement, setPostAnnouncement] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessageItem | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [pendingFile, setPendingFile] = useState<{ file: File; previewUrl: string } | null>(null);
  const [selectedVaultItem, setSelectedVaultItem] = useState<VaultMediaItem | null>(null);
  const [vaultPickerOpen, setVaultPickerOpen] = useState(false);
  const [vaultItems, setVaultItems] = useState<VaultMediaItem[]>([]);
  const [loadingVault, setLoadingVault] = useState(false);
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [lightboxImage, setLightboxImage] = useState<LightboxImageInfo | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [reactionTargetMsgId, setReactionTargetMsgId] = useState<number | null>(null);

  const composerEmojiAnchorRef = useRef<HTMLButtonElement | null>(null);
  const reactionAnchorRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  const activeChannelId = mode === 'embedded' ? fixedChannelId : selectedChannelId;

  const authHeaders = useMemo(
    (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {}),
    [token]
  );

  const fetchBootstrap = useCallback(async () => {
    if (!token || mode === 'embedded') return;
    try {
      const res = await fetch('/api/v2/chat/bootstrap', { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const json = await res.json();
      const data = (json?.data || json) as ChatBootstrapResponse;
      setBootstrap(data);
      if (Array.isArray(data.online_user_ids)) {
        setOnlineIds(new Set(data.online_user_ids));
      }
      if (typeof data.unread_total === 'number') {
        dispatchUnreadTotal(data.unread_total);
      }
      if (data.lock_status && onLockChange) {
        onLockChange(data.lock_status);
      }
      setSelectedChannelId((prev) => {
        const channels = Array.isArray(data.channels) ? data.channels : [];
        if (data.lock_status?.locked) {
          const unlocked = channels.find((c) => !c.blocked_by_lock);
          if (unlocked) return unlocked.id;
        }
        if (prev && channels.some((c) => c.id === prev && !c.blocked_by_lock)) {
          return prev;
        }
        return channels.find((c) => !c.blocked_by_lock)?.id ?? channels[0]?.id ?? null;
      });
    } catch {
      // Transient fetch failure
    }
  }, [mode, onLockChange, token]);

  const markChannelRead = useCallback(
    async (channelId: string, lastId: number) => {
      if (!token || !channelId || lastId <= 0) return;
      try {
        await fetch(`/api/v2/chat/channels/${encodeURIComponent(channelId)}/read`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ last_read_message_id: lastId }),
        });
        setBootstrap((prev) => {
          if (!prev) return prev;
          let unreadTotal = 0;
          const nextChannels = prev.channels.map((ch) => {
            const nextCh =
              ch.id === channelId
                ? { ...ch, unread_count: 0, last_read_message_id: Math.max(ch.last_read_message_id ?? 0, lastId) }
                : ch;
            if (!nextCh.blocked_by_lock) unreadTotal += nextCh.unread_count ?? 0;
            return nextCh;
          });
          dispatchUnreadTotal(unreadTotal);
          return { ...prev, unread_total: unreadTotal, channels: nextChannels };
        });
      } catch {
        // Ignore read receipt background failure
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token || mode === 'embedded') return;
    let active = true;
    fetch('/api/v2/chat/bootstrap', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const data = (json?.data || json) as ChatBootstrapResponse;
        setBootstrap(data);
        if (Array.isArray(data.online_user_ids)) {
          setOnlineIds(new Set(data.online_user_ids));
        }
        if (typeof data.unread_total === 'number') {
          dispatchUnreadTotal(data.unread_total);
        }
        if (data.lock_status && onLockChange) {
          onLockChange(data.lock_status);
        }
        setSelectedChannelId((prev) => {
          const channels = Array.isArray(data.channels) ? data.channels : [];
          if (data.lock_status?.locked) {
            const unlocked = channels.find((c) => !c.blocked_by_lock);
            if (unlocked) return unlocked.id;
          }
          if (prev && channels.some((c) => c.id === prev && !c.blocked_by_lock)) {
            return prev;
          }
          return channels.find((c) => !c.blocked_by_lock)?.id ?? channels[0]?.id ?? null;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode, onLockChange, token]);

  useEffect(() => {
    if (!token || !activeChannelId) return;
    let active = true;
    fetch(`/api/v2/chat/channels/${encodeURIComponent(activeChannelId)}/messages?limit=40`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => ({ ok: res.ok, json: await res.json().catch(() => ({})) }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) {
          setActionError(typeof json?.error === 'string' ? json.error : null);
          return;
        }
        setActionError(null);
        const payload = json?.data || json;
        const loadedMsgs = Array.isArray(payload?.messages)
          ? (payload.messages as ChatMessageItem[])
          : [];
        setMessages(loadedMsgs);
        setPinnedMessages(
          Array.isArray(payload?.pinned_messages)
            ? (payload.pinned_messages as ChatMessageItem[])
            : []
        );
        setHasMore(Boolean(payload?.has_more));
        setNextBeforeId(
          typeof payload?.next_before_id === 'number' ? payload.next_before_id : null
        );
        if (payload?.channel) {
          const chMeta = payload.channel as ChatChannelSummary;
          setActiveChannelMeta(chMeta);
          setPeerLastReadId(
            typeof chMeta.peer_last_read_message_id === 'number'
              ? chMeta.peer_last_read_message_id
              : 0
          );
        }
        const latest = loadedMsgs[loadedMsgs.length - 1];
        if (latest) {
          void markChannelRead(activeChannelId, latest.id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeChannelId, markChannelRead, token]);

  useEffect(() => {
    if (messages.length === 0) return;
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeChannelId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setTypingUsers((prev) => {
        const entries = Object.entries(prev).filter(([, v]) => v.expiresAt > now);
        if (entries.length === Object.keys(prev).length) return prev;
        return Object.fromEntries(entries);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Cleanup blob preview URL cleanly when changed/unmounted
  useEffect(() => {
    return () => {
      if (pendingFile?.previewUrl) {
        URL.revokeObjectURL(pendingFile.previewUrl);
      }
    };
  }, [pendingFile]);

  const userRoom = token && user?.id ? `chat:user:${user.id}` : null;
  const presenceRoom = token ? 'chat:presence' : null;
  const channelRoom = token && activeChannelId ? `chat:channel:${activeChannelId}` : null;

  useSocketRoom(userRoom, token, {
    chat_message_created: (raw: unknown) => {
      const p = raw as { channel_id?: string; message?: ChatMessageItem } | null;
      if (!p?.channel_id) return;
      if (p.channel_id === activeChannelId && p.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === p.message!.id) ? prev : [...prev, p.message!]
        );
        if (p.message.sender_user_id !== user?.id) {
          void markChannelRead(p.channel_id, p.message.id);
        }
      } else {
        void fetchBootstrap();
      }
    },
    chat_mute_updated: () => {
      void fetchBootstrap();
    },
  });

  useSocketRoom(presenceRoom, token, {
    chat_presence_update: (raw: unknown) => {
      const p = raw as { user_id?: number; online?: boolean } | null;
      if (!p || typeof p.user_id !== 'number') return;
      setOnlineIds((prev) => {
        const next = new Set(prev);
        if (p.online) next.add(p.user_id!);
        else next.delete(p.user_id!);
        return next;
      });
    },
  });

  useSocketRoom(channelRoom, token, {
    chat_message_created: (raw: unknown) => {
      const p = raw as { channel_id?: string; message?: ChatMessageItem } | null;
      if (!p?.message || p.channel_id !== activeChannelId) return;
      const msg = p.message;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.sender_user_id) {
        setTypingUsers((prev) => {
          if (!prev[msg.sender_user_id!]) return prev;
          const next = { ...prev };
          delete next[msg.sender_user_id!];
          return next;
        });
      }
      if (msg.sender_user_id !== user?.id) {
        void markChannelRead(p.channel_id!, msg.id);
      }
    },
    chat_message_updated: (raw: unknown) => {
      const p = raw as { channel_id?: string; message?: ChatMessageItem } | null;
      if (!p?.message || p.channel_id !== activeChannelId) return;
      const updated = p.message;
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setPinnedMessages((prev) => {
        const filtered = prev.filter((m) => m.id !== updated.id);
        return updated.is_pinned && !updated.is_deleted ? [updated, ...filtered] : filtered;
      });
    },
    chat_message_deleted: (raw: unknown) => {
      const p = raw as { channel_id?: string; message_id?: number } | null;
      if (!p?.message_id || p.channel_id !== activeChannelId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === p.message_id
            ? { ...m, is_deleted: true, content: '', attachment: null, is_pinned: false }
            : m
        )
      );
      setPinnedMessages((prev) => prev.filter((m) => m.id !== p.message_id));
    },
    chat_reaction_updated: (raw: unknown) => {
      const p = raw as {
        channel_id?: string;
        message_id?: number;
        actor_user_id?: number;
        reactions?: Array<{ emoji: string; count: number }>;
      } | null;
      if (!p?.message_id || p.channel_id !== activeChannelId || !Array.isArray(p.reactions)) {
        return;
      }
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== p.message_id) return m;
          const existingMe = new Map<string, boolean>();
          for (const er of m.reactions || []) {
            existingMe.set(er.emoji, Boolean(er.me));
          }
          const merged: ChatReactionSummary[] = p.reactions!.map((r) => ({
            emoji: r.emoji,
            count: r.count,
            me:
              p.actor_user_id === user?.id
                ? existingMe.get(r.emoji) ?? false
                : existingMe.get(r.emoji) ?? false,
          }));
          return { ...m, reactions: merged };
        })
      );
    },
    chat_read_receipt: (raw: unknown) => {
      const p = raw as { channel_id?: string; user_id?: number; last_read_message_id?: number } | null;
      if (!p || p.channel_id !== activeChannelId || p.user_id === user?.id) return;
      if (typeof p.last_read_message_id === 'number') {
        setPeerLastReadId((prev) => Math.max(prev, p.last_read_message_id!));
      }
    },
    chat_typing: (raw: unknown) => {
      const p = raw as { channel_id?: string; user_id?: number; username?: string } | null;
      if (!p || p.channel_id !== activeChannelId || !p.user_id || p.user_id === user?.id) return;
      setTypingUsers((prev) => ({
        ...prev,
        [p.user_id!]: {
          username: p.username || 'User',
          expiresAt: Date.now() + 3500,
        },
      }));
    },
  });

  const handleLoadOlder = async () => {
    if (!token || !activeChannelId || !nextBeforeId || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/v2/chat/channels/${encodeURIComponent(activeChannelId)}/messages?limit=40&before_id=${nextBeforeId}`,
        { headers: authHeaders }
      );
      if (!res.ok) return;
      const json = await res.json();
      const payload = json?.data || json;
      const older = Array.isArray(payload?.messages)
        ? (payload.messages as ChatMessageItem[])
        : [];
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...older.filter((m) => !seen.has(m.id)), ...prev];
      });
      setHasMore(Boolean(payload?.has_more));
      setNextBeforeId(
        typeof payload?.next_before_id === 'number' ? payload.next_before_id : null
      );
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleTypingPing = () => {
    if (!token || !activeChannelId) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 1100) return;
    lastTypingSentRef.current = now;
    void fetch(`/api/v2/chat/channels/${encodeURIComponent(activeChannelId)}/typing`, {
      method: 'POST',
      headers: authHeaders,
    }).catch(() => {});
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!token || !activeChannelId || sending) return;
    if (!draft.trim() && !pendingFile && !selectedVaultItem) return;

    setSending(true);
    setActionError(null);
    try {
      let res: Response;
      if (pendingFile) {
        const fd = new FormData();
        fd.append('file', pendingFile.file);
        fd.append('content', draft.trim());
        if (replyTo) fd.append('reply_to_message_id', String(replyTo.id));
        if (postAnnouncement && isOrganizerInContest) fd.append('visibility', 'announcement');
        if (replyTo && replyTo.visibility === 'clarification' && replyTo.clarification_owner_id) {
          fd.append('clarification_owner_id', String(replyTo.clarification_owner_id));
        }
        res = await fetch(
          `/api/v2/chat/channels/${encodeURIComponent(activeChannelId)}/messages`,
          {
            method: 'POST',
            headers: authHeaders,
            body: fd,
          }
        );
      } else {
        const body: Record<string, unknown> = {
          content: draft.trim(),
        };
        if (replyTo) body.reply_to_message_id = replyTo.id;
        if (postAnnouncement && isOrganizerInContest) body.visibility = 'announcement';
        if (replyTo && replyTo.visibility === 'clarification' && replyTo.clarification_owner_id) {
          body.clarification_owner_id = replyTo.clarification_owner_id;
        }
        if (selectedVaultItem) body.attachment_media_id = selectedVaultItem.id;
        res = await fetch(
          `/api/v2/chat/channels/${encodeURIComponent(activeChannelId)}/messages`,
          {
            method: 'POST',
            headers: {
              ...authHeaders,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          }
        );
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(typeof json?.error === 'string' ? json.error : 'Failed sending message');
        if (json?.code === 'CHAT_LOCKED_IN_PVP' || json?.code === 'CHAT_LOCKED_IN_CONTEST') {
          void fetchBootstrap();
        }
        return;
      }

      const created = (json?.message || json?.data) as ChatMessageItem | undefined;
      if (created && created.id) {
        setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      }
      setDraft('');
      setPostAnnouncement(false);
      setReplyTo(null);
      if (pendingFile) {
        URL.revokeObjectURL(pendingFile.previewUrl);
        setPendingFile(null);
      }
      setSelectedVaultItem(null);
    } catch {
      setActionError('Network error while sending message.');
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (messageId: number, emoji: string) => {
    if (!token) return;
    try {
      const res = await fetch(
        `/api/v2/chat/messages/${encodeURIComponent(String(messageId))}/reactions`,
        {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ emoji }),
        }
      );
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      const nextReactions = Array.isArray(json?.reactions)
        ? (json.reactions as Array<{ emoji: string; count: number }>)
        : [];
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          const prevMeMap = new Map<string, boolean>();
          for (const r of m.reactions || []) prevMeMap.set(r.emoji, Boolean(r.me));
          return {
            ...m,
            reactions: nextReactions.map((r) => ({
              emoji: r.emoji,
              count: r.count,
              me: r.emoji === emoji ? !prevMeMap.get(emoji) : prevMeMap.get(r.emoji) ?? false,
            })),
          };
        })
      );
    } catch {
      // Ignore reaction toggle error
    }
  };

  const handleSaveEdit = async (messageId: number) => {
    if (!token || !editingDraft.trim()) return;
    const res = await fetch(`/api/v2/chat/messages/${encodeURIComponent(String(messageId))}`, {
      method: 'PUT',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: editingDraft.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      const updated = (json?.message || json?.data) as ChatMessageItem | undefined;
      if (updated) {
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      }
      setEditingMsgId(null);
      setEditingDraft('');
    } else if (json?.error) {
      setActionError(json.error);
    }
  };

  const handleDeleteMsg = async (messageId: number) => {
    if (!token || !window.confirm(t('chat.confirm_delete_msg'))) return;
    const res = await fetch(`/api/v2/chat/messages/${encodeURIComponent(String(messageId))}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, is_deleted: true, content: '', attachment: null, is_pinned: false }
            : m
        )
      );
      setPinnedMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  };

  const handleTogglePin = async (msg: ChatMessageItem) => {
    if (!token) return;
    const res = await fetch(`/api/v2/chat/messages/${encodeURIComponent(String(msg.id))}/pin`, {
      method: 'POST',
      headers: authHeaders,
    });
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      const updated = (json?.message || json?.data) as ChatMessageItem | undefined;
      if (updated) {
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setPinnedMessages((prev) => {
          const filtered = prev.filter((m) => m.id !== updated.id);
          return updated.is_pinned ? [updated, ...filtered] : filtered;
        });
      }
    }
  };

  const handleBlockPeer = async (peerUsername: string) => {
    if (!token) return;
    const res = await fetch('/api/v2/chat/blocks', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: peerUsername }),
    });
    if (res.ok) {
      setActionError(t('chat.blocked_notice'));
      void fetchBootstrap();
    }
  };

  const handleSearchDmUsers = async (term: string) => {
    setDmSearchTerm(term);
    if (!token) return;
    setSearchingDmUsers(true);
    try {
      const res = await fetch(`/api/v2/chat/users/search?search=${encodeURIComponent(term)}`, {
        headers: authHeaders,
      });
      if (res.ok) {
        const json = await res.json();
        setDmCandidates(Array.isArray(json?.users) ? json.users : []);
      }
    } finally {
      setSearchingDmUsers(false);
    }
  };

  const handleOpenDm = async (targetUsername: string) => {
    if (!token) return;
    const res = await fetch('/api/v2/chat/dm', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_username: targetUsername }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setActionError(typeof json?.error === 'string' ? json.error : 'Cannot open DM');
      return;
    }
    const ch = (json?.channel || json?.data) as ChatChannelSummary | undefined;
    setNewDmOpen(false);
    setDmSearchTerm('');
    await fetchBootstrap();
    if (ch?.id) {
      setSelectedChannelId(ch.id);
    }
  };

  const handleOpenVaultPicker = async () => {
    if (!token) return;
    setVaultPickerOpen(true);
    setLoadingVault(true);
    try {
      const res = await fetch('/api/v2/media/me?limit=60', { headers: authHeaders });
      if (res.ok) {
        const json = await res.json();
        const items = json?.data?.items || json?.items || [];
        setVaultItems(Array.isArray(items) ? items : []);
      }
    } finally {
      setLoadingVault(false);
    }
  };

  const selectedBootstrapChannel = useMemo(
    () => bootstrap?.channels?.find((c) => c.id === activeChannelId) ?? null,
    [activeChannelId, bootstrap?.channels]
  );

  const effectiveChannel = activeChannelMeta || selectedBootstrapChannel;
  const isModerator = Boolean(effectiveChannel?.is_moderator);
  const isOrganizerInContest = Boolean(effectiveChannel?.is_contest_organizer);
  const isContestClarification =
    effectiveChannel?.channel_type === 'contest' &&
    effectiveChannel?.effective_contest_mode === 'clarification_only';
  const dmPeer = selectedBootstrapChannel?.peer ?? null;
  const dmPeerOnline = dmPeer ? onlineIds.has(dmPeer.id) : false;

  const canUploadImages = Boolean(
    bootstrap?.can_upload_images ||
      user?.is_verified ||
      user?.is_staff ||
      user?.is_superuser ||
      (user?.admin_tier && user.admin_tier !== 'none')
  );

  const isMuted = Boolean(
    bootstrap?.muted_until && new Date(bootstrap.muted_until).getTime() > nowMs
  );

  const groupedChannels = useMemo(() => {
    const groups: Record<string, ChatChannelSummary[]> = {
      global: [],
      pvp: [],
      contest: [],
      org: [],
      dm: [],
    };
    for (const ch of bootstrap?.channels || []) {
      const k = groups[ch.channel_type] ? ch.channel_type : 'global';
      groups[k].push(ch);
    }
    return groups;
  }, [bootstrap?.channels]);

  const groupLabels: Record<string, string> = {
    global: t('chat.group_global'),
    pvp: t('chat.group_pvp'),
    contest: t('chat.group_contest'),
    org: t('chat.group_org'),
    dm: t('chat.group_dm'),
  };

  const typingList = Object.values(typingUsers).map((v) => v.username);

  const lastMySentMsgId = useMemo(() => {
    let best = 0;
    for (const m of messages) {
      if (m.sender_user_id === user?.id && !m.is_deleted && m.id > best) {
        best = m.id;
      }
    }
    return best;
  }, [messages, user?.id]);

  return (
    <div
      data-testid={mode === 'full' ? 'chat-full-panel' : mode === 'widget' ? 'chat-widget-panel' : 'chat-embedded-panel'}
      className={`flex flex-col min-w-0 min-h-0 ${
        mode === 'full'
          ? 'tyyoj-glass rounded-3xl overflow-hidden h-[calc(100vh-8.5rem)] min-h-[540px]'
          : mode === 'widget'
            ? 'tyyoj-glass-modal rounded-2xl overflow-hidden h-[500px] max-h-[75vh] shadow-2xl border border-pink-500/25'
            : 'tyyoj-glass rounded-2xl overflow-hidden h-[460px]'
      }`}
    >
      {/* Top Anti-Cheat Lock / Mute Banner */}
      {bootstrap?.lock_status?.locked && (
        <div
          data-testid="chat-lock-banner"
          className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2 shrink-0"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            {bootstrap.lock_status.lock_reason === 'pvp'
              ? t('chat.lock_pvp_banner')
              : t('chat.lock_contest_banner')}
          </span>
        </div>
      )}

      {isMuted && (
        <div className="px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center gap-2 shrink-0">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>
            {t('chat.muted_banner')}
            {bootstrap?.mute_reason ? ` — ${bootstrap.mute_reason}` : ''}
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0 min-w-0">
        {/* Left Channels Sidebar (shown in full mode or toggled in widget mode) */}
        {mode !== 'embedded' && channelSidebarOpen && (
          <aside className="w-64 sm:w-72 shrink-0 border-r border-slate-900/10 dark:border-white/10 bg-white/35 dark:bg-slate-950/35 flex flex-col min-h-0">
            <div className="px-3.5 py-2.5 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-pink-500" />
                <span>{t('chat.channels_heading')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewDmOpen(true);
                  void handleSearchDmUsers('');
                }}
                data-testid="chat-new-dm-btn"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-[11px] font-semibold cursor-pointer transition"
              >
                <Plus className="w-3 h-3" />
                <span>{t('chat.new_dm_btn')}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-3 min-h-0">
              {CHANNEL_GROUP_ORDER.map((groupKey) => {
                const items = groupedChannels[groupKey] || [];
                if (items.length === 0) return null;
                return (
                  <div key={groupKey} className="space-y-1">
                    <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {groupLabels[groupKey]}
                    </div>
                    {items.map((ch) => {
                      const Icon = channelIcon(ch.channel_type);
                      const active = ch.id === activeChannelId;
                      const peerIsOnline = ch.peer ? onlineIds.has(ch.peer.id) : false;
                      const displayTitle = ch.channel_type === 'dm' && ch.peer ? ch.peer.username : ch.title;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          disabled={Boolean(ch.blocked_by_lock)}
                          onClick={() => {
                            setSelectedChannelId(ch.id);
                            setReplyTo(null);
                            if (mode === 'widget') setChannelSidebarOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs transition ${
                            ch.blocked_by_lock
                              ? 'opacity-45 cursor-not-allowed text-slate-400'
                              : active
                                ? 'bg-pink-600 text-white shadow-sm cursor-pointer'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer'
                          }`}
                        >
                          {ch.channel_type === 'dm' && ch.peer ? (
                            <div className="relative shrink-0">
                              <UserAvatar
                                username={ch.peer.username}
                                avatarUrl={ch.peer.avatar_url}
                                size="xs"
                              />
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white dark:border-slate-900 ${
                                  peerIsOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                            </div>
                          ) : (
                            <Icon className="w-4 h-4 shrink-0 opacity-85" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 font-semibold truncate">
                              <span className="truncate">{displayTitle}</span>
                              {ch.peer?.is_verified && <VerifiedBadge isVerified size="xs" />}
                            </div>
                            {ch.last_preview && (
                              <div
                                className={`text-[10px] truncate ${
                                  active ? 'text-pink-100' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {ch.last_preview}
                              </div>
                            )}
                          </div>
                          {ch.blocked_by_lock ? (
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                          ) : (ch.unread_count ?? 0) > 0 ? (
                            <span
                              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono shrink-0 ${
                                active ? 'bg-white text-pink-600' : 'bg-pink-600 text-white'
                              }`}
                            >
                              {ch.unread_count}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {(!bootstrap?.channels || bootstrap.channels.length === 0) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 px-2 py-4">
                  {t('chat.no_channels')}
                </p>
              )}
            </div>
          </aside>
        )}

        {/* Main Message Pane */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Header */}
          <div className="px-4 py-2.5 border-b border-slate-900/10 dark:border-white/10 bg-white/45 dark:bg-slate-900/45 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {mode !== 'embedded' && (
                <button
                  type="button"
                  onClick={() => setChannelSidebarOpen((v) => !v)}
                  className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-xs shrink-0"
                  title={t('chat.channels_heading')}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900 dark:text-white truncate">
                  <span className="truncate">
                    {embeddedTitle ||
                      (dmPeer ? dmPeer.username : effectiveChannel?.title) ||
                      t('chat.title')}
                  </span>
                  {dmPeer?.is_verified && <VerifiedBadge isVerified size="xs" />}
                  {dmPeer && (
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                        dmPeerOnline
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {dmPeerOnline ? t('chat.online_badge') : t('chat.offline_badge')}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <span>{t('chat.online_count', { count: onlineIds.size })}</span>
                  {isContestClarification && (
                    <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-300 font-semibold">
                      <HelpCircle className="w-3 h-3" />
                      {t('contest.chat_mode_clarification')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {pinnedMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPinned((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 cursor-pointer"
                >
                  <Pin className="w-3 h-3" />
                  <span>{t('chat.pinned_banner', { count: pinnedMessages.length })}</span>
                </button>
              )}
              {dmPeer && (
                <button
                  type="button"
                  onClick={() => void handleBlockPeer(dmPeer.username)}
                  className="tyyoj-btn-secondary px-2 py-1 rounded-lg text-[11px] text-rose-600 dark:text-rose-300"
                  title={t('chat.block_user_btn')}
                >
                  <Ban className="w-3.5 h-3.5" />
                </button>
              )}
              {mode === 'widget' && onOpenFullChat && (
                <button
                  type="button"
                  onClick={onOpenFullChat}
                  title={t('chat.open_full')}
                  className="tyyoj-btn-secondary p-1.5 rounded-lg"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}
              {mode === 'widget' && onMinimize && (
                <button
                  type="button"
                  onClick={onMinimize}
                  title={t('chat.minimize')}
                  className="tyyoj-btn-secondary p-1.5 rounded-lg"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Clarification Mode Banner */}
          {isContestClarification && (
            <div className="px-4 py-1.5 bg-sky-500/10 border-b border-sky-500/20 text-[11px] text-sky-800 dark:text-sky-200 font-medium shrink-0">
              {t('chat.clarification_banner')}
            </div>
          )}

          {/* Expandable Pinned Messages */}
          {showPinned && pinnedMessages.length > 0 && (
            <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 space-y-1.5 max-h-36 overflow-y-auto shrink-0">
              {pinnedMessages.map((pm) => (
                <div
                  key={pm.id}
                  className="text-xs flex items-center justify-between gap-2 rounded-lg tyyoj-glass-subtle px-2.5 py-1.5"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-bold text-amber-700 dark:text-amber-300 mr-1.5">
                      @{pm.sender?.username || 'system'}:
                    </span>
                    <span className="text-slate-700 dark:text-slate-200">{pm.content}</span>
                  </div>
                  {isModerator && (
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(pm)}
                      className="text-[11px] text-amber-600 hover:underline shrink-0 cursor-pointer"
                    >
                      {t('chat.unpin_btn')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Error Notice */}
          {actionError && (
            <div className="px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2 shrink-0">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Message Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-0">
            {hasMore && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={() => void handleLoadOlder()}
                  className="tyyoj-btn-secondary px-3 py-1 rounded-full text-[11px]"
                >
                  {loadingOlder ? t('common.loading') : '...'}
                </button>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400">
                {t('chat.empty_messages')}
              </div>
            ) : (
              messages.map((m) => {
                const mine = m.sender_user_id === user?.id;
                const canDelete = !m.is_deleted && (mine || isModerator);
                const canEdit = !m.is_deleted && mine;
                const showSeenReceipt =
                  effectiveChannel?.channel_type === 'dm' &&
                  mine &&
                  m.id === lastMySentMsgId &&
                  peerLastReadId >= m.id;
                const senderOnline = m.sender ? onlineIds.has(m.sender.id) : false;

                return (
                  <div
                    key={m.id}
                    data-testid={`chat-message-${m.id}`}
                    className={`group flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}
                  >
                    <div className="relative shrink-0 mt-0.5">
                      <UserAvatar
                        username={m.sender?.username || 'system'}
                        avatarUrl={m.sender?.avatar_url}
                        size="sm"
                      />
                      {m.sender && (
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white dark:border-slate-900 ${
                            senderOnline ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                      )}
                    </div>

                    <div className={`max-w-[82%] min-w-0 space-y-1 ${mine ? 'items-end flex flex-col' : ''}`}>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Link
                          to={m.sender?.username ? `/user/${encodeURIComponent(m.sender.username)}` : '#'}
                          className="font-bold text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300"
                        >
                          {m.sender?.display_name || m.sender?.username || 'System'}
                        </Link>
                        {m.sender?.is_verified && <VerifiedBadge isVerified size="xs" />}
                        {m.visibility === 'announcement' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            <Bell className="w-2.5 h-2.5" />
                            Announcement
                          </span>
                        )}
                        {m.visibility === 'clarification' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                            Clarification
                          </span>
                        )}
                        {m.is_pinned && <Pin className="w-3 h-3 text-amber-500" />}
                        <span className="text-[10px] text-slate-400 font-mono">
                          {formatDateTime(m.created_at)}
                        </span>
                      </div>

                      {m.reply_to && (
                        <div className="px-2.5 py-1 rounded-lg tyyoj-glass-subtle border-l-2 border-pink-500 text-[11px] text-slate-600 dark:text-slate-300 max-w-full truncate">
                          <span className="font-semibold mr-1">
                            @{m.reply_to.sender_username}:
                          </span>
                          <span>
                            {m.reply_to.is_deleted
                              ? t('chat.deleted_placeholder')
                              : m.reply_to.content || (m.reply_to.has_attachment ? '[Image]' : '')}
                          </span>
                        </div>
                      )}

                      <div
                        className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words max-w-full ${
                          m.is_deleted
                            ? 'italic text-slate-400 dark:text-slate-500 tyyoj-glass-subtle'
                            : mine
                              ? 'bg-pink-600/15 dark:bg-pink-500/20 border border-pink-500/25 text-slate-900 dark:text-white'
                              : 'tyyoj-glass-subtle text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {m.is_deleted ? (
                          <span>{t('chat.deleted_placeholder')}</span>
                        ) : editingMsgId === m.id ? (
                          <div className="space-y-1.5 min-w-[200px]">
                            <input
                              type="text"
                              value={editingDraft}
                              onChange={(e) => setEditingDraft(e.target.value)}
                              className="tyyoj-input w-full px-2.5 py-1 rounded-lg text-xs"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="tyyoj-btn-secondary px-2 py-0.5 text-[11px]"
                              >
                                {t('common.cancel')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveEdit(m.id)}
                                className="tyyoj-btn-primary px-2.5 py-0.5 text-[11px]"
                              >
                                {t('admin.save_changes')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {m.content && <MathMarkdown content={m.content} />}
                            {m.attachment?.url && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxImage({
                                    url: m.attachment!.url!,
                                    filename: m.attachment!.media_id || 'attachment.webp',
                                    width: m.attachment!.width,
                                    height: m.attachment!.height,
                                    isAnimated: m.attachment!.is_animated,
                                  })
                                }
                                className="mt-2 block rounded-xl overflow-hidden border border-slate-900/10 dark:border-white/15 cursor-zoom-in hover:opacity-95 transition"
                              >
                                <img
                                  src={m.attachment.url}
                                  alt="Chat attachment"
                                  className="max-h-56 w-auto object-contain bg-black/5 dark:bg-black/30"
                                />
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {/* Reactions + Action Row */}
                      {!m.is_deleted && (
                        <div className="flex flex-wrap items-center gap-1">
                          {(m.reactions || []).map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => void handleReact(m.id, r.emoji)}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] border cursor-pointer transition ${
                                r.me
                                  ? 'bg-pink-500/20 border-pink-500/40 text-pink-700 dark:text-pink-200 font-bold'
                                  : 'tyyoj-glass-subtle text-slate-600 dark:text-slate-300 hover:border-pink-400/50'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              <span className="font-mono text-[10px]">{r.count}</span>
                            </button>
                          ))}

                          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition inline-flex items-center gap-0.5 ml-1">
                            <button
                              type="button"
                              title={t('chat.react_btn')}
                              onClick={(e) => {
                                reactionAnchorRef.current = e.currentTarget;
                                setReactionTargetMsgId(m.id);
                              }}
                              className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title={t('chat.replying_to', { user: m.sender?.username || 'user' })}
                              onClick={() => setReplyTo(m)}
                              className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(m.id);
                                  setEditingDraft(m.content);
                                }}
                                className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isModerator && (
                              <button
                                type="button"
                                title={m.is_pinned ? t('chat.unpin_btn') : t('chat.pin_btn')}
                                onClick={() => void handleTogglePin(m)}
                                className="p-1 rounded hover:bg-slate-900/10 dark:hover:bg-white/10 text-amber-500 cursor-pointer"
                              >
                                {m.is_pinned ? (
                                  <PinOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Pin className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                title={t('chat.delete_msg_btn')}
                                onClick={() => void handleDeleteMsg(m.id)}
                                className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {showSeenReceipt && (
                        <div className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          <CheckCheck className="w-3 h-3" />
                          <span>{t('chat.seen_label')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Typing Indicator */}
          {typingList.length > 0 && (
            <div className="px-4 py-1 text-[11px] text-pink-600 dark:text-pink-300 font-medium shrink-0">
              {typingList.length === 1
                ? t('chat.typing_one', { user: typingList[0] })
                : t('chat.typing_many', { count: typingList.length })}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSendMessage}
            className="p-3 border-t border-slate-900/10 dark:border-white/10 bg-white/40 dark:bg-slate-950/40 space-y-2 shrink-0"
          >
            {replyTo && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg tyyoj-glass-subtle text-xs">
                <span className="truncate text-slate-600 dark:text-slate-300">
                  {t('chat.replying_to', { user: replyTo.sender?.username || 'user' })}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-slate-500 hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {(pendingFile || selectedVaultItem) && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg tyyoj-glass-subtle text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={pendingFile ? pendingFile.previewUrl : selectedVaultItem?.relative_url}
                    alt="Attachment preview"
                    className="w-8 h-8 rounded object-cover shrink-0"
                  />
                  <span className="truncate font-mono text-[11px]">
                    {pendingFile ? pendingFile.file.name : selectedVaultItem?.original_filename}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (pendingFile) {
                      URL.revokeObjectURL(pendingFile.previewUrl);
                      setPendingFile(null);
                    }
                    setSelectedVaultItem(null);
                  }}
                  className="text-rose-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isOrganizerInContest && effectiveChannel?.channel_type === 'contest' && (
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postAnnouncement}
                  onChange={(e) => setPostAnnouncement(e.target.checked)}
                  className="rounded accent-pink-600"
                />
                <span>{t('chat.announcement_toggle')}</span>
              </label>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (pendingFile) URL.revokeObjectURL(pendingFile.previewUrl);
                    setSelectedVaultItem(null);
                    setPendingFile({ file, previewUrl: URL.createObjectURL(file) });
                  }
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                ref={composerEmojiAnchorRef}
                title={t('chat.emoji_btn')}
                onClick={() => setComposerEmojiOpen((v) => !v)}
                className="tyyoj-btn-secondary p-2 rounded-xl shrink-0"
              >
                <Smile className="w-4 h-4" />
              </button>

              {canUploadImages && (
                <>
                  <button
                    type="button"
                    title={t('chat.attach_image')}
                    onClick={() => fileInputRef.current?.click()}
                    className="tyyoj-btn-secondary p-2 rounded-xl shrink-0"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title={t('chat.pick_vault')}
                    onClick={() => void handleOpenVaultPicker()}
                    className="tyyoj-btn-secondary p-2 rounded-xl shrink-0"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>
                </>
              )}

              <textarea
                rows={1}
                value={draft}
                disabled={isMuted || sending || !activeChannelId}
                onChange={(e) => {
                  setDraft(e.target.value);
                  handleTypingPing();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder={
                  isContestClarification && !isOrganizerInContest
                    ? t('chat.clarification_placeholder')
                    : t('chat.placeholder')
                }
                data-testid="chat-message-input"
                className="tyyoj-input flex-1 min-w-0 min-h-[38px] max-h-28 py-2 px-3 rounded-xl text-xs resize-none"
              />

              <button
                type="submit"
                disabled={sending || isMuted || !activeChannelId || (!draft.trim() && !pendingFile && !selectedVaultItem)}
                data-testid="chat-send-btn"
                className="tyyoj-btn-primary px-3.5 min-h-[38px] rounded-xl text-xs font-bold shrink-0 disabled:opacity-50"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span className="hidden sm:inline">{t('chat.send_btn')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Portaled Emoji Pickers */}
      <EmojiPickerPopover
        isOpen={composerEmojiOpen}
        anchorRef={composerEmojiAnchorRef}
        onClose={() => setComposerEmojiOpen(false)}
        onSelect={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
        align="left"
      />
      <EmojiPickerPopover
        isOpen={reactionTargetMsgId !== null}
        anchorRef={reactionAnchorRef}
        onClose={() => setReactionTargetMsgId(null)}
        onSelect={(emoji) => {
          if (reactionTargetMsgId !== null) {
            void handleReact(reactionTargetMsgId, emoji);
          }
        }}
        align="right"
      />

      {/* Portaled Lightbox */}
      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />

      {/* Portaled New DM Search Modal */}
      <ModalOverlay
        isOpen={newDmOpen}
        onClose={() => setNewDmOpen(false)}
        ariaLabel={t('chat.new_dm_btn')}
        zClass="z-[72]"
        containerClassName="max-w-md w-full"
      >
        <div className="tyyoj-glass-modal rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('chat.new_dm_btn')}
            </h3>
            <button
              type="button"
              onClick={() => setNewDmOpen(false)}
              className="p-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={dmSearchTerm}
              onChange={(e) => void handleSearchDmUsers(e.target.value)}
              placeholder={t('chat.new_dm_placeholder')}
              className="tyyoj-input w-full pl-9 pr-3 min-h-[38px] rounded-xl text-xs"
            />
          </div>
          <div className="max-h-64 overflow-y-auto space-y-1.5">
            {searchingDmUsers ? (
              <div className="py-6 text-center text-xs text-slate-500">{t('common.loading')}</div>
            ) : (
              dmCandidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => void handleOpenDm(cand.username)}
                  className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl tyyoj-glass-subtle hover:border-pink-500/40 border border-transparent text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar username={cand.username} avatarUrl={cand.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white truncate">
                        <span>{cand.username}</span>
                        {cand.is_verified && <VerifiedBadge isVerified size="xs" />}
                      </div>
                      {cand.display_name && cand.display_name !== cand.username && (
                        <div className="text-[11px] text-slate-500 truncate">{cand.display_name}</div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      cand.is_online ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                </button>
              ))
            )}
          </div>
        </div>
      </ModalOverlay>

      {/* Portaled Personal Vault Image Picker */}
      <ModalOverlay
        isOpen={vaultPickerOpen}
        onClose={() => setVaultPickerOpen(false)}
        ariaLabel={t('chat.pick_vault')}
        zClass="z-[72]"
        containerClassName="max-w-2xl w-full"
      >
        <div className="tyyoj-glass-modal rounded-2xl p-5 space-y-3.5 max-h-[82vh] flex flex-col">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('chat.pick_vault')}
            </h3>
            <button
              type="button"
              onClick={() => setVaultPickerOpen(false)}
              className="p-1 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingVault ? (
              <div className="py-10 text-center text-xs text-slate-500">{t('common.loading')}</div>
            ) : vaultItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                {t('media_vault.empty')}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {vaultItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (pendingFile) {
                        URL.revokeObjectURL(pendingFile.previewUrl);
                        setPendingFile(null);
                      }
                      setSelectedVaultItem(item);
                      setVaultPickerOpen(false);
                    }}
                    className="group rounded-xl overflow-hidden tyyoj-glass-subtle border border-transparent hover:border-pink-500/50 text-left transition cursor-pointer"
                  >
                    <div className="aspect-video bg-black/5 dark:bg-black/30 overflow-hidden">
                      <img
                        src={item.relative_url}
                        alt={item.original_filename}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-2 space-y-0.5">
                      <div className="text-[11px] font-semibold truncate text-slate-900 dark:text-white">
                        {item.original_filename}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 flex items-center justify-between">
                        <span>{formatBytes(item.size_bytes)}</span>
                        {selectedVaultItem?.id === item.id && <Check className="w-3 h-3 text-pink-500" />}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </ModalOverlay>
    </div>
  );
};
