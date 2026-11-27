/**
 * @file Reusable user avatar renderer validating `/avatars/` or `/media/` paths
 * with deterministic monogram fallback when no custom avatar is configured.
 */

import React, { useState } from 'react';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface UserAvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: AvatarSize;
  rounded?: 'full' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
};

const BG_PALETTE = [
  'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25',
  'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/25',
  'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/25',
  'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/25',
];

function isSafeAvatarPath(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/avatars/') || trimmed.startsWith('/media/');
}

function getInitials(username: string): string {
  const clean = (username || '?').trim();
  return clean.slice(0, 2).toUpperCase();
}

function paletteIndex(username: string): number {
  let hash = 0;
  for (let i = 0; i < username.length; i += 1) {
    hash = (hash * 31 + username.charCodeAt(i)) >>> 0;
  }
  return hash % BG_PALETTE.length;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  username,
  avatarUrl,
  size = 'sm',
  rounded = 'full',
  className = '',
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const safeSrc = isSafeAvatarPath(avatarUrl) && failedUrl !== avatarUrl ? avatarUrl : null;
  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-2xl';
  const baseClass = `${SIZE_CLASSES[size]} ${radiusClass} shrink-0 inline-flex items-center justify-center overflow-hidden select-none ${className}`;

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={`${username} avatar`}
        loading="lazy"
        onError={() => setFailedUrl(avatarUrl || null)}
        className={`${baseClass} object-cover border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800`}
      />
    );
  }

  const tone = BG_PALETTE[paletteIndex(username || 'user')];
  return (
    <span
      aria-hidden="true"
      className={`${baseClass} ${tone} border font-bold tracking-tight`}
    >
      {getInitials(username)}
    </span>
  );
};
