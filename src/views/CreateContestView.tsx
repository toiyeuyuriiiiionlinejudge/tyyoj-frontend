/**
 * @file Authorized contest creation route (/contests/create) wrapping the contest editor.
 */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { WpAdminContestEditor } from '../components/WpAdminContestEditor';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';

export const CreateContestView: React.FC = () => {
  const navigate = useNavigate();
  const { token, user, hasPermission } = useAuth();
  const { t } = useI18n();

  if (!token || !user) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-3">
        <Trophy className="w-10 h-10 text-amber-500 mx-auto" />
        <h1 className="text-xl font-bold">{t('contests.create_btn')}</h1>
        <p className="text-sm text-slate-500">Please sign in to create a contest.</p>
      </div>
    );
  }

  const isStaff = Boolean(
    user.is_staff ||
      user.is_superuser ||
      hasPermission('edit_all_contest') ||
      hasPermission('edit_own_contest')
  );

  return (
    <div className="space-y-4 py-6">
      {!isStaff && (
        <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
          Select an organization you administrate inside Section 6 when creating an organization-scoped contest. Site-wide public contests require curator or staff permissions.
        </div>
      )}
      <WpAdminContestEditor
        token={token}
        userEndpointMode={isStaff ? 'admin' : 'public'}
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
