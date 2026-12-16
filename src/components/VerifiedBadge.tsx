/**
 * @file Verified User checkmark badge rendered inline beside verified usernames across TYYOJ.
 */

import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { useI18n } from '../context/useI18n';

export interface VerifiedBadgeProps {
  isVerified?: boolean | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  isVerified,
  size = 'sm',
  className = '',
}) => {
  const { t } = useI18n();
  if (!isVerified) return null;

  const sizeClass =
    size === 'xs' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';

  return (
    <span
      title={t('verified.badge_tooltip')}
      aria-label={t('verified.badge_tooltip')}
      data-testid="verified-user-badge"
      className={`inline-flex items-center justify-center shrink-0 text-sky-500 dark:text-sky-400 ${className}`}
    >
      <BadgeCheck className={sizeClass} />
    </span>
  );
};
