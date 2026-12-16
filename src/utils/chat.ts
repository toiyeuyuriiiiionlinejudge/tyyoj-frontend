/**
 * @file Shared TypeScript contracts and formatters for TYYOJ Personal Media Vault
 * and 5-channel realtime Chat system.
 */

export const CHAT_UNREAD_UPDATED_EVENT = 'tyyoj:chat-unread-updated';
export const CHAT_WIDGET_OPEN_EVENT = 'tyyoj:chat-widget-open';

export interface MediaQuotaSummary {
  is_verified: boolean;
  verified_at?: string | null;
  verified_method?: string;
  smtp_status?: string;
  is_unlimited: boolean;
  can_upload: boolean;
  used_bytes: number;
  quota_bytes: number | null;
  remaining_bytes: number | null;
}

export interface VaultMediaItem {
  id: string;
  source_context?: string;
  original_filename: string;
  mime_type?: string;
  content_type?: string;
  original_size_bytes: number;
  size_bytes: number;
  file_size?: number;
  compression_saved_bytes?: number;
  width: number;
  height: number;
  is_animated: boolean;
  sha256_hash?: string;
  url: string;
  relative_url: string;
  absolute_url: string;
  created_at: string;
  owner_user_id?: number;
  owner_username?: string;
  uploader_username?: string;
}

export interface ChatUserBrief {
  id: number;
  username: string;
  display_name?: string;
  avatar_url?: string;
  is_verified?: boolean;
  is_staff?: boolean;
  admin_tier?: string;
  is_online?: boolean;
  chat_allow_dm?: 'everyone' | 'org_only' | 'none' | string;
}

export interface ChatLockStatus {
  locked: boolean;
  code?: string | null;
  lock_reason?: 'pvp' | 'contest' | string | null;
  match_id?: string | null;
  contest_id?: number | null;
  contest_key?: string | null;
  contest_name?: string | null;
}

export interface ChatSettingsDto {
  chat_enabled: boolean;
  chat_global_enabled: boolean;
  chat_dm_enabled: boolean;
  chat_org_enabled: boolean;
  chat_pvp_enabled: boolean;
  chat_contest_enabled: boolean;
  chat_max_message_len: number;
  chat_rate_limit_count: number;
  chat_rate_limit_window_secs: number;
}

export interface ChatChannelSummary {
  id: string;
  channel_type: 'global' | 'dm' | 'org' | 'pvp' | 'contest' | string;
  channel_key: string;
  title: string;
  organization_id?: number | null;
  org_slug?: string | null;
  contest_id?: number | null;
  contest_key?: string | null;
  contest_end_time?: string | null;
  lock_external_chat?: boolean;
  contest_chat_mode?: 'clarification_only' | 'open' | string;
  effective_contest_mode?: 'clarification_only' | 'open' | string;
  pvp_match_id?: string | null;
  is_locked?: boolean;
  blocked_by_lock?: boolean;
  is_moderator?: boolean;
  is_contest_organizer?: boolean;
  peer_last_read_message_id?: number;
  last_message_at?: string | null;
  last_read_message_id?: number;
  unread_count?: number;
  last_preview?: string;
  peer?: ChatUserBrief | null;
}

export interface ChatReactionSummary {
  emoji: string;
  count: number;
  me?: boolean;
}

export interface ChatReplySnippet {
  id: number;
  sender_user_id?: number | null;
  sender_username: string;
  sender_display_name: string;
  content: string;
  has_attachment: boolean;
  is_deleted: boolean;
}

export interface ChatAttachmentMeta {
  media_id?: string | null;
  url?: string | null;
  width: number;
  height: number;
  is_animated: boolean;
  mime_type?: string;
}

export interface ChatMessageItem {
  id: number;
  channel_id: string;
  sender_user_id?: number | null;
  sender?: ChatUserBrief | null;
  visibility: 'public' | 'announcement' | 'clarification' | string;
  clarification_owner_id?: number | null;
  reply_to_message_id?: number | null;
  reply_to?: ChatReplySnippet | null;
  content: string;
  attachment?: ChatAttachmentMeta | null;
  reactions: ChatReactionSummary[];
  is_pinned: boolean;
  edited_at?: string | null;
  deleted_at?: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface ChatBlockItem {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url?: string;
  is_verified?: boolean;
  created_at: string;
}

export interface ChatBootstrapResponse {
  lock_status: ChatLockStatus;
  unread_total: number;
  muted_until?: string | null;
  mute_reason?: string;
  allow_dm: 'everyone' | 'org_only' | 'none' | string;
  is_verified: boolean;
  can_upload_images: boolean;
  media_quota: MediaQuotaSummary;
  settings: ChatSettingsDto;
  online_user_ids: number[];
  channels: ChatChannelSummary[];
}

export function calcCompressionSavedPct(originalBytes: number, compressedBytes: number): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  if (!Number.isFinite(compressedBytes) || compressedBytes >= originalBytes) return 0;
  return Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100));
}

export function dispatchUnreadTotal(unreadTotal: number): void {
  window.dispatchEvent(
    new CustomEvent<{ unread_total: number }>(CHAT_UNREAD_UPDATED_EVENT, {
      detail: { unread_total: Math.max(0, Math.floor(unreadTotal)) },
    })
  );
}
