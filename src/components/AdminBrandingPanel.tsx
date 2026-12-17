/**
 * @file Admin Branding, SEO & Feature Flags management panel for Owner & Super Admin tiers.
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Lock,
  Palette,
  Save,
  Search,
  ToggleLeft,
  Upload,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import {
  SiteBrandingConfig,
  SiteFeatureFlags,
  useSiteConfig,
} from '../context/useSiteConfig';

interface AdminBrandingPanelProps {
  token: string;
  onToast: (text: string, isError?: boolean) => void;
}

type AssetSlot = 'logo' | 'favicon' | 'og_image';

const FEATURE_KEYS: Array<keyof SiteFeatureFlags> = [
  'registration',
  'pvp',
  'chat',
  'checkin',
  'live_ide',
  'public_media',
  'docs',
  'leaderboard',
  'blog',
];

export const AdminBrandingPanel: React.FC<AdminBrandingPanelProps> = ({ token, onToast }) => {
  const { t } = useI18n();
  const { siteConfig, setSiteConfig } = useSiteConfig();
  const [draft, setDraft] = useState<SiteBrandingConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<AssetSlot | null>(null);
  const [dragSlot, setDragSlot] = useState<AssetSlot | null>(null);

  const form = draft ?? siteConfig;
  const setForm = (next: SiteBrandingConfig) => setDraft(next);

  useEffect(() => {
    let active = true;
    fetch('/api/v2/site/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: SiteBrandingConfig } | null) => {
        if (!active || !json?.data) return;
        setSiteConfig(json.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [setSiteConfig]);

  const isLocked = form.env_locked_branding;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v2/admin/branding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          site_name: form.site_name,
          site_short_name: form.site_short_name,
          navbar_title: form.navbar_title,
          navbar_subtitle: form.navbar_subtitle,
          tagline: form.tagline,
          description: form.description,
          keywords: form.keywords,
          logo_url: form.logo_url,
          favicon_url: form.favicon_url,
          og_image_url: form.og_image_url,
          theme_color: form.theme_color,
          default_locale: form.default_locale,
          default_theme: form.default_theme,
          default_math_engine: form.default_math_engine,
          server_math_engine: form.server_math_engine,
          footer_text: form.footer_text,
          contact_email: form.contact_email,
          github_url: form.github_url,
          discord_url: form.discord_url,
          public_base_url: form.public_base_url,
          seo_allow_indexing: form.seo_allow_indexing,
          seo_google_verification: form.seo_google_verification,
          seo_bing_verification: form.seo_bing_verification,
          seo_twitter_handle: form.seo_twitter_handle,
          seo_sitemap_cache_secs: Number(form.seo_sitemap_cache_secs) || 300,
          features: form.features,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: SiteBrandingConfig;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.data) {
        onToast(json.error || json.message || t('admin.config_save_err'), true);
        return;
      }
      setSiteConfig(json.data);
      setDraft(null);
      onToast(t('admin.branding_saved'));
    } catch {
      onToast(t('admin.config_save_err'), true);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAsset = async (slot: AssetSlot, file: File) => {
    if (isLocked || uploadingSlot) return;
    setUploadingSlot(slot);
    try {
      const fd = new FormData();
      fd.append('slot', slot);
      fd.append('file', file);
      const res = await fetch('/api/v2/admin/branding/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: SiteBrandingConfig;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.data) {
        onToast(json.error || json.message || t('admin.branding_upload_err'), true);
        return;
      }
      setSiteConfig(json.data);
      setDraft(null);
      onToast(t('admin.branding_upload_ok'));
    } catch {
      onToast(t('admin.branding_upload_err'), true);
    } finally {
      setUploadingSlot(null);
      setDragSlot(null);
    }
  };

  const renderAssetUploader = (
    slot: AssetSlot,
    title: string,
    hint: string,
    previewUrl: string,
    aspectClass: string,
  ) => {
    const busy = uploadingSlot === slot;
    const isDragging = dragSlot === slot;
    return (
      <div
        onDragOver={(ev) => {
          if (isLocked) return;
          ev.preventDefault();
          setDragSlot(slot);
        }}
        onDragLeave={() => setDragSlot(null)}
        onDrop={(ev) => {
          if (isLocked) return;
          ev.preventDefault();
          setDragSlot(null);
          const dropped = ev.dataTransfer.files?.[0];
          if (dropped) {
            void handleUploadAsset(slot, dropped);
          }
        }}
        className={`rounded-2xl tyyoj-glass-subtle p-4 flex flex-col justify-between gap-3 border transition ${
          isDragging
            ? 'border-pink-500 ring-2 ring-pink-500/30'
            : 'border-slate-900/10 dark:border-white/10'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-pink-500 shrink-0" />
              <span>{title}</span>
            </h3>
            {busy && (
              <span className="text-[11px] font-medium text-pink-600 dark:text-pink-300">
                {t('admin.branding_uploading')}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
        </div>

        <div className="rounded-xl bg-slate-950/5 dark:bg-black/30 border border-slate-900/10 dark:border-white/10 p-3 flex items-center justify-center min-h-[116px]">
          <img
            src={previewUrl || '/logo.webp'}
            alt={title}
            className={`${aspectClass} object-contain rounded-lg`}
          />
        </div>

        <label
          className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
            isLocked || busy
              ? 'opacity-50 cursor-not-allowed bg-slate-200/40 dark:bg-white/5 border-slate-300/40 dark:border-white/10 text-slate-500'
              : 'cursor-pointer bg-white/70 dark:bg-white/8 hover:bg-white dark:hover:bg-white/15 border-slate-900/10 dark:border-white/15 text-slate-800 dark:text-slate-100'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{t('admin.branding_upload_btn')}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={isLocked || busy}
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              if (file) {
                void handleUploadAsset(slot, file);
              }
              ev.target.value = '';
            }}
            className="hidden"
          />
        </label>
      </div>
    );
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {isLocked && (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/12 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200 flex items-start gap-2.5"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-bold">{t('admin.branding_locked_title')}</p>
            <p className="text-xs opacity-90 mt-0.5">{t('admin.branding_locked_desc')}</p>
          </div>
        </div>
      )}

      {/* Visual Assets (Logo, Favicon, OpenGraph 1200x630) */}
      <div className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="w-4 h-4 text-pink-500" />
              <span>{t('admin.branding_assets_title')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {t('admin.branding_assets_sub')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle hover:text-pink-600 dark:hover:text-pink-300"
            >
              <span>robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle hover:text-pink-600 dark:hover:text-pink-300"
            >
              <span>sitemap.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/site.webmanifest"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle hover:text-pink-600 dark:hover:text-pink-300"
            >
              <span>manifest</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderAssetUploader(
            'logo',
            t('admin.branding_slot_logo'),
            t('admin.branding_slot_logo_hint'),
            form.logo_url,
            'max-h-20 max-w-full',
          )}
          {renderAssetUploader(
            'favicon',
            t('admin.branding_slot_favicon'),
            t('admin.branding_slot_favicon_hint'),
            form.favicon_32_url || form.favicon_url,
            'w-16 h-16',
          )}
          {renderAssetUploader(
            'og_image',
            t('admin.branding_slot_og'),
            t('admin.branding_slot_og_hint'),
            form.og_image_url,
            'max-h-24 w-full',
          )}
        </div>
      </div>

      {/* Site Identity & Defaults */}
      <div className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Globe className="w-4 h-4 text-sky-500" />
          <span>{t('admin.branding_identity_title')}</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_site_name')}
            </span>
            <input
              type="text"
              required
              disabled={isLocked}
              value={form.site_name}
              onChange={(ev) => setForm({ ...form, site_name: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_short_name')}
            </span>
            <input
              type="text"
              required
              disabled={isLocked}
              value={form.site_short_name}
              onChange={(ev) => setForm({ ...form, site_short_name: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_navbar_title')}
            </span>
            <input
              type="text"
              maxLength={64}
              disabled={isLocked}
              value={form.navbar_title}
              placeholder={t('admin.branding_navbar_title_ph')}
              onChange={(ev) => setForm({ ...form, navbar_title: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_navbar_subtitle')}
            </span>
            <input
              type="text"
              maxLength={64}
              disabled={isLocked}
              value={form.navbar_subtitle}
              placeholder={t('admin.branding_navbar_subtitle_ph')}
              onChange={(ev) => setForm({ ...form, navbar_subtitle: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <div className="md:col-span-2 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-slate-950/45 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0">
              {t('admin.branding_navbar_preview')}
            </span>
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={
                  !form.logo_url || form.logo_url === '/logo.webp'
                    ? '/logo-64.webp'
                    : form.logo_url
                }
                alt={form.navbar_title || form.site_short_name}
                width={32}
                height={32}
                className="w-8 h-8 rounded-full object-cover ring-2 ring-pink-400/50 shrink-0"
              />
              <div className="flex flex-col justify-center min-w-0">
                <div className="font-display text-base font-medium tracking-[-0.015em] leading-[1.15] text-slate-900 dark:text-slate-50 max-w-[220px] truncate">
                  {form.navbar_title.trim() || form.site_short_name.trim() || form.site_name}
                </div>
                {form.navbar_subtitle.trim() !== '' && (
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 tracking-[0.06em] font-semibold mt-0.5 leading-none max-w-[220px] truncate">
                    {form.navbar_subtitle}
                  </div>
                )}
              </div>
            </div>
          </div>

          <label className="space-y-1 text-xs md:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_tagline')}
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.tagline}
              onChange={(ev) => setForm({ ...form, tagline: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs md:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>{t('admin.branding_description')}</span>
              <span className="font-mono text-[11px] text-slate-500">
                {form.description.length} / 160
              </span>
            </span>
            <textarea
              rows={2}
              disabled={isLocked}
              value={form.description}
              onChange={(ev) => setForm({ ...form, description: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs md:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_keywords')}
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.keywords}
              onChange={(ev) => setForm({ ...form, keywords: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_public_url')}
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.public_base_url}
              onChange={(ev) => setForm({ ...form, public_base_url: ev.target.value })}
              placeholder="https://oj.example.com"
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
            />
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.branding_theme_color')}
              </span>
              <input
                type="text"
                disabled={isLocked}
                value={form.theme_color}
                onChange={(ev) => setForm({ ...form, theme_color: ev.target.value })}
                className="w-full tyyoj-input rounded-xl px-2.5 py-2 text-xs font-mono disabled:opacity-60"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.branding_locale')}
              </span>
              <select
                disabled={isLocked}
                value={form.default_locale}
                onChange={(ev) =>
                  setForm({ ...form, default_locale: ev.target.value === 'en' ? 'en' : 'vi' })
                }
                className="w-full tyyoj-input rounded-xl px-2 py-2 text-xs disabled:opacity-60"
              >
                <option value="vi">vi</option>
                <option value="en">en</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.branding_theme_mode')}
              </span>
              <select
                disabled={isLocked}
                value={form.default_theme}
                onChange={(ev) => {
                  const val = ev.target.value;
                  setForm({
                    ...form,
                    default_theme: val === 'light' || val === 'dark' ? val : 'system',
                  });
                }}
                className="w-full tyyoj-input rounded-xl px-2 py-2 text-xs disabled:opacity-60"
              >
                <option value="system">system</option>
                <option value="dark">dark</option>
                <option value="light">light</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.branding_default_math')}
              </span>
              <select
                disabled={isLocked}
                value={form.default_math_engine}
                onChange={(ev) => {
                  const val = ev.target.value;
                  setForm({
                    ...form,
                    default_math_engine:
                      val === 'mathjax' || val === 'mathoid' || val === 'svg' ? val : 'katex',
                  });
                }}
                className="w-full tyyoj-input rounded-xl px-2 py-2 text-xs disabled:opacity-60"
              >
                <option value="katex">katex</option>
                <option value="mathjax">mathjax</option>
                <option value="svg">svg</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {t('admin.branding_server_math')}
              </span>
              <select
                disabled={isLocked}
                value={form.server_math_engine}
                onChange={(ev) => {
                  const val = ev.target.value;
                  setForm({
                    ...form,
                    server_math_engine: val === 'katex' || val === 'auto' ? val : 'mathjax',
                  });
                }}
                className="w-full tyyoj-input rounded-xl px-2 py-2 text-xs disabled:opacity-60"
              >
                <option value="mathjax">mathjax</option>
                <option value="katex">katex</option>
                <option value="auto">auto</option>
              </select>
            </label>
          </div>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_footer_text')}
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.footer_text}
              onChange={(ev) => setForm({ ...form, footer_text: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_contact_email')}
            </span>
            <input
              type="email"
              disabled={isLocked}
              value={form.contact_email}
              onChange={(ev) => setForm({ ...form, contact_email: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">GitHub URL</span>
            <input
              type="text"
              disabled={isLocked}
              value={form.github_url}
              onChange={(ev) => setForm({ ...form, github_url: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Discord URL</span>
            <input
              type="text"
              disabled={isLocked}
              value={form.discord_url}
              onChange={(ev) => setForm({ ...form, discord_url: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
            />
          </label>
        </div>
      </div>

      {/* SEO & Search Engine Controls */}
      <div className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-500" />
            <span>{t('admin.branding_seo_title')}</span>
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              disabled={isLocked}
              checked={form.seo_allow_indexing}
              onChange={(ev) => setForm({ ...form, seo_allow_indexing: ev.target.checked })}
              className="rounded border-slate-400 text-pink-600 focus:ring-pink-500"
            />
            <span>{t('admin.branding_seo_allow_index')}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Google Site Verification
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.seo_google_verification}
              onChange={(ev) => setForm({ ...form, seo_google_verification: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-xs font-mono disabled:opacity-60"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Bing Verification
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.seo_bing_verification}
              onChange={(ev) => setForm({ ...form, seo_bing_verification: ev.target.value })}
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-xs font-mono disabled:opacity-60"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Twitter / X Handle
            </span>
            <input
              type="text"
              disabled={isLocked}
              value={form.seo_twitter_handle}
              onChange={(ev) => setForm({ ...form, seo_twitter_handle: ev.target.value })}
              placeholder="@tyyoj"
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-xs font-mono disabled:opacity-60"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('admin.branding_sitemap_ttl')}
            </span>
            <input
              type="number"
              min={30}
              max={86400}
              disabled={isLocked}
              value={form.seo_sitemap_cache_secs}
              onChange={(ev) =>
                setForm({ ...form, seo_sitemap_cache_secs: Number(ev.target.value) || 300 })
              }
              className="w-full tyyoj-input rounded-xl px-3 py-2 text-xs font-mono disabled:opacity-60"
            />
          </label>
        </div>
      </div>

      {/* Platform Feature Toggles */}
      <div className="rounded-2xl tyyoj-glass p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ToggleLeft className="w-4 h-4 text-violet-500" />
          <span>{t('admin.branding_features_title')}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FEATURE_KEYS.map((fk) => (
            <label
              key={fk}
              className="flex items-center justify-between gap-3 rounded-xl tyyoj-glass-subtle px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <span>{t(`admin.feature_${fk}`)}</span>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={form.features[fk]}
                onChange={(ev) =>
                  setForm({
                    ...form,
                    features: { ...form.features, [fk]: ev.target.checked },
                  })
                }
                className="rounded border-slate-400 text-pink-600 focus:ring-pink-500"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={isLocked || saving}
          className="tyyoj-btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? <CheckCircle2 className="w-4 h-4 animate-pulse" /> : <Save className="w-4 h-4" />}
          <span>{saving ? t('admin.branding_saving') : t('admin.branding_save_btn')}</span>
        </button>
      </div>
    </form>
  );
};
