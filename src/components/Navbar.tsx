import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Code2, Trophy, Clock, Users, Shield, LogIn, LogOut, Info, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { user, token, logout } = useAuth();

  const baseLinks = [
    { to: '/problems', label: 'Problems', icon: Code2 },
    { to: '/submissions', label: 'Status', icon: Clock },
    { to: '/contests', label: 'Contests', icon: Trophy },
    { to: '/users', label: 'Rankings', icon: Users },
    { to: '/about', label: 'About', icon: Info },
  ];

  if (user && (user.is_staff || user.is_superuser)) {
    baseLinks.push({ to: '/admin', label: 'Admin', icon: Shield });
  }

  return (
    <header className="sticky top-0 z-50 bg-zinc-900/90 backdrop-blur border-b border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16">
        <Link to="/" className="flex items-center gap-3 group">
          <img
            src="/logo.jpg"
            alt="TYYOJ Logo"
            className="w-10 h-10 rounded-full object-cover ring-2 ring-rose-500/50 group-hover:ring-rose-400 transition"
          />
          <div>
            <div className="text-lg font-bold text-zinc-100 tracking-tight flex items-center gap-1.5">
              <span>Toi Yêu Yuriiiii</span>
              <span className="text-rose-400 text-xs px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/20 font-mono">
                TYYOJ
              </span>
            </div>
            <div className="text-[10px] text-zinc-400 uppercase tracking-widest font-semibold">Online Judge</div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {baseLinks.map((link) => {
            const Icon = link.icon;
            const active = location.pathname.startsWith(link.to);
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    : 'text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {token && user ? (
            <div className="flex items-center gap-3">
              <Link
                to={`/user/${user.username}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200 hover:text-rose-400 transition"
              >
                <User className="w-3.5 h-3.5 text-rose-500" />
                <span>{user.username}</span>
                {user.is_superuser ? (
                  <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-400 text-[10px]">Admin</span>
                ) : user.is_staff ? (
                  <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-400 text-[10px]">Staff</span>
                ) : null}
              </Link>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-rose-400 transition cursor-pointer"
                title="Sign out"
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
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};
