import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Code2, Trophy, Clock, Users, Shield, LogIn, LogOut, Info, User, Building2, Newspaper, Server, Terminal, Settings } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { user, token, logout } = useAuth();
  const { t } = useI18n();

  const baseLinks = [
    { to: '/problems', label: t('nav.problems'), icon: Code2 },
    { to: '/liveide', label: t('nav.liveide'), icon: Terminal },
    { to: '/submissions', label: t('nav.submissions'), icon: Clock },
    { to: '/status', label: t('nav.status'), icon: Server },
    { to: '/contests', label: t('nav.contests'), icon: Trophy },
    { to: '/rankings', label: t('nav.rankings'), icon: Users },
    { to: '/organizations', label: t('nav.organizations'), icon: Building2 },
    { to: '/blog', label: t('nav.blog'), icon: Newspaper },
    { to: '/about', label: t('nav.about'), icon: Info },
  ];

  if (user && (user.is_staff || user.is_superuser || (user.admin_tier && user.admin_tier !== 'none'))) {
    baseLinks.push({ to: '/admin', label: t('nav.admin'), icon: Shield });
  }

  return (
    <header className="sticky top-0 z-50 bg-white/90 dark:bg-zinc-900/90 backdrop-blur border-b border-slate-200 dark:border-zinc-800 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16">
        <Link to="/" className="flex items-center gap-3 group shrink-0">
          <img
            src="/logo.webp"
            alt="Toi Yêu Yuri Online Judge (TYYOJ) Logo"
            className="w-10 h-10 rounded-full object-cover ring-2 ring-rose-500/50 group-hover:ring-rose-400 transition"
          />
          <div className="whitespace-nowrap">
            <div className="text-lg font-bold text-slate-900 dark:text-zinc-100 tracking-tight">
              <span>Toi Yêu Yuri</span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase tracking-widest font-semibold">Online Judge</div>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {baseLinks.map((link) => {
            const Icon = link.icon;
            const active = location.pathname.startsWith(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-semibold'
                    : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {token && user ? (
            <div className="flex items-center gap-3">
              <Link
                to={`/user/${user.username}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:text-rose-600 dark:hover:text-rose-400 transition"
              >
                <User className="w-3.5 h-3.5 text-rose-500" />
                <span>{user.username}</span>
                {user.is_superuser ? (
                  <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-600 dark:text-purple-400 text-[10px]">Admin</span>
                ) : user.is_staff ? (
                  <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px]">Staff</span>
                ) : null}
              </Link>
              <Link
                to="/settings"
                className={`inline-flex items-center gap-1 text-xs font-medium transition ${
                  location.pathname.startsWith('/settings')
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400'
                }`}
                title={t('nav.settings')}
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('nav.settings')}</span>
              </Link>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1 text-xs text-slate-400 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                title={t('nav.signout')}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition active:scale-[0.97]"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('nav.signin')}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};
