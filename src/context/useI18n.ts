/**
 * @file Localization context contract and {@link useI18n} translator hook.
 */

import { createContext, useContext } from 'react';

export type Language = 'vi' | 'en';

export interface I18nContextType {
  lang: Language;
  setLang: (lang: Language, persistRemote?: boolean) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const useI18n = (): I18nContextType => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return context;
};
