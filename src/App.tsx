import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './utils/realtime.ts';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider, useTheme, ThemeMode } from './context/ThemeContext.tsx';
import { LanguageProvider } from './context/I18nContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { CustomScriptExecutor } from './components/CustomScriptExecutor.tsx';
import { HomeView } from './views/HomeView.tsx';
import { ProblemsView } from './views/ProblemsView.tsx';
import { ProblemDetailView } from './views/ProblemDetailView.tsx';
import { SubmissionsView } from './views/SubmissionsView.tsx';
import { JudgeStatusView } from './views/JudgeStatusView.tsx';
import { ContestsView } from './views/ContestsView.tsx';
import { UsersView } from './views/UsersView.tsx';
import { ProfileView } from './views/ProfileView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { OrganizationsView } from './views/OrganizationsView.tsx';
import { OrganizationDetailView } from './views/OrganizationDetailView.tsx';
import { BlogView } from './views/BlogView.tsx';
import { LoginView } from './views/LoginView.tsx';
import { AboutView } from './views/AboutView.tsx';
import { AdminView } from './views/AdminView.tsx';
import { LiveIdeView } from './views/LiveIdeView.tsx';
import { ProblemDataEditorView } from './views/ProblemDataEditorView.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';

const UserPreferencesSync: React.FC = () => {
  const { user } = useAuth();
  const { setTheme } = useTheme();

  useEffect(() => {
    const t = user?.site_theme;
    if (t === 'light' || t === 'dark' || t === 'system') {
      setTheme(t as ThemeMode);
    }
  }, [user?.site_theme]);

  return null;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <LanguageProvider>
            <UserPreferencesSync />
            <BrowserRouter>
              <CustomScriptExecutor />
              <div className="flex-1 flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
              <Navbar />
              <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4">
                <Routes>
                  <Route path="/" element={<HomeView />} />
                  <Route path="/problems" element={<ProblemsView />} />
                  <Route path="/problem/:code" element={<ProblemDetailView />} />
                  <Route path="/submissions" element={<SubmissionsView />} />
                  <Route path="/submission/:id" element={<SubmissionsView />} />
                  <Route path="/status" element={<JudgeStatusView />} />
                  <Route path="/contests" element={<ContestsView />} />
                  <Route path="/rankings" element={<UsersView />} />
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
                  <Route path="/login" element={<LoginView />} />
                  <Route path="/about" element={<AboutView />} />
                  <Route path="/liveide" element={<LiveIdeView />} />
                  <Route path="/admin" element={<AdminView />} />
                  <Route
                    path="/admin/problems/:code/data"
                    element={
                      <ProtectedRoute requiredAnyPerms={['edit_all_problem', 'edit_own_problem']}>
                        <ProblemDataEditorView />
                      </ProtectedRoute>
                    }
                  />
                  {/* Catch-all route mapping any other URL to Home */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </BrowserRouter>
        </LanguageProvider>
      </AuthProvider>
    </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
