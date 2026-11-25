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
import { useAuth } from '../context/AuthContext';
import { useI18n, Language } from '../context/I18nContext';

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
}

export const OrganizationsView: React.FC = () => {
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [orgs, setOrgs] = useState<OrganizationItem[]>([]);
  const [itemLang, setItemLang] = useState<Language>(globalLang);
  const [search, setSearch] = useState('');
  const [editingOrgSlug, setEditingOrgSlug] = useState<string | null>(null);
  const [joiningSlug, setJoiningSlug] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const canTranslate = Boolean(user && (user.is_superuser || user.is_staff));

  const fetchOrgs = useCallback(
    (targetLang: Language, query: string) => {
      setLoading(true);
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const params = new URLSearchParams({ lang: targetLang });
      if (query.trim()) params.set('search', query.trim());

      fetch(`/api/v2/organizations?${params.toString()}`, { headers })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setOrgs(d.data);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    },
    [token]
  );

  useEffect(() => {
    fetchOrgs(itemLang, search);
  }, [fetchOrgs, itemLang, search]);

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
        setToastMsg(d.message || 'Success');
        setTimeout(() => setToastMsg(null), 3000);
        fetchOrgs(itemLang, search);
      } else {
        setToastMsg(d.error || 'Failed to join');
        setTimeout(() => setToastMsg(null), 3500);
      }
    } finally {
      setJoiningSlug(null);
    }
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-rose-500" />
            {t('orgs.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('orgs.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organizations..."
              className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div className="flex items-center p-1 bg-slate-100 dark:bg-zinc-800/80 rounded-xl border border-slate-200 dark:border-zinc-700/60">
            <button
              onClick={() => setItemLang('vi')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                itemLang === 'vi'
                  ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              Tiếng Việt
            </button>
            <button
              onClick={() => setItemLang('en')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                itemLang === 'en'
                  ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {toastMsg}
        </div>
      )}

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
            Host closed selection rounds and team practice competitions with custom leaderboards, frozen scoreboards, and short organization tags.
          </p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 shadow-sm space-y-1">
          <strong className="text-emerald-600 dark:text-emerald-400 font-semibold block">Shared Problem Banks</strong>
          <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
            Curators can create organization-private challenges with custom tags and testcases before problems enter the public archive.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {loading ? (
          <div className="col-span-2 py-12 text-center text-slate-400 dark:text-zinc-500 text-sm">
            Loading organizations...
          </div>
        ) : orgs.length === 0 ? (
          <div className="col-span-2 py-12 text-center text-slate-400 dark:text-zinc-500 text-sm">
            No organizations registered yet.
          </div>
        ) : (
          orgs.map((org) => {
            const logoSrc = org.logo_override_image?.trim() || '/logo.webp';
            return (
              <div
                key={org.slug}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 flex flex-col justify-between gap-4 shadow-sm hover:border-rose-500/40 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={logoSrc}
                        alt={org.name}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/organization/${org.slug}`}
                          className="text-base font-bold text-slate-900 dark:text-zinc-100 hover:text-rose-600 dark:hover:text-rose-400 transition block truncate"
                        >
                          <span className="font-mono text-rose-600 dark:text-rose-400">
                            [{org.slug}]
                          </span>{' '}
                          - {org.name}
                        </Link>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          {org.short_name && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-mono text-[10px] font-bold">
                              {org.short_name}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              org.is_open
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                            }`}
                          >
                            {org.is_open ? (
                              <Unlock className="w-2.5 h-2.5" />
                            ) : (
                              <Lock className="w-2.5 h-2.5" />
                            )}
                            {org.is_open ? t('orgs.open_badge') : t('orgs.approval_badge')}
                          </span>
                          {org.is_unlisted && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700">
                              <EyeOff className="w-2.5 h-2.5" />
                              {t('orgs.unlisted_badge')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {canTranslate && (
                      <button
                        onClick={() => setEditingOrgSlug(org.slug)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer shrink-0"
                        title={t('translations.manage')}
                      >
                        <Globe className="w-3.5 h-3.5 text-rose-500" />
                      </button>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-3 prose dark:prose-invert max-w-none">
                    <MathMarkdown
                      content={
                        org.about || 'Academic and competitive programming organization.'
                      }
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 text-slate-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Users className="w-3.5 h-3.5 text-indigo-500" />
                      {org.member_count}
                      {org.max_size ? `/${org.max_size}` : ''} {t('orgs.members')}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      {org.problem_count} {t('orgs.problems_count')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {org.is_member ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t('orgs.member_badge')}
                      </span>
                    ) : org.has_pending_request ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 font-semibold">
                        <Clock className="w-3.5 h-3.5" />
                        {t('orgs.pending_badge')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!token || joiningSlug === org.slug}
                        onClick={() => handleQuickJoin(org)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-semibold transition disabled:opacity-40 cursor-pointer"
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition"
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

      {/* Translation Modal */}
      {editingOrgSlug && (
        <TranslationModal
          isOpen={!!editingOrgSlug}
          onClose={() => setEditingOrgSlug(null)}
          entityType="organization"
          entityId={editingOrgSlug}
          initialLang={itemLang}
          onSuccess={() => fetchOrgs(itemLang, search)}
        />
      )}
    </div>
  );
};
