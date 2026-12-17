/**
 * @file Dynamic whole-site branding, SEO metadata, and feature-toggle context contract.
 */

import { createContext, useContext } from 'react';

export interface SiteFeatureFlags {
  registration: boolean;
  pvp: boolean;
  chat: boolean;
  checkin: boolean;
  live_ide: boolean;
  public_media: boolean;
  docs: boolean;
  leaderboard: boolean;
  blog: boolean;
}

export interface SiteBrandingConfig {
  site_name: string;
  site_short_name: string;
  navbar_title: string;
  navbar_subtitle: string;
  tagline: string;
  description: string;
  keywords: string;
  logo_url: string;
  favicon_url: string;
  favicon_32_url: string;
  apple_touch_icon_url: string;
  icon_192_url: string;
  icon_512_url: string;
  og_image_url: string;
  theme_color: string;
  default_locale: 'vi' | 'en';
  default_theme: 'light' | 'dark' | 'system';
  default_math_engine: 'katex' | 'mathjax' | 'mathoid' | 'svg';
  server_math_engine: 'mathjax' | 'katex' | 'auto';
  footer_text: string;
  contact_email: string;
  github_url: string;
  discord_url: string;
  public_base_url: string;
  env_locked_branding: boolean;
  seo_allow_indexing: boolean;
  seo_google_verification: string;
  seo_bing_verification: string;
  seo_twitter_handle: string;
  seo_sitemap_cache_secs: number;
  features: SiteFeatureFlags;
}

export const DEFAULT_SITE_BRANDING: SiteBrandingConfig = {
  site_name: 'Toi Yêu Yuri Online Judge',
  site_short_name: 'TYYOJ',
  navbar_title: 'TYYOJ',
  navbar_subtitle: 'Online Judge',
  tagline: 'Algorithmic Problem Solving & Competitive Programming Platform',
  description:
    'Toi Yêu Yuri Online Judge (TYYOJ) — High-performance algorithmic problem solving, real-time informatics contests, and isolated multi-language judge.',
  keywords: 'online judge,competitive programming,algorithms,informatics olympiad,code judge,tyyoj',
  logo_url: '/logo.webp',
  favicon_url: '/favicon.ico',
  favicon_32_url: '/favicon-32.png',
  apple_touch_icon_url: '/apple-touch-icon.png',
  icon_192_url: '/icon-192.png',
  icon_512_url: '/icon-512.png',
  og_image_url: '/og-image.png',
  theme_color: '#ec4899',
  default_locale: 'vi',
  default_theme: 'system',
  default_math_engine: 'katex',
  server_math_engine: 'mathjax',
  footer_text: '© 2026 Toi Yêu Yuri Online Judge (TYYOJ)',
  contact_email: '',
  github_url: 'https://github.com/toiyeuyuriiiiionlinejudge',
  discord_url: '',
  public_base_url: '',
  env_locked_branding: false,
  seo_allow_indexing: true,
  seo_google_verification: '',
  seo_bing_verification: '',
  seo_twitter_handle: '',
  seo_sitemap_cache_secs: 300,
  features: {
    registration: true,
    pvp: true,
    chat: true,
    checkin: true,
    live_ide: true,
    public_media: true,
    docs: true,
    leaderboard: true,
    blog: true,
  },
};

export function normalizeSiteBranding(
  next?: Partial<SiteBrandingConfig> | null,
): SiteBrandingConfig {
  if (!next) return DEFAULT_SITE_BRANDING;
  const fallbackShortName =
    typeof next.site_short_name === 'string' && next.site_short_name.trim()
      ? next.site_short_name.trim()
      : DEFAULT_SITE_BRANDING.navbar_title;
  const resolvedNavbarTitle =
    next.navbar_title !== undefined ? next.navbar_title : fallbackShortName;
  const resolvedNavbarSubtitle =
    next.navbar_subtitle !== undefined
      ? next.navbar_subtitle
      : DEFAULT_SITE_BRANDING.navbar_subtitle;
  return {
    ...DEFAULT_SITE_BRANDING,
    ...next,
    navbar_title: resolvedNavbarTitle,
    navbar_subtitle: resolvedNavbarSubtitle,
    features: {
      ...DEFAULT_SITE_BRANDING.features,
      ...(next.features || {}),
    },
  };
}

export function isBrandingBackendMismatch(
  responseData: Partial<SiteBrandingConfig> | null | undefined,
  submittedTitle: string,
  submittedSubtitle: string,
): boolean {
  if (!responseData) return false;
  const omitsNavbarTitle =
    !Object.prototype.hasOwnProperty.call(responseData, 'navbar_title') ||
    responseData.navbar_title === undefined;
  if (!omitsNavbarTitle) return false;
  const fallbackShort =
    (typeof responseData.site_short_name === 'string' && responseData.site_short_name.trim()) ||
    DEFAULT_SITE_BRANDING.navbar_title;
  return (
    (submittedTitle.trim() !== '' && submittedTitle.trim() !== fallbackShort) ||
    submittedSubtitle.trim() !== DEFAULT_SITE_BRANDING.navbar_subtitle
  );
}

export function readInitialSiteConfig(): SiteBrandingConfig {
  if (typeof document === 'undefined') {
    return DEFAULT_SITE_BRANDING;
  }
  try {
    const el = document.getElementById('tyyoj-site-config');
    if (el?.textContent) {
      const parsed = JSON.parse(el.textContent) as Partial<SiteBrandingConfig>;
      return normalizeSiteBranding(parsed);
    }
  } catch {
    // Fall back to bundled defaults if inline JSON is absent or malformed.
  }
  return DEFAULT_SITE_BRANDING;
}

export function shouldApplySiteConfigFetch(
  fetchStartSeq: number,
  currentMutationSeq: number,
): boolean {
  return fetchStartSeq === currentMutationSeq;
}

export interface SiteConfigContextType {
  siteConfig: SiteBrandingConfig;
  setSiteConfig: (next: SiteBrandingConfig) => void;
  refreshSiteConfig: () => Promise<void>;
}

export const SiteConfigContext = createContext<SiteConfigContextType>({
  siteConfig: DEFAULT_SITE_BRANDING,
  setSiteConfig: () => {},
  refreshSiteConfig: async () => {},
});

export const useSiteConfig = () => useContext(SiteConfigContext);
