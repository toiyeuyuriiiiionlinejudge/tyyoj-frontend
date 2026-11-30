/**
 * @file Organization workspace (/organization/:slug) with members, blogs, problems, and requests.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  Clock,
  Code2,
  CreditCard,
  Edit,
  FileText,
  Home,
  Lock,
  LogOut,
  Plus,
  Send,
  Shield,
  Tag,
  Trash2,
  Trophy,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { MartorMarkdownEditor } from '../components/MartorMarkdownEditor';
import {
  DifficultyRatingBadge,
  QUICK_RATING_VALUES,
  getRatingTier,
} from '../components/DifficultyRatingBadge';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { isGlobalAdmin } from '../utils/permissions';

type OrgTab = 'home' | 'users' | 'problems' | 'contests' | 'submissions' | 'tags';

interface OrgMemberRow {
  id: number;
  rank: number;
  username: string;
  avatar_url?: string;
  rating: number;
  points: number;
  joined_at: string;
  is_admin?: boolean;
}

interface OrgProblemRow {
  id: number;
  code: string;
  name: string;
  difficulty_rating?: number;
  difficulty_tier?: string;
  time_limit: number;
  memory_limit: number;
  points: number;
  is_organization_private?: boolean;
}

interface OrgContestRow {
  key: string;
  name: string;
  format: string;
  start_time: string;
  end_time: string;
}

interface OrgSubmissionRow {
  id: number;
  user: string;
  problem: string;
  language: string;
  verdict: string;
  points: number;
}

interface OrgBlogRow {
  id: number;
  title: string;
  content: string;
  author: string;
  created_at: string;
}

interface OrgJoinRequestRow {
  id: number;
  username: string;
  rating: number;
  status: string;
  message?: string;
}

interface OrgDetailData {
  id: number;
  slug: string;
  name: string;
  short_name: string;
  about: string;
  notice: string;
  logo_override_image: string;
  is_open: boolean;
  is_unlisted: boolean;
  max_size: number | null;
  member_count: number;
  creation_date: string;
  administrators: Array<{ id: number; username: string; display_rank: string; avatar_url?: string }>;
  recent_problems: Array<{
    code: string;
    name: string;
    points: number;
    difficulty_rating: number;
    difficulty_tier?: string;
    is_public: boolean;
    is_organization_private: boolean;
    created_at: string;
  }>;
  tags: Array<{ id: number; name: string; slug: string }>;
  paid_credit: number | null;
  current_consumed_credit: number | null;
  quota_grants: Array<{
    id: number;
    start_date: string;
    end_date: string;
    additional_problems: number;
    additional_storage_gb: number;
  }>;
  pending_request_count: number;
  is_authenticated?: boolean;
  is_member: boolean;
  is_org_admin: boolean;
  is_site_admin?: boolean;
  can_manage?: boolean;
  can_create_problem?: boolean;
  can_create_contest?: boolean;
  can_post_blog?: boolean;
  can_manage_tags?: boolean;
  can_manage_translations?: boolean;
  has_pending_request: boolean;
}

export const OrganizationDetailView: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();

  const [org, setOrg] = useState<OrgDetailData | null>(null);
  const [selectedTab, setSelectedTab] = useState<OrgTab>('home');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);

  // Tab datasets
  const [members, setMembers] = useState<OrgMemberRow[]>([]);
  const [problems, setProblems] = useState<OrgProblemRow[]>([]);
  const [contests, setContests] = useState<OrgContestRow[]>([]);
  const [submissions, setSubmissions] = useState<OrgSubmissionRow[]>([]);
  const [blogs, setBlogs] = useState<OrgBlogRow[]>([]);
  const [requests, setRequests] = useState<OrgJoinRequestRow[]>([]);

  // Join inputs
  const [joinCode, setJoinCode] = useState('');
  const [joinMsg, setJoinMsg] = useState('');

  // Tag & Admin manager inputs
  const [newTagName, setNewTagName] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [adminMutating, setAdminMutating] = useState(false);

  // Modals
  const [isCostModalOpen, setIsCostModalOpen] = useState(false);
  const [isRequestsModalOpen, setIsRequestsModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isBlogModalOpen, setIsBlogModalOpen] = useState(false);
  const [isCreateProblemOpen, setIsCreateProblemOpen] = useState(false);
  const [isCreateContestOpen, setIsCreateContestOpen] = useState(false);

  // Self-service Edit Organization state
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    short_name: '',
    about: '',
    notice: '',
    logo_override_image: '',
    is_open: false,
    is_unlisted: false,
    access_code: '',
  });

  // Blog composer state
  const [blogForm, setBlogForm] = useState({ title: '', content: '', slug: '' });

  // Org-scoped problem & contest creators
  const [probForm, setProbForm] = useState({
    code: '',
    name: '',
    description: '',
    points: 100,
    time_limit: 1.0,
    memory_limit: 65536,
    difficulty_rating: 800,
    is_public: false,
    is_organization_private: true,
  });

  const [contestForm, setContestForm] = useState(() => ({
    key: '',
    name: '',
    description: '',
    start_time: new Date().toISOString().slice(0, 16),
    end_time: new Date(Date.now() + 7200000).toISOString().slice(0, 16),
    format: 'tyyoj',
    is_private: true,
    is_rated: true,
  }));

  const isStaff = Boolean(token && user && (org?.is_site_admin || isGlobalAdmin(user)));
  const canViewOrgResources = Boolean(
    org && (org.is_member || org.is_org_admin || org.can_manage || isStaff)
  );
  const canManage = Boolean(token && user && org && (org.can_manage ?? (org.is_org_admin || isStaff)));
  const canCreateOrgProblem = Boolean(token && user && (org?.can_create_problem ?? canManage));
  const canCreateOrgContest = Boolean(token && user && (org?.can_create_contest ?? canManage));
  const canPostOrgBlog = Boolean(token && user && (org?.can_post_blog ?? canManage));
  const canManageOrgTags = Boolean(token && user && (org?.can_manage_tags ?? canManage));
  const activeTab: OrgTab =
    !canViewOrgResources && selectedTab !== 'home'
      ? 'home'
      : selectedTab === 'tags' && !canManageOrgTags
      ? 'home'
      : selectedTab;
  const setActiveTab = (tab: OrgTab) => setSelectedTab(tab);

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  };

  const getHeaders = useCallback(
    (json = true) => {
      const h: Record<string, string> = {};
      if (json) h['Content-Type'] = 'application/json';
      if (token) h['Authorization'] = `Bearer ${token}`;
      return h;
    },
    [token]
  );

  const loadOrganization = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v2/organization/${slug}?lang=${globalLang}`, {
        headers: getHeaders(false),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Organization not found');
      } else if (json.data) {
        const d = json.data;
        setOrg({
          ...d,
          administrators: Array.isArray(d.administrators) ? d.administrators : [],
          recent_problems: Array.isArray(d.recent_problems) ? d.recent_problems : [],
          tags: Array.isArray(d.tags) ? d.tags : [],
          quota_grants: Array.isArray(d.quota_grants) ? d.quota_grants : [],
        });
        setSettingsForm({
          name: d.name || '',
          short_name: d.short_name || '',
          about: d.about || '',
          notice: d.notice || '',
          logo_override_image: d.logo_override_image || '',
          is_open: Boolean(d.is_open),
          is_unlisted: Boolean(d.is_unlisted),
          access_code: '',
        });
      }
    } catch {
      setErrorMsg('Failed to load organization workspace');
    } finally {
      setLoading(false);
    }
  }, [slug, globalLang, getHeaders]);

  const loadTabData = useCallback(
    async (tab: OrgTab) => {
      if (!slug) return;
      if (tab !== 'home' && !canViewOrgResources) return;
      try {
        if (tab === 'home') {
          const res = await fetch(`/api/v2/organization/${slug}/blogs?lang=${globalLang}`, {
            headers: getHeaders(false),
          });
          if (res.ok) {
            const d = await res.json();
            if (Array.isArray(d.data)) setBlogs(d.data);
          }
        } else if (tab === 'users') {
          const res = await fetch(`/api/v2/organization/${slug}/members`, {
            headers: getHeaders(false),
          });
          if (res.ok) {
            const d = await res.json();
            if (Array.isArray(d.data)) setMembers(d.data);
          }
        } else if (tab === 'problems') {
          const res = await fetch(`/api/v2/organization/${slug}/problems?lang=${globalLang}`, {
            headers: getHeaders(false),
          });
          if (res.ok) {
            const d = await res.json();
            if (Array.isArray(d.data)) setProblems(d.data);
          }
        } else if (tab === 'contests') {
          const res = await fetch(`/api/v2/organization/${slug}/contests?lang=${globalLang}`, {
            headers: getHeaders(false),
          });
          if (res.ok) {
            const d = await res.json();
            if (Array.isArray(d.data)) setContests(d.data);
          }
        } else if (tab === 'submissions') {
          const res = await fetch(`/api/v2/organization/${slug}/submissions`, {
            headers: getHeaders(false),
          });
          if (res.ok) {
            const d = await res.json();
            if (Array.isArray(d.data)) setSubmissions(d.data);
          }
        }
      } catch {
        // Ignore transient tab fetch failures so the workspace shell remains interactive
      }
    },
    [slug, globalLang, getHeaders, canViewOrgResources]
  );

  useEffect(() => {
    if (!slug) return;
    let active = true;
    fetch(`/api/v2/organization/${slug}?lang=${globalLang}`, {
      headers: getHeaders(false),
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        setErrorMsg(null);
        if (!ok) {
          setErrorMsg(json.error || 'Organization not found');
        } else if (json.data) {
          const d = json.data;
          setOrg({
            ...d,
            administrators: Array.isArray(d.administrators) ? d.administrators : [],
            recent_problems: Array.isArray(d.recent_problems) ? d.recent_problems : [],
            tags: Array.isArray(d.tags) ? d.tags : [],
            quota_grants: Array.isArray(d.quota_grants) ? d.quota_grants : [],
          });
          setSettingsForm({
            name: d.name || '',
            short_name: d.short_name || '',
            about: d.about || '',
            notice: d.notice || '',
            logo_override_image: d.logo_override_image || '',
            is_open: Boolean(d.is_open),
            is_unlisted: Boolean(d.is_unlisted),
            access_code: '',
          });
        }
      })
      .catch(() => {
        if (active) setErrorMsg('Failed to load organization workspace');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, globalLang, getHeaders]);

  useEffect(() => {
    if (!slug) return;
    if (activeTab !== 'home' && !canViewOrgResources) return;
    let active = true;
    const url =
      activeTab === 'home'
        ? `/api/v2/organization/${slug}/blogs?lang=${globalLang}`
        : activeTab === 'users'
        ? `/api/v2/organization/${slug}/members`
        : activeTab === 'problems'
        ? `/api/v2/organization/${slug}/problems?lang=${globalLang}`
        : activeTab === 'contests'
        ? `/api/v2/organization/${slug}/contests?lang=${globalLang}`
        : activeTab === 'submissions'
        ? `/api/v2/organization/${slug}/submissions`
        : null;
    if (!url) return;

    fetch(url, { headers: getHeaders(false) })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (!active || !Array.isArray(d?.data)) return;
        if (activeTab === 'home') setBlogs(d.data);
        else if (activeTab === 'users') setMembers(d.data);
        else if (activeTab === 'problems') setProblems(d.data);
        else if (activeTab === 'contests') setContests(d.data);
        else if (activeTab === 'submissions') setSubmissions(d.data);
      })
      .catch(() => {
        // Ignore transient tab fetch failures so the workspace shell remains interactive
      });
    return () => {
      active = false;
    };
  }, [slug, activeTab, canViewOrgResources, globalLang, getHeaders]);

  const loadRequests = async () => {
    if (!slug || !token) return;
    const res = await fetch(`/api/v2/organization/${slug}/requests`, {
      headers: getHeaders(false),
    });
    const d = await res.json();
    if (d.data) setRequests(d.data);
  };

  const handleJoin = async () => {
    if (!slug || !token) return;
    const res = await fetch(`/api/v2/organization/${slug}/join`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ access_code: joinCode || undefined, message: joinMsg || undefined }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(d.message || 'Success');
      setJoinCode('');
      setJoinMsg('');
      loadOrganization();
    } else {
      notify(d.error || 'Failed to join', true);
    }
  };

  const handleLeave = async () => {
    if (!slug || !token) return;
    const res = await fetch(`/api/v2/organization/${slug}/leave`, {
      method: 'POST',
      headers: getHeaders(false),
    });
    const d = await res.json();
    if (res.ok) {
      notify(d.message || 'Left organization');
      setMembers([]);
      setProblems([]);
      setContests([]);
      setSubmissions([]);
      setActiveTab('home');
      loadOrganization();
    } else {
      notify(d.error || 'Cannot leave organization', true);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-slate-500 dark:text-zinc-400">
        Loading organization <span className="font-mono font-bold">@{slug}</span>...
      </div>
    );
  }

  if (errorMsg || !org) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <Building2 className="w-12 h-12 mx-auto text-rose-500 opacity-70" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
          Organization Not Found
        </h1>
        <p className="text-sm text-slate-500">{errorMsg}</p>
        <Link
          to="/organizations"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" /> {t('orgs.title')}
        </Link>
      </div>
    );
  }

  const logoSrc = org.logo_override_image?.trim() || '/logo.webp';
  const remainingCredit =
    org.paid_credit != null && org.current_consumed_credit != null
      ? org.paid_credit - org.current_consumed_credit
      : null;

  return (
    <div className="space-y-6 py-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-xs font-bold shadow-lg border ${
            toast.err
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-emerald-600 text-white border-emerald-500'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Top Header Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={logoSrc}
              alt={org.name}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-zinc-700 shadow-xs shrink-0"
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
                <span className="font-mono text-rose-600 dark:text-rose-400">
                  [{org.slug}]
                </span>
                <span>- {org.name}</span>
                {org.short_name && (
                  <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-xs font-mono font-bold">
                    {org.short_name}
                  </span>
                )}
              </h1>
              <div className="text-xs text-slate-500 dark:text-zinc-400 mt-1 flex items-center gap-2 flex-wrap">
                <span className="font-mono">{org.slug}</span>
                <span>•</span>
                <span>Organization</span>
                <span>•</span>
                <span className="font-mono">
                  {org.member_count}
                  {org.max_size ? `/${org.max_size}` : ''} {t('orgs.members')}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    org.is_open
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                  }`}
                >
                  {org.is_open ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                  {org.is_open ? t('orgs.open_badge') : t('orgs.approval_badge')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(canCreateOrgProblem || canCreateOrgContest) && (
              <>
                {canCreateOrgProblem && (
                  <button
                    type="button"
                    onClick={() => setIsCreateProblemOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('orgs.create_problem')}</span>
                  </button>
                )}
                {canCreateOrgContest && (
                  <button
                    type="button"
                    onClick={() => setIsCreateContestOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('orgs.create_contest')}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Sub-Navigation Tabs: visible strictly to approved members, org admins, and site staff */}
        {canViewOrgResources && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 dark:border-zinc-800 pt-4">
            {[
              { key: 'home' as OrgTab, label: t('orgs.tab_home'), icon: Home },
              { key: 'users' as OrgTab, label: t('orgs.tab_users'), icon: Users },
              { key: 'problems' as OrgTab, label: t('orgs.tab_problems'), icon: Code2 },
              { key: 'contests' as OrgTab, label: t('orgs.tab_contests'), icon: Trophy },
              { key: 'submissions' as OrgTab, label: t('orgs.tab_submissions'), icon: Send },
              ...(canManageOrgTags ? [{ key: 'tags' as OrgTab, label: t('orgs.tab_tags'), icon: Tag }] : []),
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* TAB 1: HOME (2-Column Layout) */}
      {activeTab === 'home' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Column */}
          <div className="lg:col-span-2 min-w-0 space-y-6">
            {org.notice && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-2 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{t('orgs.notice_banner')}</span>
                </div>
                <div className="prose dark:prose-invert max-w-none text-sm text-slate-800 dark:text-zinc-200">
                  <MathMarkdown content={org.notice} />
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 space-y-4 shadow-sm">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
                {t('orgs.about_section')} [{org.slug}] - {org.name}
              </h2>
              <div className="prose dark:prose-invert max-w-none text-sm text-slate-800 dark:text-zinc-200 leading-relaxed">
                <MathMarkdown
                  content={
                    org.about || 'No detailed description provided yet.'
                  }
                />
              </div>
            </div>

            {blogs.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 space-y-4 shadow-sm">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
                  {t('nav.blog')}
                </h2>
                <div className="space-y-4">
                  {blogs.map((b) => (
                    <div
                      key={b.id}
                      className="p-4 rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">
                          {b.title}
                        </h3>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {b.author} • {new Date(b.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="prose dark:prose-invert max-w-none text-xs text-slate-700 dark:text-zinc-300">
                        <MathMarkdown content={b.content} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar */}
          <div className="space-y-5">
            {/* CONTROLS Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
                {t('orgs.controls')}
              </h3>

              {!token ? (
                <Link
                  to="/login"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                >
                  <UserPlus className="w-4 h-4" />
                  {t('auth.signin')}
                </Link>
              ) : !org.is_member ? (
                org.has_pending_request ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold">
                    <Clock className="w-4 h-4" />
                    <span>{t('orgs.pending_badge')}</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      placeholder="Access code (if required)"
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                    />
                    {!org.is_open && (
                      <input
                        type="text"
                        value={joinMsg}
                        onChange={(e) => setJoinMsg(e.target.value)}
                        placeholder="Request message (optional)"
                        className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                      />
                    )}
                    <button
                      type="button"
                      onClick={handleJoin}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{t('orgs.join')}</span>
                    </button>
                  </div>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleLeave}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('orgs.leave')}</span>
                </button>
              )}

              {canManage && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsCostModalOpen(true)}
                    className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-indigo-500" />
                      {t('orgs.cost')}
                    </span>
                    {remainingCredit != null && (
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        {remainingCredit.toFixed(1)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      loadRequests();
                      setIsRequestsModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-amber-500" />
                      {t('orgs.view_requests')}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono text-[11px] font-bold">
                      {org.pending_request_count}
                    </span>
                  </button>

                  {canPostOrgBlog && (
                    <button
                      type="button"
                      onClick={() => setIsBlogModalOpen(true)}
                      className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-teal-500" />
                      {t('orgs.create_blog')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsSettingsModalOpen(true)}
                    className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                  >
                    <Edit className="w-4 h-4 text-rose-500" />
                    {t('orgs.edit_org')}
                  </button>

                  {isStaff && (
                    <Link
                      to={`/admin?tab=organizations&edit_org=${org.slug}`}
                      className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-zinc-800 hover:bg-slate-800 text-white text-xs font-bold transition"
                    >
                      <Shield className="w-4 h-4 text-rose-400" />
                      {t('orgs.admin_org')}
                    </Link>
                  )}
                </div>
              )}
            </div>

            {/* ADMINISTRATORS Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
                {t('orgs.administrators')}
              </h3>
              {(org.administrators ?? []).length === 0 ? (
                <div className="text-xs text-slate-400 italic">No administrators assigned.</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(org.administrators ?? []).map((a) => (
                    <Link
                      key={a.id}
                      to={`/user/${a.username}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold hover:bg-rose-500/20 transition"
                    >
                      <UserAvatar username={a.username} avatarUrl={a.avatar_url} size="xs" />
                      <span>@{a.username}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* NEW PROBLEMS Card (members/org admins/staff only) */}
            {canViewOrgResources && (
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-3 shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-b border-slate-100 dark:border-zinc-800 pb-2">
                  {t('orgs.new_problems')}
                </h3>
                {(org.recent_problems ?? []).length === 0 ? (
                  <div className="text-xs text-slate-400 italic">No problems linked yet.</div>
                ) : (
                  <div className="space-y-2.5">
                    {(org.recent_problems ?? []).map((p) => (
                      <Link
                        key={p.code}
                        to={`/problem/${p.code}`}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-100 dark:border-zinc-800 hover:border-rose-500/40 transition"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {p.code} • {new Date(p.created_at).toLocaleDateString()}
                          </div>
                        </div>
                        <DifficultyRatingBadge rating={p.difficulty_rating ?? 800} size="sm" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: USERS */}
      {canViewOrgResources && activeTab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Points</th>
                <th className="py-3 px-4">Joined</th>
                {canManage && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                  <td className="py-3 px-4 font-mono">{m.rank}</td>
                  <td className="py-3 px-4">
                    <Link
                      to={`/user/${m.username}`}
                      className="inline-flex items-center gap-2 font-bold text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      <UserAvatar username={m.username} avatarUrl={m.avatar_url} size="sm" />
                      <span>{m.username}</span>
                    </Link>
                    {m.is_admin && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                        ADMIN
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold">{m.rating}</td>
                  <td className="py-3 px-4 font-mono">{Number(m.points).toFixed(1)}</td>
                  <td className="py-3 px-4 text-slate-500">
                    {new Date(m.joined_at).toLocaleDateString()}
                  </td>
                  {canManage && (
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={
                          adminMutating ||
                          (Boolean(m.is_admin) && (org.administrators?.length ?? 0) <= 1)
                        }
                        title={
                          m.is_admin
                            ? (org.administrators?.length ?? 0) <= 1
                              ? t('orgs.sole_admin_hint')
                              : t('orgs.demote_admin')
                            : t('orgs.promote_admin')
                        }
                        onClick={async () => {
                          setAdminMutating(true);
                          try {
                            const res = m.is_admin
                              ? await fetch(
                                  `/api/v2/organization/${org.slug}/admins/${encodeURIComponent(m.username)}`,
                                  { method: 'DELETE', headers: getHeaders(false) }
                                )
                              : await fetch(`/api/v2/organization/${org.slug}/admins`, {
                                  method: 'POST',
                                  headers: getHeaders(true),
                                  body: JSON.stringify({ username: m.username }),
                                });
                            const d = await res.json();
                            if (res.ok) {
                              notify(d.message || 'Updated administrator role');
                              loadOrganization();
                              fetch(`/api/v2/organization/${org.slug}/members`, {
                                headers: getHeaders(false),
                              })
                                .then((r) => (r.ok ? r.json() : null))
                                .then((md) => {
                                  if (Array.isArray(md?.data)) setMembers(md.data);
                                })
                                .catch(() => {});
                            } else {
                              notify(d.error || 'Failed to update admin role', true);
                            }
                          } finally {
                            setAdminMutating(false);
                          }
                        }}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-40 ${
                          m.is_admin
                            ? 'border-amber-300 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            : 'border-indigo-300 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
                        }`}
                      >
                        <Shield className="w-3 h-3 inline mr-1" />
                        {m.is_admin ? t('orgs.demote_admin') : t('orgs.promote_admin')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm(`Remove ${m.username}?`)) return;
                          const res = await fetch(
                            `/api/v2/organization/${org.slug}/members/${m.username}`,
                            { method: 'DELETE', headers: getHeaders(false) }
                          );
                          const d = await res.json();
                          if (res.ok) {
                            notify(d.message || 'Member removed');
                            setMembers((prev) => prev.filter((item) => item.id !== m.id));
                            loadOrganization();
                          } else {
                            notify(d.error || 'Failed to remove member', true);
                          }
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: PROBLEMS LIST */}
      {canViewOrgResources && activeTab === 'problems' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase">
              <tr>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">{t('problems.difficulty')}</th>
                <th className="py-3 px-4">Limits</th>
                <th className="py-3 px-4">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {problems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                    No organization problems yet.
                  </td>
                </tr>
              ) : (
                problems.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                      <Link to={`/problem/${p.code}`} className="hover:underline">
                        {p.code}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">
                      <Link to={`/problem/${p.code}`} className="hover:underline">
                        {p.name}
                      </Link>
                      {p.is_organization_private && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 text-[10px] font-bold">
                          ORG PRIVATE
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <DifficultyRatingBadge rating={p.difficulty_rating ?? 800} size="sm" />
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">
                      {p.time_limit}s / {Math.ceil(p.memory_limit / 1024)}MB
                    </td>
                    <td className="py-3 px-4 font-mono">{p.points}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: CONTESTS LIST */}
      {canViewOrgResources && activeTab === 'contests' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contests.length === 0 ? (
            <div className="col-span-2 py-10 text-center text-sm text-slate-400 italic">
              No organization contests hosted yet.
            </div>
          ) : (
            contests.map((c) => (
              <div
                key={c.key}
                className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 space-y-2 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs">
                    {c.key}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 text-[10px] font-bold uppercase">
                    {c.format}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 dark:text-zinc-100">{c.name}</h3>
                <p className="text-xs text-slate-500">
                  {new Date(c.start_time).toLocaleString()} &rarr;{' '}
                  {new Date(c.end_time).toLocaleString()}
                </p>
                <div className="pt-2">
                  <Link
                    to="/contests"
                    className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline"
                  >
                    <Trophy className="w-3.5 h-3.5" /> {t('contests.scoreboard')}
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: SUBMISSIONS */}
      {canViewOrgResources && activeTab === 'submissions' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Problem</th>
                <th className="py-3 px-4">Language</th>
                <th className="py-3 px-4">Verdict</th>
                <th className="py-3 px-4">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 italic">
                    No organization submissions yet.
                  </td>
                </tr>
              ) : (
                submissions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                    <td className="py-3 px-4 font-mono">
                      <Link to={`/submission/${s.id}`} className="text-rose-600 hover:underline">
                        #{s.id}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-semibold">
                      <Link to={`/user/${s.user}`} className="hover:underline">
                        {s.user}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <Link to={`/problem/${s.problem}`} className="hover:underline">
                        {s.problem}
                      </Link>
                    </td>
                    <td className="py-3 px-4 font-mono">{s.language}</td>
                    <td className="py-3 px-4 font-bold">{s.verdict}</td>
                    <td className="py-3 px-4 font-mono">{s.points}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 6: MANAGE TAGS */}
      {canViewOrgResources && canManageOrgTags && activeTab === 'tags' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Tag className="w-4 h-4 text-rose-500" />
            {t('orgs.tab_tags')}
          </h3>

          {canManage && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newTagName.trim()) return;
                const res = await fetch(`/api/v2/organization/${org.slug}/tags`, {
                  method: 'POST',
                  headers: getHeaders(true),
                  body: JSON.stringify({ name: newTagName.trim() }),
                });
                const d = await res.json();
                if (res.ok) {
                  setNewTagName('');
                  notify('Tag created');
                  loadOrganization();
                } else {
                  notify(d.error || 'Failed to add tag', true);
                }
              }}
              className="flex items-center gap-2 max-w-md"
            >
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="New tag name..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4 inline mr-1" /> Add
              </button>
            </form>
          )}

          <div className="flex flex-wrap gap-2">
            {(org.tags ?? []).length === 0 ? (
              <span className="text-xs text-slate-400 italic">No custom organization tags yet.</span>
            ) : (
              (org.tags ?? []).map((tg) => (
                <div
                  key={tg.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
                >
                  <span>{tg.name}</span>
                  <span className="font-mono text-[10px] text-slate-400">#{tg.slug}</span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(
                          `/api/v2/organization/${org.slug}/tags/${tg.id}`,
                          { method: 'DELETE', headers: getHeaders(false) }
                        );
                        if (res.ok) {
                          notify('Tag deleted');
                          loadOrganization();
                        }
                      }}
                      className="text-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL: ORGANIZATION COST & QUOTA GRANTS */}
      {isCostModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-2xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-500" />
                {t('orgs.cost')}
              </h3>
              <button onClick={() => setIsCostModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                <div className="text-[11px] text-slate-500">{t('orgs.paid_credit')}</div>
                <div className="text-lg font-mono font-bold text-slate-900 dark:text-zinc-100">
                  {org.paid_credit ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                <div className="text-[11px] text-slate-500">{t('orgs.consumed_credit')}</div>
                <div className="text-lg font-mono font-bold text-amber-600">
                  {org.current_consumed_credit ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                <div className="text-[11px] text-slate-500">{t('orgs.remaining_credit')}</div>
                <div className="text-lg font-mono font-bold text-emerald-600">
                  {remainingCredit ?? 0}
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {t('orgs.quota_grants')}
              </h4>
              {(org.quota_grants ?? []).length === 0 ? (
                <div className="text-xs text-slate-400 italic">No quota grants recorded.</div>
              ) : (
                <div className="w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800">
                  <table className="w-full text-left text-xs overflow-hidden">
                    <thead className="bg-slate-50 dark:bg-zinc-950 font-semibold">
                      <tr>
                        <th className="p-2.5 whitespace-nowrap">{t('orgs.start_date')}</th>
                        <th className="p-2.5 whitespace-nowrap">{t('orgs.end_date')}</th>
                        <th className="p-2.5 whitespace-nowrap">{t('orgs.add_problems')}</th>
                        <th className="p-2.5 whitespace-nowrap">{t('orgs.add_storage')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 font-mono">
                      {(org.quota_grants ?? []).map((g) => (
                        <tr key={g.id}>
                          <td className="p-2.5 whitespace-nowrap">{g.start_date}</td>
                          <td className="p-2.5 whitespace-nowrap">{g.end_date}</td>
                          <td className="p-2.5 whitespace-nowrap">+{g.additional_problems}</td>
                          <td className="p-2.5 whitespace-nowrap">+{g.additional_storage_gb} GB</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VIEW JOIN REQUESTS */}
      {isRequestsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-2xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-amber-500" />
                {t('orgs.view_requests')}
              </h3>
              <button onClick={() => setIsRequestsModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto space-y-2.5">
              {requests.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 italic">
                  No join requests yet.
                </div>
              ) : (
                requests.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Link to={`/user/${r.username}`} className="text-rose-600 hover:underline">
                          @{r.username}
                        </Link>
                        <span className="font-mono text-[10px] text-slate-400">
                          Rating {r.rating}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] uppercase bg-slate-100 dark:bg-zinc-800">
                          {r.status}
                        </span>
                      </div>
                      {r.message && (
                        <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                          "{r.message}"
                        </p>
                      )}
                    </div>
                    {r.status === 'pending' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(
                              `/api/v2/organization/${org.slug}/requests/${r.id}/approve`,
                              { method: 'POST', headers: getHeaders(false) }
                            );
                            const d = await res.json();
                            if (res.ok) {
                              notify(d.message || 'Approved');
                              loadRequests();
                              loadOrganization();
                            } else {
                              notify(d.error || 'Failed to approve', true);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(
                              `/api/v2/organization/${org.slug}/requests/${r.id}/reject`,
                              { method: 'POST', headers: getHeaders(false) }
                            );
                            if (res.ok) {
                              notify('Request rejected');
                              loadRequests();
                              loadOrganization();
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-600 hover:bg-rose-500/10 text-xs font-bold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT ORGANIZATION SETTINGS */}
      {isSettingsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`/api/v2/organization/${org.slug}/settings`, {
                method: 'PUT',
                headers: getHeaders(true),
                body: JSON.stringify({ ...settingsForm, lang: globalLang }),
              });
              const d = await res.json();
              if (res.ok) {
                notify('Organization settings saved');
                setIsSettingsModalOpen(false);
                loadOrganization();
              } else {
                notify(d.error || 'Failed to update settings', true);
              }
            }}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-3xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base">{t('orgs.edit_org')}</h3>
              <button type="button" onClick={() => setIsSettingsModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('orgs.short_name')}</label>
                <input
                  type="text"
                  maxLength={32}
                  value={settingsForm.short_name}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, short_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('orgs.logo_override')}</label>
                <input
                  type="text"
                  value={settingsForm.logo_override_image}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, logo_override_image: e.target.value })
                  }
                  placeholder="https://... or /media/..."
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Access code</label>
                <input
                  type="text"
                  value={settingsForm.access_code}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, access_code: e.target.value })
                  }
                  placeholder="Leave unchanged or set invite code"
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.is_open}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, is_open: e.target.checked })
                  }
                />
                {t('orgs.is_open')}
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.is_unlisted}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, is_unlisted: e.target.checked })
                  }
                />
                {t('orgs.is_unlisted')}
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">About</label>
              <MartorMarkdownEditor
                value={settingsForm.about}
                onChange={(v) => setSettingsForm({ ...settingsForm, about: v })}
                rows={8}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('orgs.notice')}</label>
              <MartorMarkdownEditor
                value={settingsForm.notice}
                onChange={(v) => setSettingsForm({ ...settingsForm, notice: v })}
                rows={5}
              />
            </div>

            {/* Administrators Management inside Settings Modal */}
            <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-rose-500" />
                  {t('orgs.manage_admins')}
                </label>
                {(org.administrators?.length ?? 0) <= 1 && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400">
                    {t('orgs.sole_admin_hint')}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {(org.administrators ?? []).map((adm) => {
                  const isSole = (org.administrators?.length ?? 0) <= 1;
                  return (
                    <span
                      key={adm.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold"
                    >
                      <span>@{adm.username}</span>
                      <button
                        type="button"
                        disabled={adminMutating || isSole}
                        title={isSole ? t('orgs.sole_admin_hint') : t('orgs.demote_admin')}
                        onClick={async () => {
                          setAdminMutating(true);
                          try {
                            const res = await fetch(
                              `/api/v2/organization/${org.slug}/admins/${encodeURIComponent(adm.username)}`,
                              { method: 'DELETE', headers: getHeaders(false) }
                            );
                            const d = await res.json();
                            if (res.ok) {
                              notify(d.message || 'Administrator removed');
                              loadOrganization();
                            } else {
                              notify(d.error || 'Failed to remove administrator', true);
                            }
                          } finally {
                            setAdminMutating(false);
                          }
                        }}
                        className="hover:text-rose-800 dark:hover:text-rose-200 disabled:opacity-35 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 max-w-sm">
                <input
                  type="text"
                  value={newAdminUsername}
                  onChange={(e) => setNewAdminUsername(e.target.value)}
                  placeholder={t('orgs.admin_username_placeholder')}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={adminMutating || !newAdminUsername.trim()}
                  onClick={async () => {
                    const target = newAdminUsername.trim();
                    if (!target) return;
                    setAdminMutating(true);
                    try {
                      const res = await fetch(`/api/v2/organization/${org.slug}/admins`, {
                        method: 'POST',
                        headers: getHeaders(true),
                        body: JSON.stringify({ username: target }),
                      });
                      const d = await res.json();
                      if (res.ok) {
                        setNewAdminUsername('');
                        notify(d.message || 'Administrator added');
                        loadOrganization();
                      } else {
                        notify(d.error || 'Failed to add administrator', true);
                      }
                    } finally {
                      setAdminMutating(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('orgs.add_admin')}</span>
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                {t('orgs.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE ORG BLOG POST */}
      {isBlogModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v2/blogs', {
                method: 'POST',
                headers: getHeaders(true),
                body: JSON.stringify({
                  ...blogForm,
                  slug: blogForm.slug.trim() || undefined,
                  organization_id: org.id,
                }),
              });
              const d = await res.json();
              if (res.ok) {
                notify('Blog post published');
                setBlogForm({ title: '', content: '', slug: '' });
                setIsBlogModalOpen(false);
                loadTabData('home');
              } else {
                notify(d.error || 'Failed to publish post', true);
              }
            }}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-2xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base">{t('orgs.create_blog')}</h3>
              <button type="button" onClick={() => setIsBlogModalOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={blogForm.title}
              onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
              placeholder="Blog post title"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            />
            <div>
              <label className="block text-xs font-semibold mb-1">Content</label>
              <MartorMarkdownEditor
                value={blogForm.content}
                onChange={(v) => setBlogForm({ ...blogForm, content: v })}
                rows={8}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBlogModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Publish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE ORG PROBLEM */}
      {isCreateProblemOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v2/problems', {
                method: 'POST',
                headers: getHeaders(true),
                body: JSON.stringify({
                  ...probForm,
                  difficulty_rating: Number.isFinite(probForm.difficulty_rating)
                    ? Math.max(0, Math.min(4000, Math.round(probForm.difficulty_rating)))
                    : 800,
                  organization_id: org.id,
                }),
              });
              const d = await res.json();
              if (res.ok) {
                notify(`Problem ${probForm.code} created for ${org.slug}`);
                setIsCreateProblemOpen(false);
                setProbForm({
                  code: '',
                  name: '',
                  description: '',
                  points: 100,
                  time_limit: 1.0,
                  memory_limit: 65536,
                  difficulty_rating: 800,
                  is_public: false,
                  is_organization_private: true,
                });
                loadOrganization();
                loadTabData('problems');
              } else {
                notify(d.error || 'Failed to create problem', true);
              }
            }}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-2xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base">
                {t('orgs.create_problem')} ({org.slug})
              </h3>
              <button type="button" onClick={() => setIsCreateProblemOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={probForm.code}
                onChange={(e) => setProbForm({ ...probForm, code: e.target.value })}
                placeholder="Problem code (e.g. org_p1)"
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                value={probForm.name}
                onChange={(e) => setProbForm({ ...probForm, name: e.target.value })}
                placeholder="Problem name"
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="org-create-prob-rating" className="block text-xs font-semibold">
                  {t('problems.difficulty_rating_label')}
                </label>
                <DifficultyRatingBadge rating={probForm.difficulty_rating} size="sm" showTier />
              </div>
              <input
                id="org-create-prob-rating"
                type="number"
                min={0}
                max={4000}
                step={100}
                value={probForm.difficulty_rating}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setProbForm({
                    ...probForm,
                    difficulty_rating: Number.isFinite(next)
                      ? Math.max(0, Math.min(4000, Math.round(next)))
                      : 800,
                  });
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
              />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_RATING_VALUES.map((val) => {
                  const active = probForm.difficulty_rating === val;
                  const tier = getRatingTier(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setProbForm({ ...probForm, difficulty_rating: val })}
                      className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono font-bold transition cursor-pointer ${
                        active
                          ? `${tier.badgeClass} ring-2 ring-rose-500/40`
                          : 'bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:border-rose-400'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <MartorMarkdownEditor
                value={probForm.description}
                onChange={(v) => setProbForm({ ...probForm, description: v })}
                rows={8}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreateProblemOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE ORG CONTEST */}
      {isCreateContestOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/v2/contests', {
                method: 'POST',
                headers: getHeaders(true),
                body: JSON.stringify({
                  ...contestForm,
                  start_time: new Date(contestForm.start_time).toISOString(),
                  end_time: new Date(contestForm.end_time).toISOString(),
                  organization_id: org.id,
                }),
              });
              const d = await res.json();
              if (res.ok) {
                notify(`Contest ${contestForm.key} created for ${org.slug}`);
                setIsCreateContestOpen(false);
                loadTabData('contests');
              } else {
                notify(d.error || 'Failed to create contest', true);
              }
            }}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-lg max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <h3 className="font-bold text-base">
                {t('orgs.create_contest')} ({org.slug})
              </h3>
              <button type="button" onClick={() => setIsCreateContestOpen(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={contestForm.key}
                onChange={(e) => setContestForm({ ...contestForm, key: e.target.value })}
                placeholder="Contest key"
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                value={contestForm.name}
                onChange={(e) => setContestForm({ ...contestForm, name: e.target.value })}
                placeholder="Contest name"
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="datetime-local"
                value={contestForm.start_time}
                onChange={(e) => setContestForm({ ...contestForm, start_time: e.target.value })}
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
              <input
                type="datetime-local"
                value={contestForm.end_time}
                onChange={(e) => setContestForm({ ...contestForm, end_time: e.target.value })}
                className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCreateContestOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Create Contest
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
