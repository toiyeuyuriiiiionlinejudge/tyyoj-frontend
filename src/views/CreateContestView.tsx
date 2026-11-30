/**
 * @file Authorized contest creation route (/contests/create) wrapping the contest editor.
 */

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, Trophy } from 'lucide-react';
import { WpAdminContestEditor } from '../components/WpAdminContestEditor';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { hasAnyEffectivePermission, isGlobalAdmin } from '../utils/permissions';

export const CreateContestView: React.FC = () => {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const { t } = useI18n();
  const [hasAdminOrg, setHasAdminOrg] = useState<boolean>(false);
  const [checkedToken, setCheckedToken] = useState<string | null>(null);

  const canCreateSitewide = Boolean(
    token &&
      user &&
      (isGlobalAdmin(user) ||
        hasAnyEffectivePermission(user, ['edit_all_contest', 'edit_own_contest']))
  );
  const checkingOrg = Boolean(token && user && !canCreateSitewide && checkedToken !== token);

  useEffect(() => {
    if (!token || !user || canCreateSitewide) {
      return;
    }
    let active = true;
    fetch('/api/v2/organizations', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        const list = Array.isArray(d?.data) ? d.data : [];
        setHasAdminOrg(
          list.some((o: { is_org_admin?: boolean; can_create_contest?: boolean }) =>
            Boolean(o?.is_org_admin || o?.can_create_contest)
          )
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckedToken(token);
      });
    return () => {
      active = false;
    };
  }, [token, user, canCreateSitewide]);

  if (!token || !user) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-3">
        <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
        <h1 className="text-xl font-bold">{t('contests.create_btn')}</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          {t('auth.forbidden_desc')}
        </p>
      </div>
    );
  }

  if (checkingOrg) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500" />
      </div>
    );
  }

  if (!canCreateSitewide && !hasAdminOrg) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 mb-6">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-zinc-100 mb-3">
          {t('auth.forbidden_title')}
        </h1>
        <p className="text-slate-600 dark:text-zinc-400 mb-8 max-w-md mx-auto">
          {t('contest.create_forbidden')}
        </p>
        <Link
          to="/contests"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> {t('contests.title')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4 py-6">
      {!canCreateSitewide && (
        <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
          {t('contest.create_forbidden')}
        </div>
      )}
      <WpAdminContestEditor
        token={token}
        userEndpointMode={canCreateSitewide ? 'admin' : 'public'}
        currentUsername={user.username}
        onCancel={() => navigate('/contests')}
        onSaved={(_msg, _mode, savedKey) => {
          if (savedKey) {
            navigate(`/contest/${savedKey}`);
          } else {
            navigate('/contests');
          }
        }}
      />
    </div>
  );
};
