/**
 * @file Numeric problem difficulty rating helpers, presets, brackets, and color-coded badge component.
 */
/* eslint-disable react-refresh/only-export-components -- Co-locates rating tier helpers and preset constants exported by this module alongside DifficultyRatingBadge. */

import React from 'react';
import { useI18n } from '../context/useI18n';

/** Canonical tier keys corresponding to numeric problem rating thresholds. */
export type RatingTierKey =
  | 'unrated'
  | 'newbie'
  | 'pupil'
  | 'specialist'
  | 'expert'
  | 'candidate_master'
  | 'master'
  | 'grandmaster';

/** Metadata describing a problem difficulty tier and its Light/Dark mode Tailwind classes. */
export interface RatingTierInfo {
  key: RatingTierKey;
  i18nKey: string;
  badgeClass: string;
  dotClass: string;
  barClass: string;
  textClass: string;
}

/** Preset rating range chip definition for problem archive filtering. */
export interface RatingPresetRange {
  id: string;
  labelKey?: string;
  label: string;
  min: number | null;
  max: number | null;
}

/** Ordered rating brackets for user profile distribution charts. */
export const DIFFICULTY_BRACKET_ORDER = [
  '<1000',
  '1000-1199',
  '1200-1399',
  '1400-1599',
  '1600-1899',
  '1900-2099',
  '2100-2399',
  '2400+',
] as const;

/** Union type of the 8 canonical profile distribution brackets. */
export type DifficultyBracket = (typeof DIFFICULTY_BRACKET_ORDER)[number];

/** Preset rating filter ranges for the problem archive filter bar. */
export const RATING_PRESET_RANGES: readonly RatingPresetRange[] = [
  { id: 'all', labelKey: 'problems.rating_all', label: 'All', min: null, max: null },
  { id: '800-1199', label: '800–1199', min: 800, max: 1199 },
  { id: '1200-1599', label: '1200–1599', min: 1200, max: 1599 },
  { id: '1600-1999', label: '1600–1999', min: 1600, max: 1999 },
  { id: '2000-2399', label: '2000–2399', min: 2000, max: 2399 },
  { id: '2400+', label: '2400+', min: 2400, max: null },
];

/** Quick-select numeric rating values for problem creation and admin editors. */
export const QUICK_RATING_VALUES: readonly number[] = [
  800, 1000, 1200, 1400, 1600, 1900, 2100, 2400, 2800, 3200,
];

const TIER_DEFINITIONS: Record<RatingTierKey, RatingTierInfo> = {
  unrated: {
    key: 'unrated',
    i18nKey: 'rating.problem_unrated',
    badgeClass:
      'bg-slate-200/75 text-slate-600 dark:bg-zinc-800/80 dark:text-zinc-400 border-slate-300/80 dark:border-zinc-700',
    dotClass: 'bg-slate-400 dark:bg-zinc-500',
    barClass: 'bg-slate-400 dark:bg-zinc-500',
    textClass: 'text-slate-500 dark:text-zinc-400',
  },
  newbie: {
    key: 'newbie',
    i18nKey: 'rating.tier_newbie',
    badgeClass:
      'bg-slate-500/10 text-slate-700 dark:bg-zinc-500/15 dark:text-zinc-300 border-slate-300/80 dark:border-zinc-700',
    dotClass: 'bg-slate-500 dark:bg-zinc-400',
    barClass: 'bg-slate-400 dark:bg-zinc-500',
    textClass: 'text-slate-600 dark:text-zinc-400',
  },
  pupil: {
    key: 'pupil',
    i18nKey: 'rating.tier_pupil',
    badgeClass:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    barClass: 'bg-emerald-500 dark:bg-emerald-400',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  specialist: {
    key: 'specialist',
    i18nKey: 'rating.tier_specialist',
    badgeClass:
      'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/25',
    dotClass: 'bg-cyan-500 dark:bg-cyan-400',
    barClass: 'bg-cyan-500 dark:bg-cyan-400',
    textClass: 'text-cyan-600 dark:text-cyan-400',
  },
  expert: {
    key: 'expert',
    i18nKey: 'rating.tier_expert',
    badgeClass:
      'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25',
    dotClass: 'bg-blue-500 dark:bg-blue-400',
    barClass: 'bg-blue-500 dark:bg-blue-400',
    textClass: 'text-blue-600 dark:text-blue-400',
  },
  candidate_master: {
    key: 'candidate_master',
    i18nKey: 'rating.tier_candidate_master',
    badgeClass:
      'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25',
    dotClass: 'bg-violet-500 dark:bg-violet-400',
    barClass: 'bg-violet-500 dark:bg-violet-400',
    textClass: 'text-violet-600 dark:text-violet-400',
  },
  master: {
    key: 'master',
    i18nKey: 'rating.tier_master',
    badgeClass:
      'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25',
    dotClass: 'bg-orange-500 dark:bg-orange-400',
    barClass: 'bg-orange-500 dark:bg-orange-400',
    textClass: 'text-orange-600 dark:text-orange-400',
  },
  grandmaster: {
    key: 'grandmaster',
    i18nKey: 'rating.tier_grandmaster',
    badgeClass:
      'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    dotClass: 'bg-rose-500 dark:bg-rose-400',
    barClass: 'bg-rose-500 dark:bg-rose-400',
    textClass: 'text-rose-600 dark:text-rose-400',
  },
};

const BRACKET_REPRESENTATIVE_RATING: Record<DifficultyBracket, number> = {
  '<1000': 800,
  '1000-1199': 1000,
  '1200-1399': 1200,
  '1400-1599': 1400,
  '1600-1899': 1600,
  '1900-2099': 1900,
  '2100-2399': 2100,
  '2400+': 2400,
};

/**
 * Resolves the rating tier metadata and Light/Dark-mode colors for a numeric rating.
 */
export function getRatingTier(rating?: number | null): RatingTierInfo {
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0) {
    return TIER_DEFINITIONS.unrated;
  }
  const safe = rating;
  if (safe < 1200) return TIER_DEFINITIONS.newbie;
  if (safe < 1400) return TIER_DEFINITIONS.pupil;
  if (safe < 1600) return TIER_DEFINITIONS.specialist;
  if (safe < 1900) return TIER_DEFINITIONS.expert;
  if (safe < 2100) return TIER_DEFINITIONS.candidate_master;
  if (safe < 2400) return TIER_DEFINITIONS.master;
  return TIER_DEFINITIONS.grandmaster;
}

/** Account Elo/MMR visual styling metadata resolved from user rating (`0` = Unrated). */
export interface AccountRatingStyle {
  rating: number;
  isUnrated: boolean;
  i18nKey: string;
  textClass: string;
  iconClass: string;
  badgeClass: string;
  cardBorderClass: string;
}

const ACCOUNT_TIER_CARD_BORDERS: Record<RatingTierKey, string> = {
  unrated: 'border-t-slate-400/70 dark:border-t-zinc-600',
  newbie: 'border-t-slate-400',
  pupil: 'border-t-emerald-400',
  specialist: 'border-t-cyan-400',
  expert: 'border-t-blue-400',
  candidate_master: 'border-t-violet-400',
  master: 'border-t-orange-400',
  grandmaster: 'border-t-rose-400',
};

/**
 * Resolves neutral slate/zinc styling for unrated (`0`) accounts and standard
 * tier colors for rated competitors (`> 0`).
 */
export function getAccountRatingStyle(rating?: number | null): AccountRatingStyle {
  const numeric = typeof rating === 'number' && Number.isFinite(rating) ? Math.round(rating) : 0;
  if (numeric <= 0) {
    return {
      rating: 0,
      isUnrated: true,
      i18nKey: 'rating.unrated',
      textClass: 'text-slate-500 dark:text-zinc-400',
      iconClass: 'text-slate-400 dark:text-zinc-500',
      badgeClass:
        'bg-slate-500/10 text-slate-600 dark:bg-zinc-500/15 dark:text-zinc-400 border-slate-300/70 dark:border-zinc-700',
      cardBorderClass: 'border-t-slate-400/70 dark:border-t-zinc-600',
    };
  }
  const tier = getRatingTier(numeric);
  return {
    rating: numeric,
    isUnrated: false,
    i18nKey: tier.i18nKey,
    textClass: tier.textClass,
    iconClass: tier.textClass,
    badgeClass: tier.badgeClass,
    cardBorderClass: ACCOUNT_TIER_CARD_BORDERS[tier.key],
  };
}

/**
 * Maps a profile chart bracket key to a representative rating and tier styling.
 */
export function getBracketRatingMeta(bracket: string): {
  rating: number;
  tier: RatingTierInfo;
} {
  const representative =
    bracket in BRACKET_REPRESENTATIVE_RATING
      ? BRACKET_REPRESENTATIVE_RATING[bracket as DifficultyBracket]
      : 800;
  return {
    rating: representative,
    tier: getRatingTier(representative),
  };
}

/**
 * Maps a numeric rating to its corresponding profile chart bracket key.
 */
export function getBracketForRating(rating: number): DifficultyBracket {
  const safe = Number.isFinite(rating) ? rating : 800;
  if (safe < 1000) return '<1000';
  if (safe < 1200) return '1000-1199';
  if (safe < 1400) return '1200-1399';
  if (safe < 1600) return '1400-1599';
  if (safe < 1900) return '1600-1899';
  if (safe < 2100) return '1900-2099';
  if (safe < 2400) return '2100-2399';
  return '2400+';
}

/** Props for the numeric {@link DifficultyRatingBadge} component. */
export interface DifficultyRatingBadgeProps {
  rating?: number | null;
  size?: 'sm' | 'md' | 'lg';
  showTier?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'px-2 py-0.5 text-[11px] gap-1.5',
  md: 'px-2.5 py-1 text-xs gap-1.5',
  lg: 'px-3 py-1.5 text-sm gap-2',
};

const DOT_SIZES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-1.5 h-1.5',
  md: 'w-2 h-2',
  lg: 'w-2.5 h-2.5',
};

/**
 * Color-coded numeric problem rating badge with a localized tier tooltip.
 */
export const DifficultyRatingBadge: React.FC<DifficultyRatingBadgeProps> = ({
  rating,
  size = 'sm',
  showTier = false,
  className = '',
}) => {
  const { t } = useI18n();
  const isUnrated = typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0;
  const numericRating = isUnrated ? null : Math.round(rating);
  const tier = getRatingTier(numericRating);
  const tierLabel = t(tier.i18nKey);
  const displayText = isUnrated ? t('rating.problem_unrated') : String(numericRating);
  const tooltip = isUnrated
    ? `${t('problems.difficulty')}: ${t('rating.problem_unrated')}`
    : `${t('problems.difficulty')}: ${numericRating} (${tierLabel})`;

  return (
    <span
      className={`inline-flex items-center rounded-full border font-mono font-bold tabular-nums whitespace-nowrap ${SIZE_CLASSES[size]} ${tier.badgeClass} ${className}`.trim()}
      title={tooltip}
      aria-label={tooltip}
    >
      <span className={`rounded-full shrink-0 ${DOT_SIZES[size]} ${tier.dotClass}`} aria-hidden="true" />
      <span className={isUnrated ? 'font-sans font-semibold' : ''}>{displayText}</span>
      {showTier && !isUnrated && (
        <span className="font-sans font-semibold opacity-90">
          · {tierLabel}
        </span>
      )}
    </span>
  );
};
