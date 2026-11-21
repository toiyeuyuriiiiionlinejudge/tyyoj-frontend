import React, { useEffect, useState } from 'react';
import {
  Shield,
  BarChart3,
  Code2,
  Trophy,
  Building2,
  Newspaper,
  Clock,
  Users,
  Server,
  HelpCircle,
  Settings,
  Plus,
  Trash2,
  Edit,
  RotateCcw,
  Ban,
  VolumeX,
  Volume2,
  UserCheck,
  CheckCircle,
  AlertTriangle,
  Globe,
  ExternalLink,
  Send,
  X,
  Lock,
} from 'lucide-react';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { TranslationModal } from '../components/TranslationModal';
import { useAuth } from '../context/AuthContext';
import { useI18n, Language } from '../context/I18nContext';

type TabKey =
  | 'overview'
  | 'problems'
  | 'contests'
  | 'organizations'
  | 'blogs'
  | 'submissions'
  | 'users'
  | 'judges'
  | 'tickets';

export const AdminView: React.FC = () => {
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // Stats data
  const [stats, setStats] = useState<any>(null);
  const [systemInfo, setSystemInfo] = useState<any>(null);

  // Entities data
  const [problems, setProblems] = useState<any[]>([]);
  const [contests, setContests] = useState<any[]>([]);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [blogs, setBlogs] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [judges, setJudges] = useState<any[]>([]);
  const [languages, setLanguages] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [siteConfig, setSiteConfig] = useState<any>({
    site_name: 'Toi Yêu Yuriiiii Online Judge',
    site_code: 'TYYOJ',
    default_time_limit: 2.0,
    default_memory_limit: 256,
    registration_open: true,
    submissions_open: true,
    theme_default: 'system',
    max_submission_size_kb: 64,
  });

  // Modal controls
  const [isProblemModalOpen, setIsProblemModalOpen] = useState(false);
  const [problemForm, setProblemForm] = useState<any>({
    code: '',
    name: '',
    description: '',
    time_limit: 1.0,
    memory_limit: 65536,
    points: 100,
    is_public: true,
  });

  const [isContestModalOpen, setIsContestModalOpen] = useState(false);
  const [contestForm, setContestForm] = useState<any>({
    key: '',
    name: '',
    description: '',
    start_time: new Date().toISOString().slice(0, 16),
    end_time: new Date(Date.now() + 7200000).toISOString().slice(0, 16),
    format: 'tyyoj',
    is_frozen: false,
    is_rated: true,
    is_private: false,
  });

  const [isOrgModalOpen, setIsOrgModalOpen] = useState(false);
  const [orgForm, setOrgForm] = useState<any>({
    slug: '',
    name: '',
    about: '',
    access_code: '',
    max_members: 100,
    max_problems: 50,
    max_monthly_submissions: 1000,
  });

  const [isBlogModalOpen, setIsBlogModalOpen] = useState(false);
  const [blogForm, setBlogForm] = useState<any>({
    title: '',
    content: '',
    slug: '',
    is_pinned: false,
  });

  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const [judgeForm, setJudgeForm] = useState<any>({
    name: '',
    auth_key: '',
    description: '',
  });

  const [isTicketReplyOpen, setIsTicketReplyOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [replyMessage, setReplyMessage] = useState('');

  const [isPermModalOpen, setIsPermModalOpen] = useState(false);
  const [selectedUsername, setSelectedUsername] = useState<string>('');
  const [selectedUserPerms, setSelectedUserPerms] = useState<string[]>([]);

  // Translation Modal State
  const [translationEntity, setTranslationEntity] = useState<{
    type: 'problem' | 'contest' | 'organization' | 'blog';
    id: string;
  } | null>(null);

  // Impersonate state
  const [targetUser, setTargetUser] = useState('contestant');

  const showToast = (text: string, isError = false) => {
    setToastMsg({ text, isError });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const getHeaders = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  const loadDataForTab = (tab: TabKey) => {
    if (!token) return;
    setLoading(true);

    if (tab === 'overview') {
      fetch('/api/v2/admin/stats', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setStats(d.data);
        })
        .catch(() => {});

      fetch('/api/v2/admin/system', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => setSystemInfo(d))
        .catch(() => {});
    } else if (tab === 'problems') {
      fetch('/api/v2/admin/problems', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setProblems(d.data);
        })
        .catch(() => {});
    } else if (tab === 'contests') {
      fetch('/api/v2/admin/contests', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setContests(d.data);
        })
        .catch(() => {});
    } else if (tab === 'organizations') {
      fetch('/api/v2/admin/organizations', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setOrganizations(d.data);
        })
        .catch(() => {});
    } else if (tab === 'blogs') {
      fetch('/api/v2/admin/blogs', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setBlogs(d.data);
        })
        .catch(() => {});
    } else if (tab === 'submissions') {
      fetch('/api/v2/admin/submissions', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setSubmissions(d.data);
        })
        .catch(() => {});
    } else if (tab === 'users') {
      fetch('/api/v2/admin/users', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setUsersList(d.data);
        })
        .catch(() => {});
    } else if (tab === 'judges') {
      fetch('/api/v2/admin/judges', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setJudges(d.data);
        })
        .catch(() => {});
      fetch('/api/v2/admin/languages', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setLanguages(d.data);
        })
        .catch(() => {});
    } else if (tab === 'tickets') {
      fetch('/api/v2/admin/tickets', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setTickets(d.data);
        })
        .catch(() => {});
      fetch('/api/v2/admin/config', { headers: getHeaders() })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setSiteConfig(d.data);
        })
        .catch(() => {});
    }

    setLoading(false);
  };

  useEffect(() => {
    loadDataForTab(activeTab);
  }, [activeTab, token]);

  // Actions
  const handleRejudge = async (id: number) => {
    const res = await fetch(`/api/v2/admin/submission/${id}/rejudge`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || `Submission ${id} queued for rejudge`);
      loadDataForTab('submissions');
    } else {
      showToast(d.error || 'Failed to rejudge', true);
    }
  };

  const handleAbort = async (id: number) => {
    const res = await fetch(`/api/v2/admin/submission/${id}/abort`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || `Submission ${id} aborted`);
      loadDataForTab('submissions');
    } else {
      showToast(d.error || 'Failed to abort submission', true);
    }
  };

  const handleToggleStaff = async (username: string) => {
    const res = await fetch(`/api/v2/admin/user/${username}/toggle-staff`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Updated staff status');
      loadDataForTab('users');
    } else {
      showToast(d.error || 'Failed to update staff status', true);
    }
  };

  const handleToggleBan = async (username: string) => {
    const res = await fetch(`/api/v2/admin/user/${username}/ban`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Updated ban status');
      loadDataForTab('users');
    } else {
      showToast(d.error || 'Failed to update ban status', true);
    }
  };

  const handleToggleMute = async (username: string) => {
    const res = await fetch(`/api/v2/admin/user/${username}/mute`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Updated mute status');
      loadDataForTab('users');
    } else {
      showToast(d.error || 'Failed to update mute status', true);
    }
  };

  const handleSavePermissions = async () => {
    if (!selectedUsername) return;
    const res = await fetch(`/api/v2/admin/user/${selectedUsername}/permissions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ permissions: selectedUserPerms }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Permissions updated');
      setIsPermModalOpen(false);
      loadDataForTab('users');
    } else {
      showToast(d.error || 'Failed to update permissions', true);
    }
  };

  const handleImpersonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/v2/admin/impersonate', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ target_username: targetUser }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || `Impersonating ${targetUser}`);
    } else {
      showToast(d.error || 'Impersonation failed', true);
    }
  };

  const handleToggleBlockJudge = async (name: string) => {
    const res = await fetch(`/api/v2/admin/judge/${name}/toggle-block`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Judge status toggled');
      loadDataForTab('judges');
    } else {
      showToast(d.error || 'Failed to toggle judge', true);
    }
  };

  const handleCloseTicket = async (id: number) => {
    const res = await fetch(`/api/v2/admin/ticket/${id}/close`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Ticket closed');
      loadDataForTab('tickets');
    } else {
      showToast(d.error || 'Failed to close ticket', true);
    }
  };

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !replyMessage.trim()) return;
    const res = await fetch(`/api/v2/admin/ticket/${selectedTicketId}/reply`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ message: replyMessage }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast('Reply posted');
      setIsTicketReplyOpen(false);
      setReplyMessage('');
      loadDataForTab('tickets');
    } else {
      showToast(d.error || 'Failed to reply', true);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v2/admin/config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(siteConfig),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Configuration saved');
    } else {
      showToast(d.error || 'Failed to save configuration', true);
    }
  };

  const tabs: { key: TabKey; label: string; icon: any }[] = [
    { key: 'overview', label: t('admin.overview'), icon: BarChart3 },
    { key: 'problems', label: t('admin.problems'), icon: Code2 },
    { key: 'contests', label: t('admin.contests'), icon: Trophy },
    { key: 'organizations', label: t('admin.organizations'), icon: Building2 },
    { key: 'blogs', label: t('admin.blogs'), icon: Newspaper },
    { key: 'submissions', label: t('admin.submissions'), icon: Clock },
    { key: 'users', label: t('admin.users_roles'), icon: Users },
    { key: 'judges', label: t('admin.judges_langs'), icon: Server },
    { key: 'tickets', label: t('admin.tickets_config'), icon: Settings },
  ];

  return (
    <ProtectedRoute requireStaff>
      <div className="space-y-6">
        {/* Toast */}
        {toastMsg && (
          <div
            className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold transition-all ${
              toastMsg.isError
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-emerald-600 text-white border-emerald-500'
            }`}
          >
            {toastMsg.isError ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
            <span>{toastMsg.text}</span>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">{t('admin.title')}</h1>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Full-spectrum moderation, content orchestration & telemetry suite
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => loadDataForTab(activeTab)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200 dark:border-zinc-800">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
                  active
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {activeTab === 'overview' && stats && (
          <div className="space-y-6">
            {/* 10 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {[
                { label: t('admin.kpi_users'), value: stats.kpi.users_count, icon: Users, color: 'blue' },
                { label: t('admin.kpi_active'), value: stats.kpi.active_users_24h, icon: Clock, color: 'emerald' },
                { label: t('admin.kpi_banned'), value: stats.kpi.banned_count, icon: Ban, color: 'rose' },
                { label: t('admin.kpi_muted'), value: stats.kpi.muted_count, icon: VolumeX, color: 'amber' },
                { label: t('admin.kpi_problems'), value: stats.kpi.problems_count, icon: Code2, color: 'purple' },
                { label: t('admin.kpi_contests'), value: stats.kpi.contests_count, icon: Trophy, color: 'amber' },
                { label: t('admin.kpi_orgs'), value: stats.kpi.organizations_count, icon: Building2, color: 'indigo' },
                { label: t('admin.kpi_blogs'), value: stats.kpi.blogs_count, icon: Newspaper, color: 'teal' },
                { label: t('admin.kpi_tickets'), value: stats.kpi.tickets_count, icon: HelpCircle, color: 'rose' },
                { label: t('admin.kpi_judges'), value: stats.kpi.judges_count, icon: Server, color: 'emerald' },
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center gap-3 shadow-sm"
                  >
                    <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">{kpi.value}</div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">{kpi.label}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 14-Day Activity Chart (Pure Local SVG, Zero External CDN) */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t('admin.activity_14d')}</h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Daily submissions over the last 2 weeks</p>
                </div>
              </div>

              {stats.activity && stats.activity.length > 0 && (
                <div className="pt-2">
                  <div className="h-44 flex items-end gap-2 sm:gap-3 px-2 border-b border-slate-200 dark:border-zinc-800">
                    {(() => {
                      const maxVal = Math.max(...stats.activity.map((a: any) => a.count), 5);
                      return stats.activity.map((item: any, i: number) => {
                        const heightPct = Math.max((item.count / maxVal) * 100, 4);
                        return (
                          <div key={i} className="flex-1 flex flex-col items-center gap-1 group relative">
                            {/* Tooltip */}
                            <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-mono pointer-events-none whitespace-nowrap z-10">
                              {item.date}: {item.count}
                            </div>
                            <div
                              style={{ height: `${heightPct}%` }}
                              className="w-full rounded-t-md bg-rose-500/80 hover:bg-rose-500 transition-all cursor-pointer"
                            />
                            <span className="text-[9px] font-mono text-slate-400 rotate-45 sm:rotate-0 mt-1 truncate">
                              {item.date.slice(5)}
                            </span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Verdict Distribution Map */}
            {stats.verdicts && (
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t('admin.verdict_distribution')}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {Object.entries(stats.verdicts).map(([verdict, count]: any) => (
                    <div key={verdict} className="p-3 rounded-xl border border-slate-100 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-950">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-slate-700 dark:text-zinc-300">{verdict}</span>
                        <span className="font-mono text-slate-500">{count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          style={{ width: `${Math.min((count / Math.max(stats.kpi.users_count * 2, 1)) * 100, 100)}%` }}
                          className="h-full bg-rose-500 rounded-full"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Impersonation Form */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t('admin.impersonate')}</h3>
              <form onSubmit={handleImpersonate} className="flex items-center gap-3 max-w-md">
                <input
                  type="text"
                  value={targetUser}
                  onChange={(e) => setTargetUser(e.target.value)}
                  placeholder="Target username..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition cursor-pointer"
                >
                  {t('admin.impersonate')}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: PROBLEMS CRUD */}
        {activeTab === 'problems' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.problems')}</h2>
              <button
                onClick={() => {
                  setProblemForm({
                    code: '',
                    name: '',
                    description: '',
                    time_limit: 1.0,
                    memory_limit: 65536,
                    points: 100,
                    is_public: true,
                  });
                  setIsProblemModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.add_problem')}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Limits</th>
                    <th className="py-3 px-4">Points</th>
                    <th className="py-3 px-4">Public</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {problems.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">{p.code}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{p.name}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{p.time_limit}s / {Math.ceil(p.memory_limit / 1024)}MB</td>
                      <td className="py-3 px-4 font-mono">{p.points}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.is_public ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                          {p.is_public ? 'Public' : 'Private'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1">
                        <button
                          onClick={() => setTranslationEntity({ type: 'problem', id: p.code })}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 cursor-pointer"
                          title="Manage Translations"
                        >
                          <Globe className="w-3.5 h-3.5 text-blue-500" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm(`Delete problem ${p.code}?`)) return;
                            const res = await fetch(`/api/v2/admin/problem/${p.code}`, {
                              method: 'DELETE',
                              headers: getHeaders(),
                            });
                            if (res.ok) {
                              showToast(`Problem ${p.code} deleted`);
                              loadDataForTab('problems');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                          title="Delete Problem"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CONTESTS CRUD */}
        {activeTab === 'contests' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.contests')}</h2>
              <button
                onClick={() => {
                  setContestForm({
                    key: '',
                    name: '',
                    description: '',
                    start_time: new Date().toISOString().slice(0, 16),
                    end_time: new Date(Date.now() + 7200000).toISOString().slice(0, 16),
                    format: 'tyyoj',
                    is_frozen: false,
                    is_rated: true,
                    is_private: false,
                  });
                  setIsContestModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.add_contest')}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Key</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Window</th>
                    <th className="py-3 px-4">Format</th>
                    <th className="py-3 px-4">Flags</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {contests.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-amber-600 dark:text-amber-400">{c.key}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{c.name}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{c.start_time.slice(0, 10)} → {c.end_time.slice(0, 10)}</td>
                      <td className="py-3 px-4 font-mono uppercase">{c.format}</td>
                      <td className="py-3 px-4 space-x-1">
                        {c.is_rated && <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/10 text-blue-600 font-semibold">Rated</span>}
                        {c.is_private && <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 font-semibold">Private</span>}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1">
                        <button
                          onClick={() => setTranslationEntity({ type: 'contest', id: c.key })}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 cursor-pointer"
                          title="Manage Translations"
                        >
                          <Globe className="w-3.5 h-3.5 text-blue-500" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm(`Delete contest ${c.key}?`)) return;
                            const res = await fetch(`/api/v2/admin/contest/${c.key}`, {
                              method: 'DELETE',
                              headers: getHeaders(),
                            });
                            if (res.ok) {
                              showToast(`Contest ${c.key} deleted`);
                              loadDataForTab('contests');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: ORGANIZATIONS CRUD */}
        {activeTab === 'organizations' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.organizations')}</h2>
              <button
                onClick={() => {
                  setOrgForm({
                    slug: '',
                    name: '',
                    about: '',
                    access_code: '',
                    max_members: 100,
                    max_problems: 50,
                    max_monthly_submissions: 1000,
                  });
                  setIsOrgModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.add_org')}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Slug</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Members</th>
                    <th className="py-3 px-4">Quotas (Mem/Prob/Sub)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {organizations.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">{o.slug}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{o.name}</td>
                      <td className="py-3 px-4 font-mono">{o.member_count}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{o.max_members} / {o.max_problems} / {o.max_monthly_submissions}</td>
                      <td className="py-3 px-4 text-right space-x-1">
                        <button
                          onClick={() => setTranslationEntity({ type: 'organization', id: o.slug })}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 cursor-pointer"
                          title="Manage Translations"
                        >
                          <Globe className="w-3.5 h-3.5 text-blue-500" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm(`Delete org ${o.slug}?`)) return;
                            const res = await fetch(`/api/v2/admin/organization/${o.slug}`, {
                              method: 'DELETE',
                              headers: getHeaders(),
                            });
                            if (res.ok) {
                              showToast(`Organization ${o.slug} deleted`);
                              loadDataForTab('organizations');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: BLOGS CRUD */}
        {activeTab === 'blogs' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.blogs')}</h2>
              <button
                onClick={() => {
                  setBlogForm({ title: '', content: '', slug: '', is_pinned: false });
                  setIsBlogModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.add_blog')}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Author</th>
                    <th className="py-3 px-4">Pinned</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {blogs.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">#{b.id}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{b.title}</td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-zinc-400">{b.author}</td>
                      <td className="py-3 px-4">
                        {b.is_pinned && <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 font-semibold">Pinned</span>}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">{b.created_at.slice(0, 10)}</td>
                      <td className="py-3 px-4 text-right space-x-1">
                        <button
                          onClick={() => setTranslationEntity({ type: 'blog', id: b.slug || b.id.toString() })}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-400 cursor-pointer"
                          title="Manage Translations"
                        >
                          <Globe className="w-3.5 h-3.5 text-blue-500" />
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm(`Delete blog post ${b.id}?`)) return;
                            const res = await fetch(`/api/v2/admin/blog/${b.id}`, {
                              method: 'DELETE',
                              headers: getHeaders(),
                            });
                            if (res.ok) {
                              showToast(`Blog ${b.id} deleted`);
                              loadDataForTab('blogs');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: SUBMISSIONS MODERATION */}
        {activeTab === 'submissions' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.submissions')}</h2>
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Problem</th>
                    <th className="py-3 px-4">Lang</th>
                    <th className="py-3 px-4">Verdict</th>
                    <th className="py-3 px-4">Score</th>
                    <th className="py-3 px-4">Runtime</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {submissions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">#{s.id}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-zinc-200">{s.username}</td>
                      <td className="py-3 px-4 font-mono text-rose-600 dark:text-rose-400">{s.problem_code}</td>
                      <td className="py-3 px-4 font-mono">{s.language}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.verdict === 'AC' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
                          {s.verdict}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">{s.points}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{s.time_taken.toFixed(2)}s | {s.memory_taken}KB</td>
                      <td className="py-3 px-4 text-right space-x-1">
                        <button
                          onClick={() => handleRejudge(s.id)}
                          className="px-2 py-1 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 transition cursor-pointer"
                        >
                          {t('admin.rejudge')}
                        </button>
                        <button
                          onClick={() => handleAbort(s.id)}
                          className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-600 transition cursor-pointer"
                        >
                          {t('admin.abort')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 7: USERS & ROLES */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.users_roles')}</h2>
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Permissions</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {usersList.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-zinc-100">{u.username}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono">{u.email}</td>
                      <td className="py-3 px-4 space-x-1">
                        {u.is_superuser ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/10 text-purple-600">Superuser</span>
                        ) : u.is_staff ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-600">Staff</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-zinc-800 text-slate-500">Contestant</span>
                        )}
                      </td>
                      <td className="py-3 px-4 space-x-1">
                        {u.is_banned && <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/10 text-rose-600 font-bold">Banned</span>}
                        {u.is_muted && <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 font-bold">Muted</span>}
                        {!u.is_banned && !u.is_muted && <span className="text-emerald-500 font-semibold">Active</span>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-[11px] font-mono text-slate-500">
                          {u.permissions?.length || 0} perms
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1">
                        {!u.is_superuser && (
                          <>
                            <button
                              onClick={() => handleToggleStaff(u.username)}
                              className="px-2 py-1 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 transition cursor-pointer"
                            >
                              {t('admin.toggle_staff')}
                            </button>
                            <button
                              onClick={() => handleToggleBan(u.username)}
                              className={`px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                                u.is_banned ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'
                              }`}
                            >
                              {u.is_banned ? t('admin.unban') : t('admin.ban')}
                            </button>
                            <button
                              onClick={() => handleToggleMute(u.username)}
                              className={`px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                                u.is_muted ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                              }`}
                            >
                              {u.is_muted ? t('admin.unmute') : t('admin.mute')}
                            </button>
                            <button
                              onClick={() => {
                                setSelectedUsername(u.username);
                                setSelectedUserPerms(u.permissions || []);
                                setIsPermModalOpen(true);
                              }}
                              className="px-2 py-1 rounded bg-purple-500/10 text-purple-600 text-[11px] font-semibold hover:bg-purple-500/20 transition cursor-pointer"
                            >
                              {t('admin.permissions')}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 8: JUDGES & LANGUAGES */}
        {activeTab === 'judges' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.judges')}</h2>
              <button
                onClick={() => {
                  setJudgeForm({ name: '', auth_key: '', description: '' });
                  setIsJudgeModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.add_judge')}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Load</th>
                    <th className="py-3 px-4">Ping</th>
                    <th className="py-3 px-4">Slots</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {judges.map((j) => (
                    <tr key={j.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-zinc-100">{j.name}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${j.online ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-500/10 text-slate-500'}`}>
                          {j.online ? 'Online' : 'Offline'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">{j.load}</td>
                      <td className="py-3 px-4 font-mono">{j.ping_ms}ms</td>
                      <td className="py-3 px-4 font-mono">{j.grading_slots}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleToggleBlockJudge(j.name)}
                          className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                            j.is_blocked ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'
                          }`}
                        >
                          {j.is_blocked ? t('admin.unblock_judge') : t('admin.block_judge')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Languages Table */}
            <div className="pt-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Configured Runtimes & Compilers</h3>
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Key</th>
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Short</th>
                      <th className="py-3 px-4">Common</th>
                      <th className="py-3 px-4">Ace Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {languages.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-2.5 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">{l.key}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-zinc-200">{l.name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{l.short_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500">{l.common_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-400">{l.ace_mode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 9: TICKETS & CONFIG */}
        {activeTab === 'tickets' && (
          <div className="space-y-6">
            {/* Tickets */}
            <div className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">Support Tickets</h2>
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Title</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Replies</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {tickets.map((tItem) => (
                      <tr key={tItem.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-mono font-bold text-slate-500">#{tItem.id}</td>
                        <td className="py-3 px-4 font-semibold text-slate-800 dark:text-zinc-200">{tItem.username}</td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{tItem.title}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tItem.status === 'open' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-500/10 text-slate-500'}`}>
                            {tItem.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono">{tItem.message_count}</td>
                        <td className="py-3 px-4 text-right space-x-1">
                          <button
                            onClick={() => {
                              setSelectedTicketId(tItem.id);
                              setReplyMessage('');
                              setIsTicketReplyOpen(true);
                            }}
                            className="px-2 py-1 rounded bg-blue-500/10 text-blue-600 text-[11px] font-semibold hover:bg-blue-500/20 transition cursor-pointer"
                          >
                            {t('admin.reply_ticket')}
                          </button>
                          {tItem.status === 'open' && (
                            <button
                              onClick={() => handleCloseTicket(tItem.id)}
                              className="px-2 py-1 rounded bg-slate-100 dark:bg-zinc-800 text-[11px] font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition cursor-pointer"
                            >
                              {t('admin.close_ticket')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Site Configuration */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t('admin.site_config')}</h3>
              <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Site Title</label>
                  <input
                    type="text"
                    value={siteConfig.site_name}
                    onChange={(e) => setSiteConfig({ ...siteConfig, site_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Site Short Code</label>
                  <input
                    type="text"
                    value={siteConfig.site_code}
                    onChange={(e) => setSiteConfig({ ...siteConfig, site_code: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Default Time Limit (s)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={siteConfig.default_time_limit}
                    onChange={(e) => setSiteConfig({ ...siteConfig, default_time_limit: parseFloat(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Default Memory Limit (MB)</label>
                  <input
                    type="number"
                    value={siteConfig.default_memory_limit}
                    onChange={(e) => setSiteConfig({ ...siteConfig, default_memory_limit: parseInt(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>

                <div className="flex items-center gap-6 md:col-span-2 pt-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siteConfig.registration_open}
                      onChange={(e) => setSiteConfig({ ...siteConfig, registration_open: e.target.checked })}
                      className="rounded accent-rose-600"
                    />
                    <span>Allow Public Registrations</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siteConfig.submissions_open}
                      onChange={(e) => setSiteConfig({ ...siteConfig, submissions_open: e.target.checked })}
                      className="rounded accent-rose-600"
                    />
                    <span>Accept Submissions & IDE Runs</span>
                  </label>
                </div>

                <div className="md:col-span-2 pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs shadow-md shadow-rose-600/20 transition cursor-pointer"
                  >
                    {t('admin.save_config')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ADD PROBLEM */}
        {isProblemModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.add_problem')}</h3>
                <button onClick={() => setIsProblemModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v2/admin/problems', {
                    method: 'POST',
                    headers: getHeaders(),
                    body: JSON.stringify(problemForm),
                  });
                  const d = await res.json();
                  if (res.ok) {
                    showToast('Problem created');
                    setIsProblemModalOpen(false);
                    loadDataForTab('problems');
                  } else {
                    showToast(d.error || 'Failed to create problem', true);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Problem Code</label>
                  <input
                    type="text"
                    required
                    value={problemForm.code}
                    onChange={(e) => setProblemForm({ ...problemForm, code: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Problem Name</label>
                  <input
                    type="text"
                    required
                    value={problemForm.name}
                    onChange={(e) => setProblemForm({ ...problemForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Time (s)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={problemForm.time_limit}
                      onChange={(e) => setProblemForm({ ...problemForm, time_limit: parseFloat(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Memory (KB)</label>
                    <input
                      type="number"
                      value={problemForm.memory_limit}
                      onChange={(e) => setProblemForm({ ...problemForm, memory_limit: parseInt(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Points</label>
                    <input
                      type="number"
                      value={problemForm.points}
                      onChange={(e) => setProblemForm({ ...problemForm, points: parseInt(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Statement / Description</label>
                  <textarea
                    rows={4}
                    value={problemForm.description}
                    onChange={(e) => setProblemForm({ ...problemForm, description: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsProblemModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    Create Problem
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ADD CONTEST */}
        {isContestModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.add_contest')}</h3>
                <button onClick={() => setIsContestModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v2/admin/contests', {
                    method: 'POST',
                    headers: getHeaders(),
                    body: JSON.stringify({
                      ...contestForm,
                      start_time: new Date(contestForm.start_time).toISOString(),
                      end_time: new Date(contestForm.end_time).toISOString(),
                    }),
                  });
                  const d = await res.json();
                  if (res.ok) {
                    showToast('Contest created');
                    setIsContestModalOpen(false);
                    loadDataForTab('contests');
                  } else {
                    showToast(d.error || 'Failed to create contest', true);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Contest Key</label>
                  <input
                    type="text"
                    required
                    value={contestForm.key}
                    onChange={(e) => setContestForm({ ...contestForm, key: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Contest Name</label>
                  <input
                    type="text"
                    required
                    value={contestForm.name}
                    onChange={(e) => setContestForm({ ...contestForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Start Time</label>
                    <input
                      type="datetime-local"
                      value={contestForm.start_time}
                      onChange={(e) => setContestForm({ ...contestForm, start_time: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">End Time</label>
                    <input
                      type="datetime-local"
                      value={contestForm.end_time}
                      onChange={(e) => setContestForm({ ...contestForm, end_time: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsContestModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    Create Contest
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ADD ORG */}
        {isOrgModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.add_org')}</h3>
                <button onClick={() => setIsOrgModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v2/admin/organizations', {
                    method: 'POST',
                    headers: getHeaders(),
                    body: JSON.stringify(orgForm),
                  });
                  const d = await res.json();
                  if (res.ok) {
                    showToast('Organization created');
                    setIsOrgModalOpen(false);
                    loadDataForTab('organizations');
                  } else {
                    showToast(d.error || 'Failed to create organization', true);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Slug</label>
                  <input
                    type="text"
                    required
                    value={orgForm.slug}
                    onChange={(e) => setOrgForm({ ...orgForm, slug: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={orgForm.name}
                    onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsOrgModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    Create Org
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ADD BLOG */}
        {isBlogModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.add_blog')}</h3>
                <button onClick={() => setIsBlogModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/v2/admin/blogs', {
                    method: 'POST',
                    headers: getHeaders(),
                    body: JSON.stringify(blogForm),
                  });
                  const d = await res.json();
                  if (res.ok) {
                    showToast('Blog created');
                    setIsBlogModalOpen(false);
                    loadDataForTab('blogs');
                  } else {
                    showToast(d.error || 'Failed to create blog', true);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={blogForm.title}
                    onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Content</label>
                  <textarea
                    rows={4}
                    required
                    value={blogForm.content}
                    onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs font-mono"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBlogModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    Create Post
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: REPLY TICKET */}
        {isTicketReplyOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">Reply to Ticket #{selectedTicketId}</h3>
                <button onClick={() => setIsTicketReplyOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleReplyTicket} className="space-y-3">
                <textarea
                  rows={4}
                  required
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  placeholder="Staff reply message..."
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTicketReplyOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                  >
                    Send Reply
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: PERMISSIONS EDITOR */}
        {isPermModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  Permissions: <span className="text-rose-600">{selectedUsername}</span>
                </h3>
                <button onClick={() => setIsPermModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  'edit_all_problem',
                  'edit_own_problem',
                  'see_private_problem',
                  'edit_all_contest',
                  'see_private_contest',
                  'rejudge_submission',
                  'abort_submission',
                  'ban_user',
                  'mute_user',
                  'impersonate_user',
                  'view_judge',
                  'change_judge',
                  'edit_all_post',
                  'post_ticket',
                  'reply_ticket',
                  'manage_ticket',
                ].map((perm) => (
                  <label key={perm} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedUserPerms.includes(perm)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedUserPerms([...selectedUserPerms, perm]);
                        } else {
                          setSelectedUserPerms(selectedUserPerms.filter((p) => p !== perm));
                        }
                      }}
                      className="rounded accent-rose-600"
                    />
                    <span className="font-mono text-[11px] text-slate-800 dark:text-zinc-200">{perm}</span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800">
                <button
                  onClick={() => setIsPermModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePermissions}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold"
                >
                  Save Permissions
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Translation Management Modal */}
        {translationEntity && (
          <TranslationModal
            isOpen={true}
            onClose={() => setTranslationEntity(null)}
            entityType={translationEntity.type}
            entityId={translationEntity.id}
            initialLang={globalLang}
            onSuccess={() => {
              showToast('Translation updated successfully');
              setTranslationEntity(null);
            }}
          />
        )}
      </div>
    </ProtectedRoute>
  );
};

export default AdminView;
