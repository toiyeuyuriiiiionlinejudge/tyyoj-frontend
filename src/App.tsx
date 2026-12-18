/**
 * @file Top-level React Router and provider hierarchy with route-based code splitting.
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './utils/queryClient.ts';
import { AuthProvider } from './context/AuthContext.tsx';
import { useAuth } from './context/useAuth.ts';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ThemeMode, useTheme } from './context/useTheme.ts';
import { LanguageProvider } from './context/I18nContext.tsx';
import { SiteConfigProvider } from './context/SiteConfigContext.tsx';
import { useSiteConfig } from './context/useSiteConfig.ts';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { TwilightBackdrop } from './components/TwilightBackdrop.tsx';
import { CustomScriptExecutor } from './components/CustomScriptExecutor.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { OPEN_COMMAND_PALETTE_EVENT } from './utils/commandPaletteEvent.ts';
import { detectActiveHoliday, type HolidayId } from './utils/holidayDetector.ts';

import {
  BlogView,
  ContestsView,
  HomeView,
  ProblemsView,
  PvpHubView,
  UsersView,
} from './routes/publicRoutes.ts';

const CommandPalette = lazy(() =>
  import('./components/CommandPalette.tsx').then((m) => ({ default: m.CommandPalette }))
);
const ActivePvpFloatingCard = lazy(() =>
  import('./components/ActivePvpFloatingCard.tsx').then((m) => ({ default: m.ActivePvpFloatingCard }))
);
const PvpReadyCheckModal = lazy(() =>
  import('./components/PvpReadyCheckModal.tsx').then((m) => ({ default: m.PvpReadyCheckModal }))
);
const FloatingChatWidget = lazy(() =>
  import('./components/FloatingChatWidget.tsx').then((m) => ({ default: m.FloatingChatWidget }))
);
const FloatingContestTracker = lazy(() =>
  import('./components/FloatingContestTracker.tsx').then((m) => ({
    default: m.FloatingContestTracker,
  }))
);
const HolidayEffectsOverlay = lazy(() =>
  import('./components/HolidayEffectsOverlay.tsx').then((m) => ({
    default: m.HolidayEffectsOverlay,
  }))
);

const ProblemDetailView = lazy(() =>
  import('./views/ProblemDetailView.tsx').then((m) => ({ default: m.ProblemDetailView }))
);
const SubmissionsView = lazy(() =>
  import('./views/SubmissionsView.tsx').then((m) => ({ default: m.SubmissionsView }))
);
const SubmissionDetailView = lazy(() =>
  import('./views/SubmissionDetailView.tsx').then((m) => ({ default: m.SubmissionDetailView }))
);
const JudgeStatusView = lazy(() =>
  import('./views/JudgeStatusView.tsx').then((m) => ({ default: m.JudgeStatusView }))
);
const ContestDetailView = lazy(() =>
  import('./views/ContestDetailView.tsx').then((m) => ({ default: m.ContestDetailView }))
);
const CreateContestView = lazy(() =>
  import('./views/CreateContestView.tsx').then((m) => ({ default: m.CreateContestView }))
);
const ProfileView = lazy(() =>
  import('./views/ProfileView.tsx').then((m) => ({ default: m.ProfileView }))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView.tsx').then((m) => ({ default: m.SettingsView }))
);
const OrganizationsView = lazy(() =>
  import('./views/OrganizationsView.tsx').then((m) => ({ default: m.OrganizationsView }))
);
const OrganizationDetailView = lazy(() =>
  import('./views/OrganizationDetailView.tsx').then((m) => ({ default: m.OrganizationDetailView }))
);
const BlogPostDetailView = lazy(() =>
  import('./views/BlogPostDetailView.tsx').then((m) => ({ default: m.BlogPostDetailView }))
);
const BlogEditorView = lazy(() =>
  import('./views/BlogEditorView.tsx').then((m) => ({ default: m.BlogEditorView }))
);
const LoginView = lazy(() =>
  import('./views/LoginView.tsx').then((m) => ({ default: m.LoginView }))
);
const AboutView = lazy(() =>
  import('./views/AboutView.tsx').then((m) => ({ default: m.AboutView }))
);
const AdminView = lazy(() =>
  import('./views/AdminView.tsx').then((m) => ({ default: m.AdminView }))
);
const LiveIdeView = lazy(() =>
  import('./views/LiveIdeView.tsx').then((m) => ({ default: m.LiveIdeView }))
);
const ProblemDataEditorView = lazy(() =>
  import('./views/ProblemDataEditorView.tsx').then((m) => ({ default: m.ProblemDataEditorView }))
);
const AdminProblemEditView = lazy(() =>
  import('./views/AdminProblemEditView.tsx').then((m) => ({ default: m.AdminProblemEditView }))
);
const PvpMatchView = lazy(() =>
  import('./views/PvpMatchView.tsx').then((m) => ({ default: m.PvpMatchView }))
);
const ChatView = lazy(() =>
  import('./views/ChatView.tsx').then((m) => ({ default: m.ChatView }))
);
const MediaVaultView = lazy(() =>
  import('./views/MediaVaultView.tsx').then((m) => ({ default: m.MediaVaultView }))
);

const UserPreferencesSync: React.FC = () => {
  const { user } = useAuth();
  const { setTheme } = useTheme();

  useEffect(() => {
    const t = user?.site_theme;
    if (t === 'light' || t === 'dark' || t === 'system') {
      setTheme(t as ThemeMode);
    }
  }, [user?.site_theme, setTheme]);

  return null;
};

const RouteFallback: React.FC = () => (
  <div className="min-h-[70vh] py-8 space-y-4 animate-pulse" aria-busy="true" aria-label="Loading">
    <div className="h-10 w-64 rounded-xl tyyoj-glass" />
    <div className="h-36 rounded-2xl tyyoj-glass" />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="h-44 rounded-2xl tyyoj-glass" />
      <div className="h-44 rounded-2xl tyyoj-glass" />
    </div>
  </div>
);

const LazyCommandPaletteMount: React.FC = () => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const activate = (retriggerEvent?: boolean) => {
      setMounted(true);
      if (retriggerEvent) {
        window.setTimeout(() => window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT)), 40);
      }
    };
    const onOpenEvent = () => activate(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        activate(true);
      }
    };
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent, { once: true });
    window.addEventListener('keydown', onKeyDown, { once: true });
    return () => {
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <CommandPalette />
    </Suspense>
  );
};

const AppShell: React.FC = () => {
  const { token, user } = useAuth();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!token) return undefined;
    let disposed = false;
    let cleanup: (() => void) | undefined;

    void import('./utils/realtime.ts').then(({ getRealtimeSocket }) => {
      if (disposed) return;
      const socket = getRealtimeSocket(token);
      const refresh = () => {
        void queryClient.cancelQueries();
        queryClient.clear();
        if (!/^\/(?:wp-admin|admin|liveide|settings)(?:\/|$)/.test(window.location.pathname)) {
          setRevision((n) => n + 1);
        }
      };
      const events = [
        'contest_membership_changed',
        'problem_access_changed',
        'entity_shortname_changed',
      ];
      for (const event of events) socket.on(event, refresh);
      socket.io.on('reconnect', refresh);
      cleanup = () => {
        for (const event of events) socket.off(event, refresh);
        socket.io.off('reconnect', refresh);
      };
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [token]);
  const location = useLocation();
  const isLiveIde = location.pathname === '/liveide';
  const { siteConfig } = useSiteConfig();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const short = siteConfig.site_short_name || siteConfig.site_name;
    const path = location.pathname;
    if (path === '/') {
      document.title = `${siteConfig.site_name}${siteConfig.tagline ? ` — ${siteConfig.tagline}` : ''}`;
    } else if (path === '/problems') {
      document.title = `Problems — ${short}`;
    } else if (path === '/contests') {
      document.title = `Contests — ${short}`;
    } else if (path === '/ranking' || path === '/rankings' || path === '/leaderboard' || path === '/users') {
      document.title = `Leaderboard — ${short}`;
    } else if (path === '/blog') {
      document.title = `Blog — ${short}`;
    } else if (path === '/organizations') {
      document.title = `Organizations — ${short}`;
    } else if (path === '/pvp') {
      document.title = `PvP Arena — ${short}`;
    } else if (path === '/about') {
      document.title = `About — ${short}`;
    } else if (path === '/faq') {
      document.title = `FAQ — ${short}`;
    } else if (path === '/terms') {
      document.title = `Terms — ${short}`;
    }
    if (siteConfig.public_base_url) {
      const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (canonical) {
        canonical.href = `${siteConfig.public_base_url.replace(/\/+$/, '')}${path === '/' ? '/' : path}`;
      }
    }
  }, [location.pathname, siteConfig]);

  return (
    <div className="relative z-0 flex-1 flex flex-col min-h-screen w-full overflow-x-clip text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Navbar />
      <main
        className={
          isLiveIde
            ? 'flex-1 min-w-0 w-full'
            : 'flex-1 min-w-0 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6'
        }
      >
        <Suspense fallback={<RouteFallback />}>
          <Routes key={/^\/(admin|posts)(\/|$)/.test(location.pathname)?'editor':revision+location.pathname+location.search}>
            <Route path="/" element={<HomeView />} />
            <Route path="/problems" element={<ProblemsView />} />
            <Route path="/problem/:code" element={<ProblemDetailView />} />
            <Route path="/contest/:key/problem/:code" element={<ProblemDetailView />} />
            <Route path="/submissions" element={<SubmissionsView />} />
            <Route path="/submission/:id" element={<SubmissionDetailView />} />
            <Route path="/:problemCode/submission/:hash" element={<SubmissionDetailView />} />
            <Route path="/status" element={<JudgeStatusView />} />
            <Route path="/contests" element={<ContestsView />} />
            <Route
              path="/contests/create"
              element={
                <ProtectedRoute>
                  <CreateContestView />
                </ProtectedRoute>
              }
            />
            <Route path="/contest/:key" element={<ContestDetailView />} />
            <Route path="/rankings" element={<UsersView />} />
            <Route path="/ranking" element={<UsersView />} />
            <Route path="/leaderboard" element={<UsersView />} />
            <Route path="/users" element={<UsersView />} />
            <Route path="/user/:username" element={<ProfileView />} />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <SettingsView />
                </ProtectedRoute>
              }
            />
            <Route path="/organizations" element={<OrganizationsView />} />
            <Route path="/organization/:slug" element={<OrganizationDetailView />} />
            <Route path="/organizations/:slug" element={<OrganizationDetailView />} />
            <Route path="/blog" element={<BlogView />} />
            <Route path="/blog/:slug" element={<BlogPostDetailView />} />
            <Route
              path="/posts/new"
              element={
                <ProtectedRoute>
                  <BlogEditorView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/posts/:slug/edit"
              element={
                <ProtectedRoute>
                  <BlogEditorView />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<LoginView />} />
            <Route path="/register" element={<LoginView />} />
            <Route path="/about" element={<AboutView />} />
            <Route path="/faq" element={<AboutView />} />
            <Route path="/terms" element={<AboutView />} />
            <Route path="/liveide" element={<LiveIdeView />} />
            <Route path="/pvp" element={<PvpHubView />} />
            <Route
              path="/pvp/match/:matchId"
              element={
                <ProtectedRoute>
                  <PvpMatchView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chat"
              element={
                <ProtectedRoute>
                  <ChatView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/media"
              element={
                <ProtectedRoute>
                  <MediaVaultView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdminAccess>
                  <AdminView key="admin-default" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/media"
              element={
                <ProtectedRoute requireAdminAccess>
                  <AdminView key="admin-media" initialTab="media" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute requireAdminAccess>
                  <AdminView key="admin-audit-logs" initialTab="audit_logs" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/problems/:code"
              element={
                <ProtectedRoute>
                  <AdminProblemEditView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/problems/:code/data"
              element={
                <ProtectedRoute>
                  <ProblemDataEditorView />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <HolidayHost />
      {token && user && (
        <Suspense fallback={null}>
          <FloatingContestTracker />
          {siteConfig.features.chat && <FloatingChatWidget />}
          {siteConfig.features.pvp && (
            <>
              <ActivePvpFloatingCard />
              <PvpReadyCheckModal />
            </>
          )}
        </Suspense>
      )}
    </div>
  );
};

const HolidayHost: React.FC = () => {
  const { user } = useAuth();
  const [previewId, setPreviewId] = useState<HolidayId | null>(null);
  const [toggleOverride, setToggleOverride] = useState<boolean | null>(null);
  const [storedEnabled] = useState<boolean>(() => {
    try {
      const cached = localStorage.getItem('tyyoj_holiday_effects_enabled');
      return cached === null ? true : cached === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const onPreview = (ev: Event) => {
      const detail = (ev as CustomEvent<HolidayId | null>).detail;
      setPreviewId(detail || null);
    };
    const onToggle = (ev: Event) => {
      const detail = (ev as CustomEvent<boolean>).detail;
      setToggleOverride(Boolean(detail));
    };
    window.addEventListener('tyyoj:holiday-preview', onPreview);
    window.addEventListener('tyyoj:holiday-toggle', onToggle);
    return () => {
      window.removeEventListener('tyyoj:holiday-preview', onPreview);
      window.removeEventListener('tyyoj:holiday-toggle', onToggle);
    };
  }, []);

  const enabled =
    toggleOverride ??
    (typeof user?.holiday_effects_enabled === 'boolean'
      ? user.holiday_effects_enabled
      : storedEnabled);
  const detected = enabled ? detectActiveHoliday(new Date(), user?.timezone || 'Asia/Ho_Chi_Minh') : null;
  const activeHolidayId = previewId ?? detected?.id ?? null;
  if (!activeHolidayId) return null;

  return (
    <Suspense fallback={null}>
      <HolidayEffectsOverlay holidayId={activeHolidayId} isPreview={Boolean(previewId)} />
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <SiteConfigProvider>
        <ThemeProvider>
          <AuthProvider>
            <LanguageProvider>
              <UserPreferencesSync />
              <BrowserRouter>
                <TwilightBackdrop />
                <CustomScriptExecutor />
                <LazyCommandPaletteMount />
                <AppShell />
              </BrowserRouter>
            </LanguageProvider>
          </AuthProvider>
        </ThemeProvider>
      </SiteConfigProvider>
    </QueryClientProvider>
  );
};

export default App;
