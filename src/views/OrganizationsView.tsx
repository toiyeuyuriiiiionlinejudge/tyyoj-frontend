/**
 * @file Organization directory (/organizations) in Scenic Twilight Glass with search and open join.
 */

import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Users,
  BookOpen,
  Globe,
  Search,
  CheckCircle2,
  Clock,
  Lock,
  Unlock,
  ArrowRight,
  EyeOff,
} from 'lucide-react';
import { TranslationModal } from '../components/TranslationModal';
import { MathMarkdown } from '../components/MathMarkdown';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { hasAnyEffectivePermission, isGlobalAdmin } from '../utils/permissions';

interface OrganizationItem {
  id: number;
  slug: string;
  name: string;
  short_name: string;
  about: string;
  logo_override_image: string;
  is_open: boolean;
  is_unlisted: boolean;
  max_size: number | null;
  max_members: number;
  max_problems?: number;
  member_count: number;
  problem_count: number;
  is_member: boolean;
  is_org_admin: boolean;
  has_pending_request: boolean;
  is_authenticated?: boolean;
  can_manage?: boolean;
  can_manage_translations?: boolean;
}

export const OrganizationsView: React.FC = () => {
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [orgs, setOrgs] = useState<OrganizationItem[]>([]);
  const [search, setSearch] = useState('');
  const [editingOrgSlug, setEditingOrgSlug] = useState<string | null>(null);
  const [joiningSlug, setJoiningSlug] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const canTranslateOrg = (org: OrganizationItem) =>
    Boolean(
      token &&
        user &&
        (org.can_manage_translations ||
          org.can_manage ||
          org.is_org_admin ||
          isGlobalAdmin(user) ||
          hasAnyEffectivePermission(user, ['edit_all_organization', 'manage_organization'])),
    );

  const refreshOrgs = useCallback(
    async (targetLang: 'vi' | 'en', query: string) => {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const params = new URLSearchParams({ lang: targetLang });
      if (query.trim()) params.set('search', query.trim());

      try {
        const r = await fetch(`/api/v2/organizations?${params.toString()}`, { headers });
        const d = await r.json();
        if (d.data) setOrgs(d.data);
      } catch {
        // ignore network error
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const params = new URLSearchParams({ lang: globalLang });
    if (search.trim()) params.set('search', search.trim());

    fetch(`/api/v2/organizations?${params.toString()}`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.data) setOrgs(d.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, globalLang, search]);

  const handleQuickJoin = async (org: OrganizationItem) => {
    if (!token) return;
    setJoiningSlug(org.slug);
    try {
      const res = await fetch(`/api/v2/organization/${org.slug}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const d = await res.json();
      if (res.ok) {
        setToastMsg(d.message || t('orgs.join_success'));
        setTimeout(() => setToastMsg(null), 3000);
        await refreshOrgs(globalLang, search);
      } else {
        setToastMsg(d.error || t('orgs.join_failed'));
        setTimeout(() => setToastMsg(null), 3500);
      }
    } finally {
      setJoiningSlug(null);
    }
  };

  return (
    <div className="space-y-6 py-4 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
            <span>{t('orgs.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('orgs.subtitle')}</p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('orgs.search_placeholder')}
              className="tyyoj-input pl-9 pr-3 w-56 max-w-full text-xs"
            />
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {toastMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="p-4 rounded-2xl tyyoj-glass border-t-2 border-t-pink-400 space-y-1.5">
          <strong className="text-pink-700 dark:text-pink-300 font-semibold block">
            {t('orgs.guide_1_title')}
          </strong>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t('orgs.guide_1_desc')}</p>
        </div>
        <div className="p-4 rounded-2xl tyyoj-glass border-t-2 border-t-amber-400 space-y-1.5">
          <strong className="text-amber-700 dark:text-amber-300 font-semibold block">
            {t('orgs.guide_2_title')}
          </strong>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t('orgs.guide_2_desc')}</p>
        </div>
        <div className="p-4 rounded-2xl tyyoj-glass border-t-2 border-t-emerald-400 space-y-1.5">
          <strong className="text-emerald-700 dark:text-emerald-300 font-semibold block">
            {t('orgs.guide_3_title')}
          </strong>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t('orgs.guide_3_desc')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {loading ? (
          <div className="md:col-span-2 py-12 text-center text-slate-500 dark:text-slate-400 text-sm">
            {t('orgs.loading')}
          </div>
        ) : orgs.length === 0 ? (
          <div className="md:col-span-2 py-12 text-center rounded-2xl tyyoj-glass text-slate-500 dark:text-slate-400 text-sm">
            {t('orgs.empty')}
          </div>
        ) : (
          orgs.map((org) => {
            const logoSrc = org.logo_override_image?.trim() || '/logo.webp';
            return (
              <div
                key={org.slug}
                className="min-w-0 rounded-2xl tyyoj-glass p-6 flex flex-col justify-between gap-4 hover:border-pink-400/45 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={logoSrc}
                        alt={org.name}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-900/10 dark:border-white/15 shrink-0"
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/organization/${org.slug}`}
                          className="text-base font-bold text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition block truncate"
                        >
                          <span className="font-mono text-pink-600 dark:text-pink-300">
                            [{org.slug}]
                          </span>{' '}
                          - {org.name}
                        </Link>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {org.short_name && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 font-mono text-[10px] font-bold">
                              {org.short_name}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              org.is_open
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
                            }`}
                          >
                            {org.is_open ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                            {org.is_open ? t('orgs.open_badge') : t('orgs.approval_badge')}
                          </span>
                          {org.is_unlisted && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tyyoj-glass-subtle text-slate-600 dark:text-slate-300">
                              <EyeOff className="w-2.5 h-2.5" />
                              {t('orgs.unlisted_badge')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {canTranslateOrg(org) && (
                      <button
                        type="button"
                        onClick={() => setEditingOrgSlug(org.slug)}
                        className="p-1.5 rounded-lg tyyoj-glass-subtle text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer shrink-0"
                        title={t('translations.manage')}
                      >
                        <Globe className="w-3.5 h-3.5 text-pink-500" />
                      </button>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 prose dark:prose-invert max-w-none">
                    <MathMarkdown content={org.about || t('orgs.default_about')} />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums-meta">
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      {org.member_count}
                      {org.max_size ? `/${org.max_size}` : ''} {t('orgs.members')}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums-meta">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      {org.problem_count} {t('orgs.problems_count')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {org.is_member ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t('orgs.member_badge')}
                      </span>
                    ) : org.has_pending_request ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        {t('orgs.pending_badge')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!token || joiningSlug === org.slug}
                        onClick={() => handleQuickJoin(org)}
                        className="tyyoj-btn-secondary px-3 py-1.5 min-h-[32px] text-xs font-semibold"
                      >
                        {token
                          ? org.is_open
                            ? t('orgs.join')
                            : t('orgs.approval_badge')
                          : t('auth.signin')}
                      </button>
                    )}

                    <Link
                      to={`/organization/${org.slug}`}
                      className="tyyoj-btn-primary px-3 py-1.5 min-h-[32px] text-xs"
                    >
                      <span>{t('orgs.view_workspace')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {editingOrgSlug && (
        <TranslationModal
          isOpen={!!editingOrgSlug}
          onClose={() => setEditingOrgSlug(null)}
          entityType="organization"
          entityId={editingOrgSlug}
          initialLang={globalLang}
          onSuccess={() => refreshOrgs(globalLang, search)}
        />
      )}
    </div>
  );
};
