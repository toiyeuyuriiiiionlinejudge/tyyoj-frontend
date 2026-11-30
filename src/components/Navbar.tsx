/**
 * @file Responsive top navigation bar with single-line desktop layout and mobile drawer.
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
  ChevronDown,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { UserAvatar } from './UserAvatar';
import { OPEN_COMMAND_PALETTE_EVENT } from './CommandPalette';
import { canAccessAdminPanel, isGlobalAdmin } from '../utils/permissions';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { user, token, logout } = useAuth();
  const { t } = useI18n();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const isStaffUser = Boolean(token && user && canAccessAdminPanel(user));

  const primaryLinks = [
    { to: '/problems', label: t('nav.problems'), icon: Code2 },
    { to: '/liveide', label: t('nav.liveide'), icon: Terminal },
    { to: '/submissions', label: t('nav.submissions'), icon: Clock },
    { to: '/status', label: t('nav.status'), icon: Server },
    { to: '/contests', label: t('nav.contests'), icon: Trophy },
    { to: '/rankings', label: t('nav.rankings'), icon: Users },
  ];

  const secondaryLinks = [
    { to: '/organizations', label: t('nav.organizations'), icon: Building2 },
    { to: '/blog', label: t('nav.blog'), icon: Newspaper },
    { to: '/about', label: t('nav.about'), icon: Info },
  ];

  const allMobileLinks = [
    ...primaryLinks,
    ...secondaryLinks,
    ...(isStaffUser ? [{ to: '/admin', label: t('nav.admin'), icon: Shield }] : []),
  ];

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isSecondaryActive = secondaryLinks.some((link) => location.pathname.startsWith(link.to));

  const renderDesktopLink = (
    link: { to: string; label: string; icon: React.ComponentType<{ className?: string }> },
    extraClass = ''
  ) => {
    const Icon = link.icon;
    const active = location.pathname.startsWith(link.to);
    return (
      <Link
        key={link.to}
        to={link.to}
        onClick={() => {
          setMoreOpen(false);
          setMobileOpen(false);
        }}
        className={`flex items-center gap-1 px-1.5 xl:px-2 2xl:px-2.5 py-1.5 rounded-lg text-xs xl:text-[13px] 2xl:text-sm font-medium whitespace-nowrap shrink-0 border transition ${
          active
            ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 font-semibold'
            : 'border-transparent text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
        } ${extraClass}`}
      >
        <Icon className="w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0" />
        <span>{link.label}</span>
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white/90 dark:bg-zinc-900/90 backdrop-blur border-b border-slate-200 dark:border-zinc-800 transition-colors duration-200">
      <div className="max-w-[1440px] w-full mx-auto px-3 lg:px-5 flex items-center justify-between gap-2 h-16">
        <Link
          to="/"
          onClick={() => {
            setMoreOpen(false);
            setMobileOpen(false);
          }}
          className="flex items-center gap-2 group shrink-0"
        >
          <img
            src="/logo.webp"
            alt="Toi Yêu Yuri Online Judge (TYYOJ) Logo"
            className="w-9 h-9 2xl:w-10 2xl:h-10 rounded-full object-cover ring-2 ring-rose-500/50 group-hover:ring-rose-400 transition shrink-0"
          />
          <div className="whitespace-nowrap shrink-0">
            <div className="text-base 2xl:text-lg font-bold text-slate-900 dark:text-zinc-100 tracking-tight leading-tight">
              <span>Toi Yêu Yuri</span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase tracking-widest font-semibold">
              Online Judge
            </div>
          </div>
        </Link>

        {/* Desktop & Tablet Navigation (>= 1024px) */}
        <nav aria-label={t('nav.menu')} className="hidden lg:flex items-center gap-0.5 2xl:gap-1 shrink-0">
          {primaryLinks.map((link) => renderDesktopLink(link))}

          {/* Direct Secondary Links at >= 1440px */}
          <div className="hidden min-[1440px]:flex items-center gap-0.5 2xl:gap-1 shrink-0">
            {secondaryLinks.map((link) => renderDesktopLink(link))}
          </div>

          {/* "More" Dropdown on lg..1439px (1024px - 1439px) */}
          <div ref={moreRef} className="relative min-[1440px]:hidden shrink-0">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 border transition cursor-pointer ${
                isSecondaryActive || moreOpen
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
              }`}
            >
              <span>{t('nav.more')}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreOpen && (
              <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg py-1.5 z-50">
                {secondaryLinks.map((link) => {
                  const Icon = link.icon;
                  const active = location.pathname.startsWith(link.to);
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      onClick={() => setMoreOpen(false)}
                      className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium whitespace-nowrap transition ${
                        active
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold'
                          : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right User Controls & Mobile Drawer Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))}
            title={t('palette.shortcut')}
            aria-label={t('palette.shortcut')}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800/60 border border-slate-200 dark:border-zinc-800 whitespace-nowrap shrink-0 transition cursor-pointer active:scale-[0.97]"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden 2xl:inline text-[11px] font-mono">⌘K</span>
          </button>
          {token && user ? (
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {isStaffUser && (
                <Link
                  to="/admin"
                  onClick={() => {
                    setMoreOpen(false);
                    setMobileOpen(false);
                  }}
                  title={t('nav.admin')}
                  className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                    location.pathname.startsWith('/admin')
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 hover:bg-purple-500/20'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden min-[1360px]:inline">{t('nav.admin')}</span>
                  <span className="hidden xl:inline min-[1360px]:hidden">Admin</span>
                </Link>
              )}

              <Link
                to={`/user/${user.username}`}
                onClick={() => setMobileOpen(false)}
                title={user.username}
                className="inline-flex items-center gap-1.5 px-1.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800/60 whitespace-nowrap shrink-0 transition"
              >
                <UserAvatar username={user.username} avatarUrl={user.avatar_url} size="xs" />
                <span className="hidden xl:inline max-w-[80px] 2xl:max-w-[120px] truncate">{user.username}</span>
                {isGlobalAdmin(user) ? (
                  <span className="hidden 2xl:inline-block px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-600 dark:text-purple-400 text-[10px] whitespace-nowrap shrink-0">
                    Admin
                  </span>
                ) : user.admin_tier && user.admin_tier !== 'none' ? (
                  <span className="hidden 2xl:inline-block px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] whitespace-nowrap shrink-0">
                    Staff
                  </span>
                ) : null}
              </Link>

              <Link
                to="/settings"
                onClick={() => setMobileOpen(false)}
                aria-label={t('nav.settings')}
                title={t('nav.settings')}
                className={`inline-flex items-center justify-center p-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition ${
                  location.pathname.startsWith('/settings')
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  logout();
                }}
                aria-label={t('nav.signout')}
                title={t('nav.signout')}
                className="inline-flex items-center justify-center p-1.5 rounded-lg text-xs text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800/60 whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 transition active:scale-[0.97]"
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
            className="lg:hidden inline-flex items-center justify-center p-2 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0 transition cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Slide-Down Drawer (< 1024px) */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 space-y-1 shadow-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {allMobileLinks.map((link) => {
              const Icon = link.icon;
              const active = location.pathname.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition ${
                    active
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-semibold'
                      : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
