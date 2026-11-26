import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const SENSITIVE_ROUTE_PREFIXES = ['/admin', '/settings', '/login', '/register'];

function isSensitiveRoute(pathname: string): boolean {
  return SENSITIVE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Safely runs the authenticated user's own custom script strictly on non-sensitive routes.
 */
export const CustomScriptExecutor: React.FC = () => {
  const { token, user } = useAuth();
  const { pathname } = useLocation();

  const scriptEnabled = Boolean(user?.custom_script_enabled);
  const scriptCode = user?.custom_script || '';

  useEffect(() => {
    if (!token || !scriptEnabled || !scriptCode.trim()) return;
    if (isSensitiveRoute(pathname)) return;

    try {
      const runner = new Function(scriptCode);
      runner();
    } catch (err) {
      console.error('[TYYOJ Custom Script Error]', err);
    }
  }, [token, scriptEnabled, scriptCode, pathname]);

  return null;
};
