import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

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

  useEffect(() => {
    if (!token || !user) return;
    if (!user.custom_script_enabled || !user.custom_script?.trim()) return;
    if (isSensitiveRoute(pathname)) return;

    try {
      const runner = new Function(user.custom_script);
      runner();
    } catch (err) {
      console.error('[TYYOJ Custom Script Error]', err);
    }
  }, [token, user?.custom_script_enabled, user?.custom_script, pathname]);

  return null;
};
