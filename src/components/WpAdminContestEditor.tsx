import {confirmRename, conflictMessage} from '../utils/shortnames';
import { Shortname } from '../components/Shortname';
/**
 * @file Full admin/curator contest editor supporting scoring rules, access gating, and problems.
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Trash2,
  Plus,
  Globe,
  ExternalLink,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Clock,
  Tag,
  X,
  ShieldAlert,
} from 'lucide-react';
import { MartorMarkdownEditor } from './MartorMarkdownEditor';
import { SearchableUserMultiSelect, LookupUser } from './SearchableUserMultiSelect';
import { useI18n } from '../context/useI18n';

interface ContestProblemRow {
  _uid: string;
  problem_id?: number;
  problem_uid?:string;
  code: string;
  name?: string;
  order_index: number;
  label: string;
  points: number;
  partial: boolean;
  is_pretested: boolean;
  max_submissions: string;
  output_prefix_override: number;
  _delete: boolean;
}

interface ContestAnnouncementRow {
  _uid: string;
  title: string;
  content: string;
  date: string;
  _delete: boolean;
}

interface OrgOption {
  id: number;
  slug: string;
  name: string;
  short_name?: string;
  is_admin?: boolean;
}

interface ProblemOption {
  uid:string;
  id: number;
  code: string;
  name: string;
  points?: number;
}

interface JudgeOption {
  name: string;
  online?: boolean;
  is_blocked?: boolean;
}

export interface WpAdminContestEditorProps {
  editKey?: string | null;
  token: string;
  userEndpointMode?: 'admin' | 'public';
  currentUsername?: string;
  onCancel: () => void;
  onSaved: (message: string, mode: 'close' | 'continue' | 'add_another', savedKey?: string) => void;
  onDeleted?: (deletedKey: string) => void;
  onManageTranslations?: (contestKey: string) => void;
}

const toLocalDatetimeInput = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const nowInputString = (offsetMs = 0): string => toLocalDatetimeInput(new Date(Date.now() + offsetMs).toISOString());

const todayMidnightInputString = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00`;
};

const inputToIsoOrNull = (val: string): string | null => {
  const t = val.trim();
  if (!t) return null;
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

const parseDurationInputSeconds = (val: string): number | null => {
  const t = val.trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) {
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const parts = t.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
};

const formatDurationDisplay = (secs?: number | null): string => {
  if (secs === null || secs === undefined || secs <= 0) return '';
  return String(secs);
};

export const WpAdminContestEditor: React.FC<WpAdminContestEditorProps> = ({
  editKey,
  token,
  userEndpointMode = 'admin',
  currentUsername,
  onCancel,
  onSaved,
  onDeleted,
  onManageTranslations,
}) => {
  const { t, lang } = useI18n();
  const [identity,setIdentity]=useState<{id:number;uid?:string}>();
  const isEditing = Boolean(editKey);
  const [loading, setLoading] = useState(Boolean(editKey));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [usersLookup, setUsersLookup] = useState<LookupUser[]>([]);
  const [orgsList, setOrgsList] = useState<OrgOption[]>([]);
  const [problemsLookup, setProblemsLookup] = useState<ProblemOption[]>([]);
  const [judgesLookup, setJudgesLookup] = useState<JudgeOption[]>([]);

  // Section 1: Basic & Roles
  const [keyVal, setKeyVal] = useState('');
  const [name, setName] = useState('');
  const [authors, setAuthors] = useState<string[]>(currentUsername && !editKey ? [currentUsername] : []);
  const [curators, setCurators] = useState<string[]>(currentUsername && !editKey ? [currentUsername] : []);
  const [testers, setTesters] = useState<string[]>([]);

  // Section 2: Settings
  const [isPublic, setIsPublic] = useState(userEndpointMode === 'public');
  const [timeLimitStr, setTimeLimitStr] = useState('');
  const [pointsPrecision, setPointsPrecision] = useState<number>(3);
  const [isFrozen, setIsFrozen] = useState(false);
  const [frozenLastMinutes, setFrozenLastMinutes] = useState<number>(0);
  const [enablePretests, setEnablePretests] = useState(false);
  const [autoSystemTest, setAutoSystemTest] = useState(false);
  const [systemTestPretestPassedOnly, setSystemTestPretestPassedOnly] = useState(true);
  const [countPretestPoints, setCountPretestPoints] = useState(false);
  const [showResourceUsage, setShowResourceUsage] = useState(true);
  const [useClarifications, setUseClarifications] = useState(true);
  const [enableTeamFormation, setEnableTeamFormation] = useState(false);
  const [allowListParticipants, setAllowListParticipants] = useState(false);
  const [scoreboardVisibility, setScoreboardVisibility] = useState<'contest' | 'public' | 'users'>('contest');
  const [testcaseVisibility, setTestcaseVisibility] = useState<
    'inherit' | 'summary_only' | 'subtask_only' | 'case_verdict_only' | 'full_detail'
  >('inherit');
  const [scoreboardCacheDuration, setScoreboardCacheDuration] = useState<number>(0);
  const [hideProblemTags, setHideProblemTags] = useState(false);
  const [hideProblemAuthors, setHideProblemAuthors] = useState(false);
  const [showShortDisplay, setShowShortDisplay] = useState(false);
  const [isRated, setIsRated] = useState(false);
  const [useRatingFloor, setUseRatingFloor] = useState(false);
  const [ratingFloorStr, setRatingFloorStr] = useState('');
  const [rateAll, setRateAll] = useState(false);
  const [rateExcludeAfterWindow, setRateExcludeAfterWindow] = useState(false);
  const [rateDisqualified, setRateDisqualified] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isPrivateUsers, setIsPrivateUsers] = useState(false);
  const [isOrganizationPrivate, setIsOrganizationPrivate] = useState(false);
  const [isOfficial, setIsOfficial] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [disallowCommonName, setDisallowCommonName] = useState(false);
  const [maxTeamSizeStr, setMaxTeamSizeStr] = useState('');
  const [disallowVirtual, setDisallowVirtual] = useState(false);
  const [lockExternalChat, setLockExternalChat] = useState(true);
  const [contestChatMode, setContestChatMode] = useState<'clarification_only' | 'open'>('clarification_only');

  // Section 3: Scheduling
  const [startTime, setStartTime] = useState(() => nowInputString());
  const [endTime, setEndTime] = useState(() => nowInputString(7200 * 1000));
  const [contestLock, setContestLock] = useState('');
  const [registrationStart, setRegistrationStart] = useState('');
  const [registrationEnd, setRegistrationEnd] = useState('');
  const [lockedAfter, setLockedAfter] = useState('');

  // Section 4: Details & Media
  const [summary, setSummary] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [description, setDescription] = useState('');
  const [ogImage, setOgImage] = useState('');
  const [logoOverrideImage, setLogoOverrideImage] = useState('');

  // Section 5: Format, Rating Exclusions & Judge Bans
  const [formatName, setFormatName] = useState('default');
  const [formatConfigText, setFormatConfigText] = useState('{}');
  const [excludedRatings, setExcludedRatings] = useState<string[]>([]);
  const [scoreboardViewers, setScoreboardViewers] = useState<string[]>([]);
  const [bannedUsers, setBannedUsers] = useState<string[]>([]);
  const [privateUsers, setPrivateUsers] = useState<string[]>([]);
  const [bannedJudges, setBannedJudges] = useState<string[]>([]);

  // Section 6: Access, Org & Official CSV
  const [organizationId, setOrganizationId] = useState<string>('');
  const [accessCode, setAccessCode] = useState('');
  const [rankingAccessCode, setRankingAccessCode] = useState('');
  const [officialRankingCsv, setOfficialRankingCsv] = useState('');

  // Section 7: Anti-Cheat & Integrity Protection
  const [anticheatEnabled, setAnticheatEnabled] = useState(true);
  const [anticheatAutoBan, setAnticheatAutoBan] = useState(false);
  const [anticheatSimilarityThreshold, setAnticheatSimilarityThreshold] = useState<number>(0.85);
  const [anticheatFlagThreshold, setAnticheatFlagThreshold] = useState<number>(3);
  const [anticheatBanDurationMinutes, setAnticheatBanDurationMinutes] = useState<number>(60);

  // Section 8 & 9: Inline tables
  const [problems, setProblems] = useState<ContestProblemRow[]>([]);
  const [announcements, setAnnouncements] = useState<ContestAnnouncementRow[]>([]);

  useEffect(() => {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    if (userEndpointMode === 'admin') {
      fetch('/api/v2/admin/users/lookup', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) setUsersLookup(d.data);
        })
        .catch(() => {});

      fetch('/api/v2/admin/organizations', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) setOrgsList(d.data);
        })
        .catch(() => {});

      fetch('/api/v2/admin/problems', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) setProblemsLookup(d.data);
        })
        .catch(() => {});

      fetch('/api/v2/admin/judges', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) setJudgesLookup(d.data);
        })
        .catch(() => {});
    } else {
      fetch('/api/v2/organizations', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) setOrgsList(d.data);
        })
        .catch(() => {});

      fetch('/api/v2/problems?limit=200', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) setProblemsLookup(d.data);
        })
        .catch(() => {});

      fetch('/api/v2/rankings?limit=200', { headers })
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.data)) {
            setUsersLookup(
              d.data.map((u: { id: number; username: string }) => ({ id: u.id, username: u.username }))
            );
          }
        })
        .catch(() => {});
    }

    if (editKey) {
      fetch(`/api/v2/admin/contests/${editKey}`, { headers })
        .then((r) => r.json())
        .then((res) => {
          if (res.data) {
            const c = res.data;
            setIdentity(c);
            setKeyVal(c.key || editKey);
            setName(c.name || '');
            setAuthors(c.authors || []);
            setCurators(c.curators || []);
            setTesters(c.testers || []);
            setIsPublic(Boolean(c.is_public));
            setTimeLimitStr(formatDurationDisplay(c.time_limit_seconds));
            setPointsPrecision(Number(c.points_precision ?? 3));
            setIsFrozen(Boolean(c.is_frozen));
            setFrozenLastMinutes(Number(c.frozen_last_minutes ?? 0));
            setEnablePretests(Boolean(c.enable_pretests ?? c.run_pretests_only));
            setAutoSystemTest(Boolean(c.auto_system_test ?? false));
            setSystemTestPretestPassedOnly(Boolean(c.system_test_pretest_passed_only ?? true));
            setCountPretestPoints(Boolean(c.count_pretest_points ?? false));
            setShowResourceUsage(c.show_resource_usage ?? true);
            setUseClarifications(c.use_clarifications ?? true);
            setEnableTeamFormation(Boolean(c.enable_team_formation));
            setAllowListParticipants(Boolean(c.allow_list_participants));
            setScoreboardVisibility(
              (c.scoreboard_visibility as 'contest' | 'public' | 'users') || 'contest'
            );
            setTestcaseVisibility(
              (c.testcase_visibility as
                | 'inherit'
                | 'summary_only'
                | 'subtask_only'
                | 'case_verdict_only'
                | 'full_detail') || 'inherit'
            );
            setScoreboardCacheDuration(Number(c.scoreboard_cache_duration ?? 0));
            setHideProblemTags(Boolean(c.hide_problem_tags));
            setHideProblemAuthors(Boolean(c.hide_problem_authors));
            setShowShortDisplay(Boolean(c.show_short_display));
            setIsRated(Boolean(c.is_rated));
            setUseRatingFloor(Boolean(c.use_rating_floor));
            setRatingFloorStr(c.rating_floor !== null && c.rating_floor !== undefined ? String(c.rating_floor) : '');
            setRateAll(Boolean(c.rate_all));
            setRateExcludeAfterWindow(Boolean(c.rate_exclude_after_window));
            setRateDisqualified(Boolean(c.rate_disqualified));
            setIsPrivate(Boolean(c.is_private));
            setIsPrivateUsers(Boolean(c.is_private_users));
            setIsOrganizationPrivate(Boolean(c.is_organization_private));
            setIsOfficial(Boolean(c.is_official));
            setPinned(Boolean(c.pinned));
            setDisallowCommonName(Boolean(c.disallow_common_name));
            setMaxTeamSizeStr(c.max_team_size !== null && c.max_team_size !== undefined ? String(c.max_team_size) : '');
            setDisallowVirtual(Boolean(c.disallow_virtual));
            setLockExternalChat(c.lock_external_chat ?? true);
            setContestChatMode(
              c.contest_chat_mode === 'open' ? 'open' : 'clarification_only'
            );

            setStartTime(toLocalDatetimeInput(c.start_time));
            setEndTime(toLocalDatetimeInput(c.end_time));
            setContestLock(toLocalDatetimeInput(c.contest_lock));
            setRegistrationStart(toLocalDatetimeInput(c.registration_start));
            setRegistrationEnd(toLocalDatetimeInput(c.registration_end));
            setLockedAfter(toLocalDatetimeInput(c.locked_after));

            setSummary(c.summary || '');
            setTags(Array.isArray(c.tags) ? c.tags : []);
            setDescription(c.description || '');
            setOgImage(c.og_image || '');
            setLogoOverrideImage(c.logo_override_image || '');

            setFormatName(c.format_name || 'default');
            setFormatConfigText(JSON.stringify(c.format_config || {}, null, 2));
            setExcludedRatings(c.excluded_ratings || []);
            setScoreboardViewers(c.scoreboard_viewers || []);
            setBannedUsers(c.banned_users || []);
            setPrivateUsers(c.private_users || []);
            setBannedJudges(c.banned_judges || []);

            setOrganizationId(c.organization_id ? String(c.organization_id) : '');
            setAccessCode(c.access_code || '');
            setRankingAccessCode(c.ranking_access_code || '');
            setOfficialRankingCsv(c.official_ranking_csv || '');

            setAnticheatEnabled(c.anticheat_enabled ?? true);
            setAnticheatAutoBan(Boolean(c.anticheat_auto_ban ?? false));
            setAnticheatSimilarityThreshold(
              c.anticheat_similarity_threshold !== null && c.anticheat_similarity_threshold !== undefined
                ? Number(c.anticheat_similarity_threshold)
                : 0.85
            );
            setAnticheatFlagThreshold(
              c.anticheat_flag_threshold !== null && c.anticheat_flag_threshold !== undefined
                ? Number(c.anticheat_flag_threshold)
                : 3
            );
            setAnticheatBanDurationMinutes(
              c.anticheat_ban_duration_minutes !== null && c.anticheat_ban_duration_minutes !== undefined
                ? Number(c.anticheat_ban_duration_minutes)
                : 60
            );

            if (Array.isArray(c.problems)) {
              setProblems(
                c.problems.map((p: Record<string, unknown>, idx: number) => ({
                  _uid: `prob-${idx}-${String(p.code || '')}`,
                  problem_uid:typeof p.problem_uid==='string'?p.problem_uid:undefined,
                  problem_id: typeof p.problem_id === 'number' ? p.problem_id : undefined,
                  code: String(p.code || ''),
                  name: String(p.name || ''),
                  order_index: Number(p.order_index ?? idx + 1),
                  label: String(p.label || p.letter || ''),
                  points: Number(p.points ?? 100),
                  partial: Boolean(p.partial ?? true),
                  is_pretested: Boolean(p.is_pretested ?? false),
                  max_submissions:
                    p.max_submissions !== null && p.max_submissions !== undefined
                      ? String(p.max_submissions)
                      : '',
                  output_prefix_override: Number(p.output_prefix_override ?? 0),
                  _delete: false,
                }))
              );
            }

            if (Array.isArray(c.announcements)) {
              setAnnouncements(
                c.announcements.map((a: Record<string, unknown>, idx: number) => ({
                  _uid: `ann-${idx}-${String(a.id || idx)}`,
                  title: String(a.title || ''),
                  content: String(a.content || ''),
                  date: toLocalDatetimeInput(String(a.date || '')),
                  _delete: false,
                }))
              );
            }
          } else {
            setErrorMsg(res.error || 'Failed to load contest');
          }
        })
        .catch(() => setErrorMsg('Failed to load contest metadata'))
        .finally(() => setLoading(false));
    }
  }, [editKey, token, userEndpointMode]);

  const isUrlValid = (val: string) => {
    const t = val.trim();
    return !t || t.startsWith('https://') || t.startsWith('http://') || t.startsWith('/media/');
  };

  const resetForAnother = () => {
    setKeyVal('');
    setName('');
    setSummary('');
    setTags([]);
    setDescription('');
    setProblems([]);
    setAnnouncements([]);
    setStartTime(nowInputString());
    setEndTime(nowInputString(7200 * 1000));
    setAnticheatEnabled(true);
    setAnticheatAutoBan(false);
    setAnticheatSimilarityThreshold(0.85);
    setAnticheatFlagThreshold(3);
    setAnticheatBanDurationMinutes(60);
  };

  const handleSave = async (mode: 'close' | 'continue' | 'add_another') => {
    setErrorMsg(null);
    const trimmedKey = keyVal.trim();
    if (!trimmedKey || !/^[A-Za-z0-9_-]{1,50}$/.test(trimmedKey)) {
      setErrorMsg('Contest key must be 1-50 ASCII letters, digits, underscores, or hyphens.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Contest name is required.');
      return;
    }
    const startIso = inputToIsoOrNull(startTime);
    const endIso = inputToIsoOrNull(endTime);
    if (!startIso || !endIso || new Date(endIso) <= new Date(startIso)) {
      setErrorMsg('End time must be strictly after start time.');
      return;
    }
    if (!isUrlValid(ogImage) || !isUrlValid(logoOverrideImage)) {
      setErrorMsg('Image URLs must be empty, http(s)://, or /media/.');
      return;
    }
    let parsedFormatCfg: Record<string, unknown>;
    try {
      parsedFormatCfg = formatConfigText.trim() ? JSON.parse(formatConfigText) : {};
    } catch {
      setErrorMsg('Format config must be valid JSON.');
      return;
    }

    if (
      !Number.isFinite(anticheatSimilarityThreshold) ||
      anticheatSimilarityThreshold < 0.1 ||
      anticheatSimilarityThreshold > 1.0
    ) {
      setErrorMsg('Similarity threshold must be between 0.10 and 1.00.');
      return;
    }
    if (
      !Number.isFinite(anticheatFlagThreshold) ||
      anticheatFlagThreshold < 1 ||
      anticheatFlagThreshold > 100
    ) {
      setErrorMsg('Flag threshold must be between 1 and 100.');
      return;
    }
    if (
      !Number.isFinite(anticheatBanDurationMinutes) ||
      anticheatBanDurationMinutes < 1 ||
      anticheatBanDurationMinutes > 43200
    ) {
      setErrorMsg('Ban duration must be between 1 and 43200 minutes.');
      return;
    }

    if(!confirmRename(editKey,keyVal,lang==='vi'))return;
    setSaving(true);
    try {
      const payload = {
        expected_id:isEditing?identity?.id:undefined,
        key: trimmedKey,
        name: name.trim(),
        description,
        summary: summary.trim(),
        tags,
        start_time: startIso,
        end_time: endIso,
        registration_start: inputToIsoOrNull(registrationStart),
        registration_end: inputToIsoOrNull(registrationEnd),
        contest_lock: inputToIsoOrNull(contestLock),
        locked_after: inputToIsoOrNull(lockedAfter),
        time_limit_seconds: parseDurationInputSeconds(timeLimitStr),
        format_name: formatName,
        format: formatName === 'default' ? 'tyyoj' : formatName,
        format_config: parsedFormatCfg,
        is_frozen: isFrozen || frozenLastMinutes > 0,
        frozen_last_minutes: Number(frozenLastMinutes) || 0,
        points_precision: Number(pointsPrecision) || 3,
        run_pretests_only: enablePretests,
        enable_pretests: enablePretests,
        auto_system_test: autoSystemTest,
        system_test_pretest_passed_only: systemTestPretestPassedOnly,
        count_pretest_points: countPretestPoints,
        show_resource_usage: showResourceUsage,
        use_clarifications: useClarifications,
        enable_team_formation: enableTeamFormation,
        allow_list_participants: allowListParticipants,
        scoreboard_visibility: scoreboardVisibility,
        testcase_visibility: testcaseVisibility,
        scoreboard_cache_duration: Number(scoreboardCacheDuration) || 0,
        hide_problem_tags: hideProblemTags,
        hide_problem_authors: hideProblemAuthors,
        show_short_display: showShortDisplay,
        is_rated: isRated,
        use_rating_floor: useRatingFloor,
        rating_floor: ratingFloorStr.trim() ? Number(ratingFloorStr.trim()) : null,
        rate_all: rateAll,
        rate_exclude_after_window: rateExcludeAfterWindow,
        rate_disqualified: rateDisqualified,
        is_public: isPublic,
        is_private: isPrivate,
        is_private_users: isPrivateUsers,
        is_organization_private: isOrganizationPrivate,
        organization_id: organizationId.trim() ? Number(organizationId) : null,
        is_official: isOfficial,
        official_ranking_csv: officialRankingCsv,
        ranking_access_code: rankingAccessCode.trim(),
        access_code: accessCode.trim(),
        anticheat_enabled: anticheatEnabled,
        anticheat_auto_ban: anticheatAutoBan,
        anticheat_similarity_threshold: Number(anticheatSimilarityThreshold.toFixed(2)),
        anticheat_flag_threshold: Math.round(anticheatFlagThreshold),
        anticheat_ban_duration_minutes: Math.round(anticheatBanDurationMinutes),
        og_image: ogImage.trim(),
        logo_override_image: logoOverrideImage.trim(),
        pinned,
        disallow_common_name: disallowCommonName,
        max_team_size: maxTeamSizeStr.trim() ? Number(maxTeamSizeStr.trim()) : null,
        disallow_virtual: disallowVirtual,
        lock_external_chat: lockExternalChat,
        contest_chat_mode: contestChatMode,
        authors,
        curators,
        testers,
        private_users: privateUsers,
        scoreboard_viewers: scoreboardViewers,
        excluded_ratings: excludedRatings,
        banned_users: bannedUsers,
        banned_judges: bannedJudges,
        problems: problems
          .filter((p) => !p._delete && p.code.trim())
          .map((p, idx) => ({
            code: p.code.trim(),problem_uid:p.problem_uid,problem_id:p.problem_id,
            order_index: Number(p.order_index) || idx + 1,
            label: p.label.trim(),
            points: Number(p.points) || 0,
            partial: p.partial,
            is_pretested: p.is_pretested,
            max_submissions: p.max_submissions.trim() ? Number(p.max_submissions.trim()) : null,
            output_prefix_override: Number(p.output_prefix_override) || 0,
            _delete: p._delete,
          })),
        announcements: announcements
          .filter((a) => !a._delete && a.title.trim())
          .map((a) => ({
            title: a.title.trim(),
            content: a.content,
            date: inputToIsoOrNull(a.date),
            _delete: a._delete,
          })),
      };

      const url = isEditing
        ? `/api/v2/admin/contests/${editKey}`
        : userEndpointMode === 'public'
          ? '/api/v2/contests'
          : '/api/v2/admin/contests';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(()=>({}));
      if(res.status===409){setErrorMsg(conflictMessage(lang==='vi'));return};
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed to save contest');
        return;
      }

      if (mode === 'add_another') {
        resetForAnother();
      }
      onSaved(
        `Contest ${json.key || trimmedKey} ${isEditing ? 'updated' : 'created'}`,
        mode,
        json.key || trimmedKey
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error saving contest');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editKey) return;
    if (!confirm(`${t('wpadmin.soft_delete_confirm')} (${editKey})`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/v2/admin/contests/${editKey}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok && onDeleted) {
        onDeleted(editKey);
      } else {
        const d = await res.json();
        setErrorMsg(d.error || 'Failed to delete contest');
      }
    } finally {
      setSaving(false);
    }
  };

  const addProblemRow = () => {
    const idx = problems.length + 1;
    const defaultLetter = idx <= 26 ? String.fromCharCode(64 + idx) : `P${idx}`;
    setProblems([
      ...problems,
      {
        _uid: `new-prob-${Date.now()}-${idx}`,
        code: problemsLookup[0]?.code || '',problem_id:problemsLookup[0]?.id,problem_uid:problemsLookup[0]?.uid,
        order_index: idx,
        label: defaultLetter,
        points: 100,
        partial: true,
        is_pretested: false,
        max_submissions: '',
        output_prefix_override: 0,
        _delete: false,
      },
    ]);
  };

  const moveProblemRow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= problems.length) return;
    const next = [...problems];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    setProblems(next.map((row, i) => ({ ...row, order_index: i + 1 })));
  };

  const addAnnouncementRow = () => {
    setAnnouncements([
      ...announcements,
      {
        _uid: `new-ann-${Date.now()}-${announcements.length}`,
        title: '',
        content: '',
        date: nowInputString(),
        _delete: false,
      },
    ]);
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading contest editor for <span className="font-mono font-bold">{editKey}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Sticky Action Bar */}
      <div className="sticky top-14 z-20 tyyoj-glass-header flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('admin.cancel')}
          </button>
          <h2 className="font-display text-base sm:text-lg font-medium text-slate-900 dark:text-white truncate">
            {isEditing ? `${t('admin.edit_contest_full')}: ${editKey}` : t('admin.add_contest_full')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEditing && editKey && (
            <>
              <Link
                to={`/contest/${editKey}`}
                className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t('admin.view_on_site')}
              </Link>
              {onManageTranslations && (
                <button
                  type="button"
                  onClick={() => onManageTranslations(editKey)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  VI / EN
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t('admin.delete_btn')}
              </button>
            </>
          )}
          {userEndpointMode === 'admin' && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('add_another')}
                className="tyyoj-btn-secondary px-3.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t('orgs.save_add')}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('continue')}
                className="tyyoj-btn-secondary px-3.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t('orgs.save_continue')}
              </button>
            </>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('close')}
            className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? t('settings.saving') : t('admin.save_changes')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. Basic Info & Roles */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          1. {t('admin.contest_roles_sec')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Key *</label>
            <input
              type="text"
              required
              value={keyVal}
              onChange={(e) => setKeyVal(e.target.value)}
              placeholder="e.g. tyyoj-spring-2026"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-900/[0.03] dark:bg-white/[0.03] disabled:opacity-60 px-3 py-2 text-xs font-mono"
            />
<Shortname prefix="/contest/" original={editKey} value={keyVal} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Contest Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. TYYOJ Spring Contest 2026"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SearchableUserMultiSelect
            label="Authors"
            selected={authors}
            onChange={setAuthors}
            availableUsers={usersLookup}
            chipTone="emerald"
          />
          <SearchableUserMultiSelect
            label="Curators"
            selected={curators}
            onChange={setCurators}
            availableUsers={usersLookup}
            chipTone="blue"
          />
          <SearchableUserMultiSelect
            label="Testers"
            selected={testers}
            onChange={setTesters}
            availableUsers={usersLookup}
            chipTone="purple"
          />
        </div>
      </section>

      {/* 2. Contest Settings */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          2. {t('admin.contest_settings_sec')}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Is public (Listed)', val: isPublic, set: setIsPublic },
            { label: 'Is rated', val: isRated, set: setIsRated },
            { label: 'Pinned', val: pinned, set: setPinned },
            { label: 'Show resource usage', val: showResourceUsage, set: setShowResourceUsage },
            { label: 'Use clarifications', val: useClarifications, set: setUseClarifications },
            { label: 'Enable team formation', val: enableTeamFormation, set: setEnableTeamFormation },
            { label: 'Allow list participants', val: allowListParticipants, set: setAllowListParticipants },
            { label: 'Hide problem tags', val: hideProblemTags, set: setHideProblemTags },
            { label: 'Hide problem authors', val: hideProblemAuthors, set: setHideProblemAuthors },
            { label: 'Show short display', val: showShortDisplay, set: setShowShortDisplay },
            { label: 'Use rating floor', val: useRatingFloor, set: setUseRatingFloor },
            { label: 'Rate all competitors', val: rateAll, set: setRateAll },
            { label: 'Rate exclude after window', val: rateExcludeAfterWindow, set: setRateExcludeAfterWindow },
            { label: 'Rate disqualified', val: rateDisqualified, set: setRateDisqualified },
            { label: 'Is private (Unlisted)', val: isPrivate, set: setIsPrivate },
            { label: 'Private to specific users', val: isPrivateUsers, set: setIsPrivateUsers },
            { label: 'Organization private', val: isOrganizationPrivate, set: setIsOrganizationPrivate },
            { label: 'Is official contest', val: isOfficial, set: setIsOfficial },
            { label: 'Disallow common name', val: disallowCommonName, set: setDisallowCommonName },
            { label: 'Disallow virtual participation', val: disallowVirtual, set: setDisallowVirtual },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] cursor-pointer text-xs font-medium"
            >
              <input
                type="checkbox"
                checked={item.val}
                onChange={(e) => item.set(e.target.checked)}
                className="rounded accent-pink-600"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {/* Pretests & Post-Contest System Testing Configuration */}
        <div
          data-testid="contest-pretest-settings-card"
          className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.06] p-4 space-y-3"
        >
          <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            {t('admin.contest_pretest_sec')}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                key: 'enable_pretests',
                label: t('admin.contest_enable_pretests'),
                hint: t('admin.contest_enable_pretests_hint'),
                val: enablePretests,
                set: setEnablePretests,
              },
              {
                key: 'auto_system_test',
                label: t('admin.contest_auto_system_test'),
                hint: t('admin.contest_auto_system_test_hint'),
                val: autoSystemTest,
                set: setAutoSystemTest,
              },
              {
                key: 'system_test_pretest_passed_only',
                label: t('admin.contest_system_test_passed_only'),
                hint: t('admin.contest_system_test_passed_only_hint'),
                val: systemTestPretestPassedOnly,
                set: setSystemTestPretestPassedOnly,
              },
              {
                key: 'count_pretest_points',
                label: t('admin.contest_count_pretest_points'),
                hint: t('admin.contest_count_pretest_points_hint'),
                val: countPretestPoints,
                set: setCountPretestPoints,
              },
            ].map((cfg) => (
              <label
                key={cfg.key}
                className="flex items-start gap-2.5 p-3 rounded-xl border border-cyan-500/20 bg-white/70 dark:bg-slate-900/60 text-xs cursor-pointer hover:border-cyan-500/45 transition"
              >
                <input
                  type="checkbox"
                  checked={cfg.val}
                  onChange={(e) => cfg.set(e.target.checked)}
                  className="mt-0.5 rounded accent-cyan-600"
                />
                <span className="space-y-0.5">
                  <span className="block font-semibold text-slate-900 dark:text-white">
                    {cfg.label}
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                    {cfg.hint}
                  </span>
                </span>
              </label>
            ))}
            <label className="flex items-center gap-2 p-3 rounded-xl border border-cyan-500/20 bg-white/70 dark:bg-slate-900/60 text-xs cursor-pointer hover:border-cyan-500/45 transition">
              <input
                type="checkbox"
                checked={lockExternalChat}
                onChange={(e) => setLockExternalChat(e.target.checked)}
                className="rounded accent-cyan-600"
              />
              <span className="font-semibold text-slate-900 dark:text-white">
                {t('contest.lock_external_chat')}
              </span>
            </label>
            <div className="p-3 rounded-xl border border-cyan-500/20 bg-white/70 dark:bg-slate-900/60 space-y-1">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {t('contest.contest_chat_mode')}
              </label>
              <select
                value={contestChatMode}
                onChange={(e) =>
                  setContestChatMode(e.target.value === 'open' ? 'open' : 'clarification_only')
                }
                className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="clarification_only">{t('contest.chat_mode_clarification')}</option>
                <option value="open">{t('contest.chat_mode_open')}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold mb-1">Personal Time Limit (sec or HH:MM:SS)</label>
            <input
              type="text"
              value={timeLimitStr}
              onChange={(e) => setTimeLimitStr(e.target.value)}
              placeholder="e.g. 7200 or 02:00:00"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Points Precision (0-6)</label>
            <input
              type="number"
              min={0}
              max={6}
              value={pointsPrecision}
              onChange={(e) => setPointsPrecision(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Frozen Last Minutes</label>
            <input
              type="number"
              min={0}
              value={frozenLastMinutes}
              onChange={(e) => setFrozenLastMinutes(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Scoreboard Visibility</label>
            <select
              value={scoreboardVisibility}
              onChange={(e) =>
                setScoreboardVisibility(e.target.value as 'contest' | 'public' | 'users')
              }
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              <option value="contest">{t('wpadmin.sb_vis_contest')}</option>
              <option value="public">{t('wpadmin.sb_vis_public')}</option>
              <option value="users">{t('wpadmin.sb_vis_users')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('wpadmin.contest_tc_vis')}</label>
            <select
              value={testcaseVisibility}
              onChange={(e) =>
                setTestcaseVisibility(
                  e.target.value as
                    | 'inherit'
                    | 'summary_only'
                    | 'subtask_only'
                    | 'case_verdict_only'
                    | 'full_detail'
                )
              }
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              <option value="inherit">{t('wpadmin.tc_vis_inherit')}</option>
              <option value="summary_only">{t('wpadmin.tc_vis_summary_only')}</option>
              <option value="subtask_only">{t('wpadmin.tc_vis_subtask_only')}</option>
              <option value="case_verdict_only">{t('wpadmin.tc_vis_case_verdict_only')}</option>
              <option value="full_detail">{t('wpadmin.tc_vis_full_detail')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Scoreboard Cache (sec)</label>
            <input
              type="number"
              min={0}
              value={scoreboardCacheDuration}
              onChange={(e) => setScoreboardCacheDuration(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Rating Floor</label>
            <input
              type="number"
              value={ratingFloorStr}
              onChange={(e) => setRatingFloorStr(e.target.value)}
              placeholder="e.g. 1200"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Max Team Size</label>
            <input
              type="number"
              min={1}
              value={maxTeamSizeStr}
              onChange={(e) => setMaxTeamSizeStr(e.target.value)}
              placeholder="Blank = solo/unlimited"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>
      </section>

      {/* 3. Scheduling */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          3. {t('admin.contest_sched_sec')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { label: 'Start Time *', val: startTime, set: setStartTime, required: true },
            { label: 'End Time *', val: endTime, set: setEndTime, required: true },
            { label: 'Contest Lock (prevent rejudge)', val: contestLock, set: setContestLock, required: false },
            { label: 'Registration Start', val: registrationStart, set: setRegistrationStart, required: false },
            { label: 'Registration End', val: registrationEnd, set: setRegistrationEnd, required: false },
            { label: 'Locked After (close submits)', val: lockedAfter, set: setLockedAfter, required: false },
          ].map((dt) => (
            <div key={dt.label} className="space-y-1">
              <label className="block text-xs font-semibold">{dt.label}</label>
              <input
                type="datetime-local"
                required={dt.required}
                value={dt.val}
                onChange={(e) => dt.set(e.target.value)}
                className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => dt.set(todayMidnightInputString())}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => dt.set(nowInputString())}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
                >
                  Now
                </button>
                {!dt.required && dt.val && (
                  <button
                    type="button"
                    onClick={() => dt.set('')}
                    className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 text-[11px] font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Details & Media */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2 flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5" />
          4. {t('admin.contest_details_sec')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">OpenGraph Image URL (or /media/...)</label>
            <input
              type="text"
              value={ogImage}
              onChange={(e) => setOgImage(e.target.value)}
              placeholder="/media/banner.webp"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Logo Override Image URL (or /media/...)</label>
            <input
              type="text"
              value={logoOverrideImage}
              onChange={(e) => setLogoOverrideImage(e.target.value)}
              placeholder="/media/logo.webp"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Short Summary</label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Brief contest summary for cards and OpenGraph previews..."
            className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-2.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Contest Tags</label>
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            {tags.map((tg) => (
              <span
                key={tg}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold"
              >
                #{tg}
                <button
                  type="button"
                  onClick={() => setTags(tags.filter((x) => x !== tg))}
                  className="cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2 max-w-sm">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const val = tagInput.trim();
                  if (val && !tags.includes(val)) setTags([...tags, val]);
                  setTagInput('');
                }
              }}
              placeholder="Add tag + Enter (e.g. div2, ioi)"
              className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const val = tagInput.trim();
                if (val && !tags.includes(val)) setTags([...tags, val]);
                setTagInput('');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5">Full Contest Description & Rules</label>
          <MartorMarkdownEditor value={description} onChange={setDescription} rows={8} />
        </div>
      </section>

      {/* 5. Format, Exclusions & Judge Bans */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          5. {t('admin.contest_format_sec')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Scoring Format</label>
            <select
              value={formatName}
              onChange={(e) => setFormatName(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            >
              <option value="default">Default (TYYOJ Standard)</option>
              <option value="tyyoj">TYYOJ</option>
              <option value="icpc">ICPC (Binary + 20m Penalty)</option>
              <option value="ioi">IOI (Best Subtasks)</option>
              <option value="legacy_ioi">Legacy IOI</option>
              <option value="atcoder">AtCoder</option>
              <option value="ecoo">ECOO</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Format Config (JSON)</label>
            <textarea
              rows={3}
              value={formatConfigText}
              onChange={(e) => setFormatConfigText(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-2 font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SearchableUserMultiSelect
            label="Exclude from ratings"
            selected={excludedRatings}
            onChange={setExcludedRatings}
            availableUsers={usersLookup}
            chipTone="purple"
          />
          <SearchableUserMultiSelect
            label="Scoreboard viewers"
            selected={scoreboardViewers}
            onChange={setScoreboardViewers}
            availableUsers={usersLookup}
            chipTone="blue"
          />
          <SearchableUserMultiSelect
            label="Private Contest Whitelist (private_users)"
            selected={privateUsers}
            onChange={setPrivateUsers}
            availableUsers={usersLookup}
            chipTone="emerald"
          />
          <SearchableUserMultiSelect
            label="Banned Users (cannot view/submit)"
            selected={bannedUsers}
            onChange={setBannedUsers}
            availableUsers={usersLookup}
            chipTone="rose"
          />
        </div>

        {judgesLookup.length > 0 && (
          <div>
            <label className="block text-xs font-semibold mb-1.5">Banned Judges</label>
            <div className="flex flex-wrap gap-2">
              {judgesLookup.map((j) => {
                const checked = bannedJudges.includes(j.name);
                return (
                  <label
                    key={j.name}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono cursor-pointer ${
                      checked
                        ? 'border-rose-500 bg-rose-500/10 text-rose-600'
                        : 'border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setBannedJudges(
                          e.target.checked
                            ? [...bannedJudges, j.name]
                            : bannedJudges.filter((x) => x !== j.name)
                        )
                      }
                    />
                    <span>{j.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 6. Access Control, Org & Official Ranking CSV */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2">
          6. {t('admin.contest_access_sec')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Organization</label>
            <select
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            >
              <option value="">-- Global / Site-wide --</option>
              {orgsList.map((o) => (
                <option key={o.id} value={String(o.id)}>
                  {o.name} ({o.slug})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Contest Access Code</label>
            <input
              type="text"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              placeholder="Optional secret code to register"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Ranking Access Code</label>
            <input
              type="text"
              value={rankingAccessCode}
              onChange={(e) => setRankingAccessCode(e.target.value)}
              placeholder="Optional code for public scoreboard"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">
            {t('wpadmin.official_ranking_csv')}
          </label>
          <textarea
            rows={3}
            value={officialRankingCsv}
            onChange={(e) => setOfficialRankingCsv(e.target.value)}
            placeholder="alice,300,120&#10;bob,250,95"
            className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-2.5 font-mono text-xs"
          />
        </div>
      </section>

      {/* 7. Anti-Cheat & Integrity Protection */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 border-b border-slate-900/10 dark:border-white/10 pb-2 flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5" />
          7. {t('admin.contest_anticheat_sec')}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] cursor-pointer">
            <input
              type="checkbox"
              name="anticheat_enabled"
              checked={anticheatEnabled}
              onChange={(e) => setAnticheatEnabled(e.target.checked)}
              className="mt-0.5 rounded accent-pink-600"
            />
            <span className="space-y-0.5">
              <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                {t('admin.anticheat_enabled')}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                {t('admin.anticheat_enabled_hint')}
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] cursor-pointer">
            <input
              type="checkbox"
              name="anticheat_auto_ban"
              checked={anticheatAutoBan}
              onChange={(e) => setAnticheatAutoBan(e.target.checked)}
              className="mt-0.5 rounded accent-pink-600"
            />
            <span className="space-y-0.5">
              <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                {t('admin.anticheat_auto_ban')}
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                {t('admin.anticheat_auto_ban_hint')}
              </span>
            </span>
          </label>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 transition-opacity ${anticheatEnabled ? '' : 'opacity-70'}`}>
          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">
              {t('admin.anticheat_similarity_threshold')}
            </label>
            <input
              type="number"
              name="anticheat_similarity_threshold"
              min={0.1}
              max={1.0}
              step={0.05}
              value={anticheatSimilarityThreshold}
              onChange={(e) => setAnticheatSimilarityThreshold(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t('admin.anticheat_similarity_hint')}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">
              {t('admin.anticheat_flag_threshold')}
            </label>
            <input
              type="number"
              name="anticheat_flag_threshold"
              min={1}
              max={100}
              step={1}
              value={anticheatFlagThreshold}
              onChange={(e) => setAnticheatFlagThreshold(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t('admin.anticheat_flag_hint')}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">
              {t('admin.anticheat_ban_duration')}
            </label>
            <input
              type="number"
              name="anticheat_ban_duration_minutes"
              min={1}
              max={43200}
              step={1}
              value={anticheatBanDurationMinutes}
              onChange={(e) => setAnticheatBanDurationMinutes(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {t('admin.anticheat_ban_duration_hint')}
            </p>
          </div>
        </div>
      </section>

      {/* 8. Inline Contest Problems Table */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            8. {t('admin.contest_problems_sec')}
          </h3>
          <button
            type="button"
            onClick={addProblemRow}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('wpadmin.add_contest_problem')}
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] text-slate-500 uppercase border-b border-slate-900/10 dark:border-white/10">
              <tr>
                <th className="py-2 px-2 whitespace-nowrap">Order</th>
                <th className="py-2 px-2 whitespace-nowrap">Problem</th>
                <th className="py-2 px-2 whitespace-nowrap">Label</th>
                <th className="py-2 px-2 whitespace-nowrap">Points</th>
                <th className="py-2 px-2 whitespace-nowrap text-center">Partial</th>
                <th className="py-2 px-2 whitespace-nowrap text-center">Pretested</th>
                <th className="py-2 px-2 whitespace-nowrap">Max Subs</th>
                <th className="py-2 px-2 whitespace-nowrap">Output Prefix</th>
                <th className="py-2 px-2 whitespace-nowrap text-center">Delete?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
              {problems.map((row, idx) => (
                <tr key={row._uid} className={row._delete ? 'opacity-40 line-through' : ''}>
                  <td className="py-2 px-2 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveProblemRow(idx, -1)}
                        className="p-1 rounded hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveProblemRow(idx, 1)}
                        className="p-1 rounded hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        value={row.order_index}
                        onChange={(e) => {
                          const next = [...problems];
                          next[idx].order_index = Number(e.target.value);
                          setProblems(next);
                        }}
                        className="w-12 rounded border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-1.5 py-1 text-xs font-mono"
                      />
                    </div>
                  </td>
                  <td className="py-2 px-2 min-w-[200px]">
                    <select
                      value={row.code}
                      onChange={(e) => {
                        const next = [...problems];
                        const item=problemsLookup.find(p=>p.code===e.target.value);
                        next[idx]={...next[idx],code:e.target.value,problem_id:item?.id,problem_uid:item?.uid};
                        setProblems(next);
                      }}
                      className="w-full rounded border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
                    >
                      <option value="">-- Select Problem --</option>
                      {problemsLookup.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                      {row.code && !problemsLookup.some((p) => p.code === row.code) && (
                        <option value={row.code}>{row.code}</option>
                      )}
                    </select>
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      maxLength={16}
                      value={row.label}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx].label = e.target.value;
                        setProblems(next);
                      }}
                      className="w-16 rounded border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      step="any"
                      value={row.points}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx].points = Number(e.target.value);
                        setProblems(next);
                      }}
                      className="w-20 rounded border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
                    />
                  </td>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={row.partial}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx].partial = e.target.checked;
                        setProblems(next);
                      }}
                    />
                  </td>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={row.is_pretested}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx].is_pretested = e.target.checked;
                        setProblems(next);
                      }}
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      placeholder="∞"
                      value={row.max_submissions}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx].max_submissions = e.target.value;
                        setProblems(next);
                      }}
                      className="w-16 rounded border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      value={row.output_prefix_override}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx].output_prefix_override = Number(e.target.value);
                        setProblems(next);
                      }}
                      className="w-16 rounded border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
                    />
                  </td>
                  <td className="py-2 px-2 text-center">
                    <input
                      type="checkbox"
                      checked={row._delete}
                      onChange={(e) => {
                        const next = [...problems];
                        next[idx]._delete = e.target.checked;
                        setProblems(next);
                      }}
                    />
                  </td>
                </tr>
              ))}
              {problems.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-4 text-center text-slate-400">
                    No problems attached yet. Click &quot;Add another Problem&quot; above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 9. Inline Contest Announcements */}
      <section className="p-5 sm:p-6 rounded-2xl tyyoj-glass space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            9. {t('admin.contest_announcements_sec')}
          </h3>
          <button
            type="button"
            onClick={addAnnouncementRow}
            className="tyyoj-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('wpadmin.add_contest_announcement')}
          </button>
        </div>

        <div className="space-y-3">
          {announcements.map((ann, idx) => (
            <div
              key={ann._uid}
              className={`p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-2 ${
                ann._delete ? 'opacity-40' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  placeholder="Announcement title *"
                  value={ann.title}
                  onChange={(e) => {
                    const next = [...announcements];
                    next[idx].title = e.target.value;
                    setAnnouncements(next);
                  }}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2.5 py-1.5 text-xs font-semibold"
                />
                <input
                  type="datetime-local"
                  value={ann.date}
                  onChange={(e) => {
                    const next = [...announcements];
                    next[idx].date = e.target.value;
                    setAnnouncements(next);
                  }}
                  className="rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2.5 py-1.5 text-xs font-mono"
                />
                <label className="inline-flex items-center gap-1 text-xs text-rose-600 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ann._delete}
                    onChange={(e) => {
                      const next = [...announcements];
                      next[idx]._delete = e.target.checked;
                      setAnnouncements(next);
                    }}
                  />
                  Delete?
                </label>
              </div>
              <textarea
                rows={2}
                placeholder="Markdown announcement content..."
                value={ann.content}
                onChange={(e) => {
                  const next = [...announcements];
                  next[idx].content = e.target.value;
                  setAnnouncements(next);
                }}
                className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 p-2 text-xs"
              />
            </div>
          ))}
          {announcements.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-2">No announcements scheduled.</p>
          )}
        </div>
      </section>
    </div>
  );
};
