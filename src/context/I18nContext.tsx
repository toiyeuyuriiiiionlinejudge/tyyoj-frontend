/**
 * @file Bilingual (`vi` / `en`) localization provider with on-demand locale chunk loading.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from './useAuth';
import {
  getCachedLocale,
  I18nContext,
  Language,
  preloadLocale,
  resolveInitialLocale,
} from './useI18n';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const [savedLang, setSavedLang] = useState<Language>(resolveInitialLocale);
  const [userLangOverride, setUserLangOverride] = useState<{
    userId: number | null;
    lang: Language;
  } | null>(null);
  const [loadedTick, setLoadedTick] = useState(0);

  const currentUserId = user?.id ?? null;
  const serverLang = user?.language === 'vi' || user?.language === 'en' ? user.language : null;
  const lang: Language =
    userLangOverride && userLangOverride.userId === currentUserId
      ? userLangOverride.lang
      : serverLang ?? savedLang;

  useEffect(() => {
    if (getCachedLocale(lang)) return;
    let active = true;
    void preloadLocale(lang).then(() => {
      if (active) setLoadedTick((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const setLang = (newLang: Language, persistRemote = true) => {
    void preloadLocale(newLang).then(() => {
      setLoadedTick((n) => n + 1);
    });
    setSavedLang(newLang);
    setUserLangOverride({ userId: currentUserId, lang: newLang });
    localStorage.setItem('tyyoj-lang', newLang);

    if (persistRemote && token) {
      fetch('/api/v2/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ language: newLang }),
      }).catch(() => {});
    }
  };

  const t = useMemo(() => {
    const activeDict =
      getCachedLocale(lang) || getCachedLocale('vi') || getCachedLocale('en') || {};
    const fallbackDict = getCachedLocale('vi') || getCachedLocale('en') || {};
    return (key: string, params?: Record<string, string | number>): string => {
      let text = activeDict[key] || fallbackDict[key] || key;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          text = text.replace(new RegExp(`{${k}}`, 'g'), String(v));
        });
      }
      return text;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, loadedTick]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};
