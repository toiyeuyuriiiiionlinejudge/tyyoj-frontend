/**
 * @file Interactive problem difficulty rating slider (0=Unrated / Chưa xác định .. 4000, step 100)
 * with Unrated toggle, color-coded tier badge preview, and quick tier presets.
 */

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { DifficultyRatingBadge, QUICK_RATING_VALUES } from './DifficultyRatingBadge';
import { useI18n } from '../context/useI18n';

interface ProblemRatingSliderProps {
  value: number | null;
  onChange: (next: number | null) => void;
  disabled?: boolean;
  compact?: boolean;
  id?: string;
}

export const ProblemRatingSlider: React.FC<ProblemRatingSliderProps> = ({
  value,
  onChange,
  disabled = false,
  compact = false,
  id,
}) => {
  const { t } = useI18n();
  const isUnrated = value === null || value === undefined || value <= 0;
  const sliderValue = isUnrated ? 0 : Math.min(4000, Math.max(0, value));

  const handleRangeChange = (raw: number) => {
    if (!Number.isFinite(raw) || raw <= 0) {
      onChange(null);
    } else {
      onChange(Math.min(4000, Math.max(1, Math.round(raw))));
    }
  };

  const handleNumberInput = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange(null);
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onChange(null);
      return;
    }
    onChange(Math.min(4000, parsed));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <DifficultyRatingBadge rating={isUnrated ? null : value} showTier />
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(isUnrated ? 800 : null)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            isUnrated
              ? 'bg-slate-200/80 dark:bg-zinc-700/80 border-slate-400/50 dark:border-zinc-500 text-slate-800 dark:text-zinc-100'
              : 'tyyoj-glass-subtle border-slate-900/15 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:border-pink-400/40'
          }`}
        >
          <RotateCcw className="w-3 h-3" />
          <span>{t('wpadmin.set_unrated')}</span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          min={0}
          max={4000}
          step={100}
          disabled={disabled}
          value={sliderValue}
          onChange={(e) => handleRangeChange(Number(e.target.value))}
          aria-label={t('problems.rating')}
          className="flex-1 h-2 rounded-lg appearance-none cursor-pointer accent-pink-500 bg-gradient-to-r from-slate-300 via-emerald-400 via-amber-400 to-rose-500 dark:from-zinc-700 dark:via-emerald-500/80 dark:via-amber-500/80 dark:to-rose-500/85"
        />
        <input
          type="number"
          min={0}
          max={4000}
          step={100}
          disabled={disabled}
          value={isUnrated ? '' : String(value)}
          placeholder={t('rating.unrated')}
          onChange={(e) => handleNumberInput(e.target.value)}
          className="w-28 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 text-xs font-mono text-slate-900 dark:text-white text-center focus:outline-none focus:border-pink-500"
        />
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            className={`px-2.5 py-1 rounded-full text-xs font-medium transition border cursor-pointer ${
              isUnrated
                ? 'bg-slate-600 text-white border-slate-500 shadow-xs'
                : 'tyyoj-glass-subtle text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
            }`}
          >
            {t('rating.unrated')}
          </button>
          {QUICK_RATING_VALUES.map((presetVal) => {
            const active = value === presetVal;
            return (
              <button
                key={presetVal}
                type="button"
                disabled={disabled}
                onClick={() => onChange(presetVal)}
                className={`px-2.5 py-1 rounded-full text-xs font-mono transition border cursor-pointer ${
                  active
                    ? 'bg-pink-500/20 border-pink-400 text-pink-700 dark:text-pink-200 font-bold'
                    : 'tyyoj-glass-subtle text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                }`}
              >
                {presetVal}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
