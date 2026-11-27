/**
 * @file Interactive and read-only 5-star problem difficulty badge component.
 */

import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { useI18n } from '../context/useI18n';

interface StarDifficultyProps {
  value: number;
  editable?: boolean;
  onChange?: (val: number) => void;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const BADGE_CLASSES: Record<number, string> = {
  1: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  2: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25',
  3: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
  4: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25',
  5: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
};

export const StarDifficulty: React.FC<StarDifficultyProps> = ({
  value,
  editable = false,
  onChange,
  showLabel = true,
  size = 'sm',
}) => {
  const { t } = useI18n();
  const [hoverVal, setHoverVal] = useState<number | null>(null);

  const clamped = Math.min(5, Math.max(1, Math.round(value || 1)));
  const activeVal = editable && hoverVal !== null ? hoverVal : clamped;

  const iconSize = size === 'lg' ? 'w-6 h-6' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const label = t(`problems.diff_${activeVal}`);

  if (!editable) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
          BADGE_CLASSES[clamped] || BADGE_CLASSES[1]
        }`}
        title={label}
      >
        <span className="inline-flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={`${iconSize} ${
                star <= clamped
                  ? 'fill-amber-400 text-amber-500'
                  : 'text-slate-300 dark:text-zinc-700'
              }`}
            />
          ))}
        </span>
        {showLabel && <span>{label.replace(/^\d★\s*/, '')}</span>}
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        className="inline-flex items-center gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950"
        onMouseLeave={() => setHoverVal(null)}
        role="radiogroup"
        aria-label={t('problems.difficulty')}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeVal;
          return (
            <button
              key={star}
              type="button"
              onMouseEnter={() => setHoverVal(star)}
              onClick={() => onChange?.(star)}
              className="p-1 rounded-lg hover:scale-110 transition-transform cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
              aria-label={`${star} stars`}
              aria-checked={clamped === star}
              role="radio"
            >
              <Star
                className={`${iconSize} transition-colors ${
                  filled
                    ? 'fill-amber-400 text-amber-500 drop-shadow-xs'
                    : 'text-slate-300 dark:text-zinc-700'
                }`}
              />
            </button>
          );
        })}
      </div>

      {showLabel && (
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-bold ${
            BADGE_CLASSES[activeVal] || BADGE_CLASSES[1]
          }`}
        >
          {label}
        </span>
      )}
    </div>
  );
};
