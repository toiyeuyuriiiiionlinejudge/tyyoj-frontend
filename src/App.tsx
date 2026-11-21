import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { HomeView } from './views/HomeView.tsx';
import { ProblemsView } from './views/ProblemsView.tsx';
import { ProblemDetailView } from './views/ProblemDetailView.tsx';
import { SubmissionsView } from './views/SubmissionsView.tsx';
import { ContestsView } from './views/ContestsView.tsx';
import { UsersView } from './views/UsersView.tsx';
import { LoginView } from './views/LoginView.tsx';
import { AboutView } from './views/AboutView.tsx';
import { AdminView } from './views/AdminView.tsx';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex flex-col min-h-screen">
          <Navbar />
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <Routes>
              <Route path="/" element={<HomeView />} />
              <Route path="/problems" element={<ProblemsView />} />
              <Route path="/problem/:code" element={<ProblemDetailView />} />
              <Route path="/submissions" element={<SubmissionsView />} />
              <Route path="/contests" element={<ContestsView />} />
              <Route path="/users" element={<UsersView />} />
              <Route path="/login" element={<LoginView />} />
              <Route path="/about" element={<AboutView />} />
              <Route path="/admin" element={<AdminView />} />
              {/* Catch-all route mapping any other legacy URL to Home / Parity view */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
