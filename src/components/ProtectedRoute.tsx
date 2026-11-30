/**
 * @file Role- and permission-based React Router guard blocking unauthorized views.
 */

import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import {
  canAccessAdminPanel,
  hasAnyEffectivePermission,
  hasEffectivePermission,
  isGlobalAdmin,
  isSiteOwner,
} from '../utils/permissions';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireStaff?: boolean;
  requireAdminAccess?: boolean;
  requireSuperuser?: boolean;
  requireOwner?: boolean;
  requiredPerm?: string;
  requiredAnyPerms?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireStaff = false,
  requireAdminAccess = false,
  requireSuperuser = false,
  requireOwner = false,
  requiredPerm,
  requiredAnyPerms,
}) => {
  const { user, token, isLoading } = useAuth();
  const { t } = useI18n();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
      </div>
    );
  }

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  const isAdminPanelDenied = requireAdminAccess && !canAccessAdminPanel(user);
  const isStaffDenied = requireStaff && !canAccessAdminPanel(user);
  const isSuperuserDenied = requireSuperuser && !isGlobalAdmin(user);
  const isOwnerDenied = requireOwner && !isSiteOwner(user);
  const isPermDenied = Boolean(requiredPerm && !hasEffectivePermission(user, requiredPerm));
  const isAnyPermDenied = Boolean(
    requiredAnyPerms &&
      requiredAnyPerms.length > 0 &&
      !hasAnyEffectivePermission(user, requiredAnyPerms)
  );

  if (
    isAdminPanelDenied ||
    isStaffDenied ||
    isSuperuserDenied ||
    isOwnerDenied ||
    isPermDenied ||
    isAnyPermDenied
  ) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-zinc-100 mb-3">
          {t('auth.forbidden_title')}
        </h1>
        <p className="text-slate-600 dark:text-zinc-400 mb-8 max-w-md mx-auto">
          {t('auth.forbidden_desc')}
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> {t('auth.return_dashboard')}
        </Link>
      </div>
    );
  }

  return <>{children}</>;
};
