/**
 * @file Standalone problem editor page (/admin/problems/:code) mounting WpAdminProblemEditor
 * with quick navigation to the problem statement view and test data / custom checker editor.
 */

import React, { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Database, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { WpAdminProblemEditor } from '../components/WpAdminProblemEditor';

export const AdminProblemEditView: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const { t } = useI18n();

  const justCreated = searchParams.get('created') === '1';
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  if (!code || !token) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4 text-center space-y-4">
        <div className="rounded-2xl tyyoj-glass p-8 text-sm text-slate-600 dark:text-slate-300">
          {t('problem.private_desc')}
        </div>
        <Link to="/problems" className="tyyoj-btn-secondary inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          <span>{t('problem.return_problems')}</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-12">
      <div className="rounded-2xl tyyoj-glass p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <Link
            to="/problems"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl tyyoj-glass-subtle text-slate-700 dark:text-slate-200 hover:border-pink-400/40 transition font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('problem.breadcrumb_problems')}</span>
          </Link>
          <span className="text-slate-400">/</span>
          <span className="font-mono font-bold text-pink-600 dark:text-pink-300">{code}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/problem/${encodeURIComponent(code)}`}
            className="tyyoj-btn-secondary text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{t('wpadmin.view_problem')}</span>
          </Link>
          <Link
            to={`/admin/problems/${encodeURIComponent(code)}/data`}
            className="tyyoj-btn-primary text-xs"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{t('wpadmin.edit_test_data')}</span>
          </Link>
        </div>
      </div>

      {justCreated && !savedBanner && (
        <div className="rounded-2xl px-4 py-3 border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-200 text-sm flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t('wpadmin.redirected_editor_banner')}</span>
        </div>
      )}

      {savedBanner && (
        <div className="rounded-2xl px-4 py-3 border border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-200 text-sm flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      <WpAdminProblemEditor
        key={code}
        editCode={code}
        token={token}
        currentUsername={user?.username}
        onCancel={() => navigate('/problems')}
        onSaved={(message,next) => {setSavedBanner(message);if(next && next!==code)navigate(`/admin/problems/${next}`,{replace:true});}}
      />
    </div>
  );
};
