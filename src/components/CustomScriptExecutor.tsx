/**
 * @file Isolated executor running user-configured custom JavaScript inside an
 * opaque-origin sandboxed `<iframe sandbox="allow-scripts">` outside sensitive routes.
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const SENSITIVE_ROUTE_PREFIXES = ['/admin', '/settings', '/login', '/register'];

function isSensitiveRoute(pathname: string): boolean {
  return SENSITIVE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Mounts an opaque-origin `<iframe sandbox="allow-scripts">` outside sensitive
 * routes and dispatches the user's enabled script via `postMessage`.
 */
export const CustomScriptExecutor: React.FC = () => {
  const { token, user } = useAuth();
  const { pathname } = useLocation();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const loadedRef = useRef(false);

  const scriptEnabled = Boolean(user?.custom_script_enabled);
  const scriptCode = user?.custom_script || '';
  const shouldRun = Boolean(token && scriptEnabled && scriptCode.trim() && !isSensitiveRoute(pathname));

  const dispatchScript = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !loadedRef.current || !shouldRun) return;
    win.postMessage({ type: 'TYYOJ_EXEC_CUSTOM_SCRIPT', code: scriptCode }, '*');
  }, [scriptCode, shouldRun]);

  useEffect(() => {
    if (shouldRun) {
      dispatchScript();
    } else {
      loadedRef.current = false;
    }
  }, [shouldRun, dispatchScript, pathname]);

  if (!shouldRun) {
    return null;
  }

  return (
    <iframe
      ref={iframeRef}
      title="TYYOJ Custom Script Sandbox"
      src="/custom-script-sandbox.html"
      sandbox="allow-scripts"
      aria-hidden="true"
      className="hidden"
      onLoad={() => {
        loadedRef.current = true;
        dispatchScript();
      }}
    />
  );
};
