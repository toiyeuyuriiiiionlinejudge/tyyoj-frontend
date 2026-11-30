/**
 * @file Interactive contest workspace (/contest/:key) with registration, live
 * countdown, problem list, standings/scoreboard, clarifications, statistics, and admin bar.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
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
} from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { TranslationModal } from '../components/TranslationModal';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import { canAccessAdminPanel } from '../utils/permissions';

interface ContestProblemDetail {
  problem_id: number;
  code: string;
  name: string;
  letter: string;
  label: string;
  points: number;
  difficulty_rating?: number;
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
  username: string;
  problem: string;
  language: string;
  verdict: string;
  points: number;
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

interface AnticheatSecurityEventItem {
  id: number;
  user_id?: number | null;
  username: string;
  problem_code?: string | null;
  event_type: string;
  details?: string | null;
  created_at: string;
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
    security_events_count?: number;
  };
  flags: AnticheatFlagItem[];
  bans: AnticheatBanItem[];
  security_events: AnticheatSecurityEventItem[];
}

type DetailTab = 'info' | 'rankings' | 'statistics' | 'submissions' | 'anticheat';

function normalizeAnticheatResponse(rawJson: unknown): AnticheatOverviewData {
  const root = (rawJson && typeof rawJson === 'object' ? rawJson : {}) as Record<string, unknown>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Record<string, unknown>;
  const rawFlags = Array.isArray(data.flags) ? data.flags : [];
  const rawBans = Array.isArray(data.bans) ? data.bans : [];
  const rawEvents = Array.isArray(data.security_events)
    ? data.security_events
    : Array.isArray(data.events)
      ? data.events
      : [];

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
    security_events: rawEvents.map((item) => {
      const ev = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        id: Number(ev.id ?? 0),
        user_id: typeof ev.user_id === 'number' ? ev.user_id : null,
        username: String(ev.username ?? ''),
        problem_code: typeof ev.problem_code === 'string' ? ev.problem_code : null,
        event_type: String(ev.event_type ?? ''),
        details: typeof ev.details === 'string' ? ev.details : null,
        created_at: String(ev.created_at ?? ''),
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
  const { token, user } = useAuth();
  const { t, lang: globalLang } = useI18n();

  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [contest, setContest] = useState<ContestDetailData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
        setAnticheatError(json?.error || 'Failed to load anti-cheat telemetry');
        return;
      }
      setAnticheatError(null);
      setAnticheatData(normalizeAnticheatResponse(json));
    } catch {
      setAnticheatError('Network error while loading anti-cheat monitor');
    }
  }, [key, token]);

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
        setLoadError(json.error || 'Contest unavailable');
        return;
      }
      setLoadError(null);
      setContest(json.data);
    } catch {
      setLoadError('Network error while loading contest');
    }
  }, [key, token, globalLang]);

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
        setScoreboardError(json.error || 'Scoreboard locked');
        return;
      }
      setScoreboardError(null);
      setScoreboard(json.data);
    } catch {
      setScoreboardError('Failed to fetch scoreboard');
    }
  }, [key, token, sbEngine, rankingCode]);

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
          setLoadError(json.error || 'Contest unavailable');
          return;
        }
        setLoadError(null);
        setContest(json.data);
      })
      .catch(() => {
        if (active) setLoadError('Network error while loading contest');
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
  }, [key, token, globalLang]);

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
            setScoreboardError(json.error || 'Scoreboard locked');
            return;
          }
          setScoreboardError(null);
          setScoreboard(json.data);
        })
        .catch(() => {
          if (active) setScoreboardError('Failed to fetch scoreboard');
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
            setAnticheatError(json?.error || 'Failed to load anti-cheat telemetry');
            return;
          }
          setAnticheatError(null);
          setAnticheatData(normalizeAnticheatResponse(json));
        })
        .catch(() => {
          if (active) setAnticheatError('Network error while loading anti-cheat monitor');
        });
    }
    return () => {
      active = false;
    };
  }, [activeTab, key, token, sbEngine, rankingCode, canManageAnticheat]);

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

  useSocketRoom(
    key ? `contest_${key}` : null,
    token,
    {
      contest_update: () => {
        loadContest();
        loadClarifications();
        if (activeTab === 'rankings') loadScoreboard();
      },
      scoreboard_update: () => {
        if (activeTab === 'rankings') loadScoreboard();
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
      contest_security_event: () => {
        void loadAnticheat();
        notify(t('anticheat.toast_security_event'), true);
      },
    },
    [['contest-detail-sync', key, 'anticheat']]
  );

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
        notify(json.error || 'Registration failed', true);
      } else {
        notify(json.message || 'Registered successfully');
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
      notify('Failed to download contest data ZIP', true);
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
      notify(d.message || 'All contest problems made public');
    } else {
      notify(d.error || 'Action failed', true);
    }
  };

  const handleCloneContest = async () => {
    if (!key || !token) return;
    const newKey = prompt('Enter new key for cloned contest (leave empty for auto-generated):', `${key}_copy`);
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
      notify(d.message || 'Contest cloned');
      navigate(`/contest/${d.key}`);
    } else {
      notify(d.error || 'Failed to clone contest', true);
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
      notify(d.message || 'Ratings recalculated');
      loadContest();
      if (activeTab === 'rankings') loadScoreboard();
    } else {
      notify(d.error || 'Rating recalculation failed', true);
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
      notify('Announcement published');
      loadContest();
    } else {
      const d = await res.json();
      notify(d.error || 'Failed to add announcement', true);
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
      notify('Clarification question submitted');
      loadClarifications();
    } else {
      const d = await res.json();
      notify(d.error || 'Failed to submit clarification', true);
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
      notify('Clarification answered');
      loadClarifications();
    } else {
      const d = await res.json();
      notify(d.error || 'Failed to answer clarification', true);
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
        notify(d.error || 'Failed to dismiss flag', true);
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
        notify(d.error || 'Failed to ban contestant', true);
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
        notify(d.error || 'Failed to unban contestant', true);
      }
    } finally {
      setAnticheatBusy(false);
    }
  };

  if (loadError) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-rose-500/10 text-rose-500">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-zinc-100">{loadError}</h1>
        <Link
          to="/contests"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold"
        >
          Back to Contests
        </Link>
      </div>
    );
  }

  if (!contest) {
    return (
      <div className="py-16 text-center text-sm text-slate-500 dark:text-zinc-400">
        Loading contest <span className="font-mono font-bold">{key}</span>...
      </div>
    );
  }

  const startMs = new Date(contest.start_time).getTime();
  const endMs = new Date(contest.end_time).getTime();
  const status: 'upcoming' | 'running' | 'ended' =
    nowMs < startMs ? 'upcoming' : nowMs <= endMs ? 'running' : 'ended';

  return (
    <div className="space-y-6 py-6">
      {toastMsg && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-xl border text-xs font-semibold shadow-lg ${
            toastMsg.isError
              ? 'bg-rose-950 border-rose-700 text-rose-100'
              : 'bg-emerald-950 border-emerald-700 text-emerald-100'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            {contest.logo_override_image ? (
              <img
                src={contest.logo_override_image}
                alt={contest.name}
                className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-zinc-800 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
                <Trophy className="w-7 h-7" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-zinc-100 break-words">
                  {contest.name}
                </h1>
                {contest.org_short_name && contest.org_slug && (
                  <Link
                    to={`/organization/${contest.org_slug}`}
                    className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-xs font-mono font-bold"
                  >
                    [{contest.org_short_name}]
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                <span className="font-mono text-slate-500">{contest.key}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 font-mono uppercase">
                  {contest.format_name || contest.format}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    contest.is_rated
                      ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                      : 'bg-slate-200 dark:bg-zinc-800 text-slate-500'
                  }`}
                >
                  {contest.is_rated ? t('contests.rated_badge') : t('contests.unrated_badge')}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-500">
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
                        setRegMode(status === 'ended' && !contest.disallow_virtual ? 'virtual' : 'live');
                        setRegModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {status === 'ended' && !contest.disallow_virtual
                        ? t('contests.virtual')
                        : t('contests.register')}
                    </button>
                    {status !== 'ended' && !contest.disallow_virtual && (
                      <button
                        onClick={() => {
                          setRegMode('spectate');
                          setRegModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {t('contests.spectate')}
                      </button>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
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

            {Boolean(token && user && contest.can_edit) && (
              <>
                <button
                  onClick={() => navigate(`/admin?tab=contests&edit_contest=${contest.key}`)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5 text-amber-500" />
                  {t('contest.btn_edit')}
                </button>
                {(contest.can_manage_translations ?? contest.can_edit) && (
                  <button
                    onClick={() => setIsTranslationModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-blue-500" />
                    VI/EN
                  </button>
                )}
              </>
            )}
            {Boolean(token && user && contest.can_clone) && (
              <button
                onClick={handleCloneContest}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {t('contest.btn_clone')}
              </button>
            )}
            {Boolean(token && user && contest.can_rate && contest.is_rated) && (
              <button
                onClick={handleRateContest}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                {t('contest.btn_rate')}
              </button>
            )}
            {Boolean(token && user && canAccessAdminPanel(user) && contest.can_edit) && (
              <Link
                to={`/admin?tab=contests&edit_contest=${contest.key}`}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold"
              >
                <Shield className="w-3.5 h-3.5 text-rose-500" />
                {t('contest.btn_admin')}
              </Link>
            )}
          </div>
        </div>

        {/* Countdown Banner */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            status === 'running'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : status === 'upcoming'
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300'
                : 'bg-slate-100 dark:bg-zinc-800/70 border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            {status === 'running' && (
              <span>
                {t('contest.countdown_running')}:{' '}
                <span className="font-mono font-bold">{formatDuration(endMs - nowMs)}</span>
              </span>
            )}
            {status === 'upcoming' && (
              <span>
                {t('contest.countdown_upcoming')}:{' '}
                <span className="font-mono font-bold">{formatDuration(startMs - nowMs)}</span>
              </span>
            )}
            {status === 'ended' && <span>{t('contest.countdown_ended')}</span>}
          </div>
          <div className="font-mono text-[11px] opacity-85">
            {new Date(contest.start_time).toLocaleString()} → {new Date(contest.end_time).toLocaleString()}
          </div>
        </div>

        {contest.is_currently_frozen && (
          <div className="px-4 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{t('contests.freeze_notice')}</span>
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-zinc-800 pb-2">
        {(
          [
            { id: 'info', label: t('contest.tab_info'), icon: Trophy },
            { id: 'rankings', label: t('contest.tab_rankings'), icon: Award },
            { id: 'statistics', label: t('contest.tab_statistics'), icon: BarChart3 },
            { id: 'submissions', label: t('contest.tab_submissions'), icon: Clock },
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
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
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
            <div className="p-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300">
                  {t('contest.access_code_prompt')}
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">
                  Problems and full details unlock once you register with the contest access code.
                </p>
              </div>
              {token && (
                <button
                  onClick={() => {
                    setRegMode('live');
                    setRegModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  {t('contests.register')}
                </button>
              )}
            </div>
          )}

          {contest.description && (
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <MathMarkdown content={contest.description} />
            </div>
          )}

          {/* Problems Table */}
          {contest.show_problems && (
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  {t('contest.problems_heading')}
                </h2>
                {Boolean(token && user && contest.can_edit) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/problems"
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      {t('contest.btn_all_problems')}
                    </Link>
                    {(contest.can_download_data ?? contest.can_edit) && (
                      <button
                        onClick={handleDownloadData}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {t('contest.btn_download_data')}
                      </button>
                    )}
                    {(contest.can_publish_problems ?? contest.can_edit) && (
                      <button
                        onClick={handleMakeProblemsPublic}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t('contest.btn_make_public')}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-zinc-950/60 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t('contest.problem_col_label')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{t('contest.problem_col_name')}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">
                        {t('contest.problem_col_points')}
                      </th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">
                        {t('contest.problem_col_status')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {contest.problems.map((p) => (
                      <tr key={p.code} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          {p.label || p.letter}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/problem/${p.code}?contest=${contest.key}`}
                              className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-rose-600 dark:hover:text-rose-400 hover:underline"
                            >
                              {p.name}
                            </Link>
                            {typeof p.difficulty_rating === 'number' && (
                              <DifficultyRatingBadge rating={p.difficulty_rating} size="sm" />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {p.time_limit}s / {Math.ceil(p.memory_limit / 1024)}MB
                            {p.max_submissions !== null && ` • max ${p.max_submissions} subs`}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap">
                          {p.points}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {p.is_solved ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              AC ({p.my_best_score})
                            </span>
                          ) : p.my_attempts > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 font-mono">
                              {p.my_best_score} ({p.my_attempts}x)
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {contest.problems.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          No problems configured for this contest yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Announcements */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-zinc-100">
                <Bell className="w-4 h-4 text-amber-500" />
                {t('contest.announcements')}
              </h3>
              {Boolean(token && user && (contest.can_post_announcement ?? contest.can_edit)) && (
                <button
                  onClick={() => setAnnModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('contest.add_announcement')}
                </button>
              )}
            </div>
            <div className="space-y-3">
              {contest.announcements.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="font-bold text-xs text-slate-900 dark:text-zinc-100">
                      {a.title}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {new Date(a.date).toLocaleString()}
                    </span>
                  </div>
                  {a.content && <MathMarkdown content={a.content} />}
                </div>
              ))}
              {contest.announcements.length === 0 && (
                <p className="text-xs text-slate-400">No announcements posted yet.</p>
              )}
            </div>
          </div>

          {/* Clarifications Q&A */}
          {contest.use_clarifications && (
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
              <h3 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-zinc-100">
                <MessageSquare className="w-4 h-4 text-blue-500" />
                {t('contest.clarifications')}
              </h3>

              {token && (
                <form onSubmit={handleAskClarification} className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={clarProblemCode}
                      onChange={(e) => setClarProblemCode(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                    >
                      <option value="">General / Contest-wide</option>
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
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {clarifications.map((cl) => (
                  <div
                    key={cl.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        @{cl.author}
                        {cl.problem_code && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 font-mono text-[10px]">
                            {cl.problem_code}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {cl.is_public ? 'Public' : 'Private'}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-zinc-200">{cl.question}</p>
                    {cl.answer ? (
                      <div className="pl-3 border-l-2 border-emerald-500 text-emerald-700 dark:text-emerald-300">
                        <span className="font-bold">Answer:</span> {cl.answer}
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
                                placeholder="Write answer..."
                                className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1 text-xs"
                              />
                              <label className="inline-flex items-center gap-1 text-xs">
                                <input
                                  type="checkbox"
                                  checked={clarAnswerPublic}
                                  onChange={(e) => setClarAnswerPublic(e.target.checked)}
                                />
                                Public
                              </label>
                              <button
                                onClick={() => handleAnswerClarification(cl.id)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setAnsweringClarId(cl.id);
                                setClarAnswerText('');
                              }}
                              className="text-blue-600 hover:underline font-semibold cursor-pointer"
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
                  <p className="text-xs text-slate-400">No clarifications yet.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RANKINGS */}
      {activeTab === 'rankings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-semibold mr-1">{t('contest.scoring')}:</span>
              {['', 'tyyoj', 'icpc', 'ioi', 'legacy_ioi', 'atcoder', 'ecoo'].map((eng) => (
                <button
                  key={eng || 'auto'}
                  onClick={() => setSbEngine(eng)}
                  className={`px-2.5 py-1 rounded-lg font-mono font-semibold uppercase cursor-pointer ${
                    sbEngine === eng
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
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
                  placeholder="Ranking access code"
                  className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1 text-xs font-mono"
                />
                <button
                  onClick={loadScoreboard}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Unlock
                </button>
              </div>
            )}
          </div>

          {scoreboardError ? (
            <div className="p-8 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-center text-sm text-amber-700 dark:text-amber-300">
              {scoreboardError}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-3 px-3 whitespace-nowrap">#</th>
                      <th className="py-3 px-4 whitespace-nowrap">{t('rankings.user')}</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">{t('rankings.points')}</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Penalty</th>
                      {(scoreboard?.problems || []).map((p) => (
                        <th key={p.code} className="py-3 px-3 text-center whitespace-nowrap">
                          <Link to={`/problem/${p.code}?contest=${contest.key}`} className="hover:text-rose-500">
                            {p.label}
                          </Link>
                        </th>
                      ))}
                      <th className="py-3 px-3 text-right whitespace-nowrap">Δ Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {(scoreboard?.standings || []).map((row) => (
                      <tr key={row.username} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-3 font-bold text-slate-500 whitespace-nowrap">{row.rank}</td>
                        <td className="py-3 px-4 font-sans whitespace-nowrap">
                          <Link to={`/user/${row.username}`} className="inline-flex items-center gap-2 font-semibold hover:text-rose-500">
                            <UserAvatar username={row.username} avatarUrl={row.avatar_url} size="xs" />
                            <span>{row.username}</span>
                          </Link>
                          {row.org_short_name && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-mono font-bold">
                              [{row.org_short_name}]
                            </span>
                          )}
                          {row.is_virtual && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 text-[10px]">
                              V
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                          {row.total_points}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-500 whitespace-nowrap">{row.penalty}m</td>
                        {(scoreboard?.problems || []).map((p) => {
                          const cell = row.problem_scores?.[p.code];
                          if (!cell) {
                            return (
                              <td key={p.code} className="py-3 px-3 text-center text-slate-300 dark:text-zinc-700">
                                —
                              </td>
                            );
                          }
                          return (
                            <td key={p.code} className="py-3 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                                  cell.frozen
                                    ? 'bg-blue-500/10 text-blue-600'
                                    : cell.solved
                                      ? 'bg-emerald-500/10 text-emerald-600'
                                      : cell.points > 0
                                        ? 'bg-amber-500/10 text-amber-600'
                                        : 'bg-rose-500/10 text-rose-600'
                                }`}
                              >
                                {cell.frozen ? '?' : cell.points}
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {row.rating_delta !== null && row.rating_delta !== undefined ? (
                            <span className={row.rating_delta >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-500 font-bold'}>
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
                        <td colSpan={5 + (scoreboard?.problems?.length || 0)} className="py-8 text-center text-slate-400">
                          No participants or submissions recorded yet.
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
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">Problem</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Total Submissions</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">AC Count</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">AC Rate</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 font-mono">
                  {(stats?.problems || []).map((p) => (
                    <tr key={p.code}>
                      <td className="py-3 px-4 font-sans font-semibold whitespace-nowrap">
                        <span className="font-mono text-rose-500 mr-2">{p.label}</span>
                        {p.name}
                      </td>
                      <td className="py-3 px-4 text-right">{p.total_submissions}</td>
                      <td className="py-3 px-4 text-right text-emerald-600 font-bold">{p.ac_count}</td>
                      <td className="py-3 px-4 text-right">{p.ac_rate}%</td>
                      <td className="py-3 px-4 text-right">{p.avg_points.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-500">Verdicts</h4>
              <div className="flex flex-wrap gap-2">
                {(stats?.verdicts || []).map((v) => (
                  <span
                    key={v.verdict}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-xs font-mono font-semibold"
                  >
                    {v.verdict}: {v.count}
                  </span>
                ))}
              </div>
            </div>
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-500">Languages</h4>
              <div className="flex flex-wrap gap-2">
                {(stats?.languages || []).map((l) => (
                  <span
                    key={l.language}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-xs font-mono font-semibold"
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
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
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
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {submissions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">#{s.id}</td>
                    <td className="py-3 px-4 font-sans font-semibold whitespace-nowrap">
                      <Link to={`/user/${s.username}`} className="hover:text-rose-500">
                        {s.username}
                      </Link>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Link to={`/problem/${s.problem}?contest=${contest.key}`} className="text-rose-500 font-bold">
                        {s.problem}
                      </Link>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{s.language}</td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <VerdictBadge verdict={s.verdict} variant="table" />
                    </td>
                    <td className="py-3 px-4 text-right font-bold whitespace-nowrap">{s.points}</td>
                    <td className="py-3 px-4 text-right text-slate-400 whitespace-nowrap">
                      {new Date(s.submitted_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
                {submissions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No contest submissions recorded yet.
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
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-rose-500" />
                  <span>{t('anticheat.title')}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  {t('anticheat.subtitle')}
                </p>
              </div>
              {!(anticheatData?.config?.anticheat_enabled ?? contest.anticheat_enabled ?? true) && (
                <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                  {t('anticheat.engine_disabled')}
                </span>
              )}
            </div>

            {anticheatError && (
              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{anticheatError}</span>
              </div>
            )}

            {/* Summary Metrics Bar */}
            {(() => {
              const flagsList = anticheatData?.flags ?? [];
              const bansList = anticheatData?.bans ?? [];
              const eventsList = anticheatData?.security_events ?? [];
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
              const eventsCount =
                anticheatData?.summary?.security_events_count ?? eventsList.length;

              return (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60">
                    <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                      {t('anticheat.summary_open_flags')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-rose-600 dark:text-rose-400 mt-1">
                      {openFlagsCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60">
                    <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                      {t('anticheat.summary_active_bans')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {activeBansCount}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60">
                    <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                      {t('anticheat.summary_threshold')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-zinc-100 mt-1">
                      {Math.round(simThreshold * 100)}%
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {t('anticheat.summary_autoban')}:{' '}
                      <span className={autoBanEnabled ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'font-semibold'}>
                        {autoBanEnabled ? t('anticheat.autoban_on') : t('anticheat.autoban_off')}
                      </span>{' '}
                      ({flagThreshold} / {banMinutes}m)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60">
                    <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-zinc-400">
                      {t('anticheat.summary_events')}
                    </div>
                    <div className="text-xl font-extrabold font-mono text-blue-600 dark:text-blue-400 mt-1">
                      {eventsCount}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Flagged Submissions Table + Expandable Side-by-Side Comparison */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                {t('anticheat.flags_title')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950/60 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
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
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {(anticheatData?.flags || []).map((flag) => {
                    const simPct = Math.round(flag.similarity * 100);
                    const isExpanded = expandedFlagId === flag.id;
                    return (
                      <tr key={flag.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono font-bold">
                            {flag.problem_label ? `${flag.problem_label} (${flag.problem_code})` : flag.problem_code}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link to={`/user/${flag.username}`} className="font-semibold text-slate-900 dark:text-zinc-100 hover:text-rose-500">
                            {flag.username}
                          </Link>
                          <span className="ml-1.5 font-mono text-[11px] text-slate-400">#{flag.submission_id}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Link to={`/user/${flag.matched_username}`} className="font-semibold text-slate-700 dark:text-zinc-200 hover:text-rose-500">
                            {flag.matched_username}
                          </Link>
                          {flag.matched_submission_id && (
                            <span className="ml-1.5 font-mono text-[11px] text-slate-400">#{flag.matched_submission_id}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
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
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : flag.status === 'dismissed'
                                  ? 'bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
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
                        <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                          {flag.created_at ? new Date(flag.created_at).toLocaleString() : '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setExpandedFlagId(isExpanded ? null : flag.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
                            >
                              <Code2 className="w-3.5 h-3.5 text-blue-500" />
                              {isExpanded ? t('anticheat.hide_code') : t('anticheat.compare_code')}
                            </button>
                            {flag.status === 'open' && (
                              <button
                                type="button"
                                disabled={anticheatBusy}
                                onClick={() => handleDismissFlag(flag.id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-50 text-[11px] font-semibold cursor-pointer"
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
                      <td colSpan={8} className="py-8 text-center text-slate-400">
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
                <div className="border-t border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-2">
                      <Code2 className="w-4 h-4 text-blue-500" />
                      <span>
                        {selectedFlag.problem_code} — {selectedFlag.username} (#{selectedFlag.submission_id}) vs{' '}
                        {selectedFlag.matched_username} (#{selectedFlag.matched_submission_id ?? '—'}) •{' '}
                        {Math.round(selectedFlag.similarity * 100)}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedFlagId(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-zinc-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      {t('anticheat.hide_code')}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {t('anticheat.flagged_submission')}: {selectedFlag.username} (#{selectedFlag.submission_id})
                      </div>
                      <pre className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-900 text-slate-100 dark:bg-zinc-950 font-mono text-xs overflow-x-auto max-h-80 whitespace-pre">
                        <code>{selectedFlag.source_code || t('anticheat.source_unavailable')}</code>
                      </pre>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {t('anticheat.matched_submission')}: {selectedFlag.matched_username} (#{selectedFlag.matched_submission_id ?? '—'})
                      </div>
                      <pre className="p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-900 text-slate-100 dark:bg-zinc-950 font-mono text-xs overflow-x-auto max-h-80 whitespace-pre">
                        <code>{selectedFlag.matched_source_code || t('anticheat.source_unavailable')}</code>
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Temporary Contest Bans Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Ban className="w-4 h-4 text-amber-500" />
                {t('anticheat.bans_title')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950/60 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_reason')}</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">{t('anticheat.col_flag_count')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_expires')}</th>
                    <th className="py-3 px-4 whitespace-nowrap text-right">{t('anticheat.col_actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {(anticheatData?.bans || []).map((ban) => {
                    const expiresMs = ban.expires_at ? new Date(ban.expires_at).getTime() : 0;
                    const remainingMs = expiresMs - nowMs;
                    const isExpired = !expiresMs || remainingMs <= 0;
                    return (
                      <tr key={`${ban.user_id}-${ban.expires_at}`} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4 font-semibold whitespace-nowrap">
                          <Link to={`/user/${ban.username}`} className="text-slate-900 dark:text-zinc-100 hover:text-rose-500">
                            {ban.username}
                          </Link>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-zinc-300 max-w-md">
                          {ban.reason || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold whitespace-nowrap">
                          {ban.flag_count}
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          {isExpired ? (
                            <span className="text-slate-400">{t('anticheat.ban_expired')}</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              {formatDuration(remainingMs)} ({new Date(ban.expires_at).toLocaleString()})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={anticheatBusy}
                            onClick={() => handleUnbanUser(ban.user_id)}
                            className="px-3 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 text-[11px] font-semibold cursor-pointer"
                          >
                            {t('anticheat.unban')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {(anticheatData?.bans || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        {t('anticheat.empty_bans')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Security Events Log */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950">
              <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-500" />
                {t('anticheat.events_title')}
              </h3>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950/60 text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_user')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_problem')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_event_type')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_details')}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t('anticheat.col_time')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {(anticheatData?.security_events || []).map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4 font-semibold whitespace-nowrap">
                        <Link to={`/user/${ev.username}`} className="text-slate-900 dark:text-zinc-100 hover:text-rose-500">
                          {ev.username}
                        </Link>
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        {ev.problem_code || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono font-semibold">
                          {ev.event_type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-zinc-300 max-w-md">
                        {ev.details || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                        {ev.created_at ? new Date(ev.created_at).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                  {(anticheatData?.security_events || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        {t('anticheat.empty_events')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Registration Modal */}
      {regModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-md max-w-[calc(100vw-2rem)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-zinc-100">{contest.name}</h3>
              <button onClick={() => setRegModalOpen(false)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegisterSubmit} className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400">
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
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 font-mono"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRegModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={regSubmitting}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                >
                  {regSubmitting ? 'Joining...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Announcement Modal */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg max-w-[calc(100vw-2rem)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-zinc-100">{t('contest.add_announcement')}</h3>
              <button onClick={() => setAnnModalOpen(false)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddAnnouncement} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Message (Markdown)</label>
                <textarea
                  rows={4}
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAnnModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-600 text-white font-bold cursor-pointer"
                >
                  Publish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
    </div>
  );
};
