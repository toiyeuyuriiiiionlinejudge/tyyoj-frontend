/**
 * @file Streamlined Scenic Twilight Glass navigation bar with Community & Avatar menus.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Code2,
  Trophy,
  Clock,
  Users,
  Shield,
  LogIn,
  LogOut,
  Info,
  Building2,
  Newspaper,
  Server,
  Terminal,
  Settings,
  User as UserIcon,
  ChevronDown,
  Menu,
  Search,
  Sun,
  Moon,
  Compass,
  Image as ImageIcon,
  Globe,
  Swords,
  Gift,
  Check,
  X,
  MessageSquare,
  FolderOpen,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n, Language } from '../context/useI18n';
import { useSiteConfig } from '../context/useSiteConfig';
import { UserAvatar } from './UserAvatar';
import { getAccountRatingStyle } from './DifficultyRatingBadge';
import { OPEN_COMMAND_PALETTE_EVENT } from '../utils/commandPaletteEvent';
const DailyCheckinModal = React.lazy(() =>
  import('./DailyCheckinModal').then((m) => ({ default: m.DailyCheckinModal }))
);
import {
  DAILY_CHECKIN_OPEN_EVENT,
  DAILY_CHECKIN_UPDATED_EVENT,
} from '../utils/checkinSync';
import { canAccessAdminPanel, isGlobalAdmin } from '../utils/permissions';
import { FloatingPopover, Portal } from './Portal';
import { VerifiedBadge } from './VerifiedBadge';
import { CHAT_UNREAD_UPDATED_EVENT } from '../utils/chat';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { user, token, logout, updateUserLocal } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { t, lang, setLang } = useI18n();
  const { siteConfig } = useSiteConfig();
  const [communityOpen, setCommunityOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [checkinModalOpen, setCheckinModalOpen] = useState(false);
  const [checkedInOverride, setCheckedInOverride] = useState<boolean | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const communityRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef<HTMLDivElement | null>(null);

  const isStaffUser = Boolean(token && user && canAccessAdminPanel(user));

  const mainLinks = [
    { to: '/problems', label: t('nav.problems'), icon: Code2 },
    { to: '/submissions', label: t('nav.submissions'), icon: Clock },
    { to: '/contests', label: t('nav.contests'), icon: Trophy },
    ...(siteConfig.features.pvp ? [{ to: '/pvp', label: t('nav.pvp'), icon: Swords }] : []),
    ...(siteConfig.features.leaderboard
      ? [{ to: '/rankings', label: t('nav.rankings'), icon: Users }]
      : []),
  ];

  const communityLinks = [
    { to: '/organizations', label: t('nav.organizations'), icon: Building2 },
    ...(siteConfig.features.blog ? [{ to: '/blog', label: t('nav.blog'), icon: Newspaper }] : []),
    { to: '/status', label: t('nav.status'), icon: Server },
    { to: '/about', label: t('nav.about'), icon: Info },
  ];

  const allMobileLinks = [
    ...mainLinks,
    ...(siteConfig.features.live_ide
      ? [{ to: '/liveide', label: t('nav.liveide'), icon: Terminal }]
      : []),
    ...(token && user
      ? [
          ...(siteConfig.features.chat
            ? [{ to: '/chat', label: t('nav.chat'), icon: MessageSquare }]
            : []),
          ...(siteConfig.features.public_media
            ? [{ to: '/media', label: t('nav.media_vault'), icon: FolderOpen }]
            : []),
        ]
      : []),
    ...communityLinks,
    ...(token && user ? [{ to: '/settings', label: t('nav.settings'), icon: Settings }] : []),
    ...(isStaffUser ? [{ to: '/admin', label: t('nav.admin'), icon: Shield }] : []),
  ];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCommunityOpen(false);
        setAvatarOpen(false);
        setMobileOpen(false);
      }
    };
    const onPopState = () => {
      setCommunityOpen(false);
      setAvatarOpen(false);
      setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);
    const onOpenCheckin = () => {
      setCommunityOpen(false);
      setAvatarOpen(false);
      setMobileOpen(false);
      setCheckinModalOpen(true);
    };
    const onCheckinUpdated = (ev: Event) => {
      const custom = ev as CustomEvent<{ checked_in_today?: boolean }>;
      if (typeof custom.detail?.checked_in_today === 'boolean') {
        setCheckedInOverride(custom.detail.checked_in_today);
      }
    };
    const onUnreadUpdated = (ev: Event) => {
      const custom = ev as CustomEvent<{ unread_total?: number }>;
      if (typeof custom.detail?.unread_total === 'number') {
        setUnreadChatCount(custom.detail.unread_total);
      }
    };
    window.addEventListener(DAILY_CHECKIN_OPEN_EVENT, onOpenCheckin);
    window.addEventListener(DAILY_CHECKIN_UPDATED_EVENT, onCheckinUpdated);
    window.addEventListener(CHAT_UNREAD_UPDATED_EVENT, onUnreadUpdated);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener(DAILY_CHECKIN_OPEN_EVENT, onOpenCheckin);
      window.removeEventListener(DAILY_CHECKIN_UPDATED_EVENT, onCheckinUpdated);
      window.removeEventListener(CHAT_UNREAD_UPDATED_EVENT, onUnreadUpdated);
    };
  }, []);

  const isCheckinEnabled = user?.checkin_enabled !== false;
  const isCheckedInToday = checkedInOverride ?? Boolean(user?.checked_in_today);

  const isCommunityActive = communityLinks.some((link) => location.pathname.startsWith(link.to));

  const closeAll = () => {
    setCommunityOpen(false);
    setAvatarOpen(false);
    setMobileOpen(false);
  };

  const renderDesktopLink = (
    link: { to: string; label: string; icon: React.ComponentType<{ className?: string }> },
  ) => {
    const Icon = link.icon;
    const active = location.pathname.startsWith(link.to);
    return (
      <Link
        key={link.to}
        to={link.to}
        onClick={closeAll}
        className={`flex items-center gap-1 xl:gap-1.5 px-1.5 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 border transition ${
          active
            ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-300 border-pink-500/25 font-semibold'
            : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8'
        }`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{link.label}</span>
      </Link>
    );
  };

  const handleQuickThemeSelect = (nextMode: 'light' | 'dark') => {
    setTheme(nextMode);
    if (token) {
      updateUserLocal({ site_theme: nextMode });
      fetch('/api/v2/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ site_theme: nextMode }),
      }).catch(() => {});
    }
  };

  const handleQuickLangSelect = (nextLang: Language) => {
    setLang(nextLang);
    if (token) {
      updateUserLocal({ language: nextLang });
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full tyyoj-glass-header border-b transition-colors duration-200">
      <div className="max-w-[1360px] w-full mx-auto px-3 sm:px-4 xl:px-5 flex items-center justify-between gap-2 h-14">
        <Link to="/" onClick={closeAll} className="flex items-center gap-2 xl:gap-2.5 group shrink-0 min-w-0">
          <img
            src={
              !siteConfig.logo_url || siteConfig.logo_url === '/logo.webp'
                ? '/logo-64.webp'
                : siteConfig.logo_url
            }
            alt={`${siteConfig.site_name} Logo`}
            width={32}
            height={32}
            fetchPriority="high"
            decoding="async"
            className="w-8 h-8 rounded-full object-cover ring-2 ring-pink-400/50 group-hover:ring-pink-400 transition shrink-0"
          />
          <div className="flex flex-col justify-center min-w-0">
            <div className="font-display text-base xl:text-[17px] font-medium tracking-[-0.015em] leading-[1.15] text-slate-900 dark:text-slate-50 max-w-[155px] sm:max-w-[210px] truncate">
              {siteConfig.navbar_title || siteConfig.site_short_name || siteConfig.site_name}
            </div>
            {(siteConfig.navbar_subtitle ?? '').trim() !== '' && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400 tracking-[0.06em] font-semibold mt-0.5 leading-none max-w-[155px] sm:max-w-[210px] truncate">
                {siteConfig.navbar_subtitle}
              </div>
            )}
          </div>
        </Link>

        {/* Streamlined Desktop Navigation (>= 1024px) */}
        <nav aria-label={t('nav.menu')} className="hidden lg:flex items-center gap-0.5 xl:gap-1 shrink-0">
          {mainLinks.map((link) => renderDesktopLink(link))}

          {/* Community Dropdown */}
          <div ref={communityRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setCommunityOpen((v) => !v);
                setAvatarOpen(false);
              }}
              aria-expanded={communityOpen}
              className={`flex items-center gap-1 xl:gap-1.5 px-1.5 xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 border transition cursor-pointer ${
                isCommunityActive || communityOpen
                  ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-300 border-pink-500/25 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>{t('nav.community')}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${communityOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <FloatingPopover
              isOpen={communityOpen}
              anchorRef={communityRef}
              onClose={() => setCommunityOpen(false)}
              align="left"
              dataMenuAttr="data-community-menu"
              className="w-52 rounded-xl tyyoj-glass-modal p-1.5"
            >
              {communityLinks.map((link) => {
                const Icon = link.icon;
                const active = location.pathname.startsWith(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={closeAll}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                      active
                        ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </FloatingPopover>
          </div>

          {renderDesktopLink({ to: '/liveide', label: t('nav.liveide'), icon: Terminal })}
        </nav>

        {/* Minimal Right Utility Controls: Ctrl+K Search + Chat + Checkin + User Avatar Dropdown / Login */}
        <div className="flex items-center gap-1.5 min-[1360px]:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
            title={t('palette.shortcut')}
            aria-label={t('palette.shortcut')}
            className="inline-flex items-center justify-center gap-1.5 w-8 min-[1360px]:w-auto min-[1360px]:px-2.5 h-8 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border border-slate-900/10 dark:border-white/10 whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden min-[1360px]:inline text-[11px] font-mono opacity-80">Ctrl+K</span>
          </button>

          {token && user && (
            <Link
              to="/chat"
              onClick={closeAll}
              data-testid="navbar-chat-link"
              title={t('nav.chat')}
              aria-label={t('nav.chat')}
              className={`relative inline-flex items-center justify-center gap-1.5 w-8 min-[1360px]:w-auto min-[1360px]:px-2.5 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition ${
                location.pathname.startsWith('/chat')
                  ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-300 border-pink-500/25 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border-slate-900/10 dark:border-white/10'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[1360px]:inline">{t('nav.chat')}</span>
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 min-[1360px]:static px-1.5 py-0.2 rounded-full bg-pink-600 text-white text-[10px] font-bold font-mono leading-none">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </Link>
          )}

          {token && user && isCheckinEnabled && !isCheckedInToday && (
            <button
              type="button"
              onClick={() => setCheckinModalOpen(true)}
              data-testid="navbar-checkin-btn"
              title={t('nav.checkin_btn')}
              aria-label={t('nav.checkin_btn')}
              className="relative inline-flex items-center justify-center gap-1.5 w-8 sm:w-auto sm:px-2.5 lg:w-8 lg:px-0 min-[1360px]:w-auto min-[1360px]:px-2.5 h-8 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-500/20 to-pink-500/20 hover:from-amber-500/30 hover:to-pink-500/30 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-xs whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2 shrink-0 min-[1360px]:static">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
              </span>
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline lg:hidden min-[1360px]:inline">{t('nav.checkin_btn')}</span>
            </button>
          )}

          {token && user ? (
            <div ref={avatarRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAvatarOpen((v) => !v);
                  setCommunityOpen(false);
                }}
                aria-expanded={avatarOpen}
                aria-label={user.username}
                className="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white/65 dark:bg-white/8 hover:bg-white dark:hover:bg-white/12 border border-slate-900/10 dark:border-white/10 whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                <UserAvatar username={user.username} avatarUrl={user.avatar_url} size="xs" />
                <span className="hidden md:inline lg:hidden xl:inline max-w-[96px] truncate">{user.username}</span>
                <VerifiedBadge isVerified={Boolean(user.is_verified)} size="xs" />
                {isGlobalAdmin(user) ? (
                  <span className="hidden min-[1360px]:inline-block px-1.5 py-0.5 rounded bg-pink-500/15 text-pink-700 dark:text-pink-300 text-[10px]">
                    Admin
                  </span>
                ) : user.admin_tier && user.admin_tier !== 'none' ? (
                  <span className="hidden min-[1360px]:inline-block px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px]">
                    Staff
                  </span>
                ) : null}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${avatarOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <FloatingPopover
                isOpen={avatarOpen}
                anchorRef={avatarRef}
                onClose={() => setAvatarOpen(false)}
                align="right"
                dataMenuAttr="data-avatar-menu"
                className="w-64 rounded-xl tyyoj-glass-modal p-1.5"
              >
                  <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/10 mb-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white truncate">
                        <span className="truncate">{user.username}</span>
                        <VerifiedBadge isVerified={Boolean(user.is_verified)} size="xs" />
                      </span>
                      {(() => {
                        const rs = getAccountRatingStyle(user.rating ?? 0);
                        return (
                          <span
                            title={t(rs.i18nKey)}
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tabular-nums-meta shrink-0 ${rs.badgeClass}`}
                          >
                            {rs.rating}
                          </span>
                        );
                      })()}
                    </div>
                    {user.email && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </div>
                    )}
                  </div>
                  <Link
                    to={`/user/${user.username}`}
                    onClick={closeAll}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition"
                  >
                    <UserIcon className="w-4 h-4 shrink-0" />
                    <span>{t('nav.profile')}</span>
                  </Link>
                  {isCheckinEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        closeAll();
                        setCheckinModalOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Gift className="w-4 h-4 shrink-0 text-amber-500" />
                        <span>{t('nav.checkin_btn')}</span>
                      </span>
                      {isCheckedInToday ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      )}
                    </button>
                  )}
                  <Link
                    to="/media"
                    onClick={closeAll}
                    data-testid="avatar-media-vault-link"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition"
                  >
                    <FolderOpen className="w-4 h-4 shrink-0 text-sky-500" />
                    <span>{t('nav.media_vault')}</span>
                  </Link>
                  <Link
                    to="/settings"
                    onClick={closeAll}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition"
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>{t('nav.settings')}</span>
                  </Link>
                  <Link
                    to="/settings?tab=appearance#custom-background-studio"
                    onClick={closeAll}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition"
                  >
                    <ImageIcon className="w-4 h-4 shrink-0 text-pink-500" />
                    <span>{t('nav.change_background')}</span>
                  </Link>
                  <Link
                    to="/status"
                    onClick={closeAll}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8 transition"
                  >
                    <Server className="w-4 h-4 shrink-0" />
                    <span>{t('nav.status')}</span>
                  </Link>
                  {isStaffUser && (
                    <Link
                      to="/admin"
                      onClick={closeAll}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-pink-700 dark:text-pink-300 hover:bg-pink-500/10 transition"
                    >
                      <Shield className="w-4 h-4 shrink-0" />
                      <span>{t('nav.admin')}</span>
                    </Link>
                  )}

                  {/* Quick Theme & Language Controls Inside Avatar Menu */}
                  <div className="my-1.5 border-t border-slate-200/70 dark:border-white/10 pt-2 px-2 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
                        {resolvedTheme === 'dark' ? (
                          <Moon className="w-3.5 h-3.5 text-pink-400" />
                        ) : (
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        {t('nav.theme_label')}
                      </span>
                      <div className="inline-flex rounded-lg p-0.5 bg-slate-900/5 dark:bg-white/8 border border-slate-900/10 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => handleQuickThemeSelect('light')}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                            resolvedTheme === 'light'
                              ? 'bg-white dark:bg-slate-800 text-pink-600 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {t('nav.theme_light_short')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickThemeSelect('dark')}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                            resolvedTheme === 'dark'
                              ? 'bg-slate-800 text-pink-300 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {t('nav.theme_dark_short')}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-sky-500" />
                        {t('nav.language_label')}
                      </span>
                      <div className="inline-flex rounded-lg p-0.5 bg-slate-900/5 dark:bg-white/8 border border-slate-900/10 dark:border-white/10">
                        {(['vi', 'en'] as const).map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => handleQuickLangSelect(code)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase transition cursor-pointer ${
                              lang === code
                                ? 'bg-white dark:bg-slate-800 text-pink-600 dark:text-pink-300 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />
                  <button
                    type="button"
                    onClick={() => {
                      closeAll();
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>{t('nav.signout')}</span>
                  </button>
              </FloatingPopover>
            </div>
          ) : (
            <Link
              to="/login"
              onClick={closeAll}
              className="tyyoj-btn-primary px-3 py-1.5 min-h-[32px] h-8 text-xs whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>{t('nav.signin')}</span>
            </Link>
          )}

          {/* Mobile/Tablet Hamburger Toggle (< 1024px) */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={t('nav.menu')}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-900/10 dark:border-white/10 shrink-0 transition cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Slide-Down Frosted Glass Drawer (< 1024px, portaled above page content) */}
      {mobileOpen && (
        <Portal>
          <div className="lg:hidden fixed inset-x-0 top-14 bottom-0 z-[60]">
            <div
              aria-hidden="true"
              onMouseDown={() => setMobileOpen(false)}
              className="absolute inset-0 z-0 bg-slate-950/50 dark:bg-black/65 backdrop-blur-xs"
            />
            <div
              data-mobile-nav-drawer="true"
              className="relative z-10 border-t border-slate-900/10 dark:border-white/10 tyyoj-glass-modal px-4 py-3 space-y-2 max-h-[calc(100dvh-3.5rem)] overflow-y-auto shadow-2xl"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {token && user && (
            <Link
              to="/chat"
              onClick={closeAll}
              data-testid="navbar-chat-link"
              title={t('nav.chat')}
              aria-label={t('nav.chat')}
              className={`relative inline-flex items-center justify-center gap-1.5 w-8 xl:w-auto xl:px-2.5 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition ${
                location.pathname.startsWith('/chat')
                  ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-300 border-pink-500/25 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 bg-white/60 dark:bg-white/5 hover:bg-white dark:hover:bg-white/10 border-slate-900/10 dark:border-white/10'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">{t('nav.chat')}</span>
              {unreadChatCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-pink-600 text-white text-[10px] font-bold font-mono leading-none">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </Link>
          )}

          {token && user && isCheckinEnabled && !isCheckedInToday && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAll();
                      setCheckinModalOpen(true);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-bold text-amber-700 dark:text-amber-300 bg-amber-500/12 border border-amber-500/30 whitespace-nowrap transition cursor-pointer"
                  >
                    <Gift className="w-4 h-4 shrink-0" />
                    <span>{t('nav.checkin_btn')}</span>
                  </button>
                )}
                {allMobileLinks.map((link) => {
                  const Icon = link.icon;
                  const active = location.pathname.startsWith(link.to);
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      onClick={closeAll}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
                        active
                          ? 'bg-pink-500/12 dark:bg-pink-400/15 text-pink-700 dark:text-pink-300 border border-pink-500/25 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </Portal>
      )}

      {token && user && checkinModalOpen && (
        <React.Suspense fallback={null}>
          <DailyCheckinModal
            isOpen={checkinModalOpen}
            onClose={() => setCheckinModalOpen(false)}
            onClaimed={() => setCheckedInOverride(true)}
          />
        </React.Suspense>
      )}
    </header>
  );
};
