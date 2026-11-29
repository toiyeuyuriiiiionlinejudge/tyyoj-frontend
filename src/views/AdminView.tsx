/**
 * @file Multi-tab Admin Control Panel covering platform overview, problem/contest/
 * organization editors, user tier/quota administration, judge supervision, and Media Library.
 */

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
  X,
  Image as ImageIcon,
  Award,
  Copy,
  Check,
  KeyRound,
  RotateCcw,
  ExternalLink,
  Cloud,
  type LucideIcon,
} from 'lucide-react';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { TranslationModal } from '../components/TranslationModal';
import { VerdictBadge } from '../components/VerdictBadge';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { WpAdminProblemEditor } from '../components/WpAdminProblemEditor';
import { WpAdminContestEditor } from '../components/WpAdminContestEditor';
import { WpAdminOrganizationEditor } from '../components/WpAdminOrganizationEditor';
import { AdminMediaPanel } from '../components/AdminMediaPanel';
import { AdminCloudflaredPanel } from '../components/AdminCloudflaredPanel';
const AdminBlogPanel = React.lazy(() => import('../components/AdminBlogPanel'));
import { formatBytes, getTierBadgeClass } from '../utils/mediaHelpers';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';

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
  difficulty_rating?: number;
  difficulty_tier?: string;
  points?: number;
  time_limit?: number;
  memory_limit?: number;
  is_public?: boolean;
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
  username: string;
  problem_code: string;
  language: string;
  verdict: string;
  points: number;
  time_taken?: number | null;
  memory_taken?: number | null;
}

interface AdminUserItem {
  id: number;
  username: string;
  email?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_banned?: boolean;
  is_muted?: boolean;
  admin_tier?: string;
  media_quota_bytes?: number | null;
  media_used_bytes?: number;
  permissions?: string[];
}

interface AdminJudgeItem {
  id?: number;
  name: string;
  online?: boolean;
  is_blocked?: boolean;
  load?: number;
  ping_ms?: number | null;
  grading_slots?: number;
  description?: string;
  languages?: string[];
  key_prefix?: string;
}

const JUDGE_LANGUAGE_OPTIONS = ['CPP14', 'C11', 'PAS', 'PP', 'PY3', 'JAVA'] as const;

function normalizeUiJudgeLangs(langs?: string[]): string[] {
  if (!Array.isArray(langs) || langs.length === 0) return [...JUDGE_LANGUAGE_OPTIONS];
  const aliasMap: Record<string, string> = {
    C: 'C11',
    CPP: 'CPP14',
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
}

type TabKey =
  | 'overview'
  | 'problems'
  | 'contests'
  | 'organizations'
  | 'blogs'
  | 'submissions'
  | 'users'
  | 'judges'
  | 'media'
  | 'tickets'
  | 'cloudflared';

export const AdminView: React.FC<{ initialTab?: TabKey }> = ({ initialTab }) => {
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    if (initialTab) return initialTab;
    const tabParam = searchParams.get('tab') as TabKey | null;
    if (
      tabParam &&
      ['overview', 'problems', 'contests', 'organizations', 'blogs', 'submissions', 'users', 'judges', 'media', 'tickets', 'cloudflared'].includes(tabParam)
    ) {
      return tabParam;
    }
    return 'overview';
  });
  const [toastMsg, setToastMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // Stats data
  const [stats, setStats] = useState<AdminStats | null>(null);

  // Entities data
  const [problems, setProblems] = useState<AdminProblemItem[]>([]);
  const [contests, setContests] = useState<AdminContestItem[]>([]);
  const [organizations, setOrganizations] = useState<AdminOrganizationItem[]>([]);
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([]);
  const [usersList, setUsersList] = useState<AdminUserItem[]>([]);
  const [judges, setJudges] = useState<AdminJudgeItem[]>([]);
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
  });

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
    start_enabled: true,
    auto_start_container: true,
    supported_languages: [...JUDGE_LANGUAGE_OPTIONS] as string[],
  });
  const [judgeSubmitting, setJudgeSubmitting] = useState(false);
  const [retryingJudgeProvision, setRetryingJudgeProvision] = useState(false);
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

  const [isPermModalOpen, setIsPermModalOpen] = useState(false);
  const [selectedUsername, setSelectedUsername] = useState<string>('');
  const [selectedUserPerms, setSelectedUserPerms] = useState<string[]>([]);
  const [isTierModalOpen, setIsTierModalOpen] = useState(false);
  const [tierForm, setTierForm] = useState<{
    username: string;
    admin_tier: string;
    quota_mb: string;
    use_default_quota: boolean;
  }>({
    username: '',
    admin_tier: 'curator',
    quota_mb: '512',
    use_default_quota: true,
  });

  const isOwner = user?.admin_tier === 'owner';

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

  const loadDataForTab = useCallback(
    (tab: TabKey) => {
      if (!token) return;
      const headers = getHeaders();

      if (tab === 'overview') {
        fetch('/api/v2/admin/stats', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setStats(d.data);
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
      } else if (tab === 'users') {
        fetch('/api/v2/admin/users', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setUsersList(d.data);
          })
          .catch(() => {});
      } else if (tab === 'judges') {
        fetch('/api/v2/admin/judges', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setJudges(d.data);
          })
          .catch(() => {});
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
        fetch('/api/v2/admin/config', { headers })
          .then((r) => r.json())
          .then((d) => {
            if (d.data) setSiteConfig(d.data);
          })
          .catch(() => {});
      }
    },
    [token, getHeaders, showDeletedContests, contestSearch, contestMonth, contestYear]
  );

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

  const handleSaveUserTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tierForm.username) return;
    const parsedMb = parseFloat(tierForm.quota_mb);
    const customQuotaBytes =
      tierForm.admin_tier === 'owner' || tierForm.use_default_quota
        ? null
        : Number.isFinite(parsedMb) && parsedMb >= 0
          ? Math.round(parsedMb * 1024 * 1024)
          : 0;

    const res = await fetch(`/api/v2/admin/user/${tierForm.username}/tier`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        admin_tier: tierForm.admin_tier,
        media_quota_bytes: customQuotaBytes,
        use_default_quota: tierForm.use_default_quota,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Admin tier updated');
      setIsTierModalOpen(false);
      loadDataForTab('users');
    } else {
      showToast(d.error || 'Failed to update tier', true);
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
      description: 'Linux Sandbox Judge (ptrace/seccomp)',
      grading_slots: 2,
      start_enabled: true,
      auto_start_container: true,
      supported_languages: [...JUDGE_LANGUAGE_OPTIONS],
    });
    setIsJudgeModalOpen(true);
  };

  const openEditJudgeModal = (j: AdminJudgeItem) => {
    setEditingJudge(j);
    setJudgeForm({
      name: j.name,
      description: j.description || '',
      grading_slots: j.grading_slots ?? 2,
      start_enabled: !j.is_blocked,
      auto_start_container: false,
      supported_languages: normalizeUiJudgeLangs(j.languages),
    });
    setIsJudgeModalOpen(true);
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
      showToast('Select at least one supported language', true);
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
            grading_slots: judgeForm.grading_slots,
          }
        : {
            name: judgeForm.name.trim(),
            description: judgeForm.description,
            is_blocked: !judgeForm.start_enabled,
            auto_start_container: judgeForm.auto_start_container,
            supported_languages: judgeForm.supported_languages,
            grading_slots: judgeForm.grading_slots,
          };
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || 'Failed to save judge server', true);
        return;
      }
      setIsJudgeModalOpen(false);
      showToast(d.message || 'Judge saved');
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
      showToast('Network error saving judge', true);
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
      showToast(d.message || 'Judge key rotated');
      loadDataForTab('judges');
    } else {
      showToast(d.error || 'Failed to rotate judge key', true);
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
        showToast(d.error || 'Failed to provision judge container', true);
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
        showToast(d.message || 'Judge container started');
      } else {
        showToast(d.container_error || d.message || 'Manual start required', true);
      }
      loadDataForTab('judges');
    } catch {
      showToast('Network error provisioning judge container', true);
    } finally {
      setRetryingJudgeProvision(false);
    }
  };

  const handleDeleteJudge = async (j: AdminJudgeItem) => {
    if (!j.id || !confirm(t('admin.judge_confirm_delete'))) return;
    const res = await fetch(`/api/v2/admin/judges/${j.id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    const d = await res.json();
    if (res.ok) {
      showToast(d.message || 'Judge deleted');
      loadDataForTab('judges');
    } else {
      showToast(d.error || 'Failed to delete judge', true);
    }
  };

  const copyJudgeSnippet = async (field: 'key' | 'yml' | 'podman', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedJudgeField(field);
      setTimeout(() => setCopiedJudgeField(null), 2000);
    } catch {
      showToast('Clipboard copy failed', true);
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

  const tabs: { key: TabKey; label: string; icon: LucideIcon }[] = [
    { key: 'overview', label: t('admin.overview'), icon: BarChart3 },
    { key: 'problems', label: t('admin.problems'), icon: Code2 },
    { key: 'contests', label: t('admin.contests'), icon: Trophy },
    { key: 'organizations', label: t('admin.organizations'), icon: Building2 },
    { key: 'blogs', label: t('admin.blogs'), icon: Newspaper },
    { key: 'submissions', label: t('admin.submissions'), icon: Clock },
    { key: 'users', label: t('admin.users_roles'), icon: Users },
    { key: 'judges', label: t('admin.judges_langs'), icon: Server },
    { key: 'media', label: t('admin.media'), icon: ImageIcon },
    { key: 'tickets', label: t('admin.tickets_config'), icon: Settings },
    ...(user?.admin_tier === 'owner'
      ? [{ key: 'cloudflared' as TabKey, label: 'Cloudflared', icon: Cloud }]
      : []),
  ];

  return (
    <ProtectedRoute requireStaff>
      <div className="space-y-6">
        {/* Toast */}
        {toastMsg && (
          <div
            className={`fixed bottom-6 right-4 left-4 sm:left-auto sm:right-6 z-50 max-w-[calc(100vw-2rem)] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold transition-all ${
              toastMsg.isError
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-emerald-600 text-white border-emerald-500'
            }`}
          >
            {toastMsg.isError ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
            <span>{toastMsg.text}</span>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-100">{t('admin.title')}</h1>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                {t('admin.subtitle')}
              </p>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-slate-200 dark:border-zinc-800">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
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
                  <p className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.activity_desc')}</p>
                </div>
              </div>

              {stats.activity && stats.activity.length > 0 && (
                <div className="pt-2 overflow-x-auto">
                  <div className="h-44 min-w-[420px] flex items-end gap-2 sm:gap-3 px-2 border-b border-slate-200 dark:border-zinc-800">
                    {(() => {
                      const maxVal = Math.max(...stats.activity.map((a) => a.count), 5);
                      return stats.activity.map((item, i) => {
                        const heightPct = Math.max((item.count / maxVal) * 100, 4);
                        return (
                          <div key={i} className="flex-1 min-w-0 flex flex-col items-center gap-1 group relative">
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
                  {Object.entries(stats.verdicts).map(([verdict, count]) => (
                    <div key={verdict} className="min-w-0 p-3 rounded-xl border border-slate-100 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-950">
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
              <form onSubmit={handleImpersonate} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-md">
                <input
                  type="text"
                  value={targetUser}
                  onChange={(e) => setTargetUser(e.target.value)}
                  placeholder={t('admin.target_username_placeholder')}
                  className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs whitespace-nowrap transition cursor-pointer"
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
            {problemEditorState.open && token ? (
              <WpAdminProblemEditor
                key={problemEditorState.editCode || 'new'}
                editCode={problemEditorState.editCode}
                token={token}
                currentUsername={user?.username}
                onCancel={() => setProblemEditorState({ open: false, editCode: null })}
                onSaved={(msg) => {
                  showToast(msg);
                  setProblemEditorState({ open: false, editCode: null });
                  loadDataForTab('problems');
                }}
              />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.problems')}</h2>
                  <button
                    onClick={() => setProblemEditorState({ open: true, editCode: null })}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('admin.add_problem')}</span>
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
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
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {problems.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                            <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">{p.code}</td>
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">
                              <div>{p.name}</div>
                              {p.problem_group && (
                                <span className="text-[10px] font-mono text-slate-400">{p.problem_group}</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <DifficultyRatingBadge rating={p.difficulty_rating ?? 800} size="sm" />
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{p.time_limit ?? 0}s / {Math.ceil((p.memory_limit ?? 0) / 1024)}MB</td>
                            <td className="py-3 px-4 font-mono whitespace-nowrap">{p.points}</td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.is_public ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                                {p.is_public ? t('admin.status_public') : t('admin.status_private')}
                              </span>
                            </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            <Link
                              to={`/admin/problems/${p.code}/data`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] align-middle transition"
                              title={t('admin.edit_data')}
                            >
                              <Database className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">{t('admin.edit_data')}</span>
                            </Link>
                            <button
                              onClick={() => setProblemEditorState({ open: true, editCode: p.code })}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 cursor-pointer"
                              title="Edit Problem (wpadmin)"
                            >
                              <Edit className="w-3.5 h-3.5 text-amber-500" />
                            </button>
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
                  showToast(`Contest ${deletedKey} moved to deleted`);
                  setContestEditorState({ open: false, editKey: null });
                  loadDataForTab('contests');
                }}
                onManageTranslations={(ck) => setTranslationEntity({ type: 'contest', id: ck })}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.contests')}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={async () => {
                        const res = await fetch('/api/v2/admin/contests/recover', {
                          method: 'POST',
                          headers: getHeaders(),
                          body: JSON.stringify({}),
                        });
                        const d = await res.json();
                        if (res.ok) {
                          showToast(`Recovered ${d.recovered_count ?? 0} deleted contest(s)`);
                          loadDataForTab('contests');
                        } else {
                          showToast(d.error || 'Failed to recover deleted contests', true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t('admin.recover_contests')}</span>
                    </button>
                    <button
                      onClick={async () => {
                        const res = await fetch('/api/v2/admin/contests/rate-all', {
                          method: 'POST',
                          headers: getHeaders(),
                        });
                        const d = await res.json();
                        if (res.ok) {
                          showToast(d.message || 'Recalculated ratings for all ratable contests');
                        } else {
                          showToast(d.error || 'Failed to rate contests', true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{t('admin.rate_all_contests')}</span>
                    </button>
                    <button
                      onClick={() => setContestEditorState({ open: true, editKey: null })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('admin.add_contest')}</span>
                    </button>
                  </div>
                </div>

                {/* Filters Bar */}
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                  <input
                    type="text"
                    value={contestSearch}
                    onChange={(e) => setContestSearch(e.target.value)}
                    placeholder="Filter by key or title..."
                    className="flex-1 min-w-[180px] rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                  />
                  <select
                    value={contestMonth}
                    onChange={(e) => setContestMonth(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All months</option>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={String(m)}>
                        Month {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={contestYear}
                    onChange={(e) => setContestYear(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All years</option>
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
                    />
                    <span>{t('admin.show_deleted')}</span>
                  </label>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                        <tr>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_key')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_window')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_format')}</th>
                          <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_flags')}</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {contests.map((c) => (
                          <tr
                            key={c.id}
                            className={`hover:bg-slate-50 dark:hover:bg-zinc-800/40 ${c.deleted_at ? 'opacity-60' : ''}`}
                          >
                            <td className="py-3 px-4 font-mono font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                              <Link to={`/contest/${c.key}`} className="hover:underline inline-flex items-center gap-1">
                                {c.key}
                                <ExternalLink className="w-3 h-3 opacity-60" />
                              </Link>
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">
                              {c.name}
                              <div className="text-[10px] font-mono text-slate-400">
                                {c.problem_count ?? 0} probs • {c.participant_count ?? 0} users
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                              {(c.start_time || '').slice(0, 10)} → {(c.end_time || '').slice(0, 10)}
                            </td>
                            <td className="py-3 px-4 font-mono uppercase whitespace-nowrap">
                              {c.format_name || c.format}
                            </td>
                            <td className="py-3 px-4 space-x-1 whitespace-nowrap">
                              {c.is_public ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-600 font-semibold">
                                  Public
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200 dark:bg-zinc-800 text-slate-500 font-semibold">
                                  Hidden
                                </span>
                              )}
                              {c.is_rated && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/10 text-blue-600 font-semibold">
                                  {t('admin.flag_rated')}
                                </span>
                              )}
                              {c.is_frozen && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-600 font-semibold">
                                  Frozen
                                </span>
                              )}
                              {c.deleted_at && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/10 text-rose-600 font-semibold">
                                  {t('admin.deleted_badge')}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                              {!c.deleted_at ? (
                                <>
                                  <button
                                    onClick={() => setContestEditorState({ open: true, editKey: c.key })}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 cursor-pointer"
                                    title="Edit Contest"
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
                                        showToast(d.message || `Cloned ${c.key}`);
                                        loadDataForTab('contests');
                                      } else {
                                        showToast(d.error || 'Clone failed', true);
                                      }
                                    }}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 cursor-pointer"
                                    title="Clone Contest"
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
                                          showToast(d.message || `Rated ${c.key}`);
                                        } else {
                                          showToast(d.error || 'Rating failed', true);
                                        }
                                      }}
                                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-blue-500 cursor-pointer"
                                      title="Recalculate Rating"
                                    >
                                      <Award className="w-3.5 h-3.5" />
                                    </button>
                                  )}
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
                                      const res = await fetch(`/api/v2/admin/contests/${c.key}`, {
                                        method: 'DELETE',
                                        headers: getHeaders(),
                                      });
                                      if (res.ok) {
                                        showToast(`Contest ${c.key} deleted`);
                                        loadDataForTab('contests');
                                      }
                                    }}
                                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                                    title="Delete Contest"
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
                                      showToast(`Recovered ${c.key}`);
                                      loadDataForTab('contests');
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Recover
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
                  showToast(`Organization ${deletedSlug} deleted`);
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
                  <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.organizations')}</h2>
                  <button
                    onClick={() => setOrgEditorState({ open: true, editSlug: null })}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('admin.add_org')}</span>
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                  <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_slug')}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_members')}</th>
                        <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_credits')}</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {organizations.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                          <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            <Link to={`/organization/${o.slug}`} className="hover:underline">
                              {o.slug}
                            </Link>
                            {o.short_name && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/10 text-[10px]">
                                {o.short_name}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{o.name}</td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            {o.member_count}
                            {o.max_size ? ` / ${o.max_size}` : ''}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500 space-x-1.5 whitespace-nowrap">
                            <span>{Number(o.paid_credit ?? 0) - Number(o.current_consumed_credit ?? 0)} cr</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${o.is_open ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                              {o.is_open ? t('orgs.open_badge') : t('orgs.approval_badge')}
                            </span>
                            {o.is_unlisted && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 text-[10px] font-bold">
                                {t('orgs.unlisted_badge')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                            <button
                              onClick={() => setOrgEditorState({ open: true, editSlug: o.slug })}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 cursor-pointer"
                              title="Edit Organization"
                            >
                              <Edit className="w-3.5 h-3.5 text-amber-500" />
                            </button>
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
                                const res = await fetch(`/api/v2/admin/organizations/${o.slug}`, {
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
              </>
            )}
          </div>
        )}

        {/* TAB 5: BLOGS CRUD */}
        {activeTab === 'blogs' && (
          <div className="space-y-4">
            <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">Loading…</div>}>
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
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.submissions')}</h2>
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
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
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {submissions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500 whitespace-nowrap">#{s.id}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-zinc-200 whitespace-nowrap">{s.username}</td>
                      <td className="py-3 px-4 font-mono text-rose-600 dark:text-rose-400 whitespace-nowrap">{s.problem_code}</td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{s.language}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <VerdictBadge verdict={s.verdict} variant="rounded" />
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{s.points}</td>
                      <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{(s.time_taken ?? 0).toFixed(2)}s | {s.memory_taken ?? 0}KB</td>
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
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
          </div>
        )}

        {/* TAB 7: USERS & ROLES */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.users_roles')}</h2>
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_email')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_role_tier')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_media_quota')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_status')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_permissions')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {usersList.map((u) => {
                    const targetTier = u.admin_tier || (u.is_superuser ? 'owner' : u.is_staff ? 'content_admin' : 'none');
                    const targetIsOwner = targetTier === 'owner';
                    const canModifyTarget = isOwner || !targetIsOwner;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">{u.username}</td>
                        <td className="py-3 px-4 text-slate-500 font-mono whitespace-nowrap">{u.email}</td>
                        <td className="py-3 px-4 space-x-1 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getTierBadgeClass(targetTier)}`}>
                            {targetTier}
                          </span>
                          {u.is_superuser ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/10 text-purple-600">{t('admin.superuser')}</span>
                          ) : u.is_staff ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-600">{t('admin.staff')}</span>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                          {targetIsOwner ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                              {formatBytes(u.media_used_bytes || 0)} / {t('media.unlimited')}
                            </span>
                          ) : (
                            <span>
                              {formatBytes(u.media_used_bytes || 0)} / {formatBytes(u.media_quota_bytes ?? 0)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 space-x-1 whitespace-nowrap">
                          {u.is_banned && <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/10 text-rose-600 font-bold">{t('admin.status_banned')}</span>}
                          {u.is_muted && <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 font-bold">{t('admin.status_muted')}</span>}
                          {!u.is_banned && !u.is_muted && <span className="text-emerald-500 font-semibold">{t('admin.status_active')}</span>}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-[11px] font-mono text-slate-500">
                            {u.permissions?.length || 0} perms
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          {isOwner && (
                            <button
                              onClick={() => {
                                setTierForm({
                                  username: u.username,
                                  admin_tier: targetTier,
                                  quota_mb: u.media_quota_bytes ? String(Math.round(u.media_quota_bytes / (1024 * 1024))) : '512',
                                  use_default_quota: targetIsOwner,
                                });
                                setIsTierModalOpen(true);
                              }}
                              className="px-2 py-1 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold hover:bg-rose-500/20 transition cursor-pointer"
                            >
                              {t('admin.edit_tier')}
                            </button>
                          )}
                          {!u.is_superuser && canModifyTarget && (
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
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB: MEDIA LIBRARY */}
        {activeTab === 'media' && (
          <AdminMediaPanel token={token} isOwner={isOwner} onToast={showToast} />
        )}

        {/* TAB 8: JUDGES & LANGUAGES */}
        {activeTab === 'judges' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.judges')}</h2>
              <button
                type="button"
                onClick={openCreateJudgeModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-xs transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.create_judge_btn')}</span>
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_status')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_langs')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_load')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_ping')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_slots')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {judges.map((j) => (
                    <tr key={j.id || j.name} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 dark:text-zinc-100">{j.name}</div>
                        {j.description && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate max-w-[220px]">
                            {j.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${j.online ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-500/10 text-slate-500'}`}>
                            {j.online ? 'Online' : 'Offline'}
                          </span>
                          {j.is_blocked && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600">
                              {t('admin.blocked_badge')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {(j.languages || []).map((lang) => (
                            <span
                              key={lang}
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-mono text-[10px] font-semibold"
                            >
                              {lang}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{j.load}</td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{j.ping_ms}ms</td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">{j.grading_slots}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {j.id && (
                            <button
                              type="button"
                              onClick={() => openEditJudgeModal(j)}
                              title={t('admin.judge_edit_btn')}
                              className="p-1.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-zinc-700 transition cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleBlockJudge(j.name)}
                            className={`px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                              j.is_blocked ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                            }`}
                          >
                            {j.is_blocked ? t('admin.unblock_judge') : t('admin.block_judge')}
                          </button>
                          {j.id && (
                            <button
                              type="button"
                              onClick={() => handleProvisionJudgeContainer(j.id, j.name)}
                              disabled={retryingJudgeProvision}
                              title={t('admin.judge_provision_btn')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 transition cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span className="hidden xl:inline">{t('admin.judge_provision_btn')}</span>
                            </button>
                          )}
                          {j.id && (
                            <button
                              type="button"
                              onClick={() => handleRegenerateJudgeKey(j)}
                              title={t('admin.judge_regen_key')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span className="hidden xl:inline">{t('admin.judge_regen_key')}</span>
                            </button>
                          )}
                          {j.id && (
                            <button
                              type="button"
                              onClick={() => handleDeleteJudge(j)}
                              title={t('admin.judge_delete')}
                              className="p-1.5 rounded bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            {/* Languages Table */}
            <div className="pt-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t('admin.runtimes_title')}</h3>
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_key')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_name')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_short')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_common')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_ace_mode')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {languages.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-2.5 px-4 font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">{l.key}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-zinc-200 whitespace-nowrap">{l.name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{l.short_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{l.common_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-400 whitespace-nowrap">{l.ace_mode}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 9: TICKETS & CONFIG */}
        {activeTab === 'tickets' && (
          <div className="space-y-6">
            {/* Tickets */}
            <div className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.support_tickets')}</h2>
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
                <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_id')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_user')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_title')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_status')}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('admin.col_replies')}</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">{t('admin.col_actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {tickets.map((tItem) => (
                      <tr key={tItem.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-mono font-bold text-slate-500 whitespace-nowrap">#{tItem.id}</td>
                        <td className="py-3 px-4 font-semibold text-slate-800 dark:text-zinc-200 whitespace-nowrap">{tItem.username}</td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">{tItem.title}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tItem.status === 'open' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-500/10 text-slate-500'}`}>
                            {tItem.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">{tItem.message_count}</td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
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
            </div>

            {/* Site Configuration */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">{t('admin.site_config')}</h3>
              <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">{t('admin.site_title_label')}</label>
                  <input
                    type="text"
                    value={siteConfig.site_name}
                    onChange={(e) => setSiteConfig({ ...siteConfig, site_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">{t('admin.site_code_label')}</label>
                  <input
                    type="text"
                    value={siteConfig.site_code}
                    onChange={(e) => setSiteConfig({ ...siteConfig, site_code: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">{t('admin.default_tl_label')}</label>
                  <input
                    type="number"
                    step="0.1"
                    value={siteConfig.default_time_limit}
                    onChange={(e) => setSiteConfig({ ...siteConfig, default_time_limit: parseFloat(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">{t('admin.default_ml_label')}</label>
                  <input
                    type="number"
                    value={siteConfig.default_memory_limit}
                    onChange={(e) => setSiteConfig({ ...siteConfig, default_memory_limit: parseInt(e.target.value) })}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 md:col-span-2 pt-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siteConfig.registration_open}
                      onChange={(e) => setSiteConfig({ ...siteConfig, registration_open: e.target.checked })}
                      className="rounded accent-rose-600"
                    />
                    <span>{t('admin.allow_registration')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siteConfig.submissions_open}
                      onChange={(e) => setSiteConfig({ ...siteConfig, submissions_open: e.target.checked })}
                      className="rounded accent-rose-600"
                    />
                    <span>{t('admin.allow_submissions')}</span>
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

        {/* TAB 9 COMPLETE */}

        {/* TAB 10: CLOUDFLARED TUNNEL (OWNER-ONLY) */}
        {activeTab === 'cloudflared' && user?.admin_tier === 'owner' && (
          <AdminCloudflaredPanel token={token || ''} onToast={showToast} />
        )}

        {/* MODAL: REPLY TICKET */}
        {isTicketReplyOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-md max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">{t('admin.reply_modal_title')} #{selectedTicketId}</h3>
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
                  placeholder={t('admin.reply_placeholder')}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTicketReplyOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    {t('admin.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t('admin.send_reply')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: PERMISSIONS EDITOR */}
        {isPermModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-lg max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  {t('admin.permissions')}: <span className="text-rose-600">{selectedUsername}</span>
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
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                >
                  {t('admin.cancel')}
                </button>
                <button
                  onClick={handleSavePermissions}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {t('admin.save_permissions')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: ADMIN TIER & MEDIA QUOTA */}
        {isTierModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="w-full max-w-md max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  {t('admin.tier_modal_title')}: <span className="text-rose-600">{tierForm.username}</span>
                </h3>
                <button onClick={() => setIsTierModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveUserTier} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    {t('admin.admin_tier')}
                  </label>
                  <select
                    value={tierForm.admin_tier}
                    onChange={(e) => {
                      const nextTier = e.target.value;
                      const defaultMb =
                        nextTier === 'super_admin'
                          ? '10240'
                          : nextTier === 'content_admin'
                            ? '2048'
                            : nextTier === 'curator'
                              ? '512'
                              : '0';
                      setTierForm({
                        ...tierForm,
                        admin_tier: nextTier,
                        quota_mb: defaultMb,
                        use_default_quota: nextTier === 'owner',
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  >
                    <option value="owner">owner (Unlimited)</option>
                    <option value="super_admin">super_admin (Default 10 GB)</option>
                    <option value="content_admin">content_admin (Default 2 GB)</option>
                    <option value="curator">curator (Default 512 MB)</option>
                    <option value="none">none (Regular User / 0 MB)</option>
                  </select>
                </div>

                {tierForm.admin_tier === 'owner' ? (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {t('media.unlimited')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tierForm.use_default_quota}
                        onChange={(e) => setTierForm({ ...tierForm, use_default_quota: e.target.checked })}
                        className="rounded accent-rose-600"
                      />
                      <span>{t('admin.use_default_quota')}</span>
                    </label>
                    {!tierForm.use_default_quota && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                          {t('admin.media_quota')}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={tierForm.quota_mb}
                          onChange={(e) => setTierForm({ ...tierForm, quota_mb: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsTierModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    {t('admin.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t('admin.save_tier')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Judge Create / Edit Modal */}
        {isJudgeModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <Server className="w-4 h-4 text-rose-500" />
                  <span>{editingJudge ? t('admin.edit_judge_title') : t('admin.create_judge_btn')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsJudgeModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveJudge} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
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
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    {t('admin.judge_desc_label')}
                  </label>
                  <input
                    type="text"
                    value={judgeForm.description}
                    onChange={(e) => setJudgeForm({ ...judgeForm, description: e.target.value })}
                    placeholder="Worker node description..."
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      {t('admin.judge_slots_label')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={64}
                      value={judgeForm.grading_slots}
                      onChange={(e) => setJudgeForm({ ...judgeForm, grading_slots: Number(e.target.value) || 2 })}
                      className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={judgeForm.start_enabled}
                        onChange={(e) => setJudgeForm({ ...judgeForm, start_enabled: e.target.checked })}
                        className="rounded accent-rose-600"
                      />
                      <span>{t('admin.judge_start_enabled')}</span>
                    </label>
                  </div>
                </div>

                {!editingJudge && (
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={judgeForm.auto_start_container}
                        onChange={(e) =>
                          setJudgeForm({ ...judgeForm, auto_start_container: e.target.checked })
                        }
                        className="rounded accent-rose-600"
                      />
                      <span>{t('admin.judge_auto_start_container')}</span>
                    </label>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      {t('admin.judge_langs_label')}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setJudgeForm({ ...judgeForm, supported_languages: [...JUDGE_LANGUAGE_OPTIONS] })
                      }
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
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
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-mono cursor-pointer transition ${
                            checked
                              ? 'border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold'
                              : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleJudgeLang(lk)}
                            className="rounded accent-rose-600"
                          />
                          <span>{lk}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800">
                  <button
                    type="button"
                    disabled={judgeSubmitting}
                    onClick={() => setIsJudgeModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    {t('admin.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={judgeSubmitting}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {t('admin.judge_save_btn')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* One-Time Judge Auth Key & Provisioning Snippets Modal */}
        {judgeCredsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 pb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-500" />
                  <span>
                    {judgeCredsModal.isRotation
                      ? t('admin.judge_rotated_title')
                      : t('admin.judge_creds_title')}
                    {' — '}
                    <span className="font-mono text-rose-600 dark:text-rose-400">
                      {judgeCredsModal.name}
                    </span>
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setJudgeCredsModal(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                className={`p-3.5 rounded-xl border space-y-2 ${
                  judgeCredsModal.container_provisioned
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-amber-500/30 bg-amber-500/10'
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
                    <span className="text-xs font-mono text-slate-700 dark:text-zinc-300">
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-bold transition cursor-pointer"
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

              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 font-medium">
                {t('admin.judge_creds_warning')}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-zinc-300">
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
                <pre className="p-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs font-mono text-emerald-700 dark:text-emerald-300 break-all whitespace-pre-wrap">
                  {judgeCredsModal.auth_key}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                    {t('admin.judge_yml_label')}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyJudgeSnippet('yml', judgeCredsModal.judge_yml)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedJudgeField === 'yml' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJudgeField === 'yml' ? t('admin.judge_copied') : t('admin.judge_copy')}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto">
                  {judgeCredsModal.judge_yml}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-700 dark:text-zinc-300 block">
                      {t('admin.judge_podman_label')}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {t('admin.judge_podman_hint')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyJudgeSnippet('podman', judgeCredsModal.podman_command)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedJudgeField === 'podman' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedJudgeField === 'podman' ? t('admin.judge_copied') : t('admin.judge_copy')}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-[11px] font-mono text-slate-800 dark:text-zinc-200 overflow-x-auto">
                  {judgeCredsModal.podman_command}
                </pre>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setJudgeCredsModal(null)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  {t('admin.judge_close')}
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
