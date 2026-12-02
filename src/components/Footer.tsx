/**
 * @file Global Scenic Twilight Glass footer with brand attribution and utility links.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../context/useI18n';

export const Footer: React.FC = () => {
  const { t } = useI18n();

  return (
    <footer className="mt-auto border-t tyyoj-glass-header py-7 text-xs text-slate-600 dark:text-slate-400 transition-colors duration-200">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <img
            src="/logo.webp"
            alt="TYYOJ"
            className="w-5 h-5 rounded-full object-cover ring-1 ring-pink-400/40"
          />
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            &copy; 2026 Toi Yêu Yuri Online Judge (TYYOJ)
          </span>
          <span className="text-slate-300 dark:text-slate-600">&bull;</span>
          <span>{t('footer.desc')}</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4 text-slate-600 dark:text-slate-400">
          <Link to="/status" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('nav.status')}
          </Link>
          <Link to="/about" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('footer.about')}
          </Link>
          <Link to="/about" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('footer.rules')}
          </Link>
          <Link to="/about" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('footer.privacy')}
          </Link>
          <a
            href="https://www.gnu.org/licenses/agpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-pink-600 dark:hover:text-pink-300 transition"
          >
            {t('footer.license')}
          </a>
        </div>
      </div>
    </footer>
  );
};
