/**
 * @file Global footer displaying copyright attribution, documentation links, and credits.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../context/useI18n';

export const Footer: React.FC = () => {
  const { t } = useI18n();

  return (
    <footer className="mt-auto border-t border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 py-8 text-xs text-slate-500 dark:text-zinc-400 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <img src="/logo.webp" alt="TYYOJ" className="w-5 h-5 rounded-full object-cover" />
          <span className="font-semibold text-slate-700 dark:text-zinc-300">&copy; 2026 Toi Yêu Yuri Online Judge (TYYOJ)</span>
          <span className="text-slate-300 dark:text-zinc-600">&bull;</span>
          <span>{t('footer.desc')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-slate-500 dark:text-zinc-400">
          <Link to="/about" className="hover:text-slate-900 dark:hover:text-zinc-200 transition">{t('footer.about')}</Link>
          <Link to="/about" className="hover:text-slate-900 dark:hover:text-zinc-200 transition">{t('footer.rules')}</Link>
          <Link to="/about" className="hover:text-slate-900 dark:hover:text-zinc-200 transition">{t('footer.privacy')}</Link>
          <a
            href="https://www.gnu.org/licenses/agpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-zinc-200 transition"
          >
            {t('footer.license')}
          </a>
        </div>
      </div>
    </footer>
  );
};
