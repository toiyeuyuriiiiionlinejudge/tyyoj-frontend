import { LogOut } from 'lucide-react';
import { ModalOverlay } from '../components/Portal';
import { queryClient } from '../utils/realtime';
/**
 * @file Interactive contest workspace (/contest/:key) with registration, live
 * countdown, problem list, standings/scoreboard, clarifications, statistics, and admin bar.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Trophy,
  Clock,
  Users,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Award,
  CheckCircle2,
  Edit,
  Copy,
  BarChart3,
  MessageSquare,
  Bell,
  Download,
  Globe,
  Lock,
  AlertCircle,
  Send,
  Play,
  Eye,
  Code2,
  Ban,
  X,
  Plus,
  Loader2,
  RefreshCw,
  FileText,
  Star,
} from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { ModalShell } from '../components/ModalShell';
import { ApiErrorAlert } from '../components/ApiErrorAlert';
import { ToastPortal } from '../components/Portal';
import { TranslationModal } from '../components/TranslationModal';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { SubmissionHashBadge } from '../components/SubmissionHashBadge';
import { ProblemProgressCell } from '../components/ProblemProgressCell';
import { ChatPanel } from '../components/ChatPanel';
import { parseApiError, type ParsedApiError } from '../utils/apiError';
import {
  compareProblemProgress,
  matchesProblemProgressFilter,
  resolveItemProgress,
  type ProblemProgressFilter,
} from '../utils/problemProgress';
import { exportContestToPdf, type ContestExportPacket } from '../utils/olympiadPdfExporter';
import {
  readStoredPdfMathEngine,
  resolveEffectiveMathEngine,
  resolvePdfMathEngine,
  writeStoredPdfMathEngine,
  type PdfMathEngineOption,
} from '../utils/mathEngine';
import { getSubmissionPath } from '../utils/submissionUrl';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSiteConfig } from '../context/useSiteConfig';
import { formatDateTime } from '../utils/format';
import { useSocketRoom } from '../utils/realtime';
import { canAccessAdminPanel } from '../utils/permissions';

interface ContestProblemDetail {
  problem_id: number;
  code: string;
  name: string;
  letter: string;
  label: string;
  points: number;
  difficulty_rating?: number | null;
  difficulty_tier?: string;
  partial: boolean;
  is_pretested: boolean;
  max_submissions: number | null;
  time_limit: number;
  memory_limit: number;
  tags: string[];
  authors: string[];
  my_best_score: number;
  my_attempts: number;
  is_solved: boolean;
  is_pretest_passed?: boolean;
  user_best_score?: number | null;
  user_is_solved?: boolean;
  user_has_attempted?: boolean;
  user_best_submission_id?: string | null;
}

interface ContestAnnouncementItem {
  id: number;
  title: string;
  content: string;
  date: string;
  author?: string | null;
}

interface ContestDetailData {
  id: number;
  key: string;
  name: string;
  description: string;
  rules: string;
  summary: string;
  tags: string[];
  start_time: string;
  end_time: string;
  registration_start?: string | null;
  registration_end?: string | null;
  time_limit_seconds?: number | null;
  format: string;
  format_name: string;
  is_frozen: boolean;
  is_currently_frozen: boolean;
  frozen_last_minutes: number;
  points_precision: number;
  enable_pretests?: boolean;
  lock_external_chat?: boolean;
  contest_chat_mode?: string;
  auto_system_test?: boolean;
  system_test_pretest_passed_only?: boolean;
  count_pretest_points?: boolean;
  system_test_status?: 'idle' | 'pending' | 'running' | 'completed' | 'failed' | string;
  system_test_started_at?: string | null;
  system_test_finished_at?: string | null;
  system_test_total?: number;
  system_test_completed?: number;
  use_clarifications: boolean;
  allow_list_participants: boolean;
  scoreboard_visibility: string;
  is_rated: boolean;
  is_public: boolean;
  is_private: boolean;
  is_official: boolean;
  organization_id?: number | null;
  org_slug?: string | null;
  org_name?: string | null;
  org_short_name?: string | null;
  og_image?: string;
  logo_override_image?: string;
  disallow_virtual: boolean;
  anticheat_enabled?: boolean;
  anticheat_auto_ban?: boolean;
  anticheat_similarity_threshold?: number;
  anticheat_flag_threshold?: number;
  anticheat_ban_duration_minutes?: number;
  access_code_required: boolean;
  ranking_access_code_required: boolean;
  requires_access_code_unlock: boolean;
  show_problems: boolean;
  problems: ContestProblemDetail[];
  announcements: ContestAnnouncementItem[];
  participant_count: number;
  participants: Array<{ username: string; rating: number; is_virtual: boolean; spectate: boolean }>;
  authors: string[];
  curators: string[];
  testers: string[];
  is_banned: boolean;
  is_authenticated?: boolean;
  is_organizer?: boolean;
  can_edit: boolean;
  can_manage_translations?: boolean;
  can_rate: boolean;
  can_clone: boolean;
  can_view_all_problems?: boolean;
  can_download_data?: boolean;
  can_publish_problems?: boolean;
  can_post_announcement?: boolean;
  can_answer_clarification?: boolean;
  is_registered: boolean;
  previous_mode?:'live'|'virtual'|'spectate';
  my_registration?: {
    registered: boolean;
    is_virtual: boolean;
    spectate: boolean;
    rating_delta?: number | null;
    participation_start_time?: string | null;
  } | null;
}

interface ScoreboardRow {
  rank: number;
  username: string;
  avatar_url?: string;
  org_short_name?: string | null;
  total_points: number;
  solved_count: number;
  penalty: number;
  rating_delta?: number | null;
  is_virtual: boolean;
  is_disqualified: boolean;
  is_official: boolean;
  problem_scores: Record<
    string,
    {
      points: number;
      solved: boolean;
      attempts: number;
      time_minutes: number;
      frozen: boolean;
      verdict: string;
      grading_phase?: string;
      pretest_passed?: boolean | null;
    }
  >;
}

interface ScoreboardResponse {
  format: string;
  is_currently_frozen: boolean;
  points_precision: number;
  problems: Array<{ code: string; name: string; label: string; points: number }>;
  standings: ScoreboardRow[];
}

interface StatisticsResponse {
  problems: Array<{
    code: string;
    name: string;
    label: string;
    total_submissions: number;
    ac_count: number;
    ac_users: number;
    ac_rate: number;
    avg_points: number;
  }>;
  verdicts: Array<{ verdict: string; count: number }>;
  languages: Array<{ language: string; count: number }>;
}

interface ContestSubmissionItem {
  id: number;
  public_id?: string;
  short_id?: string;
  username: string;
  problem: string;
  problem_code?: string;
  language: string;
  verdict: string;
  grading_phase?: string | null;
  pretest_passed?: boolean | null;
  include_pretest_points?: boolean | null;
  is_virtual?: boolean | null;
  points: number;
  max_points?: number;
  time_taken?: number | null;
  memory_taken?: number | null;
  submitted_at: string;
}

interface ClarificationItem {
  id: number;
  problem_code?: string | null;
  author: string;
  question: string;
  answer?: string | null;
  answered_by?: string | null;
  is_public: boolean;
  created_at: string;
}

interface AnticheatFlagItem {
  id: number;
  user_id: number;
  username: string;
  matched_user_id?: number | null;
  matched_username: string;
  submission_id: number;
  matched_submission_id?: number | null;
  problem_code: string;
  problem_label?: string;
  language: string;
  similarity: number;
  status: string;
  source_code?: string | null;
  matched_source_code?: string | null;
  created_at: string;
}

interface AnticheatBanItem {
  id?: number;
  user_id: number;
  username: string;
  reason?: string | null;
  flag_count: number;
  banned_at?: string | null;
  expires_at: string;
  is_active?: boolean;
}

interface AnticheatOverviewData {
  config?: {
    anticheat_enabled?: boolean;
    anticheat_auto_ban?: boolean;
    anticheat_similarity_threshold?: number;
    anticheat_flag_threshold?: number;
    anticheat_ban_duration_minutes?: number;
  };
  summary?: {
    open_flags?: number;
    active_bans?: number;
  };
  flags: AnticheatFlagItem[];
  bans: AnticheatBanItem[];
}

type DetailTab = 'info' | 'rankings' | 'statistics' | 'submissions' | 'chat_qa' | 'anticheat';

function normalizeAnticheatResponse(rawJson: unknown): AnticheatOverviewData {
  const root = (rawJson && typeof rawJson === 'object' ? rawJson : {}) as Record<string, unknown>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Record<string, unknown>;
  const rawFlags = Array.isArray(data.flags) ? data.flags : [];
  const rawBans = Array.isArray(data.bans) ? data.bans : [];

  return {
    config:
      data.config && typeof data.config === 'object'
        ? (data.config as AnticheatOverviewData['config'])
        : undefined,
    summary:
      data.summary && typeof data.summary === 'object'
        ? (data.summary as AnticheatOverviewData['summary'])
        : undefined,
    flags: rawFlags.map((item) => {
      const f = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        id: Number(f.id ?? 0),
        user_id: Number(f.user_id ?? 0),
        username: String(f.username ?? ''),
        matched_user_id: typeof f.matched_user_id === 'number' ? f.matched_user_id : null,
        matched_username: String(f.matched_username ?? ''),
        submission_id: Number(f.submission_id ?? 0),
        matched_submission_id:
          typeof f.matched_submission_id === 'number' ? f.matched_submission_id : null,
        problem_code: String(f.problem_code ?? ''),
        problem_label: typeof f.problem_label === 'string' ? f.problem_label : undefined,
        language: String(f.language ?? ''),
        similarity: Number(f.similarity ?? f.similarity_score ?? 0),
        status: String(f.status ?? 'open'),
        source_code: typeof f.source_code === 'string' ? f.source_code : null,
        matched_source_code:
          typeof f.matched_source_code === 'string' ? f.matched_source_code : null,
        created_at: String(f.created_at ?? f.flagged_at ?? ''),
      };
    }),
    bans: rawBans.map((item) => {
      const b = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        id: typeof b.id === 'number' ? b.id : undefined,
        user_id: Number(b.user_id ?? 0),
        username: String(b.username ?? ''),
        reason: typeof b.reason === 'string' ? b.reason : null,
        flag_count: Number(b.flag_count ?? 0),
        banned_at: typeof b.banned_at === 'string' ? b.banned_at : null,
        expires_at: String(b.expires_at ?? b.banned_until ?? ''),
        is_active: typeof b.is_active === 'boolean' ? b.is_active : undefined,
      };
    }),
  };
}

const formatDuration = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
};

export const ContestDetailView: React.FC = () => {
  const { key } = useParams<{ key: string }>();
  const navigate = useNavigate();
  const { token, user, updateUserLocal } = useAuth();
  const { t, lang: globalLang } = useI18n();
  const { siteConfig } = useSiteConfig();

  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [contest, setContest] = useState<ContestDetailData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [officialLockInfo, setOfficialLockInfo] = useState<{
    id: number;
    key: string;
    name: string;
    ends_at: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toastMsg, setToastMsg] = useState<{ text: string; isError: boolean } | null>(null);

  // Sub-tab data
  const [scoreboard, setScoreboard] = useState<ScoreboardResponse | null>(null);
  const [scoreboardError, setScoreboardError] = useState<string | null>(null);
  const [rankingCode, setRankingCode] = useState('');
  const [sbEngine, setSbEngine] = useState<string>('');
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [submissions, setSubmissions] = useState<ContestSubmissionItem[]>([]);
  const [clarifications, setClarifications] = useState<ClarificationItem[]>([]);
  const [anticheatData, setAnticheatData] = useState<AnticheatOverviewData | null>(null);
  const [anticheatError, setAnticheatError] = useState<string | null>(null);
  const [anticheatBusy, setAnticheatBusy] = useState(false);
  const [expandedFlagId, setExpandedFlagId] = useState<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Registration modal
  const [leaveOpen,setLeaveOpen]=useState(false);
  const [leaving,setLeaving]=useState(false);
  const leaveLock=useRef(false);
  const leaveTrigger=useRef<HTMLButtonElement>(null);
  const cancelLeave=useRef<HTMLButtonElement>(null);
  const confirmLeave=useRef<HTMLButtonElement>(null);
  const vi=globalLang==='vi';
  const leaveTitle=vi?'Rời khỏi kỳ thi?':'Leave this contest?';
  useEffect(()=>{
    if(!leaveOpen)return;
    const trigger=leaveTrigger.current;
    cancelLeave.current?.focus();
    return ()=>trigger?.focus();
  },[leaveOpen]);
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regMode, setRegMode] = useState<'live' | 'virtual' | 'spectate'>('live');
  const [regAccessCode, setRegAccessCode] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Announcement & Clarification modals / inputs
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [clarQuestion, setClarQuestion] = useState('');
  const [clarProblemCode, setClarProblemCode] = useState('');
  const [answeringClarId, setAnsweringClarId] = useState<number | null>(null);
  const [clarAnswerText, setClarAnswerText] = useState('');
  const [clarAnswerPublic, setClarAnswerPublic] = useState(true);
  const [isTranslationModalOpen, setIsTranslationModalOpen] = useState(false);

  // Post-contest Full System Testing state
  const [sysTestModalOpen, setSysTestModalOpen] = useState(false);
  const [sysTestPassedOnly, setSysTestPassedOnly] = useState(true);
  const [sysTestSubmitting, setSysTestSubmitting] = useState(false);
  const [sysTestLive, setSysTestLive] = useState<{
    status: string;
    total: number;
    completed: number;
    progress_percent: number;
  } | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfMathOption, setPdfMathOption] = useState<PdfMathEngineOption>(() =>
    readStoredPdfMathEngine(),
  );
  const [exportPdfError, setExportPdfError] = useState<ParsedApiError | null>(null);
  const [problemProgressFilter, setProblemProgressFilter] = useState<ProblemProgressFilter>('all');
  const [problemProgressSort, setProblemProgressSort] = useState<'' | 'progress_desc' | 'progress_asc'>('');
  const [contestChatChannelId, setContestChatChannelId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== 'chat_qa' || !key || !token) return;
    let active = true;
    fetch(`/api/v2/chat/contest/${encodeURIComponent(key)}/channel`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const cid = json?.data?.id ?? json?.id;
        if (typeof cid === 'string' && cid) setContestChatChannelId(cid);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeTab, key, token]);

  const isAuthenticated = Boolean(token && user);
  const displayedContestProblems = useMemo(() => {
    const raw = contest?.problems ?? [];
    if (!isAuthenticated) return raw;
    const filtered = raw.filter((p) => {
      const resolved = resolveItemProgress(p);
      return matchesProblemProgressFilter(
        resolved.hasAttempted,
        resolved.isSolved,
        problemProgressFilter,
      );
    });
    if (problemProgressSort === 'progress_asc') {
      return [...filtered].sort((a, b) => compareProblemProgress(a, b, 'asc'));
    }
    if (problemProgressSort === 'progress_desc') {
      return [...filtered].sort((a, b) => compareProblemProgress(a, b, 'desc'));
    }
    return filtered;
  }, [contest?.problems, isAuthenticated, problemProgressFilter, problemProgressSort]);

  const cycleContestProgressSort = () => {
    if (!isAuthenticated) return;
    setProblemProgressSort((prev) =>
      prev === 'progress_desc'
        ? 'progress_asc'
        : prev === 'progress_asc'
          ? ''
          : 'progress_desc',
    );
  };

  const notify = useCallback((text: string, isError = false) => {
    setToastMsg({ text, isError });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  const canManageAnticheat = Boolean(
    token && user && contest && (contest.can_edit || canAccessAdminPanel(user))
  );

  const loadAnticheat = useCallback(async () => {
    if (!key || !token) return;
    try {
      const res = await fetch(`/api/v2/contest/${key}/anticheat`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setAnticheatError(json?.error || t('anticheat.load_error'));
        return;
      }
      setAnticheatError(null);
      setAnticheatData(normalizeAnticheatResponse(json));
    } catch {
      setAnticheatError(t('anticheat.network_error'));
    }
  }, [key, token, t]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(id);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadContest = useCallback(async () => {
    if (!key) return;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    try {
      const res = await fetch(`/api/v2/contest/${key}?lang=${globalLang}`, { headers });
      const json = await res.json();
      if (!res.ok) {
        if (json?.error === 'OFFICIAL_CONTEST_LOCK_ACTIVE' && json?.official_contest) {
          setOfficialLockInfo(json.official_contest);
          setLoadError(t('contests.official_lock_title'));
          return;
        }
        setOfficialLockInfo(null);
        setLoadError(json.error || t('contest.load_unavailable'));
        return;
      }
      setOfficialLockInfo(null);
      setLoadError(null);
      setContest(json.data);
      if (json.data) {
        setSysTestPassedOnly(Boolean(json.data.system_test_pretest_passed_only ?? true));
        const stStatus = String(json.data.system_test_status || 'idle');
        const stTotal = Number(json.data.system_test_total ?? 0);
        const stComp = Number(json.data.system_test_completed ?? 0);
        const pct = stTotal > 0 ? Math.min(100, Math.round((stComp / stTotal) * 100)) : stStatus === 'completed' ? 100 : 0;
        setSysTestLive({
          status: stStatus,
          total: stTotal,
          completed: stComp,
          progress_percent: pct,
        });
      }
    } catch {
      setLoadError(t('contest.load_network_err'));
    }
  }, [key, token, globalLang, t]);

  const loadScoreboard = useCallback(async () => {
    if (!key) return;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const qs = new URLSearchParams();
    if (sbEngine) qs.set('format', sbEngine);
    if (rankingCode.trim()) qs.set('ranking_access_code', rankingCode.trim());
    const qstr = qs.toString() ? `?${qs.toString()}` : '';
    try {
      const res = await fetch(`/api/v2/contest/${key}/scoreboard${qstr}`, { headers });
      const json = await res.json();
      if (!res.ok) {
        setScoreboardError(json.error || t('contest.scoreboard_locked'));
        return;
      }
      setScoreboardError(null);
      setScoreboard(json.data);
    } catch {
      setScoreboardError(t('contest.scoreboard_err'));
    }
  }, [key, token, sbEngine, rankingCode, t]);

  const loadClarifications = useCallback(async () => {
    if (!key) return;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`/api/v2/contest/${key}/clarifications`, { headers });
    if (res.ok) {
      const json = await res.json();
      setClarifications(json.data || []);
    }
  }, [key, token]);

  useEffect(() => {
    if (!key) return;
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch(`/api/v2/contest/${key}?lang=${globalLang}`, { headers })
      .then(async (res) => {
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setLoadError(json.error || t('contest.load_unavailable'));
          return;
        }
        setLoadError(null);
        setContest(json.data);
      })
      .catch(() => {
        if (active) setLoadError(t('contest.load_network_err'));
      });

    fetch(`/api/v2/contest/${key}/clarifications`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) setClarifications(json.data || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [key, token, globalLang, t]);

  useEffect(() => {
    if (!key) return;
    let active = true;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (activeTab === 'rankings') {
      const qs = new URLSearchParams();
      if (sbEngine) qs.set('format', sbEngine);
      if (rankingCode.trim()) qs.set('ranking_access_code', rankingCode.trim());
      const qstr = qs.toString() ? `?${qs.toString()}` : '';
      fetch(`/api/v2/contest/${key}/scoreboard${qstr}`, { headers })
        .then(async (res) => {
          const json = await res.json();
          if (!active) return;
          if (!res.ok) {
            setScoreboardError(json.error || t('contest.scoreboard_locked'));
            return;
          }
          setScoreboardError(null);
          setScoreboard(json.data);
        })
        .catch(() => {
          if (active) setScoreboardError(t('contest.scoreboard_err'));
        });
    } else if (activeTab === 'statistics') {
      fetch(`/api/v2/contest/${key}/statistics`, { headers })
        .then((r) => r.json())
        .then((d) => {
          if (active && d.data) setStats(d.data);
        })
        .catch(() => {});
    } else if (activeTab === 'submissions') {
      fetch(`/api/v2/contest/${key}/submissions`, { headers })
        .then((r) => r.json())
        .then((d) => {
          if (active && d.data) setSubmissions(d.data);
        })
        .catch(() => {});
    } else if (activeTab === 'anticheat' && token && canManageAnticheat) {
      fetch(`/api/v2/contest/${key}/anticheat`, { headers })
        .then(async (r) => {
          const json = await r.json();
          if (!active) return;
          if (!r.ok) {
            setAnticheatError(json?.error || t('anticheat.load_error'));
            return;
          }
          setAnticheatError(null);
          setAnticheatData(normalizeAnticheatResponse(json));
        })
        .catch(() => {
          if (active) setAnticheatError(t('anticheat.network_error'));
        });
    }
    return () => {
      active = false;
    };
  }, [activeTab, key, token, sbEngine, rankingCode, canManageAnticheat, t]);

  useQuery({
    queryKey: ['contest-detail-sync', key, activeTab],
    enabled: Boolean(key),
    queryFn: async () => {
      await loadContest();
      if (activeTab === 'rankings') await loadScoreboard();
      if (activeTab === 'anticheat' && canManageAnticheat) await loadAnticheat();
      return Date.now();
    },
    refetchInterval: 20_000,
    refetchOnMount: false,
    refetchIntervalInBackground: false,
  });

  const loadSystemTestStatus = useCallback(async () => {
    if (!key) return;
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    try {
      const res = await fetch(`/api/v2/contest/${key}/system-test/status`, { headers });
      if (!res.ok) return;
      const json = await res.json();
      const st = String(json?.system_test_status || json?.data?.system_test_status || 'idle');
      const total = Number(json?.total ?? json?.data?.total ?? 0);
      const completed = Number(json?.completed ?? json?.data?.completed ?? 0);
      const pct = Number(json?.progress_percent ?? json?.data?.progress_percent ?? 0);
      setSysTestLive({ status: st, total, completed, progress_percent: pct });
      if (st !== 'running') {
        void loadContest();
        void loadScoreboard();
      }
    } catch {
      // ignore transient status poll error
    }
  }, [key, token, loadContest, loadScoreboard]);

  useEffect(() => {
    if (sysTestLive?.status !== 'running') return;
    const timer = window.setInterval(() => {
      void loadSystemTestStatus();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [sysTestLive?.status, loadSystemTestStatus]);

  useSocketRoom(
    key ? `contest:${key}` : null,
    token,
    {
      contest_update: () => {
        void loadContest();
        void loadClarifications();
        if (activeTab === 'rankings') void loadScoreboard();
      },
      scoreboard_update: () => {
        if (activeTab === 'rankings') void loadScoreboard();
      },
      system_test_update: (rawPayload: unknown) => {
        const payload = (rawPayload && typeof rawPayload === 'object' ? rawPayload : {}) as Record<string, unknown>;
        const st = String(payload?.system_test_status || payload?.status || 'running');
        const total = Number(payload?.total ?? payload?.system_test_total ?? 0);
        const completed = Number(payload?.completed ?? payload?.system_test_completed ?? 0);
        const pct = Number(payload?.progress_percent ?? 0);
        setSysTestLive({ status: st, total, completed, progress_percent: pct });
        if (st !== 'running') {
          void loadContest();
          void loadScoreboard();
        }
      },
    },
    [['contest-detail-sync', key, activeTab]]
  );

  useSocketRoom(
    canManageAnticheat && contest?.id ? `contest_admin:${contest.id}` : null,
    token,
    {
      anticheat_flag: () => {
        void loadAnticheat();
        notify(t('anticheat.toast_flag'), true);
      },
      anticheat_ban: () => {
        void loadAnticheat();
        notify(t('anticheat.toast_ban'), true);
      },
    },
    [['contest-detail-sync', key, 'anticheat']]
  );

  const leaveContest=async()=>{
    if(leaveLock.current||!token||!key)return;
    leaveLock.current=true;
    setLeaving(true);
    try{
      const result=await fetch('/api/v2/contest/'+encodeURIComponent(key)+'/leave',{method:'POST',headers:{Authorization:'Bearer '+token}});
      if(!result.ok)throw Error();
      setLeaveOpen(false);
      setContest(null);
      await queryClient.cancelQueries();
      queryClient.clear();
      const check=await fetch('/api/v2/contest/'+encodeURIComponent(key)+'?lang='+globalLang,{headers:{Authorization:'Bearer '+token}});
      if(!check.ok){navigate('/contests',{replace:true});return;}
      setContest((await check.json()).data);
      notify(vi?'Đã rời kỳ thi':'You left the contest');
    }catch{notify(vi?'Không thể rời kỳ thi. Vui lòng thử lại.':'Could not leave the contest. Try again.',true);}
    finally{setLeaving(false);leaveLock.current=false;}
  };
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !key) return;
    setRegSubmitting(true);
    try {
      const endpoint =
        regMode === 'virtual'
          ? `/api/v2/contest/${key}/virtual`
          : regMode === 'spectate'
            ? `/api/v2/contest/${key}/spectate`
            : `/api/v2/contest/${key}/register`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          is_virtual: regMode === 'virtual',
          spectate: regMode === 'spectate',
          access_code: regAccessCode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify(json.error || t('contest.reg_err'), true);
      } else {
        notify(json.message || t('contest.reg_ok'));
        setRegModalOpen(false);
        await loadContest();
      }
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleDownloadData = async () => {
    if (!key || !token) return;
    const res = await fetch(`/api/v2/admin/contests/${key}/download-data`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      notify(t('contest.download_err'), true);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${key}-data.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMakeProblemsPublic = async () => {
    if (!key || !token) return;
    const res = await fetch(`/api/v2/admin/contests/${key}/make-problems-public`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const d = await res.json();
    if (res.ok) {
      notify(d.message || t('contest.public_ok'));
    } else {
      notify(d.error || t('contest.action_err'), true);
    }
  };

  const handleCloneContest = async () => {
    if (!key || !token) return;
    const newKey = prompt(t('contest.clone_prompt'), `${key}_copy`);
    if (newKey === null) return;
    const res = await fetch(`/api/v2/admin/contests/${key}/clone`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ new_key: newKey.trim() || undefined }),
    });
    const d = await res.json();
    if (res.ok && d.key) {
      notify(d.message || t('contest.clone_ok'));
      navigate(`/contest/${d.key}`);
    } else {
      notify(d.error || t('contest.clone_err'), true);
    }
  };

  const handleRateContest = async () => {
    if (!key || !token) return;
    const res = await fetch(`/api/v2/admin/contests/${key}/rate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const d = await res.json();
    if (res.ok) {
      notify(d.message || t('contest.rate_ok'));
      loadContest();
      if (activeTab === 'rankings') loadScoreboard();
    } else {
      notify(d.error || t('contest.rate_err'), true);
    }
  };

  const handleExportContestPdf = async () => {
    if (!key || exportingPdf) return;
    setExportingPdf(true);
    setExportPdfError(null);
    const exportLang = globalLang === 'en' ? 'en' : 'vi';
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(
        `/api/v2/contest/${encodeURIComponent(key)}/export-statements?lang=${exportLang}`,
        { headers },
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setExportPdfError(parseApiError(d, t('contest.export_pdf_err'), res.status));
        return;
      }
      if (!d?.contest || !Array.isArray(d?.problems)) {
        setExportPdfError(parseApiError(null, t('contest.export_pdf_err'), res.status));
        return;
      }
      const packet = d as ContestExportPacket;
      if (!packet.contest.site_name?.trim()) {
        packet.contest.site_name = siteConfig.site_name;
      }
      const activeMathEngine = resolveEffectiveMathEngine({
        userEngine: user?.math_engine,
        defaultEngine: siteConfig.default_math_engine,
      });
      await exportContestToPdf(packet, exportLang, {
        mathEngine: resolvePdfMathEngine(pdfMathOption, activeMathEngine),
      });
    } catch (err) {
      setExportPdfError(
        parseApiError(
          { message: err instanceof Error ? err.message : t('contest.export_pdf_err') },
          t('contest.export_pdf_err'),
        ),
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleAddAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key || !token || !annTitle.trim()) return;
    const res = await fetch(`/api/v2/admin/contests/${key}/announcements`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title: annTitle.trim(), content: annContent }),
    });
    if (res.ok) {
      setAnnModalOpen(false);
      setAnnTitle('');
      setAnnContent('');
      notify(t('contest.ann_ok'));
      loadContest();
    } else {
      const d = await res.json();
      notify(d.error || t('contest.ann_err'), true);
    }
  };

  const handleAskClarification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key || !token || !clarQuestion.trim()) return;
    const res = await fetch(`/api/v2/contest/${key}/clarifications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        problem_code: clarProblemCode || undefined,
        question: clarQuestion.trim(),
      }),
    });
    if (res.ok) {
      setClarQuestion('');
      notify(t('contest.clar_sent'));
      loadClarifications();
    } else {
      const d = await res.json();
      notify(d.error || t('contest.clar_err'), true);
    }
  };

  const handleAnswerClarification = async (clarId: number) => {
    if (!key || !token || !clarAnswerText.trim()) return;
    const res = await fetch(`/api/v2/contest/${key}/clarifications/${clarId}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ answer: clarAnswerText.trim(), is_public: clarAnswerPublic }),
    });
    if (res.ok) {
      setAnsweringClarId(null);
      setClarAnswerText('');
      notify(t('contest.clar_answered'));
      loadClarifications();
    } else {
      const d = await res.json();
      notify(d.error || t('contest.clar_answer_err'), true);
    }
  };

  const handleRunSystemTest = async () => {
    if (!key || !token) return;
    setSysTestSubmitting(true);
    try {
      const res = await fetch(`/api/v2/contest/${key}/system-test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pretest_passed_only: sysTestPassedOnly }),
      });
      const d = await res.json();
      if (res.ok) {
        setSysTestModalOpen(false);
        const queued = Number(d.queued_count ?? 0);
        const nextStatus = String(d.system_test_status || (queued > 0 ? 'running' : 'completed'));
        setSysTestLive({
          status: nextStatus,
          total: queued,
          completed: nextStatus === 'completed' ? queued : 0,
          progress_percent: nextStatus === 'completed' ? 100 : 0,
        });
        notify(t('contest.system_test_started_toast', { count: queued }));
        void loadContest();
        if (nextStatus === 'completed') {
          void loadScoreboard();
        }
      } else {
        notify(d.error || t('contest.system_test_err'), true);
      }
    } catch {
      notify(t('contest.system_test_err'), true);
    } finally {
      setSysTestSubmitting(false);
    }
  };

  const handleDismissFlag = async (flagId: number) => {
    if (!key || !token) return;
    setAnticheatBusy(true);
    try {
      const res = await fetch(`/api/v2/contest/${key}/anticheat/flags/${flagId}/dismiss`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(t('anticheat.action_dismissed'));
        await loadAnticheat();
      } else {
        notify(d.error || t('anticheat.dismiss_err'), true);
      }
    } finally {
      setAnticheatBusy(false);
    }
  };

  const handleTempBanUser = async (flag: AnticheatFlagItem) => {
    if (!key || !token) return;
    setAnticheatBusy(true);
    const durationMinutes =
      anticheatData?.config?.anticheat_ban_duration_minutes ??
      contest?.anticheat_ban_duration_minutes ??
      60;
    try {
      const res = await fetch(`/api/v2/contest/${key}/anticheat/bans/${flag.user_id}/ban`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reason: `Similarity ${Math.round(flag.similarity * 100)}% on ${flag.problem_code} (#${flag.submission_id})`,
          duration_minutes: durationMinutes,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(t('anticheat.action_banned'));
        await loadAnticheat();
      } else {
        notify(d.error || t('anticheat.ban_err'), true);
      }
    } finally {
      setAnticheatBusy(false);
    }
  };

  const handleUnbanUser = async (userId: number) => {
    if (!key || !token) return;
    setAnticheatBusy(true);
    try {
      const res = await fetch(`/api/v2/contest/${key}/anticheat/bans/${userId}/unban`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(t('anticheat.action_unbanned'));
        await loadAnticheat();
      } else {
        notify(d.error || t('anticheat.unban_err'), true);
      }
    } finally {
      setAnticheatBusy(false);
    }
  };

  const handleTogglePriority = async () => {
    if (!token || !contest) return;
    const isPinned = user?.priority_contest_id === contest.id;
    const nextId = isPinned ? null : contest.id;
    const res = await fetch('/api/v2/user/priority-contest', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ contest_id: nextId }),
    });
    if (res.ok) {
      updateUserLocal({ priority_contest_id: nextId });
      window.dispatchEvent(new CustomEvent('tyyoj:tracker-refresh'));
      notify(nextId ? t('tracker.pinned_ok') : t('tracker.unpinned_ok'));
    }
  };

  if (loadError) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-4">
        <div className="tyyoj-glass rounded-2xl p-8 space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-pink-500/12 text-pink-500">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="font-display-page text-slate-900 dark:text-white">{loadError}</h1>
          {officialLockInfo && (
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>
                {t('contests.official_lock_desc', { name: officialLockInfo.name })}
              </p>
              <Link
                to={`/contest/${officialLockInfo.key}`}
                data-testid="official-lock-return-link"
                className="tyyoj-btn-primary inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg text-sm font-semibold"
              >
                {t('contests.official_lock_cta')}
              </Link>
            </div>
          )}
          <div>
            <Link
              to="/contests"
              className="tyyoj-btn-secondary inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg text-sm font-semibold"
            >
              {t('contest.back_to_list')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!contest) {
    return (
      <div className="py-16 text-center text-sm text-slate-600 dark:text-slate-300">
        {t('contest.loading')} <span className="font-mono font-bold">{key}</span>...
      </div>
    );
  }

  const startMs = new Date(contest.start_time).getTime();
  const endMs = new Date(contest.end_time).getTime();
  const status: 'upcoming' | 'running' | 'ended' =
    nowMs < startMs ? 'upcoming' : nowMs <= endMs ? 'running' : 'ended';

  return (
    <div className="space-y-6 py-8">
      {toastMsg && (
        <ToastPortal>
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-semibold shadow-lg ${
              toastMsg.isError
                ? 'bg-rose-950 border-rose-700 text-rose-100'
                : 'bg-emerald-950 border-emerald-700 text-emerald-100'
            }`}
          >
            {toastMsg.text}
          </div>
        </ToastPortal>
      )}

      {/* Header Card */}
      <div className="tyyoj-glass rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            {contest.logo_override_image ? (
              <img
                src={contest.logo_override_image}
                alt={contest.name}
                className="w-14 h-14 rounded-2xl object-cover border border-slate-900/10 dark:border-white/15 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-amber-500/12 border border-amber-500/25 flex items-center justify-center text-amber-500 shrink-0">
                <Trophy className="w-7 h-7" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display-page text-slate-900 dark:text-white break-words">
                  {contest.name}
                </h1>
                {contest.org_short_name && contest.org_slug && (
                  <Link
                    to={`/organization/${contest.org_slug}`}
                    className="px-2 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-xs font-mono font-bold"
                  >
                    [{contest.org_short_name}]
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                <span className="font-mono text-slate-600 dark:text-slate-300">{contest.key}</span>
                <span className="px-2 py-0.5 rounded tyyoj-glass-subtle font-mono uppercase">
                  {contest.format_name || contest.format}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    contest.is_rated
                      ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {contest.is_rated ? t('contests.rated_badge') : t('contests.unrated_badge')}
                </span>
                {contest.is_official && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/14 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-bold">
                    <ShieldAlert className="w-3 h-3" />
                    {t('contests.official_badge')}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 tabular-nums-meta">
                  <Users className="w-3.5 h-3.5" />
                  {contest.participant_count} {t('contests.participants')}
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {token && !contest.is_banned && (
              <>
                {!contest.is_registered ? (
                  <>
                    <button
                      onClick={() => {
                        setRegMode(contest.previous_mode??(status === 'ended' && !contest.disallow_virtual ? 'virtual' : 'live'));
                        setRegModalOpen(true);
                      }}
                      className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {status === 'ended' && !contest.disallow_virtual
                        ? t('contests.virtual')
                        : t('contests.register')}
                    </button>
                    {!contest.previous_mode && status !== 'ended' && !contest.disallow_virtual && (
                      <button
                        onClick={() => {
                          setRegMode('spectate');
                          setRegModalOpen(true);
                        }}
                        className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {t('contests.spectate')}
                      </button>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {contest.my_registration?.spectate
                      ? t('contests.spectate')
                      : contest.my_registration?.is_virtual
                        ? t('contests.virtual')
                        : t('contests.registered')}
                  </span>
                )}
              </>
            )}

            {token && status !== 'ended' && (
              <button
                type="button"
                data-testid="contest-detail-pin-priority"
                onClick={() => void handleTogglePriority()}
                className={`tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                  user?.priority_contest_id === contest.id
                    ? 'border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : ''
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    user?.priority_contest_id === contest.id ? 'fill-amber-500 text-amber-500' : ''
                  }`}
                />
                <span>
                  {user?.priority_contest_id === contest.id
                    ? t('tracker.unpin_priority')
                    : t('tracker.pin_priority')}
                </span>
              </button>
            )}
            {contest.is_registered && token && <button type="button" ref={leaveTrigger} onClick={()=>setLeaveOpen(true)} className="tyyoj-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 min-h-[38px] text-xs font-semibold border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"><LogOut size={15}/>{vi?'Rời kỳ thi':'Leave Contest'}</button>}
            {(contest.show_problems || contest.can_edit) && (
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <select
                  aria-label={t('pdf.math_engine_label')}
                  data-testid="contest-pdf-math-select"
                  value={pdfMathOption}
                  onChange={(e) => {
                    const next = e.target.value as PdfMathEngineOption;
                    setPdfMathOption(next);
                    writeStoredPdfMathEngine(next);
                  }}
                  className="tyyoj-btn-secondary rounded-lg px-2.5 min-h-[38px] text-xs font-medium border border-pink-500/25 cursor-pointer"
                >
                  <option value="auto" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_auto')}</option>
                  <option value="katex" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_katex')}</option>
                  <option value="mathjax" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_mathjax')}</option>
                </select>
                <button
                  type="button"
                  data-testid="contest-export-pdf-btn"
                  onClick={() => void handleExportContestPdf()}
                  disabled={exportingPdf}
                  className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold border border-pink-500/25 hover:border-pink-400/60 disabled:opacity-60 cursor-pointer"
                >
                  {exportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-500" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-pink-500" />
                  )}
                  <span>{exportingPdf ? t('contest.export_pdf_loading') : t('contest.export_pdf')}</span>
                </button>
              </div>
            )}
            {Boolean(token && user && contest.can_edit) && (
              <>
                <button
                  onClick={() => navigate(`/admin?tab=contests&edit_contest=${contest.key}`)}
                  className="tyyoj-btn-secondary inline-flex items-center gap-1 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5 text-amber-500" />
                  {t('contest.btn_edit')}
                </button>
                {(contest.can_manage_translations ?? contest.can_edit) && (
                  <button
                    onClick={() => setIsTranslationModalOpen(true)}
                    className="tyyoj-btn-secondary inline-flex items-center gap-1 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-500" />
                    VI/EN
                  </button>
                )}
              </>
            )}
            {Boolean(token && user && contest.can_clone) && (
              <button
                onClick={handleCloneContest}
                className="tyyoj-btn-secondary inline-flex items-center gap-1 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {t('contest.btn_clone')}
              </button>
            )}
            {Boolean(token && user && contest.can_rate && contest.is_rated) && (
              <button
                onClick={handleRateContest}
                className="inline-flex items-center gap-1 px-3 min-h-[38px] rounded-lg border border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer hover:bg-sky-500/20 transition"
              >
                <Award className="w-3.5 h-3.5" />
                {t('contest.btn_rate')}
              </button>
            )}
            {Boolean(token && user && contest.can_edit) && (
              <button
                data-testid="contest-run-system-test-btn"
                onClick={() => setSysTestModalOpen(true)}
                disabled={sysTestLive?.status === 'running'}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 text-xs font-bold cursor-pointer hover:bg-cyan-500/20 disabled:opacity-50 transition"
              >
                {sysTestLive?.status === 'running' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {t('contest.system_test_btn')}
              </button>
            )}
            {Boolean(token && user && canAccessAdminPanel(user) && contest.can_edit) && (
              <Link
                to={`/admin?tab=contests&edit_contest=${contest.key}`}
                className="tyyoj-btn-secondary inline-flex items-center gap-1 px-3 min-h-[38px] rounded-lg text-xs font-semibold"
              >
                <Shield className="w-3.5 h-3.5 text-pink-500" />
                {t('contest.btn_admin')}
              </Link>
            )}
          </div>
        </div>

        {/* Countdown Banner */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            status === 'running'
              ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : status === 'upcoming'
                ? 'bg-amber-500/12 border-amber-500/25 text-amber-700 dark:text-amber-300'
                : 'tyyoj-glass-subtle text-slate-600 dark:text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            {status === 'running' && (
              <span>
                {t('contest.countdown_running')}:{' '}
                <span className="font-mono font-bold tabular-nums-meta">{formatDuration(endMs - nowMs)}</span>
              </span>
            )}
            {status === 'upcoming' && (
              <span>
                {t('contest.countdown_upcoming')}:{' '}
                <span className="font-mono font-bold tabular-nums-meta">{formatDuration(startMs - nowMs)}</span>
              </span>
            )}
            {status === 'ended' && <span>{t('contest.countdown_ended')}</span>}
          </div>
          <div className="font-mono text-[11px] opacity-85 tabular-nums-meta">
            {formatDateTime(contest.start_time)} → {formatDateTime(contest.end_time)}
          </div>
        </div>

        {contest.is_currently_frozen && (
          <div className="px-4 py-2.5 rounded-xl bg-sky-500/12 border border-sky-500/25 text-xs text-sky-700 dark:text-sky-300 flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{t('contests.freeze_notice')}</span>
          </div>
        )}

        {exportPdfError && (
          <ApiErrorAlert error={exportPdfError} onDismiss={() => setExportPdfError(null)} />
        )}

        {(() => {
          const stStatus = sysTestLive?.status ?? contest.system_test_status ?? 'idle';
          const stTotal = sysTestLive?.total ?? contest.system_test_total ?? 0;
          const stCompleted = sysTestLive?.completed ?? contest.system_test_completed ?? 0;
          const stPct =
            stTotal > 0
              ? Math.min(100, Math.round((stCompleted / stTotal) * 100))
              : stStatus === 'completed'
                ? 100
                : 0;

          if (stStatus === 'running') {
            return (
              <div
                data-testid="contest-system-test-banner"
                data-status="running"
                className="px-4 py-3 rounded-xl bg-cyan-500/12 border border-cyan-500/30 text-xs text-cyan-800 dark:text-cyan-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-500 shrink-0" />
                    <span>
                      {t('contest.system_test_running_banner', {
                        completed: stCompleted,
                        total: stTotal,
                      })}
                    </span>
                  </div>
                  <span className="font-mono font-bold tabular-nums-meta">{stPct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-cyan-950/15 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-sky-500 transition-all duration-300"
                    style={{ width: `${Math.max(stPct, 6)}%` }}
                  />
                </div>
              </div>
            );
          }

          if (stStatus === 'completed' && (contest.enable_pretests || stTotal > 0)) {
            return (
              <div
                data-testid="contest-system-test-banner"
                data-status="completed"
                className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-semibold"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t('contest.system_test_completed_banner', { total: stTotal })}</span>
              </div>
            );
          }

          if (stStatus === 'failed') {
            return (
              <div
                data-testid="contest-system-test-banner"
                data-status="failed"
                className="px-4 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 font-semibold"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{t('contest.system_test_failed_banner')}</span>
              </div>
            );
          }

          if (contest.enable_pretests) {
            return (
              <div
                data-testid="contest-system-test-banner"
                data-status={stStatus}
                className="px-4 py-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-800 dark:text-cyan-200 flex items-center gap-2 font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>{t('contest.system_test_pending_banner')}</span>
              </div>
            );
          }

          return null;
        })()}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 tyyoj-glass-subtle p-1.5 rounded-xl">
        {(
          [
            { id: 'info', label: t('contest.tab_info'), icon: Trophy },
            { id: 'rankings', label: t('contest.tab_rankings'), icon: Award },
            { id: 'statistics', label: t('contest.tab_statistics'), icon: BarChart3 },
            { id: 'submissions', label: t('contest.tab_submissions'), icon: Clock },
            ...(isAuthenticated
              ? [{ id: 'chat_qa', label: t('contest.tab_chat_qa'), icon: MessageSquare } as const]
              : []),
            ...(canManageAnticheat
              ? [{ id: 'anticheat', label: t('contest.tab_anticheat'), icon: ShieldAlert } as const]
              : []),
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-pink-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: INFO & PROBLEMS */}
      {activeTab === 'info' && (
        <div className="space-y-6">
          {contest.requires_access_code_unlock && (
            <div className="p-6 rounded-2xl border border-amber-500/35 bg-amber-500/12 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300">
                  {t('contest.access_code_prompt')}
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-300/90 mt-1">
                  {t('contest.access_code_unlock_desc')}
                </p>
              </div>
              {token && (
                <button
                  onClick={() => {
                    setRegMode('live');
                    setRegModalOpen(true);
                  }}
                  className="px-4 min-h-[38px] rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                >
                  {t('contests.register')}
                </button>
              )}
            </div>
          )}

          {contest.description && (
            <div className="tyyoj-glass rounded-2xl p-6">
              <MathMarkdown content={contest.description} />
            </div>
          )}

          {/* Problems Table */}
          {contest.show_problems && (
            <div className="tyyoj-glass rounded-2xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('contest.problems_heading')}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {(contest.show_problems || contest.can_edit) && (
                    <div className="inline-flex flex-wrap items-center gap-1.5">
                      <select
                        aria-label={t('pdf.math_engine_label')}
                        value={pdfMathOption}
                        onChange={(e) => {
                          const next = e.target.value as PdfMathEngineOption;
                          setPdfMathOption(next);
                          writeStoredPdfMathEngine(next);
                        }}
                        className="tyyoj-btn-secondary rounded-lg px-2 py-1.5 text-xs font-medium border border-pink-500/25 cursor-pointer"
                      >
                        <option value="auto" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_auto')}</option>
                        <option value="katex" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_katex')}</option>
                        <option value="mathjax" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_mathjax')}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleExportContestPdf()}
                        disabled={exportingPdf}
                        className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-pink-500/25 hover:border-pink-400/60 disabled:opacity-60 cursor-pointer"
                      >
                        {exportingPdf ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-500" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-pink-500" />
                        )}
                        <span>{exportingPdf ? t('contest.export_pdf_loading') : t('contest.export_pdf')}</span>
                      </button>
                    </div>
                  )}
                  {Boolean(token && user && contest.can_edit) && (
                    <>
                      <Link
                        to="/problems"
                        className="tyyoj-btn-secondary px-2.5 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        {t('contest.btn_all_problems')}
                      </Link>
                      {(contest.can_download_data ?? contest.can_edit) && (
                        <button
                          onClick={handleDownloadData}
                          className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t('contest.btn_download_data')}
                        </button>
                      )}
                      {(contest.can_publish_problems ?? contest.can_edit) && (
                        <button
                          onClick={handleMakeProblemsPublic}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t('contest.btn_make_public')}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {isAuthenticated && contest.problems.length > 0 && (
                <div className="px-5 py-2.5 border-b border-slate-900/10 dark:border-white/10 bg-white/40 dark:bg-white/[0.015] flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
                    {t('problems.progress_filter_label')}:
                  </span>
                  {(
                    [
                      { id: 'all', labelKey: 'problems.filter_all' },
                      { id: 'untried', labelKey: 'problems.filter_untried' },
                      { id: 'partial', labelKey: 'problems.filter_partial' },
                      { id: 'solved', labelKey: 'problems.filter_solved' },
                    ] as const
                  ).map((opt) => {
                    const active = problemProgressFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`contest-progress-filter-${opt.id}`}
                        onClick={() => setProblemProgressFilter(opt.id)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? 'bg-pink-600 dark:bg-[#f472b6] text-white dark:text-[#070b14] border-pink-600 dark:border-[#f472b6] shadow-xs'
                            : 'bg-white/60 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-900/10 dark:border-white/10 hover:border-pink-400/50'
                        }`}
                      >
                        {t(opt.labelKey)}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/[0.025] dark:bg-white/[0.025] text-slate-600 dark:text-slate-300 uppercase border-b border-slate-900/10 dark:border-white/10">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t('contest.problem_col_label')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t('contest.problem_col_name')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">
                        {t('contest.problem_col_points')}
                      </th>
                      {isAuthenticated && (
                        <th
                          className="py-2.5 px-4 whitespace-nowrap text-right"
                          aria-sort={
                            problemProgressSort === 'progress_asc'
                              ? 'ascending'
                              : problemProgressSort === 'progress_desc'
                                ? 'descending'
                                : 'none'
                          }
                        >
                          <button
                            type="button"
                            data-testid="contest-progress-sort-btn"
                            onClick={cycleContestProgressSort}
                            title={
                              problemProgressSort === 'progress_asc'
                                ? t('problems.sort_progress_asc')
                                : problemProgressSort === 'progress_desc'
                                  ? t('problems.sort_progress_desc')
                                  : t('problems.sort_progress_none')
                            }
                            className="inline-flex items-center justify-end gap-1 font-semibold uppercase hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                          >
                            <span>{t('contest.problem_col_progress')}</span>
                            {problemProgressSort === 'progress_asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-pink-500" />
                            ) : problemProgressSort === 'progress_desc' ? (
                              <ArrowDown className="w-3.5 h-3.5 text-pink-500" />
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                            )}
                          </button>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {displayedContestProblems.map((p) => {
                      const prog = resolveItemProgress(p);
                      return (
                        <tr key={p.code} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono font-bold text-pink-600 dark:text-pink-400 whitespace-nowrap">
                            {p.label || p.letter}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/problem/${p.code}?contest=${contest.key}`}
                                className="font-semibold text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-400 hover:underline"
                              >
                                {p.name}
                              </Link>
                              {typeof p.difficulty_rating === 'number' && (
                                <DifficultyRatingBadge rating={p.difficulty_rating} size="sm" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums-meta">
                              {p.time_limit}s / {Math.ceil(p.memory_limit / 1024)}MB
                              {p.max_submissions !== null &&
                                ` • ${t('contest.max_subs_prefix')} ${p.max_submissions} ${t('contest.max_subs_suffix')}`}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap tabular-nums-meta">
                            {p.points}
                          </td>
                          {isAuthenticated && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <ProblemProgressCell
                                problemCode={p.code}
                                bestScore={prog.bestScore}
                                maxScore={p.points}
                                isSolved={prog.isSolved}
                                hasAttempted={prog.hasAttempted}
                                bestSubmissionId={p.user_best_submission_id}
                                isPretestPassed={Boolean(p.is_pretest_passed)}
                                pretestLabel={t('verdict.pretest_passed')}
                                solvedAriaLabel={t('problems.filter_solved')}
                                untriedAriaLabel={t('problems.untried_label')}
                                linkTitle={t('problems.view_best_submission')}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {displayedContestProblems.length === 0 && (
                      <tr>
                        <td colSpan={isAuthenticated ? 4 : 3} className="py-6 text-center text-slate-500 dark:text-slate-400">
                          {contest.problems.length === 0 ? t('contest.empty_problems') : t('problems.empty')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Announcements */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Bell className="w-4 h-4 text-amber-500" />
                {t('contest.announcements')}
              </h3>
              {Boolean(token && user && (contest.can_post_announcement ?? contest.can_edit)) && (
                <button
                  onClick={() => setAnnModalOpen(true)}
                  className="tyyoj-btn-primary inline-flex items-center gap-1 px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('contest.add_announcement')}
                </button>
              )}
            </div>
            <div className="space-y-3">
              {contest.announcements.map((a) => (
                <div key={a.id} className="p-4 rounded-xl tyyoj-glass-subtle">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">{a.title}</span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums-meta">
                      {formatDateTime(a.date)}
                    </span>
                  </div>
                  {a.content && <MathMarkdown content={a.content} />}
                </div>
              ))}
              {contest.announcements.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('contest.empty_announcements')}</p>
              )}
            </div>
          </div>

          {/* Clarifications Q&A */}
          {contest.use_clarifications && (
            <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <MessageSquare className="w-4 h-4 text-sky-500" />
                {t('contest.clarifications')}
              </h3>

              {token && (
                <form onSubmit={handleAskClarification} className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={clarProblemCode}
                      onChange={(e) => setClarProblemCode(e.target.value)}
                      className="tyyoj-select min-h-[38px] rounded-lg px-3 text-xs"
                    >
                      <option value="">{t('contest.clar_general')}</option>
                      {contest.problems.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.label || p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={clarQuestion}
                      onChange={(e) => setClarQuestion(e.target.value)}
                      placeholder={t('contest.ask_clarification')}
                      className="tyyoj-input flex-1 min-w-[200px] min-h-[38px] rounded-lg px-3 text-xs"
                    />
                    <button
                      type="submit"
                      className="tyyoj-btn-primary inline-flex items-center gap-1 px-4 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {t('contest.clar_send_btn')}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {clarifications.map((cl) => (
                  <div key={cl.id} className="p-3.5 rounded-xl tyyoj-glass-subtle space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        @{cl.author}
                        {cl.problem_code && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 font-mono text-[10px]">
                            {cl.problem_code}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {cl.is_public ? t('contest.clar_public') : t('contest.clar_private')}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200">{cl.question}</p>
                    {cl.answer ? (
                      <div className="pl-3 border-l-2 border-emerald-500 text-emerald-700 dark:text-emerald-300">
                        <span className="font-bold">{t('contest.clar_answer_label')}</span> {cl.answer}
                      </div>
                    ) : (
                      Boolean(token && user && (contest.can_answer_clarification ?? contest.can_edit)) && (
                        <div>
                          {answeringClarId === cl.id ? (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={clarAnswerText}
                                onChange={(e) => setClarAnswerText(e.target.value)}
                                placeholder={t('contest.clar_answer_ph')}
                                className="tyyoj-input flex-1 min-h-[34px] rounded-lg px-2.5 text-xs"
                              />
                              <label className="inline-flex items-center gap-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={clarAnswerPublic}
                                  onChange={(e) => setClarAnswerPublic(e.target.checked)}
                                  className="accent-pink-600"
                                />
                                {t('contest.clar_public')}
                              </label>
                              <button
                                onClick={() => handleAnswerClarification(cl.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                {t('contest.clar_save')}
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setAnsweringClarId(cl.id);
                                setClarAnswerText('');
                              }}
                              className="text-pink-600 dark:text-pink-400 hover:underline font-semibold cursor-pointer"
                            >
                              {t('contest.answer_clarification')}
                            </button>
                          )}
                        </div>
                      )
                    )}
                  </div>
                ))}
                {clarifications.length === 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('contest.empty_clars')}</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RANKINGS */}
      {activeTab === 'rankings' && (
        <div className="space-y-4">
          <div className="tyyoj-glass rounded-2xl flex flex-wrap items-center justify-between gap-2 p-4">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-semibold mr-1">{t('contest.scoring')}:</span>
              {['', 'tyyoj', 'icpc', 'ioi', 'legacy_ioi', 'atcoder', 'ecoo'].map((eng) => (
                <button
                  key={eng || 'auto'}
                  onClick={() => setSbEngine(eng)}
                  className={`px-2.5 py-1.5 rounded-lg font-mono font-semibold uppercase cursor-pointer transition ${
                    sbEngine === eng
                      ? 'bg-pink-600 text-white shadow-xs'
                      : 'tyyoj-glass-subtle text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10'
                  }`}
                >
                  {eng || contest.format_name || 'default'}
                </button>
              ))}
            </div>
            {contest.ranking_access_code_required && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={rankingCode}
                  onChange={(e) => setRankingCode(e.target.value)}
                  placeholder={t('contest.ranking_code_ph')}
                  className="tyyoj-input min-h-[34px] rounded-lg px-2.5 text-xs font-mono"
                />
                <button
                  onClick={loadScoreboard}
                  className="tyyoj-btn-primary px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t('contest.unlock_btn')}
                </button>
              </div>
            )}
          </div>

          {scoreboardError ? (
            <div className="p-8 rounded-2xl border border-amber-500/35 bg-amber-500/12 text-center text-sm text-amber-700 dark:text-amber-300">
              {scoreboardError}
            </div>
          ) : (
            <div className="tyyoj-glass rounded-2xl overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 uppercase border-b border-slate-900/10 dark:border-white/10">
                    <tr>
                      <th className="py-3 px-3 whitespace-nowrap">#</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('rankings.user')}</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">{t('rankings.points')}</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">{t('contest.penalty_col')}</th>
                      {(scoreboard?.problems || []).map((p) => (
                        <th key={p.code} className="py-3 px-3 text-center whitespace-nowrap">
                          <Link to={`/problem/${p.code}?contest=${contest.key}`} className="hover:text-pink-500">
                            {p.label}
                          </Link>
                        </th>
                      ))}
                      <th className="py-3 px-3 text-right whitespace-nowrap">{t('contest.delta_rating')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/10 dark:divide-white/10 tabular-nums-meta">
                    {(scoreboard?.standings || []).map((row) => (
                      <tr key={row.username} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-3 font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.rank}
                        </td>
                        <td className="py-3 px-4 font-sans whitespace-nowrap">
                          <Link
                            to={`/user/${row.username}`}
                            className="inline-flex items-center gap-2 font-semibold hover:text-pink-500"
                          >
                            <UserAvatar username={row.username} avatarUrl={row.avatar_url} size="xs" />
                            <span>{row.username}</span>
                          </Link>
                          {row.org_short_name && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold">
                              [{row.org_short_name}]
                            </span>
                          )}
                          {row.is_virtual && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px]">
                              V
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {row.total_points}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {row.penalty}m
                        </td>
                        {(scoreboard?.problems || []).map((p) => {
                          const cell = row.problem_scores?.[p.code];
                          if (!cell) {
                            return (
                              <td key={p.code} className="py-3 px-3 text-center text-slate-400 dark:text-slate-600">
                                —
                              </td>
                            );
                          }
                          const isPretestPassCell =
                            !cell.frozen &&
                            !cell.solved &&
                            cell.grading_phase === 'pretest' &&
                            (Boolean(cell.pretest_passed) || cell.verdict === 'AC');
                          return (
                            <td key={p.code} className="py-3 px-3 text-center whitespace-nowrap">
                              <span
                                title={isPretestPassCell ? t('verdict.pretest_passed') : undefined}
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                                  cell.frozen
                                    ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                    : cell.solved
                                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                      : isPretestPassCell
                                        ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                                        : cell.points > 0
                                          ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                          : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {cell.frozen
                                  ? '?'
                                  : isPretestPassCell
                                    ? `${cell.points} · ${t('verdict.pretest_short')}`
                                    : cell.points}
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {row.rating_delta !== null && row.rating_delta !== undefined ? (
                            <span
                              className={
                                row.rating_delta >= 0
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : 'text-rose-500 font-bold'
                              }
                            >
                              {row.rating_delta >= 0 ? `+${row.rating_delta}` : row.rating_delta}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                    {(scoreboard?.standings || []).length === 0 && (
                      <tr>
                        <td colSpan={5 + (scoreboard?.problems?.length || 0)} className="py-8 text-center text-slate-500 dark:text-slate-400">
                          {t('contest.empty_standings')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STATISTICS */}
      {activeTab === 'statistics' && (
        <div className="space-y-6">
          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 uppercase border-b border-slate-900/10 dark:border-white/10">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('contest.problem_col_name')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('contest.stats_total_subs')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('contest.stats_ac_count')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('contest.stats_ac_rate')}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t('contest.stats_avg_score')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10 font-mono tabular-nums-meta">
                  {(stats?.problems || []).map((p) => (
                    <tr key={p.code} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                      <td className="py-3 px-4 font-sans font-semibold whitespace-nowrap">
                        <span className="font-mono text-pink-500 mr-2">{p.label}</span>
                        {p.name}
                      </td>
                      <td className="py-3 px-4 text-right">{p.total_submissions}</td>
                      <td className="py-3 px-4 text-right text-emerald-600 dark:text-emerald-400 font-bold">
                        {p.ac_count}
                      </td>
                      <td className="py-3 px-4 text-right">{p.ac_rate}%</td>
                      <td className="py-3 px-4 text-right">{p.avg_points.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="tyyoj-glass rounded-2xl p-5 space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                {t('contest.stats_verdicts')}
              </h4>
              <div className="flex flex-wrap gap-2">
                {(stats?.verdicts || []).map((v) => (
                  <span
                    key={v.verdict}
                    className="tyyoj-glass-subtle px-2.5 py-1 rounded-lg text-xs font-mono font-semibold tabular-nums-meta"
                  >
                    {v.verdict}: {v.count}
                  </span>
                ))}
              </div>
            </div>
            <div className="tyyoj-glass rounded-2xl p-5 space-y-2.5">
              <h4 className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300">
                {t('contest.stats_languages')}
              </h4>
              <div className="flex flex-wrap gap-2">
                {(stats?.languages || []).map((l) => (
                  <span
                    key={l.language}
                    className="tyyoj-glass-subtle px-2.5 py-1 rounded-lg text-xs font-mono font-semibold tabular-nums-meta"
                  >
                    {l.language}: {l.count}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SUBMISSIONS */}
      {activeTab === 'submissions' && (
        <div className="tyyoj-glass rounded-2xl overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 uppercase border-b border-slate-900/10 dark:border-white/10">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">#</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t('submissions.user')}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t('submissions.problem')}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t('submissions.language')}</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">{t('submissions.verdict')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('submissions.score')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('submissions.submitted_at')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/10 dark:divide-white/10 tabular-nums-meta">
                {submissions.map((s) => (
                  <tr
                    key={s.id}
                    data-submission-row-id={s.public_id || s.id}
                    onClick={() => navigate(getSubmissionPath(s, s.problem_code || s.problem))}
                    className="hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05] cursor-pointer transition"
                  >
                    <td
                      className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <SubmissionHashBadge
                        submission={s}
                        problemCode={s.problem_code || s.problem}
                        showCopy
                      />
                    </td>
                    <td className="py-3 px-4 font-sans font-semibold whitespace-nowrap">
                      <Link
                        to={`/user/${s.username}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:text-pink-500"
                      >
                        {s.username}
                      </Link>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Link
                        to={`/problem/${s.problem}?contest=${contest.key}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-pink-500 font-bold hover:underline"
                      >
                        {s.problem}
                      </Link>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{s.language}</td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 justify-center">
                        <VerdictBadge
                          verdict={s.verdict}
                          gradingPhase={s.grading_phase}
                          pretestPassed={s.pretest_passed}
                          includePretestPoints={s.include_pretest_points}
                          showPretestScorePolicy
                          variant="table"
                        />
                        {s.is_virtual && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            {t('verdict.virtual_badge')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold whitespace-nowrap">
                      {s.max_points && s.max_points > 0
                        ? `${Math.round(s.points * 100) / 100} / ${Math.round(s.max_points * 100) / 100}`
                        : Math.round(s.points * 100) / 100}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(s.submitted_at)}
                    </td>
                  </tr>
                ))}
                {submissions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      {t('contest.empty_submissions')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ANTI-CHEAT MONITOR (ORGANIZERS & STAFF) */}
      {activeTab === 'anticheat' && canManageAnticheat && (
        <div className="space-y-6">
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-pink-500" />
                  <span>{t('anticheat.title')}</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{t('anticheat.subtitle')}</p>
              </div>
              {!(anticheatData?.config?.anticheat_enabled ?? contest.anticheat_enabled ?? true) && (
                <span className="px-3 py-1 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                  {t('anticheat.engine_disabled')}
                </span>
              )}
            </div>

            {anticheatError && (
              <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/12 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{anticheatError}</span>
              </div>
            )}

            {/* Summary Metrics Bar */}
            {(() => {
              const flagsList = anticheatData?.flags ?? [];
              const bansList = anticheatData?.bans ?? [];
              const openFlagsCount =
                anticheatData?.summary?.open_flags ??
                flagsList.filter((f) => f.status === 'open').length;
              const activeBansCount =
                anticheatData?.summary?.active_bans ??
                bansList.filter(
                  (b) => b.is_active !== false && new Date(b.expires_at).getTime() > nowMs
                ).length;
              const simThreshold =
                anticheatData?.config?.anticheat_similarity_threshold ??
                contest.anticheat_similarity_threshold ??
                0.85;
              const autoBanEnabled =
                anticheatData?.config?.anticheat_auto_ban ??
                contest.anticheat_auto_ban ??
                false;
              const flagThreshold =
                anticheatData?.config?.anticheat_flag_threshold ??
                contest.anticheat_flag_threshold ??
                3;
              const banMinutes =
                anticheatData?.config?.anticheat_ban_duration_minutes ??
                contest.anticheat_ban_duration_minutes ??
                60;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
                    <div className="text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                      {t('anticheat.summary_open_flags')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-pink-600 dark:text-pink-400 mt-1 tabular-nums-meta">
                      {openFlagsCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
                    <div className="text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                      {t('anticheat.summary_active_bans')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-1 tabular-nums-meta">
                      {activeBansCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl tyyoj-glass-subtle">
                    <div className="text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                      {t('anticheat.summary_threshold')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white mt-1 tabular-nums-meta">
                      {Math.round(simThreshold * 100)}%
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums-meta">
                      {t('anticheat.summary_autoban')}:{' '}
                      <span className={autoBanEnabled ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'font-semibold'}>
                        {autoBanEnabled ? t('anticheat.autoban_on') : t('anticheat.autoban_off')}
                      </span>{' '}
                      ({flagThreshold} / {banMinutes}m)
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Flagged Submissions Table + Expandable Side-by-Side Comparison */}
          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-pink-500" />
                {t('anticheat.flags_title')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.025] dark:bg-white/[0.025] text-slate-600 dark:text-slate-300 uppercase border-b border-slate-900/10 dark:border-white/10">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_problem')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_flagged_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_matched_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap text-center">{t('anticheat.col_similarity')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_language')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_status')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_time')}</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">{t('anticheat.col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {(anticheatData?.flags || []).map((flag) => {
                    const simPct = Math.round(flag.similarity * 100);
                    const isExpanded = expandedFlagId === flag.id;
                    return (
                      <tr key={flag.id} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-pink-500/12 text-pink-600 dark:text-pink-400 font-mono font-bold">
                            {flag.problem_label ? `${flag.problem_label} (${flag.problem_code})` : flag.problem_code}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link to={`/user/${flag.username}`} className="font-semibold text-slate-900 dark:text-white hover:text-pink-500">
                            {flag.username}
                          </Link>
                          <span className="ml-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            #{flag.submission_id}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link to={`/user/${flag.matched_username}`} className="font-semibold text-slate-700 dark:text-slate-200 hover:text-pink-500">
                            {flag.matched_username}
                          </Link>
                          {flag.matched_submission_id && (
                            <span className="ml-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              #{flag.matched_submission_id}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap tabular-nums-meta">
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono font-bold ${
                              simPct >= 90
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {simPct}%
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">{flag.language}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              flag.status === 'open'
                                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                                : flag.status === 'dismissed'
                                  ? 'bg-slate-900/5 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                                  : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {flag.status === 'open'
                              ? t('anticheat.status_open')
                              : flag.status === 'dismissed'
                                ? t('anticheat.status_dismissed')
                                : flag.status === 'confirmed'
                                  ? t('anticheat.status_confirmed')
                                  : flag.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums-meta">
                          {flag.created_at ? formatDateTime(flag.created_at) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExpandedFlagId(isExpanded ? null : flag.id)}
                              className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              <Code2 className="w-3.5 h-3.5 text-sky-500" />
                              {isExpanded ? t('anticheat.hide_code') : t('anticheat.compare_code')}
                            </button>
                            {flag.status === 'open' && (
                              <button
                                type="button"
                                disabled={anticheatBusy}
                                onClick={() => handleDismissFlag(flag.id)}
                                className="tyyoj-btn-secondary px-2.5 py-1 rounded-lg disabled:opacity-50 text-[11px] font-semibold cursor-pointer"
                              >
                                {t('anticheat.dismiss_flag')}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={anticheatBusy}
                              onClick={() => handleTempBanUser(flag)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                              {t('anticheat.temp_ban')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {(anticheatData?.flags || []).length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        {t('anticheat.empty_flags')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {expandedFlagId !== null && (() => {
              const selectedFlag = (anticheatData?.flags || []).find((f) => f.id === expandedFlagId);
              if (!selectedFlag) return null;
              return (
                <div className="border-t border-slate-900/10 dark:border-white/10 tyyoj-glass-subtle p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-sky-500" />
                      <span>
                        {selectedFlag.problem_code} — {selectedFlag.username} (#{selectedFlag.submission_id}) vs{' '}
                        {selectedFlag.matched_username} (#{selectedFlag.matched_submission_id ?? '—'}) •{' '}
                        {Math.round(selectedFlag.similarity * 100)}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedFlagId(null)}
                      className="tyyoj-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      {t('anticheat.hide_code')}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-xs font-semibold text-pink-600 dark:text-pink-400">
                        {t('anticheat.flagged_submission')}: {selectedFlag.username} (#{selectedFlag.submission_id})
                      </div>
                      <pre className="p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900 text-slate-100 dark:bg-slate-950 font-mono text-xs overflow-x-auto max-h-80 whitespace-pre">
                        <code>{selectedFlag.source_code || t('anticheat.source_unavailable')}</code>
                      </pre>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                        {t('anticheat.matched_submission')}: {selectedFlag.matched_username} (#{selectedFlag.matched_submission_id ?? '—'})
                      </div>
                      <pre className="p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900 text-slate-100 dark:bg-slate-950 font-mono text-xs overflow-x-auto max-h-80 whitespace-pre">
                        <code>{selectedFlag.matched_source_code || t('anticheat.source_unavailable')}</code>
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Temporary Contest Bans Table */}
          <div className="tyyoj-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Ban className="w-4 h-4 text-amber-500" />
                {t('anticheat.bans_title')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.025] dark:bg-white/[0.025] text-slate-600 dark:text-slate-300 uppercase border-b border-slate-900/10 dark:border-white/10">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_reason')}</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">{t('anticheat.col_flag_count')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_expires')}</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">{t('anticheat.col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {(anticheatData?.bans || []).map((ban) => {
                    const expiresMs = ban.expires_at ? new Date(ban.expires_at).getTime() : 0;
                    const remainingMs = expiresMs - nowMs;
                    const isExpired = !expiresMs || remainingMs <= 0;
                    return (
                      <tr key={`${ban.user_id}-${ban.expires_at}`} className="hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4 font-semibold whitespace-nowrap">
                          <Link to={`/user/${ban.username}`} className="text-slate-900 dark:text-white hover:text-pink-500">
                            {ban.username}
                          </Link>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-md">
                          {ban.reason || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold whitespace-nowrap tabular-nums-meta">
                          {ban.flag_count}
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap tabular-nums-meta">
                          {isExpired ? (
                            <span className="text-slate-500 dark:text-slate-400">{t('anticheat.ban_expired')}</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              {formatDuration(remainingMs)} ({formatDateTime(ban.expires_at)})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={anticheatBusy}
                            onClick={() => handleUnbanUser(ban.user_id)}
                            className="px-3 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 text-[11px] font-semibold cursor-pointer"
                          >
                            {t('anticheat.unban')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {(anticheatData?.bans || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                        {t('anticheat.empty_bans')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CONTEST CHAT & Q&A */}
      {activeTab === 'chat_qa' && isAuthenticated && (
        <div data-testid="contest-chat-qa-panel" className="space-y-4">
          {contest.lock_external_chat && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{t('chat.lock_contest_banner')}</span>
            </div>
          )}
          {contestChatChannelId ? (
            <ChatPanel
              mode="embedded"
              fixedChannelId={contestChatChannelId}
              embeddedTitle={`${contest.name} — ${t('contest.tab_chat_qa')}`}
            />
          ) : (
            <div className="tyyoj-glass rounded-2xl p-8 text-center text-xs text-slate-500">
              {t('common.loading')}
            </div>
          )}
        </div>
      )}

      <ModalOverlay isOpen={leaveOpen} role="alertdialog" ariaLabel={leaveTitle} onClose={()=>{if(!leaving)setLeaveOpen(false);}} containerClassName="max-w-md">
        <section className="tyyoj-glass-modal rounded-2xl space-y-4 p-6 text-slate-900 dark:text-white" onKeyDown={e=>{
          if(e.key==='Tab'){e.preventDefault();(document.activeElement===cancelLeave.current?confirmLeave:cancelLeave).current?.focus();}
        }}>
          <h2 className="text-lg font-bold">{leaveTitle}</h2>
          <p className="text-sm leading-relaxed">{vi?'Sau khi rời kỳ thi, bạn sẽ mất quyền truy cập các đề bài và bài nộp riêng tư được cấp thông qua kỳ thi này. Điểm số, lịch sử bài nộp và thời gian làm bài vẫn được giữ nguyên. Bạn có thể đăng ký lại nếu còn đủ điều kiện.':'You will lose access to private problems and submissions granted through this contest. Your scores, submission history and participation time will be preserved. You can rejoin if you are still eligible.'}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button ref={cancelLeave} type="button" disabled={leaving} className="tyyoj-btn-secondary" onClick={()=>setLeaveOpen(false)}>{vi?'Hủy':'Cancel'}</button>
            <button ref={confirmLeave} type="button" disabled={leaving} className="rounded-xl bg-rose-700 text-white px-4 py-2" onClick={()=>void leaveContest()}>{leaving?'…':vi?'Xác nhận rời kỳ thi':'Confirm withdrawal'}</button>
          </div>
        </section>
      </ModalOverlay>
      {/* Registration Modal */}
      <ModalShell
        isOpen={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        icon={<Trophy className="w-4 h-4 text-pink-500" />}
        title={contest.name}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4 text-xs">
          <div className="p-3 rounded-xl tyyoj-glass-subtle text-slate-700 dark:text-slate-300">
            {t('contest.register_terms')}
          </div>
          {contest.access_code_required && (
            <div>
              <label className="block font-semibold mb-1">{t('contest.access_code_prompt')} *</label>
              <input
                type="text"
                required
                value={regAccessCode}
                onChange={(e) => setRegAccessCode(e.target.value)}
                className="tyyoj-input w-full min-h-[38px] rounded-lg px-3 font-mono"
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRegModalOpen(false)}
              className="tyyoj-btn-secondary px-4 min-h-[38px] rounded-lg font-semibold cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={regSubmitting}
              className="tyyoj-btn-primary px-5 min-h-[38px] rounded-lg font-semibold cursor-pointer"
            >
              {regSubmitting ? t('contest.reg_joining') : t('contest.reg_confirm')}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Announcement Modal */}
      <ModalShell
        isOpen={annModalOpen}
        onClose={() => setAnnModalOpen(false)}
        icon={<Bell className="w-4 h-4 text-amber-500" />}
        title={t('contest.add_announcement')}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddAnnouncement} className="p-6 space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">{t('contest.ann_title_label')} *</label>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              className="tyyoj-input w-full min-h-[38px] rounded-lg px-3"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">{t('contest.ann_body_label')}</label>
            <textarea
              rows={4}
              value={annContent}
              onChange={(e) => setAnnContent(e.target.value)}
              className="tyyoj-textarea w-full rounded-lg p-2.5"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAnnModalOpen(false)}
              className="tyyoj-btn-secondary px-4 min-h-[38px] rounded-lg font-semibold cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="tyyoj-btn-primary px-5 min-h-[38px] rounded-lg font-semibold cursor-pointer"
            >
              {t('contest.ann_publish_btn')}
            </button>
          </div>
        </form>
      </ModalShell>

      {isTranslationModalOpen && (
        <TranslationModal
          isOpen={true}
          entityType="contest"
          entityId={contest.key}
          onClose={() => {
            setIsTranslationModalOpen(false);
            loadContest();
          }}
        />
      )}

      {/* Run Full System Test Confirmation Modal */}
      <ModalShell
        isOpen={sysTestModalOpen}
        onClose={() => !sysTestSubmitting && setSysTestModalOpen(false)}
        icon={<RefreshCw className="w-4 h-4 text-cyan-500" />}
        title={t('contest.system_test_modal_title')}
        maxWidthClass="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('contest.system_test_modal_desc')}
          </p>
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] cursor-pointer">
              <input
                type="radio"
                name="sys_test_scope"
                checked={sysTestPassedOnly}
                onChange={() => setSysTestPassedOnly(true)}
                className="accent-cyan-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                {t('contest.system_test_mode_passed_only')}
              </span>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] cursor-pointer">
              <input
                type="radio"
                name="sys_test_scope"
                checked={!sysTestPassedOnly}
                onChange={() => setSysTestPassedOnly(false)}
                className="accent-cyan-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                {t('contest.system_test_mode_all')}
              </span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={sysTestSubmitting}
              onClick={() => setSysTestModalOpen(false)}
              className="tyyoj-btn-secondary px-4 min-h-[38px] rounded-lg font-semibold cursor-pointer disabled:opacity-50"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={sysTestSubmitting}
              onClick={handleRunSystemTest}
              className="inline-flex items-center gap-1.5 px-5 min-h-[38px] rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer disabled:opacity-50 transition"
            >
              {sysTestSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t('contest.system_test_btn')}</span>
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
};
