/**
 * @file Client bootstrap mounting `<App />`, preloading active locale dictionary
 * and initial public route chunk, and loading self-hosted UI fonts.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/playfair-display/500.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import './index.css';
import App from './App.tsx';
import { preloadLocale, resolveInitialLocale } from './context/useI18n.ts';
import { preloadPublicRoute } from './routes/publicRoutes.ts';

void Promise.all([
  preloadLocale(resolveInitialLocale()),
  preloadPublicRoute(typeof window !== 'undefined' ? window.location.pathname : '/'),
]).finally(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
