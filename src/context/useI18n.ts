/**
 * @file Localization context contract, dynamic locale loader, and {@link useI18n} hook.
 */

import { createContext, useContext } from 'react';
import { readInitialSiteConfig } from './useSiteConfig';

export type Language = 'vi' | 'en';

export interface I18nContextType {
  lang: Language;
  setLang: (lang: Language, persistRemote?: boolean) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export const I18nContext = createContext<I18nContextType | undefined>(undefined);

const localeCache: Partial<Record<Language, Record<string, string>>> = {};
const inflightLocales: Partial<Record<Language, Promise<Record<string, string>>>> = {};

export function getCachedLocale(lang: Language): Record<string, string> | undefined {
  return localeCache[lang];
}

export function resolveInitialLocale(): Language {
  try {
    const saved = localStorage.getItem('tyyoj-lang');
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    // Ignore storage read restrictions
  }
  return readInitialSiteConfig().default_locale === 'en' ? 'en' : 'vi';
}

export function preloadLocale(lang: Language): Promise<Record<string, string>> {
  const existing = localeCache[lang];
  if (existing) return Promise.resolve(existing);
  const pending = inflightLocales[lang];
  if (pending) return pending;

  const loader =
    lang === 'en'
      ? import('./locales/en').then((m) => m.en)
      : import('./locales/vi').then((m) => m.vi);

  const tracked = loader.then((dict) => {
    localeCache[lang] = dict;
    delete inflightLocales[lang];
    return dict;
  });
  inflightLocales[lang] = tracked;
  return tracked;
}

export const useI18n = (): I18nContextType => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return context;
};
