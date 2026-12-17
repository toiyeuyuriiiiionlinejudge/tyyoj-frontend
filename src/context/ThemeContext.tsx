/**
 * @file UI color theme provider supporting explicit `light`, `dark`, and OS `system` modes.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ResolvedTheme, ThemeContext, ThemeMode } from './useTheme';
import { readInitialSiteConfig } from './useSiteConfig';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tyyoj-theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
      return readInitialSiteConfig().default_theme;
    }
    return 'system';
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tyyoj-theme');
      const eff =
        saved === 'light' || saved === 'dark' || saved === 'system'
          ? saved
          : readInitialSiteConfig().default_theme;
      if (eff === 'light') return 'light';
      if (eff === 'dark') return 'dark';
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
      return 'light';
    }
    return 'dark';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = (mode: ThemeMode) => {
      const isDark = mode === 'dark' ? true : mode === 'light' ? false : mediaQuery.matches;

      setResolvedTheme(isDark ? 'dark' : 'light');
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    applyTheme(theme);

    const handleMediaChange = () => {
      if (theme === 'system') {
        applyTheme('system');
      }
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleMediaChange);
      return () => mediaQuery.removeEventListener('change', handleMediaChange);
    }
    mediaQuery.addListener(handleMediaChange);
    return () => mediaQuery.removeListener(handleMediaChange);
  }, [theme]);

  const setTheme = useCallback((newTheme: ThemeMode) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem('tyyoj-theme', newTheme);
    } catch {
      // ignore storage unavailability
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
