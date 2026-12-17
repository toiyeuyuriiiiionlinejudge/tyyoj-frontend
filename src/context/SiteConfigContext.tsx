/**
 * @file Provider hydrating site branding from SSR JSON and keeping favicon/theme-color/manifest in sync.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_SITE_BRANDING,
  readInitialSiteConfig,
  SiteBrandingConfig,
  SiteConfigContext,
} from './useSiteConfig';

function upsertHeadLink(selector: string, attrs: Record<string, string>) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

function upsertHeadMeta(name: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export const SiteConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [siteConfig, setSiteConfigState] = useState<SiteBrandingConfig>(() => readInitialSiteConfig());

  const setSiteConfig = useCallback((next: SiteBrandingConfig) => {
    const normalized: SiteBrandingConfig = {
      ...DEFAULT_SITE_BRANDING,
      ...next,
      features: {
        ...DEFAULT_SITE_BRANDING.features,
        ...(next.features || {}),
      },
    };
    setSiteConfigState((prev) =>
      JSON.stringify(prev) === JSON.stringify(normalized) ? prev : normalized
    );
  }, []);

  const refreshSiteConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/site/config');
      if (!res.ok) return;
      const json = (await res.json()) as { data?: SiteBrandingConfig };
      if (json?.data) {
        setSiteConfig(json.data);
      }
    } catch {
      // Keep SSR-hydrated configuration when network is temporarily unavailable.
    }
  }, [setSiteConfig]);

  useEffect(() => {
    let active = true;
    const hasSsrConfig = Boolean(document.getElementById('tyyoj-site-config')?.textContent);
    const delayMs = hasSsrConfig ? 30_000 : 0;
    const timer = window.setTimeout(() => {
      fetch('/api/v2/site/config')
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { data?: SiteBrandingConfig } | null) => {
          if (!active || !json?.data) return;
          setSiteConfig(json.data);
        })
        .catch(() => {});
    }, delayMs);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [setSiteConfig]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (siteConfig.favicon_url) {
      upsertHeadLink('link[rel="icon"]:not([sizes])', {
        rel: 'icon',
        href: siteConfig.favicon_url,
      });
    }
    if (siteConfig.favicon_32_url) {
      upsertHeadLink('link[rel="icon"][sizes="32x32"]', {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: siteConfig.favicon_32_url,
      });
    }
    if (siteConfig.apple_touch_icon_url) {
      upsertHeadLink('link[rel="apple-touch-icon"]', {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: siteConfig.apple_touch_icon_url,
      });
    }
    if (siteConfig.theme_color) {
      upsertHeadMeta('theme-color', siteConfig.theme_color);
    }
  }, [siteConfig]);

  return (
    <SiteConfigContext.Provider value={{ siteConfig, setSiteConfig, refreshSiteConfig }}>
      {children}
    </SiteConfigContext.Provider>
  );
};
