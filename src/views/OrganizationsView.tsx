import React, { useEffect, useState, useCallback } from 'react';
import { Building2, Users, BookOpen, Trophy, Plus, Shield, Globe } from 'lucide-react';
import { TranslationModal } from '../components/TranslationModal';
import { useAuth } from '../context/AuthContext';
import { useI18n, Language } from '../context/I18nContext';

interface Organization {
  id: number;
  slug: string;
  name: string;
  about: string;
  max_members: number;
  max_problems?: number;
}

export const OrganizationsView: React.FC = () => {
  const { token, user, hasPermission } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [itemLang, setItemLang] = useState<Language>(globalLang);
  const [editingOrgSlug, setEditingOrgSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const canTranslate = user && (user.is_superuser || user.is_staff);

  const fetchOrgs = useCallback((targetLang: Language) => {
    setLoading(true);
    fetch(`/api/v2/organizations?lang=${targetLang}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setOrgs(d.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchOrgs(itemLang);
  }, [fetchOrgs, itemLang]);

  return (
    <div className="space-y-6 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-rose-500" />
            {t('orgs.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('orgs.subtitle')}
          </p>
        </div>

        {/* Language Switcher Pills */}
        <div className="flex items-center p-1 bg-slate-100 dark:bg-zinc-800/80 rounded-xl border border-slate-200 dark:border-zinc-700/60">
          <button
            onClick={() => setItemLang('vi')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              itemLang === 'vi'
                ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            🇻🇳 Tiếng Việt
          </button>
          <button
            onClick={() => setItemLang('en')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              itemLang === 'en'
                ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            🇬🇧 English
          </button>
        </div>
      </div>

      {/* Purpose Guide for Organizations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-rose-600 dark:text-rose-400 font-semibold block">Team &amp; Classroom Training</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Organizations enable schools and clubs to curate tailored problem collections, organize group training, and track student solving progress.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-amber-600 dark:text-amber-400 font-semibold block">Private Group Contests</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Host closed selection rounds and team practice competitions with custom leaderboards, frozen scoreboards, and penalty settings.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-emerald-600 dark:text-emerald-400 font-semibold block">Shared Problem Banks</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Curators can create organization-private challenges with testcase manifests, preparing competitors before problems enter the public archive.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {loading ? (
          <div className="col-span-2 py-12 text-center text-slate-400 dark:text-zinc-500 text-sm">Loading organizations...</div>
        ) : orgs.length === 0 ? (
          <div className="col-span-2 py-12 text-center text-slate-400 dark:text-zinc-500 text-sm">No organizations registered yet.</div>
        ) : (
          orgs.map((org) => (
            <div key={org.slug} className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 space-y-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100">{org.name}</h3>
                  <span className="font-mono text-xs text-rose-600 dark:text-rose-400">@{org.slug}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700">
                    {org.max_members} {t('orgs.members')}
                  </span>
                  {canTranslate && (
                    <button
                      onClick={() => setEditingOrgSlug(org.slug)}
                      className="p-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                      title={t('translations.manage')}
                    >
                      <Globe className="w-3.5 h-3.5 text-rose-500" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{org.about || 'Academic and competitive programming organization.'}</p>
              <div className="pt-2 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between text-xs text-slate-500">
                <span>Quota: {org.max_problems ?? 50} private problems</span>
                <button
                  disabled={!token}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-medium transition disabled:opacity-40 cursor-pointer"
                >
                  {token ? t('orgs.join') : t('auth.signin')}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Translation Modal */}
      {editingOrgSlug && (
        <TranslationModal
          isOpen={!!editingOrgSlug}
          onClose={() => setEditingOrgSlug(null)}
          entityType="organization"
          entityId={editingOrgSlug}
          initialLang={itemLang}
          onSuccess={() => fetchOrgs(itemLang)}
        />
      )}
    </div>
  );
};
