import ProblemGroups from '../components/ProblemGroups';
/**
 * @file Multi-tab Admin Control Panel covering platform overview, problem/contest/
 * organization editors, user tier/quota administration, judge supervision, and Media Library.
 */

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSocketRoom } from '../utils/realtime';
import {
  Shield,
  BarChart3,
  Code2,
  Database,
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
  Ban,
  VolumeX,
  CheckCircle,
  AlertTriangle,
  Globe,
  Image as ImageIcon,
  Award,
  Copy,
  Check,
  KeyRound,
  RotateCcw,
  ExternalLink,
  Cloud,
  FileWarning,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  ArrowRight,
  AlertOctagon,
  CalendarCheck2,
  Swords,
  MessageSquare,
  Mail,
  Palette,
  Square,
  Terminal,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { ModalShell } from '../components/ModalShell';
import { ToastPortal } from '../components/Portal';
import { TranslationModal } from '../components/TranslationModal';
import { VerdictBadge } from '../components/VerdictBadge';
import { SubmissionHashBadge } from '../components/SubmissionHashBadge';
import { getSubmissionPath } from '../utils/submissionUrl';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { WpAdminProblemEditor } from '../components/WpAdminProblemEditor';
import { WpAdminContestEditor } from '../components/WpAdminContestEditor';
import { WpAdminOrganizationEditor } from '../components/WpAdminOrganizationEditor';
import { AdminMediaPanel } from '../components/AdminMediaPanel';
import { AdminCloudflaredPanel } from '../components/AdminCloudflaredPanel';
import { AdminSystemLogsPanel } from '../components/AdminSystemLogsPanel';
import { AdminAuditLogsPanel } from '../components/AdminAuditLogsPanel';
import { AdminCheckinPanel } from '../components/AdminCheckinPanel';
import { AdminPvpPanel } from '../components/AdminPvpPanel';
import { AdminChatPanel } from '../components/AdminChatPanel';
import { AdminUsersPanel } from '../components/AdminUsersPanel';
import { AdminBrandingPanel } from '../components/AdminBrandingPanel';
import { AdminIdeRunnersSection, type IdeRunnerItem } from '../components/AdminIdeRunnersSection';
const AdminBlogPanel = React.lazy(() => import('../components/AdminBlogPanel'));
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { formatDateTime } from '../utils/format';
import { getJudgeCrashBannerKind } from '../utils/judgeCrash';
import {
  type AdminPanelTabKey,
  canSeeAdminTab,
  getAccessibleAdminTabs,
  hasAnyEffectivePermission,
  hasEffectivePermission,
  isGlobalAdmin,
  isSiteOwner,
} from '../utils/permissions';

interface AdminStats {
  kpi: {
    users_count: number;
    active_users_24h: number;
    banned_count: number;
    muted_count: number;
    problems_count: number;
    contests_count: number;
    organizations_count: number;
    blogs_count: number;
    tickets_count: number;
    judges_count: number;
  };
  activity?: Array<{ date: string; count: number }>;
  verdicts?: Record<string, number>;
}

interface AdminProblemItem {
  id: number;
  code: string;
  name: string;
  difficulty_rating?: number | null;
  difficulty_tier?: string;
  points?: number;
  time_limit?: number;
  memory_limit?: number;
  is_public?: boolean;
  visibility_status?: 'public' | 'scheduled' | 'org_private' | 'private';
  publish_date?: string;
  problem_group?: string;
}

interface AdminContestItem {
  id: number;
  key: string;
  name: string;
  format?: string;
  format_name?: string;
  start_time?: string;
  end_time?: string;
  is_rated?: boolean;
  is_public?: boolean;
  is_private?: boolean;
  is_frozen?: boolean;
  pinned?: boolean;
  deleted_at?: string | null;
  participant_count?: number;
  problem_count?: number;
}

interface AdminOrganizationItem {
  id: number;
  slug: string;
  name: string;
  short_name?: string;
  is_open?: boolean;
  is_unlisted?: boolean;
  member_count?: number;
  max_size?: number | null;
  paid_credit?: number;
  current_consumed_credit?: number;
}

interface AdminSubmissionItem {
  id: number;
  public_id?: string;
  short_id?: string;
  username: string;
  problem_code: string;
  language: string;
  verdict: string;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  points: number;
  time_taken?: number | null;
  memory_taken?: number | null;
}

interface JudgeRuntimeInfo {
  reachable: boolean;
  exists: boolean;
  container_name: string;
  status?: string | null;
  running?: boolean | null;
  exit_code?: number | null;
  oom_killed?: boolean;
  health?: string | null;
}

interface AdminJudgeItem {
  id?: number;
  name: string;
  online?: boolean;
  is_blocked?: boolean;
  load?: number;
  ping_ms?: number | null;
  grading_slots?: number;
  concurrency?: number;
  memory_limit_mb?: number;
  cpu_limit?: number;
  pids_limit?: number;
  managed_container?: boolean;
  desired_state?: string;
  image_ref?: string;
  description?: string;
  languages?: string[];
  key_prefix?: string;
  auto_start?: boolean;
  container_name?: string;
  effective_container_name?: string;
  auto_start_disabled_by_crash?: boolean;
  last_auto_start_at?: string | null;
  last_crash_at?: string | null;
  last_crash_reason?: string;
  last_crash_error_id?: string;
  container_runtime?: JudgeRuntimeInfo;
}

interface PodmanContainerItem {
  name: string;
  state: string;
  status: string;
  image: string;
}

const JUDGE_LANGUAGE_OPTIONS = ['CPP14', 'cpp_themis', 'C11', 'PAS', 'PP', 'PY3', 'JAVA'] as const;

function normalizeUiJudgeLangs(langs?: string[]): string[] {
  if (!Array.isArray(langs) || langs.length === 0) return [...JUDGE_LANGUAGE_OPTIONS];
  const aliasMap: Record<string, string> = {
    C: 'C11',
    CPP: 'CPP14',
    CPP_THEMIS: 'cpp_themis',
    PYTHON3: 'PY3',
    PASCAL: 'PAS',
  };
  const valid = new Set<string>(JUDGE_LANGUAGE_OPTIONS);
  const mapped = langs
    .map((l) => {
      const up = String(l).trim().toUpperCase();
      return aliasMap[up] || up;
    })
    .filter((l) => valid.has(l));
  return mapped.length > 0 ? Array.from(new Set(mapped)) : [...JUDGE_LANGUAGE_OPTIONS];
}

interface AdminLanguageItem {
  id: number;
  key: string;
  name: string;
  short_name?: string;
  common_name?: string;
  ace_mode?: string;
}

interface AdminTicketItem {
  id: number;
  username: string;
  title: string;
  status: string;
  message_count?: number;
}

interface SiteConfigState {
  site_name: string;
  site_code: string;
  default_time_limit: number;
  default_memory_limit: number;
  registration_open: boolean;
  submissions_open: boolean;
  theme_default: string;
  max_submission_size_kb: number;
  base_url?: string;
  configured_base_url?: string;
}

type TabKey = AdminPanelTabKey;

export const AdminView: React.FC<{ initialTab?: TabKey }> = ({ initialTab }) => {
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [selectedTab, setSelectedTab] = useState<TabKey>(() => {
    if (initialTab) return initialTab;
    const tabParam = searchParams.get('tab') as TabKey | null;
    if (
      tabParam &&
      [
        'overview',
        'problems',
        'contests',
        'organizations',
        'blogs',
        'submissions',
        'users',
        'checkin',
        'pvp_system',
        'chat',
        'judges',
        'media',
        'branding',
        'tickets',
        'cloudflared',
        'logs',
        'audit_logs',
      ].includes(tabParam)
    ) {
      return tabParam;
    }
    return 'overview';
  });
  const allowedTabKeys = getAccessibleAdminTabs(user);
  const activeTab: TabKey = canSeeAdminTab(user, selectedTab)
    ? selectedTab
    : (allowedTabKeys[0] ?? 'overview');
  const setActiveTab = (next: TabKey) => setSelectedTab(next);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // Stats data
  const [stats, setStats] = useState<AdminStats | null>(null);

  // Entities data
  const [problems, setProblems] = useState<AdminProblemItem[]>([]);
  const [contests, setContests] = useState<AdminContestItem[]>([]);
  const [organizations, setOrganizations] = useState<AdminOrganizationItem[]>([]);
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([]);
  const [judges, setJudges] = useState<AdminJudgeItem[]>([]);
  const [ideRunners, setIdeRunners] = useState<IdeRunnerItem[]>([]);
  const [loadedIdeRunners, setLoadedIdeRunners] = useState(false);
  const [workerSubTab, setWorkerSubTab] = useState<'judges' | 'runners' | 'languages'>('judges');
  const [healthSummary, setHealthSummary] = useState<{
    online_judges: number;
    configured_judges: number;
    online_ide_runners: number;
    configured_ide_runners: number;
  } | null>(null);
  const [availableContainers, setAvailableContainers] = useState<PodmanContainerItem[]>([]);
  const [loadingContainers, setLoadingContainers] = useState(false);
  const [languages, setLanguages] = useState<AdminLanguageItem[]>([]);
  const [tickets, setTickets] = useState<AdminTicketItem[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfigState>({
    site_name: 'Toi Yêu Yuri Online Judge',
    site_code: 'TYYOJ',
    default_time_limit: 2.0,
    default_memory_limit: 256,
    registration_open: true,
    submissions_open: true,
    theme_default: 'system',
    max_submission_size_kb: 64,
    base_url: '',
    configured_base_url: '',
  });
  const [openErrorCount, setOpenErrorCount] = useState<number>(0);

  // Modal controls
  const [problemEditorState, setProblemEditorState] = useState<{ open: boolean; editCode: string | null }>({
    open: false,
    editCode: null,
  });

  const [contestEditorState, setContestEditorState] = useState<{ open: boolean; editKey: string | null }>(() => {
    const editContest = searchParams.get('edit_contest');
    return editContest ? { open: true, editKey: editContest } : { open: false, editKey: null };
  });
  const [contestSearch, setContestSearch] = useState('');
  const [contestMonth, setContestMonth] = useState('');
  const [contestYear, setContestYear] = useState('');
  const [showDeletedContests, setShowDeletedContests] = useState(false);

  const [orgEditorState, setOrgEditorState] = useState<{ open: boolean; editSlug: string | null }>(() => {
    const editOrg = searchParams.get('edit_org');
    return editOrg ? { open: true, editSlug: editOrg } : { open: false, editSlug: null };
  });

  

  const [isTicketReplyOpen, setIsTicketReplyOpen] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [replyMessage, setReplyMessage] = useState('');

  // Judge Creation, Edit & Credentials Modal states
  const [isJudgeModalOpen, setIsJudgeModalOpen] = useState(false);
  const [editingJudge, setEditingJudge] = useState<AdminJudgeItem | null>(null);
  const [judgeForm, setJudgeForm] = useState({
    name: '',
    description: '',
    grading_slots: 2,
    memory_limit_mb: 2048,
    cpu_limit: 2.0,
    pids_limit: 256,
    start_enabled: true,
    auto_start_container: true,
    auto_start: true,
    container_name: '',
    supported_languages: [...JUDGE_LANGUAGE_OPTIONS] as string[],
  });
  const [judgeSubmitting, setJudgeSubmitting] = useState(false);
  const [retryingJudgeProvision, setRetryingJudgeProvision] = useState(false);
  const [containerDrafts, setContainerDrafts] = useState<Record<number, string>>({});
  const [savingAutoStartId, setSavingAutoStartId] = useState<number | null>(null);
  const [startingJudgeId, setStartingJudgeId] = useState<number | null>(null);
  const [copiedCrashErrorId, setCopiedCrashErrorId] = useState<string | null>(null);
  const [judgeCredsModal, setJudgeCredsModal] = useState<{
    id?: number;
    name: string;
    auth_key: string;
    judge_yml: string;
    podman_command: string;
    isRotation: boolean;
    autoStartRequested: boolean;
    container_provisioned: boolean;
    container_name: string;
    container_error: string | null;
  } | null>(null);
  const [copiedJudgeField, setCopiedJudgeField] = useState<'key' | 'yml' | 'podman' | null>(null);

  const isOwner = isSiteOwner(user);
  const isAdminGlobal = isGlobalAdmin(user);
  const canImpersonateUsers = Boolean(
    isAdminGlobal || hasEffectivePermission(user, 'impersonate_user')
  );
  const canCreateAdminProblemFlag = Boolean(
    isAdminGlobal || hasAnyEffectivePermission(user, ['edit_all_problem', 'edit_own_problem'])
  );
  const canDeleteAdminProblemFlag = Boolean(
    isAdminGlobal || hasAnyEffectivePermission(user, ['delete_problem', 'edit_all_problem'])
  );
  const canCreateAdminContestFlag = Boolean(
    isAdminGlobal || hasAnyEffectivePermission(user, ['edit_all_contest', 'edit_own_contest'])
  );
  const canRateAdminContestFlag = Boolean(
    isAdminGlobal || hasEffectivePermission(user, 'contest_rating')
  );
  const canRejudgeSubFlag = Boolean(
    isAdminGlobal || hasEffectivePermission(user, 'rejudge_submission')
  );
  const canAbortSubFlag = Boolean(
    isAdminGlobal || hasEffectivePermission(user, 'abort_submission')
  );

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

  const getHeaders = useCallback(() => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, [token]);

  const fetchJudgeContainers = useCallback(() => {
    if (!token) return;
    fetch('/api/v2/admin/judges/containers', { headers: getHeaders() })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.data)) {
          setAvailableContainers(d.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingContainers(false));
  }, [token, getHeaders]);

  const handleReloadContainers = () => {
    setLoadingContainers(true);
    fetchJudgeContainers();
  };

  const loadDataForTab = useCallback(
    (tab: TabKey) => {
      if (!token || !canSeeAdminTab(user, tab)) return;
      const headers = getHeaders();

      if (tab === 'overview') {
        fetch('/api/v2/admin/stats', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setStats(d.data);
          })
          .catch(() => {});
        fetch('/api/v2/health', { cache: 'no-store' })
          .then((r) => r.json())
          .then((d) => {
            if (typeof d?.online_judges === 'number') {
              setHealthSummary({
                online_judges: d.online_judges ?? 0,
                configured_judges: d.configured_judges ?? 0,
                online_ide_runners: d.online_ide_runners ?? 0,
                configured_ide_runners: d.configured_ide_runners ?? 0,
              });
            }
          })
          .catch(() => {});
      } else if (tab === 'problems') {
        fetch('/api/v2/admin/problems', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setProblems(d.data);
          })
          .catch(() => {});
      } else if (tab === 'contests') {
        const qs = new URLSearchParams();
        if (showDeletedContests) qs.set('include_deleted', '1');
        if (contestSearch.trim()) qs.set('search', contestSearch.trim());
        if (contestMonth) qs.set('month', contestMonth);
        if (contestYear) qs.set('year', contestYear);
        const q = qs.toString() ? `?${qs.toString()}` : '';
        fetch(`/api/v2/admin/contests${q}`, { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setContests(d.data);
          })
          .catch(() => {});
      } else if (tab === 'organizations') {
        fetch('/api/v2/admin/organizations', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setOrganizations(d.data);
          })
          .catch(() => {});
      } else if (tab === 'submissions') {
        fetch('/api/v2/admin/submissions', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setSubmissions(d.data);
          })
          .catch(() => {});
      } else if (tab === 'judges') {
        fetch('/api/v2/admin/judges', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setJudges(d.data);
          })
          .catch(() => {});
        fetch('/api/v2/admin/ide-runners', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (Array.isArray(d.data)) setIdeRunners(d.data);
          })
          .catch(() => {})
          .finally(() => setLoadedIdeRunners(true));
        fetchJudgeContainers();
        fetch('/api/v2/admin/languages', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setLanguages(d.data);
          })
          .catch(() => {});
      } else if (tab === 'tickets') {
        fetch('/api/v2/admin/tickets', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setTickets(d.data);
          })
          .catch(() => {});
        if (isGlobalAdmin(user)) {
          fetch('/api/v2/admin/settings', { headers })
            .then((r) => r.json())
            .then((d) => {
              if (d.data) {
                setSiteConfig({
                  ...d.data,
                  base_url: d.data.configured_base_url || d.data.base_url || '',
                });
              }
            })
            .catch(() => {});
        }
      }
    },
    [token, user, getHeaders, fetchJudgeContainers, showDeletedContests, contestSearch, contestMonth, contestYear]
  );

  useEffect(() => {
    if (!token || !isGlobalAdmin(user)) return;
    let active = true;
    fetch('/api/v2/admin/logs?resolved=open&limit=1', { headers: getHeaders() })
      .then((r) => r.json())
      .then((d) => {
        const count = d?.summary?.total_open ?? d?.data?.summary?.total_open;
        if (active && typeof count === 'number') {
          setOpenErrorCount(count);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user, activeTab, getHeaders]);

  useEffect(() => {
    loadDataForTab(activeTab);
  }, [activeTab, loadDataForTab]);

  useQuery({
    queryKey: ['admin-tab-sync', activeTab, Boolean(token)],
    enabled: Boolean(token),
    queryFn: async () => {
      loadDataForTab(activeTab);
      return Date.now();
    },
    refetchInterval: activeTab === 'overview' || activeTab === 'submissions' || activeTab === 'judges' ? 15_000 : 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchIntervalInBackground: false,
  });

  useSocketRoom(
    token && (activeTab === 'judges' || activeTab === 'overview') ? 'judge_status_admin' : null,
    token,
    {
      judge_status_update: (payload: unknown) => {
        const data = payload as { judges?: AdminJudgeItem[] } | null;
        if (Array.isArray(data?.judges)) {
          setJudges(data.judges);
        } else {
          loadDataForTab(activeTab);
        }
      },
    },
    [['admin-tab-sync', activeTab, Boolean(token)]]
  );

  useSocketRoom(
    token && (activeTab === 'submissions' || activeTab === 'overview') ? 'submissions_feed' : null,
    token,
    {
      submission_update: () => {
        loadDataForTab(activeTab);
      },
    },
    [['admin-tab-sync', activeTab, Boolean(token)]]
  );

  // Actions
  const handleRejudge = async (id: number) => {
    const res = await fetch(`/api/v2/admin/submission/${id}/rejudge`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || `${t('admin.rejudge_ok')} #${id}`);
      loadDataForTab('submissions');
    } else {
      showToast(d.error || t('admin.rejudge_err'), true);
    }
  };

  const handleAbort = async (id: number) => {
    const res = await fetch(`/api/v2/admin/submission/${id}/abort`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || `${t('admin.abort_ok')} #${id}`);
      loadDataForTab('submissions');
    } else {
      showToast(d.error || t('admin.abort_err'), true);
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
      showToast(d.message || `${t('admin.impersonate_ok')} ${targetUser}`);
    } else {
      showToast(d.error || t('admin.impersonate_err'), true);
    }
  };

  const handleToggleBlockJudge = async (name: string) => {
    const res = await fetch(`/api/v2/admin/judge/${name}/toggle-block`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || t('admin.judge_toggle_ok'));
      loadDataForTab('judges');
    } else {
      showToast(d.error || t('admin.judge_toggle_err'), true);
    }
  };

  /** Ensures manual Podman snippets always disable remote registry pulls (`--pull=never`). */
  const formatJudgePodmanCommand = (cmd?: string | null): string => {
    const raw = (cmd || '').trim();
    if (!raw || raw.includes('--pull=never')) return raw;
    if (raw.includes('--network=host')) {
      return raw.replace('--network=host', '--pull=never \\\n  --network=host');
    }
    return raw.replace('podman run -d', 'podman run -d --pull=never');
  };

  const openCreateJudgeModal = () => {
    setEditingJudge(null);
    setJudgeForm({
      name: '',
      description: 'Automated Judge Worker',
      grading_slots: 2,
      memory_limit_mb: 2048,
      cpu_limit: 2.0,
      pids_limit: 256,
      start_enabled: true,
      auto_start_container: true,
      auto_start: true,
      container_name: '',
      supported_languages: [...JUDGE_LANGUAGE_OPTIONS],
    });
    fetchJudgeContainers();
    setIsJudgeModalOpen(true);
  };

  const openEditJudgeModal = (j: AdminJudgeItem) => {
    setEditingJudge(j);
    setJudgeForm({
      name: j.name,
      description: j.description || '',
      grading_slots: j.concurrency ?? j.grading_slots ?? 2,
      memory_limit_mb: j.memory_limit_mb ?? 2048,
      cpu_limit: j.cpu_limit ?? 2.0,
      pids_limit: j.pids_limit ?? 256,
      start_enabled: !j.is_blocked,
      auto_start_container: false,
      auto_start: Boolean(j.auto_start),
      container_name: j.container_name || '',
      supported_languages: normalizeUiJudgeLangs(j.languages),
    });
    fetchJudgeContainers();
    setIsJudgeModalOpen(true);
  };

  const renderContainerSelector = (
    selectId: string,
    inputId: string,
    val: string,
    onChangeVal: (next: string) => void,
    placeholderText: string,
  ) => {
    const hasMatch = availableContainers.some((c) => c.name === val);
    return (
      <>
        <div className="inline-flex items-center gap-1.5 min-w-0">
          <select
            id={selectId}
            aria-label={t('admin.judge_container_picker_label')}
            value={val}
            onChange={(e) => onChangeVal(e.target.value)}
            className="tyyoj-input min-h-[34px] rounded-lg px-2.5 text-xs font-mono max-w-[230px]"
          >
            <option value="">-- {t('admin.judge_container_auto')} --</option>
            {availableContainers.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.state})
              </option>
            ))}
            {val && !hasMatch && <option value={val}>{val}</option>}
          </select>
          <button
            type="button"
            disabled={loadingContainers}
            onClick={handleReloadContainers}
            title={t('admin.judge_containers_reload')}
            aria-label={t('admin.judge_containers_reload')}
            className="tyyoj-btn-secondary inline-flex items-center justify-center px-2 min-h-[34px] rounded-lg text-xs disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${loadingContainers ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <input
          id={inputId}
          type="text"
          value={val}
          onChange={(e) => onChangeVal(e.target.value)}
          placeholder={placeholderText}
          className="tyyoj-input min-h-[34px] rounded-lg px-2.5 text-xs font-mono flex-1 min-w-[160px] max-w-xs"
        />
      </>
    );
  };

  const toggleJudgeLang = (langKey: string) => {
    setJudgeForm((prev) => {
      const exists = prev.supported_languages.includes(langKey);
      const next = exists
        ? prev.supported_languages.filter((k) => k !== langKey)
        : [...prev.supported_languages, langKey];
      return { ...prev, supported_languages: next };
    });
  };

  const handleSaveJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (judgeForm.supported_languages.length === 0) {
      showToast(t('admin.judge_lang_required'), true);
      return;
    }
    setJudgeSubmitting(true);
    try {
      const isEdit = Boolean(editingJudge?.id);
      const url = isEdit ? `/api/v2/admin/judges/${editingJudge?.id}` : '/api/v2/admin/judges';
      const payload = isEdit
        ? {
            description: judgeForm.description,
            is_blocked: !judgeForm.start_enabled,
            supported_languages: judgeForm.supported_languages,
            grading_slots: Number(judgeForm.grading_slots) || 2,
            concurrency: Number(judgeForm.grading_slots) || 2,
            memory_limit_mb: Number(judgeForm.memory_limit_mb) || 2048,
            cpu_limit: Number(judgeForm.cpu_limit) || 2.0,
            pids_limit: Number(judgeForm.pids_limit) || 256,
            auto_start: judgeForm.auto_start,
            container_name: judgeForm.container_name.trim(),
          }
        : {
            name: judgeForm.name.trim(),
            description: judgeForm.description,
            is_blocked: !judgeForm.start_enabled,
            auto_start_container: judgeForm.auto_start_container,
            start_immediately: judgeForm.auto_start_container,
            auto_start: judgeForm.auto_start,
            container_name: judgeForm.container_name.trim(),
            supported_languages: judgeForm.supported_languages,
            grading_slots: Number(judgeForm.grading_slots) || 2,
            concurrency: Number(judgeForm.grading_slots) || 2,
            memory_limit_mb: Number(judgeForm.memory_limit_mb) || 2048,
            cpu_limit: Number(judgeForm.cpu_limit) || 2.0,
            pids_limit: Number(judgeForm.pids_limit) || 256,
          };
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || t('admin.judge_save_err'), true);
        return;
      }
      setIsJudgeModalOpen(false);
      showToast(d.message || t('admin.judge_save_ok'));
      if (!isEdit && d.auth_key) {
        const jName = d.judge?.name || judgeForm.name.trim();
        setCopiedJudgeField(null);
        setJudgeCredsModal({
          id: d.id || d.judge?.id,
          name: jName,
          auth_key: d.auth_key,
          judge_yml: d.judge_yml || '',
          podman_command: formatJudgePodmanCommand(d.podman_command),
          isRotation: false,
          autoStartRequested: judgeForm.auto_start_container,
          container_provisioned: Boolean(d.container_provisioned),
          container_name: d.container_name || `tyyoj-judge-${jName}`,
          container_error: d.container_error || null,
        });
      }
      loadDataForTab('judges');
    } catch {
      showToast(t('admin.judge_network_err'), true);
    } finally {
      setJudgeSubmitting(false);
    }
  };

  const handleRegenerateJudgeKey = async (j: AdminJudgeItem) => {
    if (!j.id || !confirm(t('admin.judge_confirm_regen'))) return;
    const res = await fetch(`/api/v2/admin/judges/${j.id}/regenerate-key`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok && d.auth_key) {
      const jName = d.name || j.name;
      setCopiedJudgeField(null);
      setJudgeCredsModal({
        id: d.id || j.id,
        name: jName,
        auth_key: d.auth_key,
        judge_yml: d.judge_yml || '',
        podman_command: formatJudgePodmanCommand(d.podman_command),
        isRotation: true,
        autoStartRequested: Boolean(d.container_provisioned || d.container_error),
        container_provisioned: Boolean(d.container_provisioned),
        container_name: d.container_name || `tyyoj-judge-${jName}`,
        container_error: d.container_error || null,
      });
      showToast(d.message || t('admin.judge_regen_ok'));
      loadDataForTab('judges');
    } else {
      showToast(d.error || t('admin.judge_regen_err'), true);
    }
  };

  const handleProvisionJudgeContainer = async (
    judgeId: number | undefined,
    judgeName: string,
    existingAuthKey?: string,
  ) => {
    if (!judgeId) return;
    setRetryingJudgeProvision(true);
    try {
      const bodyPayload = existingAuthKey ? { auth_key: existingAuthKey } : {};
      const res = await fetch(`/api/v2/admin/judges/${judgeId}/provision-container`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(bodyPayload),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || t('admin.judge_provision_err'), true);
        return;
      }
      const resolvedKey = d.auth_key || existingAuthKey || '';
      setJudgeCredsModal((prev) => ({
        id: d.id || judgeId,
        name: d.name || judgeName,
        auth_key: resolvedKey,
        judge_yml: d.judge_yml || prev?.judge_yml || '',
        podman_command: formatJudgePodmanCommand(d.podman_command || prev?.podman_command),
        isRotation: Boolean(d.key_rotated) || Boolean(prev?.isRotation),
        autoStartRequested: true,
        container_provisioned: Boolean(d.container_provisioned),
        container_name: d.container_name || prev?.container_name || `tyyoj-judge-${judgeName}`,
        container_error: d.container_error || null,
      }));
      if (d.container_provisioned) {
        showToast(d.message || t('admin.judge_provision_ok'));
      } else {
        showToast(d.container_error || d.message || t('admin.judge_manual_required'), true);
      }
      loadDataForTab('judges');
    } catch {
      showToast(t('admin.judge_provision_net_err'), true);
    } finally {
      setRetryingJudgeProvision(false);
    }
  };

  const handleUpdateJudgeAutoStart = async (
    j: AdminJudgeItem,
    nextAutoStart: boolean,
    containerNameOverride?: string,
  ) => {
    if (!j.id) return;
    setSavingAutoStartId(j.id);
    try {
      const draftContainer =
        containerNameOverride !== undefined
          ? containerNameOverride
          : (containerDrafts[j.id] ?? j.container_name ?? '');
      const res = await fetch(`/api/v2/admin/judges/${j.id}/auto-start`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({
          auto_start: nextAutoStart,
          container_name: draftContainer.trim(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || t('admin.judge_autostart_err'), true);
        return;
      }
      if (d.judge?.id) {
        setContainerDrafts((prev) => {
          const next = { ...prev };
          delete next[d.judge.id];
          return next;
        });
      }
      showToast(d.message || t('admin.judge_autostart_ok'));
      loadDataForTab('judges');
    } catch {
      showToast(t('admin.judge_network_err'), true);
    } finally {
      setSavingAutoStartId(null);
    }
  };

  const handleStartJudgeNow = async (j: AdminJudgeItem) => {
    if (!j.id) return;
    setStartingJudgeId(j.id);
    try {
      const res = await fetch(`/api/v2/admin/judges/${j.id}/start`, {
        method: 'POST',
        headers: getHeaders(),
      });
      const d = await res.json();
      if (!res.ok) {
        const msg = d.error_id
          ? `${d.error || t('admin.judge_start_crash')} (${d.error_id})`
          : d.error || t('admin.judge_start_crash');
        showToast(msg, true);
      } else {
        showToast(d.message || t('admin.judge_start_ok'));
      }
      loadDataForTab('judges');
    } catch {
      showToast(t('admin.judge_network_err'), true);
    } finally {
      setStartingJudgeId(null);
    }
  };

  const handleCopyCrashErrorId = async (errorId: string) => {
    try {
      await navigator.clipboard.writeText(errorId);
      setCopiedCrashErrorId(errorId);
      setTimeout(() => setCopiedCrashErrorId(null), 2000);
    } catch {
      showToast(t('admin.clipboard_err'), true);
    }
  };

  const handleInspectCrashErrorLog = (errorId: string) => {
    setSelectedTab('logs');
    navigate(`/admin?tab=logs&q=${encodeURIComponent(errorId)}`);
  };

  const handleJudgeContainerLifecycle = async (
    j: AdminJudgeItem,
    action: 'stop' | 'restart' | 'recreate',
  ) => {
    if (!j.id) return;
    setStartingJudgeId(j.id);
    try {
      const res = await fetch(`/api/v2/admin/judges/${j.id}/${action}`, {
        method: 'POST',
        headers: getHeaders(),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(d.error || t('admin.worker_action_err'), true);
      } else {
        showToast(d.message || t('admin.worker_action_ok'));
      }
      loadDataForTab('judges');
    } catch {
      showToast(t('admin.judge_network_err'), true);
    } finally {
      setStartingJudgeId(null);
    }
  };

  const handleDeleteJudge = async (j: AdminJudgeItem) => {
    if (!j.id || !confirm(t('admin.judge_confirm_delete'))) return;
    const res = await fetch(`/api/v2/admin/judges/${j.id}?force=true`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || t('admin.judge_delete_ok'));
      loadDataForTab('judges');
    } else {
      showToast(d.error || t('admin.judge_delete_err'), true);
    }
  };

  const copyJudgeSnippet = async (field: 'key' | 'yml' | 'podman', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedJudgeField(field);
      setTimeout(() => setCopiedJudgeField(null), 2000);
    } catch {
      showToast(t('admin.clipboard_err'), true);
    }
  };

  const handleCloseTicket = async (id: number) => {
    const res = await fetch(`/api/v2/admin/ticket/${id}/close`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || t('admin.ticket_closed_ok'));
      loadDataForTab('tickets');
    } else {
      showToast(d.error || t('admin.ticket_close_err'), true);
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
      showToast(t('admin.ticket_reply_ok'));
      setIsTicketReplyOpen(false);
      setReplyMessage('');
      loadDataForTab('tickets');
    } else {
      showToast(d.error || t('admin.ticket_reply_err'), true);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v2/admin/settings', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(siteConfig),
    });
    const d = await res.json();
    if (res.ok) {
      if (d.data) {
        setSiteConfig({
          ...d.data,
          base_url: d.data.configured_base_url || d.data.base_url || '',
        });
      }
      showToast(d.message || t('admin.settings_saved'));
    } else {
      showToast(d.error || t('admin.config_save_err'), true);
    }
  };

  const allTabs: { key: TabKey; label: string; icon: LucideIcon }[] = [
    { key: 'overview', label: t('admin.overview'), icon: BarChart3 },
    { key: 'branding', label: t('admin.branding'), icon: Palette },
    { key: 'problems', label: t('admin.problems'), icon: Code2 },
    { key: 'contests', label: t('admin.contests'), icon: Trophy },
    { key: 'organizations', label: t('admin.organizations'), icon: Building2 },
    { key: 'blogs', label: t('admin.blogs'), icon: Newspaper },
    { key: 'submissions', label: t('admin.submissions'), icon: Clock },
    { key: 'users', label: t('admin.users_roles'), icon: Users },
    { key: 'checkin', label: t('admin.checkin_tab'), icon: CalendarCheck2 },
    { key: 'pvp_system', label: t('admin.pvp_tab'), icon: Swords },
    { key: 'chat', label: t('admin.chat_tab'), icon: MessageSquare },
    { key: 'judges', label: t('admin.judges_langs'), icon: Server },
    { key: 'media', label: t('admin.media'), icon: ImageIcon },
    { key: 'tickets', label: t('admin.tickets_config'), icon: Settings },
    { key: 'cloudflared', label: 'Cloudflared', icon: Cloud },
    { key: 'logs', label: t('admin.logs_errors'), icon: FileWarning },
    { key: 'audit_logs', label: t('admin.audit_logs'), icon: History },
  ];
  const tabs = allTabs.filter((tab) => canSeeAdminTab(user, tab.key));

  return (
    <ProtectedRoute requireAdminAccess>
      <div className="space-y-6 py-4">
        {/* Toast (portaled at top z-[70] alert layer) */}
        {toastMsg && (
          <ToastPortal>
            <div
              className={`flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold transition-all ${
                toastMsg.isError
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-emerald-600 text-white border-emerald-500'
              }`}
            >
              {toastMsg.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
              <span>{toastMsg.text}</span>
            </div>
          </ToastPortal>
        )}

        {/* Header */}
        <div className="tyyoj-glass rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-2.5 rounded-xl bg-pink-500/12 text-pink-600 dark:text-pink-400 border border-pink-500/25 shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display-page text-slate-900 dark:text-white">
                {t('admin.title')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t('admin.subtitle')}
              </p>
            </div>
          </div>
        </div>

        {/* Left Glass Sidebar + Main Studio Column */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <aside
            data-admin-sidebar="true"
            className={`w-full shrink-0 tyyoj-glass rounded-2xl p-2.5 lg:sticky lg:top-16 lg:z-30 transition-all ${
              sidebarCollapsed ? 'lg:w-[74px]' : 'lg:w-64'
            }`}
          >
            <div className="hidden lg:flex items-center justify-between px-2 pb-2 mb-1 border-b border-slate-900/10 dark:border-white/10">
              {!sidebarCollapsed && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('nav.admin')}
                </span>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={sidebarCollapsed ? t('admin.sidebar_expand') : t('admin.sidebar_collapse')}
                aria-label={sidebarCollapsed ? t('admin.sidebar_expand') : t('admin.sidebar_collapse')}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer transition ml-auto"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex flex-wrap lg:flex-col gap-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    title={tab.label}
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-2.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                      sidebarCollapsed ? 'lg:justify-center lg:px-0' : 'lg:w-full text-left'
                    } ${
                      active
                        ? 'bg-pink-600 text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className={`truncate flex-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{tab.label}</span>
                    {tab.key === 'logs' && openErrorCount > 0 && !sidebarCollapsed && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono shrink-0 ${
                          active
                            ? 'bg-white/25 text-white'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {openErrorCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="flex-1 min-w-0 w-full space-y-6">
        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {activeTab === 'overview' && stats && (
          <div className="space-y-6">
            {healthSummary &&
              (healthSummary.online_judges === 0 || healthSummary.online_ide_runners === 0) && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 text-xs">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {t('admin.overview_zero_workers_title')}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {t('admin.overview_zero_workers_desc')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkerSubTab(
                        healthSummary.online_judges === 0 ? 'judges' : 'runners',
                      );
                      setActiveTab('judges');
                    }}
                    className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>{t('admin.overview_zero_workers_cta')}</span>
                  </button>
                </div>
              )}

            {/* 10 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {[
                { label: t('admin.kpi_users'), value: stats.kpi.users_count, icon: Users },
                { label: t('admin.kpi_active'), value: stats.kpi.active_users_24h, icon: Clock },
                { label: t('admin.kpi_banned'), value: stats.kpi.banned_count, icon: Ban },
                { label: t('admin.kpi_muted'), value: stats.kpi.muted_count, icon: VolumeX },
                { label: t('admin.kpi_problems'), value: stats.kpi.problems_count, icon: Code2 },
                { label: t('admin.kpi_contests'), value: stats.kpi.contests_count, icon: Trophy },
                { label: t('admin.kpi_orgs'), value: stats.kpi.organizations_count, icon: Building2 },
                { label: t('admin.kpi_blogs'), value: stats.kpi.blogs_count, icon: Newspaper },
                { label: t('admin.kpi_tickets'), value: stats.kpi.tickets_count, icon: HelpCircle },
                { label: t('admin.kpi_judges'), value: stats.kpi.judges_count, icon: Server },
              ].map((kpi, idx) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={idx}
                    className="tyyoj-glass p-4 rounded-2xl flex items-center gap-3"
                  >
                    <div className="p-2.5 rounded-xl tyyoj-glass-subtle text-pink-600 dark:text-pink-400">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums-meta">
                        {kpi.value}
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                        {kpi.label}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 14-Day Activity Chart (Pure Local SVG, Zero External CDN) */}
            <div className="tyyoj-glass p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('admin.activity_14d')}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{t('admin.activity_desc')}</p>
                </div>
              </div>

              {stats.activity && stats.activity.length > 0 && (
                <div className="pt-2 overflow-x-auto">
                  <div className="h-44 min-w-[420px] flex items-end gap-2 sm:gap-3 px-2 border-b border-slate-900/10 dark:border-white/10">
                    {(() => {
                      const maxVal = Math.max(...stats.activity.map((a) => a.count), 5);
                      return stats.activity.map((item, i) => {
                        const heightPct = Math.max((item.count / maxVal) * 100, 4);
                        return (
                          <div key={i} className="flex-1 min-w-0 flex flex-col items-center gap-1 group relative">
                            <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-mono pointer-events-none whitespace-nowrap z-10">
                              {item.date}: {item.count}
                            </div>
                            <div
                              style={{ height: `${heightPct}%` }}
                              className="w-full rounded-t-md bg-pink-500/80 hover:bg-pink-500 transition-all cursor-pointer"
                            />
                            <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400 rotate-45 sm:rotate-0 mt-1 truncate">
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
              <div className="tyyoj-glass p-5 rounded-2xl space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('admin.verdict_distribution')}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {Object.entries(stats.verdicts).map(([verdict, count]) => (
                    <div key={verdict} className="min-w-0 p-3 rounded-xl tyyoj-glass-subtle">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{verdict}</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums-meta">{count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                        <div
                          style={{ width: `${Math.min((count / Math.max(stats.kpi.users_count * 2, 1)) * 100, 100)}%` }}
                          className="h-full bg-pink-500 rounded-full"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Impersonation Form */}
            {canImpersonateUsers && (
              <div className="tyyoj-glass p-5 rounded-2xl space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('admin.impersonate')}</h3>
                <form onSubmit={handleImpersonate} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-md">
                  <input
                    type="text"
                    value={targetUser}
                    onChange={(e) => setTargetUser(e.target.value)}
                    placeholder={t('admin.target_username_placeholder')}
                    className="tyyoj-input flex-1 min-w-0 min-h-[38px] rounded-lg px-3 text-xs"
                  />
                  <button
                    type="submit"
                    className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg font-semibold text-xs whitespace-nowrap transition cursor-pointer"
                  >
                    {t('admin.impersonate')}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PROBLEMS CRUD */}
        {activeTab === 'problems' && (
          <div className="space-y-4">
            {token && !problemEditorState.open && <ProblemGroups token={token}/>}
            {problemEditorState.open && token ? (
              <WpAdminProblemEditor
                key={problemEditorState.editCode || 'new'}
                editCode={problemEditorState.editCode}
                token={token}
                currentUsername={user?.username}
                onCancel={() => setProblemEditorState({ open: false, editCode: null })}
                onSaved={(msg, savedCode) => {
                  const wasNew = !problemEditorState.editCode;
                  showToast(msg);
                  setProblemEditorState({ open: false, editCode: null });
                  if (wasNew && savedCode) {
                    navigate(`/admin/problems/${encodeURIComponent(savedCode)}?created=1`);
                  } else {
                    loadDataForTab('problems');
                  }
                }}
              />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.problems')}</h2>
                  {canCreateAdminProblemFlag && (
                    <button
                      onClick={() => setProblemEditorState({ open: true, editCode: null })}
                      className="tyyoj-btn-primary flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('admin.add_problem')}</span>
                    </button>
                  )}
                </div>

                <div className="tyyoj-glass rounded-2xl overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_code')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('problems.difficulty')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_limits')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_points')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_visibility')}</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                        {problems.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                            <td className="py-3 px-4 font-mono font-bold text-pink-600 dark:text-pink-400 whitespace-nowrap">{p.code}</td>
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                              <div>{p.name}</div>
                              {p.problem_group && (
                                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{p.problem_group}</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <DifficultyRatingBadge rating={p.difficulty_rating ?? null} size="sm" />
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums-meta">
                              {p.time_limit ?? 0}s / {Math.ceil((p.memory_limit ?? 0) / 1024)}MB
                            </td>
                            <td className="py-3 px-4 font-mono whitespace-nowrap tabular-nums-meta">{p.points}</td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {(() => {
                                const vis = p.visibility_status || (p.is_public ? 'public' : 'private');
                                const badgeClass =
                                  vis === 'public'
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : vis === 'scheduled'
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                      : vis === 'org_private'
                                        ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                        : 'bg-slate-500/12 text-slate-700 dark:text-slate-300';
                                const labelKey =
                                  vis === 'public'
                                    ? 'admin.status_public'
                                    : vis === 'scheduled'
                                      ? 'admin.status_scheduled'
                                      : vis === 'org_private'
                                        ? 'admin.status_org_private'
                                        : 'admin.status_private';
                                return (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}>
                                    {t(labelKey)}
                                  </span>
                                );
                              })()}
                            </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            <Link
                              to={`/admin/problems/${p.code}/data`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] align-middle transition"
                              title={t('admin.edit_data')}
                            >
                              <Database className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('admin.edit_data')}</span>
                            </Link>
                            <button
                              onClick={() => setProblemEditorState({ open: true, editCode: p.code })}
                              className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                              title={t('admin.title_edit_problem')}
                            >
                              <Edit className="w-3.5 h-3.5 text-amber-500" />
                            </button>
                            <button
                              onClick={() => setTranslationEntity({ type: 'problem', id: p.code })}
                              className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                              title={t('admin.title_translations')}
                            >
                              <Globe className="w-3.5 h-3.5 text-sky-500" />
                            </button>
                            {canRejudgeSubFlag && (
                              <button
                                onClick={async () => {
                                  if (!confirm(`${t('admin.rejudge_problem_btn')} (${p.code})?`)) return;
                                  const res = await fetch(`/api/v2/admin/problems/${p.code}/rejudge`, {
                                    method: 'POST',
                                    headers: getHeaders(),
                                  });
                                  const d = await res.json();
                                  if (res.ok) {
                                    showToast(d.message || t('admin.rejudge_ok'));
                                  } else {
                                    showToast(d.error || t('admin.rejudge_err'), true);
                                  }
                                }}
                                className="tyyoj-btn-secondary p-1.5 rounded-lg text-amber-500 cursor-pointer"
                                title={t('admin.rejudge_problem_btn')}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDeleteAdminProblemFlag && (
                              <button
                                onClick={async () => {
                                  if (!confirm(`${t('admin.confirm_delete_problem')} ${p.code}?`)) return;
                                  const res = await fetch(`/api/v2/admin/problem/${p.code}`, {
                                    method: 'DELETE',
                                    headers: getHeaders(),
                                  });
                                  if (res.ok) {
                                    showToast(`${t('admin.deleted_problem_ok')} ${p.code}`);
                                    loadDataForTab('problems');
                                  }
                                }}
                                className="p-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 cursor-pointer"
                                title={t('admin.title_delete_problem')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: CONTESTS CRUD */}
        {activeTab === 'contests' && (
          <div className="space-y-4">
            {contestEditorState.open && token ? (
              <WpAdminContestEditor
                key={contestEditorState.editKey || 'new'}
                editKey={contestEditorState.editKey}
                token={token}
                currentUsername={user?.username}
                onCancel={() => setContestEditorState({ open: false, editKey: null })}
                onSaved={(msg, mode, savedKey) => {
                  navigate('/admin?tab=contests'+(mode==='continue'&&savedKey?'&edit_contest='+encodeURIComponent(savedKey):''),{replace:true});
                  showToast(msg);
                  loadDataForTab('contests');
                  if (mode === 'close') {
                    setContestEditorState({ open: false, editKey: null });
                  } else if (mode === 'continue' && savedKey) {
                    setContestEditorState({ open: true, editKey: savedKey });
                  } else if (mode === 'add_another') {
                    setContestEditorState({ open: true, editKey: null });
                  }
                }}
                onDeleted={(deletedKey) => {
                  showToast(`${t('admin.moved_contest_deleted')}: ${deletedKey}`);
                  setContestEditorState({ open: false, editKey: null });
                  loadDataForTab('contests');
                }}
                onManageTranslations={(ck) => setTranslationEntity({ type: 'contest', id: ck })}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.contests')}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {canCreateAdminContestFlag && (
                      <button
                        onClick={async () => {
                          const res = await fetch('/api/v2/admin/contests/recover', {
                            method: 'POST',
                            headers: getHeaders(),
                            body: JSON.stringify({}),
                          });
                          const d = await res.json();
                          if (res.ok) {
                            showToast(`${t('admin.recovered_contests_ok')}: ${d.recovered_count ?? 0}`);
                            loadDataForTab('contests');
                          } else {
                            showToast(d.error || t('admin.recover_contests_err'), true);
                          }
                        }}
                        className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t('admin.recover_contests')}</span>
                      </button>
                    )}
                    {canRateAdminContestFlag && (
                      <button
                        onClick={async () => {
                          const res = await fetch('/api/v2/admin/contests/rate-all', {
                            method: 'POST',
                            headers: getHeaders(),
                          });
                          const d = await res.json();
                          if (res.ok) {
                            showToast(d.message || t('admin.rate_all_ok'));
                          } else {
                            showToast(d.error || t('admin.rate_all_err'), true);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{t('admin.rate_all_contests')}</span>
                      </button>
                    )}
                    {canCreateAdminContestFlag && (
                      <button
                        onClick={() => setContestEditorState({ open: true, editKey: null })}
                        className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('admin.add_contest')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Filters Bar */}
                <div className="tyyoj-glass flex flex-wrap items-center gap-2 p-3 rounded-2xl">
                  <input
                    type="text"
                    value={contestSearch}
                    onChange={(e) => setContestSearch(e.target.value)}
                    placeholder={t('admin.contest_search_ph')}
                    className="tyyoj-input flex-1 min-w-[180px] min-h-[38px] rounded-lg px-3 text-xs"
                  />
                  <select
                    value={contestMonth}
                    onChange={(e) => setContestMonth(e.target.value)}
                    className="tyyoj-select min-h-[38px] rounded-lg px-2.5 text-xs"
                  >
                    <option value="">{t('admin.all_months')}</option>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={String(m)}>
                        {t('admin.month_prefix')} {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={contestYear}
                    onChange={(e) => setContestYear(e.target.value)}
                    className="tyyoj-select min-h-[38px] rounded-lg px-2.5 text-xs"
                  >
                    <option value="">{t('admin.all_years')}</option>
                    {['2024', '2025', '2026', '2027'].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showDeletedContests}
                      onChange={(e) => setShowDeletedContests(e.target.checked)}
                      className="accent-pink-600"
                    />
                    <span>{t('admin.show_deleted')}</span>
                  </label>
                </div>

                <div className="tyyoj-glass rounded-2xl overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_key')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_window')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_format')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_flags')}</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                        {contests.map((c) => (
                          <tr
                            key={c.id}
                            className={`hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] ${c.deleted_at ? 'opacity-60' : ''}`}
                          >
                            <td className="py-3 px-4 font-mono font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                              <Link to={`/contest/${c.key}`} className="hover:underline inline-flex items-center gap-1">
                                {c.key}
                                <ExternalLink className="w-3 h-3 opacity-60" />
                              </Link>
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                              {c.name}
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums-meta">
                                {c.problem_count ?? 0} {t('admin.probs_short')} • {c.participant_count ?? 0} {t('admin.users_short')}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums-meta">
                              {(c.start_time || '').slice(0, 10)} → {(c.end_time || '').slice(0, 10)}
                            </td>
                            <td className="py-3 px-4 font-mono uppercase whitespace-nowrap">
                              {c.format_name || c.format}
                            </td>
                            <td className="py-3 px-4 space-x-1 whitespace-nowrap">
                              {c.is_public ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold">
                                  {t('admin.flag_public')}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-semibold">
                                  {t('admin.flag_hidden')}
                                </span>
                              )}
                              {c.is_rated && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-sky-500/12 text-sky-700 dark:text-sky-300 font-semibold">
                                  {t('admin.flag_rated')}
                                </span>
                              )}
                              {c.is_frozen && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 font-semibold">
                                  {t('admin.flag_frozen')}
                                </span>
                              )}
                              {c.deleted_at && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/12 text-rose-600 dark:text-rose-400 font-semibold">
                                  {t('admin.deleted_badge')}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                              {!c.deleted_at ? (
                                <>
                                  <button
                                    onClick={() => setContestEditorState({ open: true, editKey: c.key })}
                                    className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                                    title={t('admin.title_edit_contest')}
                                  >
                                    <Edit className="w-3.5 h-3.5 text-amber-500" />
                                  </button>
                                  <button
                                    onClick={async () => {
                                      const res = await fetch(`/api/v2/admin/contests/${c.key}/clone`, {
                                        method: 'POST',
                                        headers: getHeaders(),
                                        body: JSON.stringify({}),
                                      });
                                      const d = await res.json();
                                      if (res.ok) {
                                        showToast(d.message || `${t('admin.cloned_ok')} ${c.key}`);
                                        loadDataForTab('contests');
                                      } else {
                                        showToast(d.error || t('admin.clone_err'), true);
                                      }
                                    }}
                                    className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                                    title={t('admin.title_clone_contest')}
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                  {c.is_rated && (
                                    <button
                                      onClick={async () => {
                                        const res = await fetch(`/api/v2/admin/contests/${c.key}/rate`, {
                                          method: 'POST',
                                          headers: getHeaders(),
                                        });
                                        const d = await res.json();
                                        if (res.ok) {
                                          showToast(d.message || `${t('admin.rated_ok')} ${c.key}`);
                                        } else {
                                          showToast(d.error || t('admin.rate_err'), true);
                                        }
                                      }}
                                      className="tyyoj-btn-secondary p-1.5 rounded-lg text-sky-500 cursor-pointer"
                                      title={t('admin.title_rate_contest')}
                                    >
                                      <Award className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => setTranslationEntity({ type: 'contest', id: c.key })}
                                    className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                                    title={t('admin.title_translations')}
                                  >
                                    <Globe className="w-3.5 h-3.5 text-sky-500" />
                                  </button>
                                  {canRejudgeSubFlag && (
                                    <button
                                      onClick={async () => {
                                        if (!confirm(`${t('admin.rejudge_contest_btn')} (${c.key})?`)) return;
                                        const res = await fetch(`/api/v2/admin/contests/${c.key}/rejudge`, {
                                          method: 'POST',
                                          headers: getHeaders(),
                                        });
                                        const d = await res.json();
                                        if (res.ok) {
                                          showToast(d.message || t('admin.rejudge_ok'));
                                        } else {
                                          showToast(d.error || t('admin.rejudge_err'), true);
                                        }
                                      }}
                                      className="tyyoj-btn-secondary p-1.5 rounded-lg text-amber-500 cursor-pointer"
                                      title={t('admin.rejudge_contest_btn')}
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    onClick={async () => {
                                      if (!confirm(`${t('admin.confirm_delete_contest')} ${c.key}?`)) return;
                                      const res = await fetch(`/api/v2/admin/contests/${c.key}`, {
                                        method: 'DELETE',
                                        headers: getHeaders(),
                                      });
                                      if (res.ok) {
                                        showToast(`${t('admin.deleted_contest_ok')} ${c.key}`);
                                        loadDataForTab('contests');
                                      }
                                    }}
                                    className="p-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 cursor-pointer"
                                    title={t('admin.title_delete_contest')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={async () => {
                                    const res = await fetch('/api/v2/admin/contests/recover', {
                                      method: 'POST',
                                      headers: getHeaders(),
                                      body: JSON.stringify({ ids: [c.id] }),
                                    });
                                    if (res.ok) {
                                      showToast(`${t('admin.recovered_single_ok')} ${c.key}`);
                                      loadDataForTab('contests');
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {t('admin.recover_btn')}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: ORGANIZATIONS CRUD */}
        {activeTab === 'organizations' && (
          <div className="space-y-4">
            {orgEditorState.open && token ? (
              <WpAdminOrganizationEditor
                key={orgEditorState.editSlug || 'new'}
                editSlug={orgEditorState.editSlug}
                token={token}
                onCancel={() => setOrgEditorState({ open: false, editSlug: null })}
                onSaved={(msg, mode, savedSlug) => {
                  navigate('/admin?tab=organizations'+(mode==='continue'&&savedSlug?'&edit_org='+encodeURIComponent(savedSlug):''),{replace:true});
                  showToast(msg);
                  loadDataForTab('organizations');
                  if (mode === 'close') {
                    setOrgEditorState({ open: false, editSlug: null });
                  } else if (mode === 'continue' && savedSlug) {
                    setOrgEditorState({ open: true, editSlug: savedSlug });
                  } else if (mode === 'add_another') {
                    setOrgEditorState({ open: true, editSlug: null });
                  }
                }}
                onDeleted={(deletedSlug) => {
                  showToast(`${t('admin.deleted_org_ok')} ${deletedSlug}`);
                  setOrgEditorState({ open: false, editSlug: null });
                  loadDataForTab('organizations');
                }}
                onManageTranslations={(orgSlug) =>
                  setTranslationEntity({ type: 'organization', id: orgSlug })
                }
              />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.organizations')}</h2>
                  <button
                    onClick={() => setOrgEditorState({ open: true, editSlug: null })}
                    className="tyyoj-btn-primary flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('admin.add_org')}</span>
                  </button>
                </div>

                <div className="tyyoj-glass rounded-2xl overflow-hidden">
                  <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_slug')}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_members')}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_credits')}</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                      {organizations.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            <Link to={`/organization/${o.slug}`} className="hover:underline">
                              {o.slug}
                            </Link>
                            {o.short_name && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/12 text-[10px]">
                                {o.short_name}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{o.name}</td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap tabular-nums-meta">
                            {o.member_count}
                            {o.max_size ? ` / ${o.max_size}` : ''}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 space-x-1.5 whitespace-nowrap tabular-nums-meta">
                            <span>{Number(o.paid_credit ?? 0) - Number(o.current_consumed_credit ?? 0)} cr</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${o.is_open ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'}`}>
                              {o.is_open ? t('orgs.open_badge') : t('orgs.approval_badge')}
                            </span>
                            {o.is_unlisted && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 text-[10px] font-bold">
                                {t('orgs.unlisted_badge')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            <button
                              onClick={() => setOrgEditorState({ open: true, editSlug: o.slug })}
                              className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                              title={t('admin.title_edit_org')}
                            >
                              <Edit className="w-3.5 h-3.5 text-amber-500" />
                            </button>
                            <button
                              onClick={() => setTranslationEntity({ type: 'organization', id: o.slug })}
                              className="tyyoj-btn-secondary p-1.5 rounded-lg cursor-pointer"
                              title={t('admin.title_translations')}
                            >
                              <Globe className="w-3.5 h-3.5 text-sky-500" />
                            </button>
                            <button
                              onClick={async () => {
                                if (!confirm(`${t('admin.confirm_delete_org')} ${o.slug}?`)) return;
                                const res = await fetch(`/api/v2/admin/organizations/${o.slug}`, {
                                  method: 'DELETE',
                                  headers: getHeaders(),
                                });
                                if (res.ok) {
                                  showToast(`${t('admin.deleted_org_ok')} ${o.slug}`);
                                  loadDataForTab('organizations');
                                }
                              }}
                              className="p-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 cursor-pointer"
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
              </>
            )}
          </div>
        )}

        {/* TAB 5: BLOGS CRUD */}
        {activeTab === 'blogs' && (
          <div className="space-y-4">
            <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('common.loading')}</div>}>
              <AdminBlogPanel
                token={token}
                currentUsername={user?.username}
                onToast={showToast}
              />
            </Suspense>
          </div>
        )}

        {/* TAB 6: SUBMISSIONS MODERATION */}
        {activeTab === 'submissions' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.submissions')}</h2>
            <div className="tyyoj-glass rounded-2xl overflow-hidden">
              <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_id')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_problem')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_lang')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_verdict')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_score')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_runtime')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10 tabular-nums-meta">
                  {submissions.map((s) => (
                    <tr
                      key={s.id}
                      data-submission-row-id={s.public_id || s.id}
                      onClick={() => navigate(getSubmissionPath(s, s.problem_code))}
                      className="hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] cursor-pointer transition"
                    >
                      <td
                        className="py-3 px-4 font-mono font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <SubmissionHashBadge submission={s} problemCode={s.problem_code} showCopy />
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">{s.username}</td>
                      <td className="py-3 px-4 font-mono text-pink-600 dark:text-pink-400 whitespace-nowrap">{s.problem_code}</td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{s.language}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VerdictBadge
                          verdict={s.verdict}
                          gradingPhase={s.grading_phase}
                          pretestPassed={s.pretest_passed}
                          includePretestPoints={s.include_pretest_points}
                          variant="rounded"
                        />
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{s.points}</td>
                      <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{(s.time_taken ?? 0).toFixed(2)}s | {s.memory_taken ?? 0}KB</td>
                      <td
                        className="py-3 px-4 text-right space-x-1 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canRejudgeSubFlag && (
                          <button
                            onClick={() => handleRejudge(s.id)}
                            className="tyyoj-btn-secondary px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer"
                          >
                            {t('admin.rejudge')}
                          </button>
                        )}
                        {canAbortSubFlag && (
                          <button
                            onClick={() => handleAbort(s.id)}
                            className="px-2.5 py-1 rounded bg-rose-500/12 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-600 dark:text-rose-400 transition cursor-pointer"
                          >
                            {t('admin.abort')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: USERS & ACCOUNTS */}
        {activeTab === 'users' && (
          <AdminUsersPanel
            token={token || ''}
            currentUserId={user?.id}
            isOwner={isOwner}
            onToast={showToast}
          />
        )}

        {/* TAB: MEDIA LIBRARY */}
        {activeTab === 'media' && (
          <AdminMediaPanel token={token} isOwner={isOwner} onToast={showToast} />
        )}

        {/* TAB 8: JUDGES, LIVE IDE RUNNERS & LANGUAGES */}
        {activeTab === 'judges' && (
          <div className="space-y-6">
            {/* Sub-tab Pill Switcher */}
            <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl tyyoj-glass-subtle w-fit">
              <button
                type="button"
                onClick={() => setWorkerSubTab('judges')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  workerSubTab === 'judges'
                    ? 'bg-pink-500/18 text-pink-700 dark:text-pink-200 border border-pink-500/35'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-white/8'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>{t('admin.worker_subtab_judges')}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tyyoj-glass-subtle">
                  {judges.filter((x) => x.online && !x.is_blocked).length}/{judges.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setWorkerSubTab('runners')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  workerSubTab === 'runners'
                    ? 'bg-sky-500/18 text-sky-700 dark:text-sky-200 border border-sky-500/35'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-white/8'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>{t('admin.worker_subtab_runners')}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tyyoj-glass-subtle">
                  {ideRunners.filter((x) => x.is_online && !x.is_blocked).length}/{ideRunners.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setWorkerSubTab('languages')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  workerSubTab === 'languages'
                    ? 'bg-violet-500/18 text-violet-700 dark:text-violet-200 border border-violet-500/35'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-white/8'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{t('admin.worker_subtab_languages')}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tyyoj-glass-subtle">
                  {languages.length}
                </span>
              </button>
            </div>

            {workerSubTab === 'judges' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.judges')}</h2>
                  <button
                    type="button"
                    onClick={openCreateJudgeModal}
                    className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('admin.create_judge_btn')}</span>
                  </button>
                </div>

                {judges.length === 0 && (
                  <div className="tyyoj-glass rounded-2xl p-6 text-center space-y-3 border border-dashed border-pink-400/35">
                    <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center bg-pink-500/12 text-pink-500">
                      <Server className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {t('admin.judges_empty_title')}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {t('admin.judges_empty_desc')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateJudgeModal}
                      className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('admin.create_judge_btn')}</span>
                    </button>
                  </div>
                )}

            <div className="space-y-4">
              {judges.map((j) => {
                const jid = j.id;
                const containerDraft = jid !== undefined
                  ? (containerDrafts[jid] ?? (j.container_name || ''))
                  : (j.container_name || '');
                const effectiveContainer = j.effective_container_name || j.container_name || j.name;
                const crashBannerKind = getJudgeCrashBannerKind(j);
                const showCrashBanner = crashBannerKind !== 'none';
                const isBusyAutoStart = jid !== undefined && savingAutoStartId === jid;
                const isBusyStartNow = jid !== undefined && startingJudgeId === jid;

                return (
                  <div
                    key={jid || j.name}
                    className="tyyoj-glass rounded-2xl p-5 space-y-4 transition hover:border-pink-400/30"
                  >
                    {/* Header Row: Identity, Live Status & Actions */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                            j.online
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                              : 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25'
                          }`}
                        >
                          <Server className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                              {j.name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                j.online
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {j.online ? t('admin.online') : t('admin.offline')}
                            </span>
                            {j.is_blocked && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-600 dark:text-rose-400">
                                {t('admin.blocked_badge')}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                j.auto_start
                                  ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                                  : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {j.auto_start
                                ? t('admin.judge_autostart_enabled')
                                : t('admin.judge_autostart_disabled')}
                            </span>
                            {j.container_runtime && (
                              <span
                                title={t('admin.judge_runtime_status_label')}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                                  !j.container_runtime.reachable
                                    ? 'bg-slate-500/12 text-slate-500 dark:text-slate-400'
                                    : !j.container_runtime.exists
                                      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                      : j.container_runtime.running
                                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {effectiveContainer}:{' '}
                                {!j.container_runtime.reachable
                                  ? t('admin.judge_runtime_unavailable')
                                  : !j.container_runtime.exists
                                    ? t('admin.judge_runtime_missing')
                                    : (j.container_runtime.status || 'unknown')}
                              </span>
                            )}
                          </div>
                          {j.description && (
                            <div className="text-xs text-slate-600 dark:text-slate-300">
                              {j.description}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums-meta text-slate-500 dark:text-slate-400">
                            <span>{t('admin.col_load')}: {j.load ?? 0}</span>
                            <span>{t('admin.col_ping')}: {j.ping_ms ?? 0}ms</span>
                            <span>{t('admin.col_slots')}: {j.concurrency ?? j.grading_slots ?? 2}</span>
                            <span>
                              {j.memory_limit_mb ?? 2048} MB · {Number(j.cpu_limit ?? 2).toFixed(1)} vCPU · {j.pids_limit ?? 256} PIDs
                            </span>
                            {j.last_auto_start_at && (
                              <span>
                                {t('admin.judge_last_autostart_label')}:{' '}
                                {formatDateTime(j.last_auto_start_at)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {jid && !j.online && !j.is_blocked && (
                          <button
                            type="button"
                            onClick={() => void handleStartJudgeNow(j)}
                            disabled={isBusyStartNow}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 transition cursor-pointer"
                          >
                            <Play className={`w-3 h-3 ${isBusyStartNow ? 'animate-pulse' : ''}`} />
                            <span>
                              {isBusyStartNow
                                ? t('admin.judge_starting_now')
                                : t('admin.judge_start_now')}
                            </span>
                          </button>
                        )}
                        {jid && (j.online || j.desired_state === 'running') && (
                          <button
                            type="button"
                            disabled={isBusyStartNow}
                            onClick={() => void handleJudgeContainerLifecycle(j, 'stop')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition cursor-pointer"
                          >
                            <Square className="w-3 h-3" />
                            <span>{t('admin.worker_stop_btn')}</span>
                          </button>
                        )}
                        {jid && !j.is_blocked && (
                          <button
                            type="button"
                            disabled={isBusyStartNow}
                            onClick={() => void handleJudgeContainerLifecycle(j, 'restart')}
                            className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-50 transition cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t('admin.worker_restart_btn')}</span>
                          </button>
                        )}
                        {jid && !j.is_blocked && (
                          <button
                            type="button"
                            disabled={isBusyStartNow}
                            onClick={() => void handleJudgeContainerLifecycle(j, 'recreate')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 transition cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>{t('admin.worker_recreate_btn')}</span>
                          </button>
                        )}
                        {jid && (
                          <button
                            type="button"
                            onClick={() => openEditJudgeModal(j)}
                            title={t('admin.judge_edit_btn')}
                            className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>{t('admin.judge_edit_btn')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleBlockJudge(j.name)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                            j.is_blocked
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {j.is_blocked ? t('admin.unblock_judge') : t('admin.block_judge')}
                        </button>
                        {jid && (
                          <button
                            type="button"
                            onClick={() => handleProvisionJudgeContainer(jid, j.name)}
                            disabled={retryingJudgeProvision}
                            title={t('admin.judge_provision_btn')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 transition cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t('admin.judge_provision_btn')}</span>
                          </button>
                        )}
                        {jid && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateJudgeKey(j)}
                            title={t('admin.judge_regen_key')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 transition cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>{t('admin.judge_regen_key')}</span>
                          </button>
                        )}
                        {jid && !j.online && (
                          <button
                            type="button"
                            onClick={() => handleDeleteJudge(j)}
                            title={t('admin.judge_delete_record')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-500/12 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{t('admin.judge_delete_record')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Supported Languages Strip */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(j.languages || []).map((lang) => (
                        <span
                          key={lang}
                          className="px-2 py-0.5 rounded-md tyyoj-glass-subtle font-mono text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>

                    {/* Container Name & Auto-Start Watchdog Controls */}
                    {jid && (
                      <div className="tyyoj-glass-subtle rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                          <label
                            htmlFor={`judge-container-${jid}`}
                            className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                          >
                            {t('admin.judge_container_name_label')}:
                          </label>
                          {renderContainerSelector(
                            `judge-container-select-${jid}`,
                            `judge-container-${jid}`,
                            containerDraft,
                            (nextVal) =>
                              setContainerDrafts((prev) => ({
                                ...prev,
                                [jid]: nextVal,
                              })),
                            j.name,
                          )}
                          <button
                            type="button"
                            disabled={isBusyAutoStart}
                            onClick={() =>
                              void handleUpdateJudgeAutoStart(
                                j,
                                Boolean(j.auto_start),
                                containerDraft,
                              )
                            }
                            className="tyyoj-btn-secondary px-2.5 min-h-[34px] rounded-lg text-[11px] font-semibold disabled:opacity-50 transition cursor-pointer"
                          >
                            {t('admin.judge_container_save')}
                          </button>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t('admin.judge_autostart_toggle')}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(j.auto_start)}
                            aria-label={t('admin.judge_autostart_toggle')}
                            disabled={isBusyAutoStart}
                            onClick={() =>
                              void handleUpdateJudgeAutoStart(
                                j,
                                !j.auto_start,
                                containerDraft,
                              )
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                              j.auto_start
                                ? 'bg-emerald-500 border-emerald-400'
                                : 'bg-slate-300 dark:bg-slate-700 border-slate-400/50 dark:border-white/15'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                j.auto_start ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Crash Alert & Auto-Disabled Circuit Breaker Banner */}
                    {showCrashBanner && (
                      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 dark:bg-rose-500/15 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-200 font-bold text-xs sm:text-sm">
                            <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                            <span>
                              {crashBannerKind === 'startup_failed'
                                ? t('admin.judge_start_crash_manual_title')
                                : t('admin.judge_crash_banner_title')}
                            </span>
                          </div>
                          {j.last_crash_at && (
                            <span className="text-[11px] font-mono tabular-nums-meta text-rose-700/80 dark:text-rose-200/80">
                              {t('admin.judge_crash_time_label')}:{' '}
                              {formatDateTime(j.last_crash_at)}
                            </span>
                          )}
                        </div>

                        {j.last_crash_reason && (
                          <div className="text-xs text-rose-900 dark:text-rose-100 font-medium break-words">
                            <span className="font-semibold">
                              {t('admin.judge_crash_reason_label')}:
                            </span>{' '}
                            <span className="font-mono">{j.last_crash_reason}</span>
                          </div>
                        )}

                        {j.last_crash_error_id && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-rose-800 dark:text-rose-200">
                                {t('admin.judge_error_code_label')}:
                              </span>
                              <code className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 font-mono text-[11px] font-bold text-rose-800 dark:text-rose-100">
                                {j.last_crash_error_id}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyCrashErrorId(j.last_crash_error_id || '')
                                }
                                title={t('admin.judge_copy')}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-white/70 dark:bg-slate-900/60 border border-rose-500/25 text-rose-800 dark:text-rose-200 hover:bg-white dark:hover:bg-slate-900 transition cursor-pointer"
                              >
                                {copiedCrashErrorId === j.last_crash_error_id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-500" />
                                    <span>{t('admin.judge_copied')}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>{t('admin.judge_copy')}</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                handleInspectCrashErrorLog(j.last_crash_error_id || '')
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition cursor-pointer"
                            >
                              <span>{t('admin.judge_view_error_details')}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
              </div>
            )}

            {workerSubTab === 'runners' && (
              <AdminIdeRunnersSection
                runners={ideRunners}
                loading={!loadedIdeRunners}
                token={token || ''}
                onRefresh={() => loadDataForTab('judges')}
                onToast={showToast}
                onInspectErrorLog={handleInspectCrashErrorLog}
              />
            )}

            {/* Languages Table */}
            {workerSubTab === 'languages' && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('admin.runtimes_title')}</h3>
              <div className="tyyoj-glass rounded-2xl overflow-hidden">
                <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_key')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_short')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_common')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_ace_mode')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {languages.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                        <td className="py-2.5 px-4 font-mono font-bold text-pink-600 dark:text-pink-400 whitespace-nowrap">{l.key}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">{l.name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">{l.short_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">{l.common_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{l.ace_mode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
            )}
          </div>
        )}

        {/* TAB 9: TICKETS & CONFIG */}
        {activeTab === 'tickets' && (
          <div className="space-y-6">
            {/* Tickets */}
            <div className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('admin.support_tickets')}</h2>
              <div className="tyyoj-glass rounded-2xl overflow-hidden">
                <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_id')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_user')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_title')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_status')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_replies')}</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {tickets.map((tItem) => (
                      <tr key={tItem.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4 font-mono font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">#{tItem.id}</td>
                        <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">{tItem.username}</td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{tItem.title}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tItem.status === 'open' ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-slate-900/5 dark:bg-white/10 text-slate-500 dark:text-slate-400'}`}>
                            {tItem.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap tabular-nums-meta">{tItem.message_count}</td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => {
                              setSelectedTicketId(tItem.id);
                              setReplyMessage('');
                              setIsTicketReplyOpen(true);
                            }}
                            className="px-2.5 py-1 rounded bg-sky-500/12 text-sky-700 dark:text-sky-300 text-[11px] font-semibold hover:bg-sky-500/20 transition cursor-pointer"
                          >
                            {t('admin.reply_ticket')}
                          </button>
                          {tItem.status === 'open' && (
                            <button
                              onClick={() => handleCloseTicket(tItem.id)}
                              className="tyyoj-btn-secondary px-2.5 py-1 rounded text-[11px] font-semibold transition cursor-pointer"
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
            </div>

            {/* Site Configuration & Email Scaffold (Global Admin only) */}
            {isAdminGlobal && (
              <div className="tyyoj-glass p-5 rounded-2xl space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="font-bold text-slate-900 dark:text-white">{t('smtp_dev.card_title')}:</span>
                  <span className="text-slate-700 dark:text-slate-300">{t('smtp_dev.admin_notice')}</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                  {t('smtp_dev.badge')}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('admin.site_config')}</h3>
              <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('admin.site_title_label')}</label>
                  <input
                    type="text"
                    value={siteConfig.site_name}
                    onChange={(e) => setSiteConfig({ ...siteConfig, site_name: e.target.value })}
                    className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('admin.site_code_label')}</label>
                  <input
                    type="text"
                    value={siteConfig.site_code}
                    onChange={(e) => setSiteConfig({ ...siteConfig, site_code: e.target.value })}
                    className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('admin.default_tl_label')}</label>
                  <input
                    type="number"
                    step="0.1"
                    value={siteConfig.default_time_limit}
                    onChange={(e) => setSiteConfig({ ...siteConfig, default_time_limit: parseFloat(e.target.value) })}
                    className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('admin.default_ml_label')}</label>
                  <input
                    type="number"
                    value={siteConfig.default_memory_limit}
                    onChange={(e) => setSiteConfig({ ...siteConfig, default_memory_limit: parseInt(e.target.value) })}
                    className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('admin.base_url_label')}
                  </label>
                  <input
                    type="url"
                    value={siteConfig.base_url ?? ''}
                    onChange={(e) => setSiteConfig({ ...siteConfig, base_url: e.target.value })}
                    placeholder="https://tyyoj.nmkdeveloper.io.vn"
                    className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {t('admin.base_url_hint')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-6 md:col-span-2 pt-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siteConfig.registration_open}
                      onChange={(e) => setSiteConfig({ ...siteConfig, registration_open: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('admin.allow_registration')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siteConfig.submissions_open}
                      onChange={(e) => setSiteConfig({ ...siteConfig, submissions_open: e.target.checked })}
                      className="rounded accent-pink-600"
                    />
                    <span>{t('admin.allow_submissions')}</span>
                  </label>
                </div>

                <div className="md:col-span-2 pt-2">
                  <button
                    type="submit"
                    className="tyyoj-btn-primary px-5 min-h-[38px] rounded-lg font-semibold text-xs transition cursor-pointer"
                  >
                    {t('admin.save_config')}
                  </button>
                </div>
              </form>
              </div>
            )}
          </div>
        )}

        {/* CHECK-IN & STREAK CONSOLE (OWNER & SUPER ADMIN ONLY) */}
        {activeTab === 'checkin' && isAdminGlobal && (
          <AdminCheckinPanel token={token || ''} onToast={showToast} />
        )}

        {/* PVP ARENA SYSTEM CONSOLE (OWNER & SUPER ADMIN ONLY) */}
        {activeTab === 'pvp_system' && isAdminGlobal && (
          <AdminPvpPanel token={token || ''} onToast={showToast} />
        )}

        {/* CHAT MODERATION & ANTI-SPAM CONSOLE (OWNER & SUPER ADMIN ONLY) */}
        {activeTab === 'chat' && isAdminGlobal && (
          <AdminChatPanel token={token || ''} onToast={showToast} />
        )}

        {/* TAB 9 COMPLETE */}

        {/* BRANDING, SEO & FEATURE FLAGS (OWNER & SUPER ADMIN ONLY) */}
        {activeTab === 'branding' && isAdminGlobal && (
          <AdminBrandingPanel token={token || ''} onToast={showToast} />
        )}

        {/* TAB 10: CLOUDFLARED TUNNEL (OWNER-ONLY) */}
        {activeTab === 'cloudflared' && user?.admin_tier === 'owner' && (
          <AdminCloudflaredPanel token={token || ''} onToast={showToast} />
        )}

        {/* TAB 11: SYSTEM ERROR LOGS (OWNER & SUPER ADMIN ONLY) */}
        {activeTab === 'logs' && isAdminGlobal && (
          <AdminSystemLogsPanel
            key={searchParams.get('q') || 'default'}
            token={token || ''}
            initialQuery={searchParams.get('q') || ''}
            onToast={showToast}
          />
        )}

        {/* TAB 12: ADMIN AUDIT LOGS & SAFE REVERT (OWNER & SUPER ADMIN ONLY) */}
        {activeTab === 'audit_logs' && isAdminGlobal && (
          <AdminAuditLogsPanel token={token || ''} onToast={showToast} />
        )}
          </div>
        </div>

        {/* MODAL: REPLY TICKET */}
        <ModalShell
          isOpen={isTicketReplyOpen}
          onClose={() => setIsTicketReplyOpen(false)}
          icon={<HelpCircle className="w-4 h-4 text-sky-500" />}
          title={`${t('admin.reply_modal_title')} #${selectedTicketId ?? ''}`}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleReplyTicket} className="p-6 space-y-4">
            <textarea
              rows={4}
              required
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              placeholder={t('admin.reply_placeholder')}
              className="tyyoj-textarea w-full rounded-lg p-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsTicketReplyOpen(false)}
                className="tyyoj-btn-secondary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                {t('admin.cancel')}
              </button>
              <button
                type="submit"
                className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                {t('admin.send_reply')}
              </button>
            </div>
          </form>
        </ModalShell>

        {/* Judge Create / Edit Modal */}
        <ModalShell
          isOpen={isJudgeModalOpen}
          onClose={() => setIsJudgeModalOpen(false)}
          icon={<Server className="w-4 h-4 text-pink-500" />}
          title={editingJudge ? t('admin.edit_judge_title') : t('admin.create_judge_btn')}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleSaveJudge} className="p-6 max-h-[82vh] overflow-y-auto space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.judge_name_label')}
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingJudge)}
                pattern="[A-Za-z0-9_-]{3,64}"
                value={judgeForm.name}
                onChange={(e) => setJudgeForm({ ...judgeForm, name: e.target.value })}
                placeholder="tyyoj-judge-2"
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('admin.judge_desc_label')}
              </label>
              <input
                type="text"
                value={judgeForm.description}
                onChange={(e) => setJudgeForm({ ...judgeForm, description: e.target.value })}
                placeholder={t('admin.judge_desc_label')}
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('admin.judge_slots_label')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={judgeForm.grading_slots}
                  onChange={(e) => setJudgeForm({ ...judgeForm, grading_slots: Number(e.target.value) || 2 })}
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('admin.worker_memory_label')}
                </label>
                <input
                  type="number"
                  min={256}
                  max={65536}
                  step={128}
                  value={judgeForm.memory_limit_mb}
                  onChange={(e) =>
                    setJudgeForm({ ...judgeForm, memory_limit_mb: Number(e.target.value) || 2048 })
                  }
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('admin.worker_cpu_label')}
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={64}
                  step={0.5}
                  value={judgeForm.cpu_limit}
                  onChange={(e) =>
                    setJudgeForm({ ...judgeForm, cpu_limit: Number(e.target.value) || 2.0 })
                  }
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('admin.worker_pids_label')}
                </label>
                <input
                  type="number"
                  min={64}
                  max={4096}
                  step={16}
                  value={judgeForm.pids_limit}
                  onChange={(e) =>
                    setJudgeForm({ ...judgeForm, pids_limit: Number(e.target.value) || 256 })
                  }
                  className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2 flex items-center pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={judgeForm.start_enabled}
                    onChange={(e) => setJudgeForm({ ...judgeForm, start_enabled: e.target.checked })}
                    className="rounded accent-pink-600"
                  />
                  <span>{t('admin.judge_start_enabled')}</span>
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="judge-modal-container-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {t('admin.judge_container_name_label')}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {renderContainerSelector(
                  'judge-modal-container-select',
                  'judge-modal-container-input',
                  judgeForm.container_name,
                  (nextVal) => setJudgeForm({ ...judgeForm, container_name: nextVal }),
                  judgeForm.name.trim() || t('admin.judge_container_placeholder'),
                )}
              </div>
            </div>

            <div className="tyyoj-glass-subtle rounded-xl px-3.5 py-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={judgeForm.auto_start}
                  onChange={(e) =>
                    setJudgeForm({ ...judgeForm, auto_start: e.target.checked })
                  }
                  className="rounded accent-emerald-600"
                />
                <span>{t('admin.judge_autostart_toggle')}</span>
              </label>
            </div>

            {!editingJudge && (
              <div className="tyyoj-glass-subtle rounded-xl px-3.5 py-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={judgeForm.auto_start_container}
                    onChange={(e) =>
                      setJudgeForm({ ...judgeForm, auto_start_container: e.target.checked })
                    }
                    className="rounded accent-pink-600"
                  />
                  <span>{t('admin.judge_auto_start_container')}</span>
                </label>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('admin.judge_langs_label')}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setJudgeForm({ ...judgeForm, supported_languages: [...JUDGE_LANGUAGE_OPTIONS] })
                  }
                  className="text-[11px] font-semibold text-pink-600 dark:text-pink-400 hover:underline cursor-pointer"
                >
                  {t('admin.judge_select_all')}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {JUDGE_LANGUAGE_OPTIONS.map((lk) => {
                  const checked = judgeForm.supported_languages.includes(lk);
                  return (
                    <label
                      key={lk}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono cursor-pointer transition ${
                        checked
                          ? 'border-pink-500/50 bg-pink-500/12 text-pink-600 dark:text-pink-300 font-bold'
                          : 'border-slate-900/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleJudgeLang(lk)}
                        className="rounded accent-pink-600"
                      />
                      <span>{lk}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
              <button
                type="button"
                disabled={judgeSubmitting}
                onClick={() => setIsJudgeModalOpen(false)}
                className="tyyoj-btn-secondary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                {t('admin.cancel')}
              </button>
              <button
                type="submit"
                disabled={judgeSubmitting}
                className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                {t('admin.judge_save_btn')}
              </button>
            </div>
          </form>
        </ModalShell>

        {/* One-Time Judge Auth Key & Provisioning Snippets Modal */}
        <ModalShell
          isOpen={Boolean(judgeCredsModal)}
          onClose={() => setJudgeCredsModal(null)}
          icon={<KeyRound className="w-4 h-4 text-emerald-500" />}
          title={
            judgeCredsModal ? (
              <span>
                {judgeCredsModal.isRotation
                  ? t('admin.judge_rotated_title')
                  : t('admin.judge_creds_title')}
                {' — '}
                <span className="font-mono text-pink-600 dark:text-pink-400">
                  {judgeCredsModal.name}
                </span>
              </span>
            ) : ''
          }
          maxWidthClass="max-w-2xl"
        >
          {judgeCredsModal && (
            <div className="p-6 max-h-[82vh] overflow-y-auto space-y-4">
              <div
                className={`p-3.5 rounded-xl border space-y-2 ${
                  judgeCredsModal.container_provisioned
                    ? 'border-emerald-500/30 bg-emerald-500/12'
                    : 'border-amber-500/30 bg-amber-500/12'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {judgeCredsModal.container_provisioned ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        judgeCredsModal.container_provisioned
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {judgeCredsModal.container_provisioned
                        ? t('admin.judge_container_running')
                        : t('admin.judge_manual_required')}
                    </span>
                    <span className="text-xs font-mono text-slate-700 dark:text-slate-300">
                      {judgeCredsModal.container_name}
                    </span>
                  </div>
                  {!judgeCredsModal.container_provisioned && judgeCredsModal.id && (
                    <button
                      type="button"
                      disabled={retryingJudgeProvision}
                      onClick={() =>
                        handleProvisionJudgeContainer(
                          judgeCredsModal.id,
                          judgeCredsModal.name,
                          judgeCredsModal.auth_key,
                        )
                      }
                      className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>
                        {retryingJudgeProvision
                          ? t('admin.judge_retrying')
                          : t('admin.judge_retry_provision')}
                      </span>
                    </button>
                  )}
                </div>
                {!judgeCredsModal.container_provisioned && (
                  <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed break-words">
                    {judgeCredsModal.container_error
                      ? judgeCredsModal.container_error
                      : !judgeCredsModal.autoStartRequested
                        ? t('admin.judge_auto_disabled')
                        : null}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/12 text-xs text-amber-800 dark:text-amber-200 font-medium">
                {t('admin.judge_creds_warning')}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t('admin.judge_auth_key_label')}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyJudgeSnippet('key', judgeCredsModal.auth_key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {copiedJudgeField === 'key' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJudgeField === 'key' ? t('admin.judge_copied') : t('admin.judge_copy')}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl tyyoj-glass-subtle text-xs font-mono text-emerald-700 dark:text-emerald-300 break-all whitespace-pre-wrap">
                  {judgeCredsModal.auth_key}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t('admin.judge_yml_label')}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyJudgeSnippet('yml', judgeCredsModal.judge_yml)}
                    className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedJudgeField === 'yml' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJudgeField === 'yml' ? t('admin.judge_copied') : t('admin.judge_copy')}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl tyyoj-glass-subtle text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                  {judgeCredsModal.judge_yml}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      {t('admin.judge_podman_label')}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('admin.judge_podman_hint')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyJudgeSnippet('podman', judgeCredsModal.podman_command)}
                    className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedJudgeField === 'podman' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJudgeField === 'podman' ? t('admin.judge_copied') : t('admin.judge_copy')}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl tyyoj-glass-subtle text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                  {judgeCredsModal.podman_command}
                </pre>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-900/10 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setJudgeCredsModal(null)}
                  className="tyyoj-btn-primary px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t('admin.judge_close')}
                </button>
              </div>
            </div>
          )}
        </ModalShell>

        {/* Translation Management Modal */}
        {translationEntity && (
          <TranslationModal
            isOpen={true}
            onClose={() => setTranslationEntity(null)}
            entityType={translationEntity.type}
            entityId={translationEntity.id}
            initialLang={globalLang}
            onSuccess={() => {
              showToast(t('admin.translation_ok'));
              setTranslationEntity(null);
            }}
          />
        )}
      </div>
    </ProtectedRoute>
  );
};

export default AdminView;
