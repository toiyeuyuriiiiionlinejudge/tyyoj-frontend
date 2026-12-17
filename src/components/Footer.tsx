/**
 * @file Global Scenic Twilight Glass footer with brand attribution, utility links, and
 * subtle Light/Dark + VI/EN preference controls for guests and logged-in members.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n, Language } from '../context/useI18n';
import { useTheme } from '../context/useTheme';
import { useSiteConfig } from '../context/useSiteConfig';

export const Footer: React.FC = () => {
  const { token, updateUserLocal } = useAuth();
  const { t, lang, setLang } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();
  const { siteConfig } = useSiteConfig();

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (token) {
      updateUserLocal({ site_theme: next });
      fetch('/api/v2/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ site_theme: next }),
      }).catch(() => {});
    }
  };

  const selectLanguage = (nextLang: Language) => {
    setLang(nextLang);
    if (token) {
      updateUserLocal({ language: nextLang });
    }
  };

  return (
    <footer className="mt-auto border-t tyyoj-glass-header py-6 text-xs text-slate-600 dark:text-slate-400 transition-colors duration-200">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
          <Link to="/" className="flex items-center gap-2 group shrink-0">
            <img
              src={
                !siteConfig.logo_url || siteConfig.logo_url === '/logo.webp'
                  ? '/logo-64.webp'
                  : siteConfig.logo_url
              }
              alt={siteConfig.navbar_title || siteConfig.site_short_name}
              width={24}
              height={24}
              loading="lazy"
              decoding="async"
              className="w-6 h-6 rounded-full object-cover ring-1 ring-pink-400/40 shrink-0"
            />
            <div className="flex flex-col justify-center leading-tight">
              <span className="font-display text-sm font-medium text-slate-900 dark:text-slate-100 max-w-[180px] truncate">
                {siteConfig.navbar_title || siteConfig.site_short_name || siteConfig.site_name}
              </span>
              {(siteConfig.navbar_subtitle ?? '').trim() !== '' && (
                <span className="text-[10px] font-medium tracking-[0.04em] text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                  {siteConfig.navbar_subtitle}
                </span>
              )}
            </div>
          </Link>
          <span className="text-slate-300 dark:text-slate-600">&bull;</span>
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {siteConfig.footer_text}
          </span>
          <span className="text-slate-300 dark:text-slate-600">&bull;</span>
          <span>{siteConfig.tagline || t('footer.desc')}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-slate-600 dark:text-slate-400">
          <Link to="/status" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('nav.status')}
          </Link>
          <Link to="/about" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('footer.about')}
          </Link>
          <Link to="/faq" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            FAQ
          </Link>
          <Link to="/terms" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('footer.rules')}
          </Link>
          {siteConfig.contact_email && (
            <a
              href={`mailto:${siteConfig.contact_email}`}
              className="hover:text-pink-600 dark:hover:text-pink-300 transition"
            >
              {siteConfig.contact_email}
            </a>
          )}
          {siteConfig.github_url && (
            <a
              href={siteConfig.github_url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-pink-600 dark:hover:text-pink-300 transition"
            >
              GitHub
            </a>
          )}
          <a
            href="https://www.gnu.org/licenses/agpl-3.0.html"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-pink-600 dark:hover:text-pink-300 transition"
          >
            {t('footer.license')}
          </a>

          {/* Subtle Compact Guest/User Theme & Language Switchers */}
          <div className="flex items-center gap-1.5 pl-1 sm:border-l sm:border-slate-300/60 dark:sm:border-white/10">
            <button
              type="button"
              onClick={toggleTheme}
              title={t('nav.theme_label')}
              aria-label={`${resolvedTheme === 'dark' ? t('nav.theme_light_short') : t('nav.theme_dark_short')} — ${t('nav.theme_label')}`}
              data-footer-theme-toggle="true"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white/55 dark:bg-white/6 hover:bg-white dark:hover:bg-white/12 border border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-3 h-3 text-amber-400 shrink-0" />
              ) : (
                <Moon className="w-3 h-3 text-indigo-500 shrink-0" />
              )}
              <span>
                {resolvedTheme === 'dark' ? t('nav.theme_light_short') : t('nav.theme_dark_short')}
              </span>
            </button>

            <div
              role="group"
              aria-label={t('nav.language_label')}
              className="inline-flex items-center rounded-md p-0.5 bg-white/55 dark:bg-white/6 border border-slate-900/10 dark:border-white/10"
            >
              <Globe className="w-3 h-3 text-slate-400 mx-1 shrink-0" />
              {(['vi', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => selectLanguage(code)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase transition cursor-pointer ${
                    lang === code
                      ? 'bg-pink-600 text-white dark:bg-pink-400 dark:text-[#070b14]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
