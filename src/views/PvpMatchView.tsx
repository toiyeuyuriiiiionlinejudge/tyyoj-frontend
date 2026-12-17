/**
 * @file Isolated 1v1 PvP Match Arena (/pvp/match/:matchId) featuring live 1-hour match clock,
 * opponent status card with 5-minute disconnect countdown, statement & sample pane, CodeMirror
 * editor + live IdeTestRunnerPanel + PvP submission tracker, presence heartbeats, and Result Modal.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  Flag,
  HardDrive,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  ShieldAlert,
  Swords,
  Terminal,
  Trophy,
  Wifi,
  WifiOff,
  MessageSquare,
} from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { useAuth } from '../context/useAuth';
import { useTheme } from '../context/useTheme';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { useSocketRoom } from '../utils/realtime';
import { MathMarkdown } from '../components/MathMarkdown';
import { IdeTestRunnerPanel } from '../components/IdeTestRunnerPanel';
import {
  InlineSubmissionInitialSeed,
  InlineSubmissionStatusCard,
} from '../components/InlineSubmissionStatusCard';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { UserAvatar } from '../components/UserAvatar';
import { VerdictBadge } from '../components/VerdictBadge';
import { ModalOverlay } from '../components/Portal';
import { ChatPanel } from '../components/ChatPanel';
import { ApiErrorAlert } from '../components/ApiErrorAlert';
import { getCodeMirrorTheme } from '../utils/editorThemes';
import { parseApiError, type ParsedApiError } from '../utils/apiError';
import { formatCompactScore, formatDateTime } from '../utils/format';
import {
  CaseExecutionResult,
  DEFAULT_CODE_TEMPLATES,
  IdeTestCase,
  MAX_IDE_TESTCASES,
  executeBatchIdeRun,
  executeSingleIdeRun,
  extractProblemSampleTestCases,
} from '../utils/liveIdeUtils';
import {
  computeRemainingSecs,
  filterAllowedLanguageOptions,
  formatDurationClock,
  resolveSubmitLanguage,
  type PvpMatchDetailResponse,
  type PvpParticipantView,
} from '../utils/pvp';

function resolveReasonKey(reason: string | null | undefined): string {
  switch (reason) {
    case 'ac':
      return 'pvp.reason_ac';
    case 'timeout_tiebreak':
      return 'pvp.reason_timeout_tiebreak';
    case 'draw_timeout':
      return 'pvp.reason_draw_timeout';
    case 'forfeit_disconnect':
      return 'pvp.reason_forfeit_disconnect';
    case 'draw_both_disconnect':
      return 'pvp.reason_draw_both_disconnect';
    case 'surrender':
      return 'pvp.reason_surrender';
    default:
      return 'pvp.reason_ac';
  }
}

export const PvpMatchView: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const { token, user, refreshUser } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t, lang: globalLang } = useI18n();
  const navigate = useNavigate();
  const { copiedKey: copiedSample, copy: copySample } = useCopyToClipboard(2000);

  const [detail, setDetail] = useState<PvpMatchDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [apiError, setApiError] = useState<ParsedApiError | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [language, setLanguage] = useState<string>('CPP14');
  const [sourceCode, setSourceCode] = useState<string>(DEFAULT_CODE_TEMPLATES.CPP14 ?? '');
  const isEditorDirtyRef = useRef(false);
  const initMatchLangRef = useRef<string | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [submittedPublicId, setSubmittedPublicId] = useState<string | null>(null);
  const [submittedShortId, setSubmittedShortId] = useState<string | null>(null);
  const [submittedSeed, setSubmittedSeed] = useState<InlineSubmissionInitialSeed | null>(null);

  const [isCustomTestOpen, setIsCustomTestOpen] = useState(true);
  const [testcases, setTestcases] = useState<IdeTestCase[]>([
    { id: 'tc-1', name: 'Test 1', input: '', expected: '', isSample: false },
  ]);
  const [activeTestId, setActiveTestId] = useState('tc-1');
  const [resultsByTestId, setResultsByTestId] = useState<Record<string, CaseExecutionResult>>({});
  const [consoleTab, setConsoleTab] = useState<'output' | 'diff' | 'stderr'>('output');
  const [ideRunningMode, setIdeRunningMode] = useState<'single' | 'all' | null>(null);
  const [ideError, setIdeError] = useState<string | null>(null);

  const [surrenderOpen, setSurrenderOpen] = useState(false);
  const [surrendering, setSurrendering] = useState(false);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [pvpChatOpen, setPvpChatOpen] = useState(false);
  const [pvpChatChannelId, setPvpChatChannelId] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !matchId) return;
    let active = true;
    fetch(`/api/v2/chat/pvp/${encodeURIComponent(matchId)}/channel`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const cid = json?.data?.id ?? json?.id;
        if (typeof cid === 'string' && cid) setPvpChatChannelId(cid);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [matchId, token]);

  const prevStatusRef = useRef<string | null>(null);
  const isActiveMatchRef = useRef(false);
  const leftSentRef = useRef(false);

  const preferredLang = (user?.default_language || 'CPP14').toUpperCase();

  const applyMatchPayload = useCallback(
    (next: PvpMatchDetailResponse) => {
      setDetail(next);
      setAccessDenied(false);
      setNowMs(Date.now());
      isActiveMatchRef.current = next.match.status === 'active';

      if (prevStatusRef.current === 'active' && next.match.status === 'finished') {
        setResultModalOpen(true);
        void refreshUser();
      }
      prevStatusRef.current = next.match.status;

      if (initMatchLangRef.current !== next.match.id) {
        initMatchLangRef.current = next.match.id;
        const resolved = resolveSubmitLanguage(
          preferredLang,
          preferredLang,
          next.problem.allowed_languages
        );
        setLanguage(resolved);
        if (!isEditorDirtyRef.current) {
          setSourceCode(DEFAULT_CODE_TEMPLATES[resolved] ?? DEFAULT_CODE_TEMPLATES.CPP14 ?? '');
        }
        const extracted = extractProblemSampleTestCases(next.problem, t('ide.test_prefix'));
        setTestcases(extracted);
        setActiveTestId(extracted[0]?.id || 'tc-1');
      }
    },
    [preferredLang, refreshUser, t]
  );

  const fetchMatch = useCallback(async () => {
    if (!token || !matchId) return;
    try {
      const res = await fetch(
        `/api/v2/pvp/match/${encodeURIComponent(matchId)}?lang=${globalLang}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.status === 403 || res.status === 404) {
        setAccessDenied(true);
        setLoading(false);
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as { data?: PvpMatchDetailResponse };
      if (json?.data) {
        applyMatchPayload(json.data);
      }
    } catch {
      // Transient polling errors are retried smoothly
    } finally {
      setLoading(false);
    }
  }, [token, matchId, globalLang, applyMatchPayload]);

  useEffect(() => {
    if (!token || !matchId) return undefined;
    let active = true;
    fetch(`/api/v2/pvp/match/${encodeURIComponent(matchId)}?lang=${globalLang}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!active) return null;
        if (res.status === 403 || res.status === 404) {
          setAccessDenied(true);
          return null;
        }
        if (!res.ok) return null;
        return (await res.json()) as { data?: PvpMatchDetailResponse };
      })
      .then((json) => {
        if (active && json?.data) {
          applyMatchPayload(json.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, matchId, globalLang, applyMatchPayload]);

  const sendPresence = useCallback(
    async (state: 'connected' | 'left', useKeepalive = false) => {
      if (!token || !matchId) return;
      if (state === 'left') {
        if (leftSentRef.current) return;
        leftSentRef.current = true;
      } else {
        leftSentRef.current = false;
      }
      const url = `/api/v2/pvp/match/${encodeURIComponent(matchId)}/presence`;
      try {
        await fetch(url, {
          method: 'POST',
          keepalive: useKeepalive,
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ state }),
        });
      } catch {
        // Fallback beacon on page unload if fetch keepalive was aborted
        if (useKeepalive && typeof navigator !== 'undefined' && navigator.sendBeacon) {
          const blob = new Blob([JSON.stringify({ state })], { type: 'application/json' });
          navigator.sendBeacon(url, blob);
        }
      }
    },
    [token, matchId]
  );

  // Presence lifecycle: connected on mount + 5s heartbeat; left on unmount / beforeunload
  useEffect(() => {
    if (!token || !matchId) return undefined;
    if (detail?.match.status !== 'active') return undefined;

    void sendPresence('connected');
    const heartbeat = window.setInterval(() => {
      if (isActiveMatchRef.current) {
        void sendPresence('connected');
      }
    }, 5000);

    const handleBeforeUnload = () => {
      if (isActiveMatchRef.current) {
        void sendPresence('left', true);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(heartbeat);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (isActiveMatchRef.current) {
        void sendPresence('left', true);
      }
    };
  }, [token, matchId, detail?.match.status, sendPresence]);

  useSocketRoom(
    token && matchId ? `pvp:match:${matchId}` : null,
    token,
    {
      pvp_match_update: () => {
        void fetchMatch();
      },
      pvp_match_finished: () => {
        setResultModalOpen(true);
        void fetchMatch();
        void refreshUser();
      },
      submission_update: () => {
        void fetchMatch();
      },
    }
  );

  useEffect(() => {
    if (detail?.match.status !== 'active') return undefined;
    const poll = window.setInterval(() => {
      void fetchMatch();
    }, 3000);
    return () => window.clearInterval(poll);
  }, [detail?.match.status, fetchMatch]);

  useEffect(() => {
    if (detail?.match.status !== 'active') return undefined;
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [detail?.match.status]);

  const activeTest = useMemo(
    () => testcases.find((tc) => tc.id === activeTestId) || testcases[0],
    [testcases, activeTestId]
  );

  const problemSampleCases = useMemo(
    () =>
      detail ? extractProblemSampleTestCases(detail.problem, t('ide.test_prefix')) : [],
    [detail, t]
  );
  const hasRealSamples = useMemo(
    () => problemSampleCases.some((tc) => Boolean(tc.isSample)),
    [problemSampleCases]
  );

  const handleRestoreSamples = useCallback(() => {
    setTestcases(problemSampleCases);
    if (problemSampleCases[0]) setActiveTestId(problemSampleCases[0].id);
    setResultsByTestId({});
    setIdeError(null);
  }, [problemSampleCases]);

  const handleRunActiveTest = useCallback(async () => {
    if (!detail || !sourceCode.trim() || !token || !activeTest) return;
    setIdeRunningMode('single');
    setIdeError(null);
    try {
      const outcome = await executeSingleIdeRun({
        token,
        language,
        code: sourceCode,
        activeTest,
        problemCode: detail.problem.code,
      });
      if (!outcome.ok) {
        setIdeError(outcome.error || t('auth.invalid_request'));
        return;
      }
      setResultsByTestId((prev) => ({ ...prev, [activeTest.id]: outcome.result }));
      if (
        outcome.result.status === 'CE' ||
        (outcome.result.status !== 'OK' &&
          (outcome.result.stderr || outcome.result.compile_output))
      ) {
        setConsoleTab('stderr');
      } else if (outcome.result.matched === false) {
        setConsoleTab('diff');
      } else {
        setConsoleTab('output');
      }
    } catch (err: unknown) {
      setIdeError(err instanceof Error ? err.message : t('auth.server_error'));
    } finally {
      setIdeRunningMode(null);
    }
  }, [activeTest, detail, language, sourceCode, t, token]);

  const handleRunAllTests = useCallback(async () => {
    if (!detail || !sourceCode.trim() || !token || testcases.length === 0) return;
    setIdeRunningMode('all');
    setIdeError(null);
    try {
      const outcome = await executeBatchIdeRun({
        token,
        language,
        code: sourceCode,
        testcases,
        problemCode: detail.problem.code,
      });
      if (!outcome.ok) {
        setIdeError(outcome.error || t('auth.invalid_request'));
        return;
      }
      setResultsByTestId((prev) => ({ ...prev, ...outcome.results }));
      if (outcome.batchStatus === 'CE') {
        setConsoleTab('stderr');
      } else if (activeTest && outcome.results[activeTest.id]?.matched === false) {
        setConsoleTab('diff');
      }
    } catch (err: unknown) {
      setIdeError(err instanceof Error ? err.message : t('auth.server_error'));
    } finally {
      setIdeRunningMode(null);
    }
  }, [activeTest, detail, language, sourceCode, t, testcases, token]);

  const jumpToLine = useCallback((lineNum: number, colNum?: number) => {
    const view = editorViewRef.current;
    if (!view) return;
    const clampedLine = Math.max(1, Math.min(lineNum, view.state.doc.lines));
    const lineInfo = view.state.doc.line(clampedLine);
    const colOffset = colNum ? Math.min(Math.max(0, colNum - 1), lineInfo.length) : 0;
    const anchor = lineInfo.from + colOffset;
    view.dispatch({
      selection: { anchor },
      effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
    });
    view.focus();
  }, []);

  const editorExtensions = useMemo(() => {
    const exts = [];
    if (language.toUpperCase().startsWith('PY')) {
      exts.push(python());
    } else if (language.toUpperCase().startsWith('CPP') || language.toUpperCase().startsWith('C')) {
      exts.push(cpp());
    }
    exts.push(
      keymap.of([
        {
          key: "Ctrl-'",
          mac: "Cmd-'",
          run: () => {
            void handleRunActiveTest();
            return true;
          },
        },
      ])
    );
    return exts;
  }, [language, handleRunActiveTest]);

  const handleSubmitPvp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !matchId || !detail || !sourceCode.trim() || submitting) return;
    setSubmitting(true);
    setApiError(null);
    try {
      const res = await fetch(`/api/v2/pvp/match/${encodeURIComponent(matchId)}/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          language,
          source_code: sourceCode,
          async: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.submission_id) {
        const pubId = typeof data.public_id === 'string' ? data.public_id : null;
        const shortId = typeof data.short_id === 'string' ? data.short_id : null;
        setSubmittedSeed({
          public_id: pubId,
          short_id: shortId,
          problem_code: detail.problem.code,
          status: data.status,
          result: data.result,
          verdict: data.verdict,
          current_case: data.current_case,
          total_cases: data.total_cases,
          passed_cases: data.passed_cases,
          points: data.points,
          max_points: data.max_points,
          time_ms: data.time_ms,
          memory_kb: data.memory_kb,
          compile_error: data.compile_error,
        });
        setSubmittedId(data.submission_id);
        setSubmittedPublicId(pubId);
        setSubmittedShortId(shortId);
        void fetchMatch();
      } else {
        setApiError(parseApiError(data, t('auth.invalid_request'), res.status));
      }
    } catch {
      setApiError(parseApiError(null, t('auth.server_error')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSurrender = async () => {
    if (!token || !matchId || surrendering) return;
    setSurrendering(true);
    try {
      const res = await fetch(
        `/api/v2/pvp/match/${encodeURIComponent(matchId)}/surrender`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        }
      );
      if (res.ok) {
        setSurrenderOpen(false);
        isActiveMatchRef.current = false;
        setResultModalOpen(true);
        await Promise.all([fetchMatch(), refreshUser()]);
      }
    } finally {
      setSurrendering(false);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
        {t('common.loading')}
      </div>
    );
  }

  if (accessDenied || !detail) {
    return (
      <div className="max-w-xl mx-auto py-14 text-center">
        <div className="tyyoj-glass rounded-3xl p-8 space-y-5">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="font-display-page text-slate-900 dark:text-white">
            {t('pvp.match_not_found')}
          </h1>
          <Link to="/pvp" className="tyyoj-btn-primary px-5 py-2.5 text-xs font-bold inline-flex">
            <ArrowLeft className="w-4 h-4" />
            <span>{t('pvp.back_to_lobby')}</span>
          </Link>
        </div>
      </div>
    );
  }

  const { match, problem, participants, my_submissions } = detail;
  const isFinished = match.status === 'finished';
  const matchTimeLeftSecs = isFinished ? 0 : computeRemainingSecs(match.expires_at, nowMs);
  const languageOptions = filterAllowedLanguageOptions(problem.allowed_languages);

  const me: PvpParticipantView | undefined =
    participants.find((p) => p.user_id === user?.id) ?? participants[0];
  const opponent: PvpParticipantView | undefined =
    participants.find((p) => p.user_id !== me?.user_id) ?? participants[1];

  const isWinner = Boolean(isFinished && user && match.winner_user_id === user.id);
  const isDraw = Boolean(isFinished && match.winner_user_id === null);

  const renderParticipantCard = (part: PvpParticipantView | undefined, isMe: boolean) => {
    if (!part) return null;
    const forfeitSecs =
      !part.is_connected && part.forfeit_deadline && !isFinished
        ? computeRemainingSecs(part.forfeit_deadline, nowMs)
        : null;
    return (
      <div
        className={`rounded-2xl tyyoj-glass-subtle p-3.5 border ${
          isMe ? 'border-pink-500/30' : 'border-sky-500/25'
        } space-y-2 min-w-0`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserAvatar username={part.username} avatarUrl={part.avatar_url} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {part.username}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    isMe
                      ? 'bg-pink-500/15 text-pink-700 dark:text-pink-300'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {isMe ? t('pvp.you_label') : t('pvp.opponent_label')}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums-meta">
                Rating: {part.effective_rating}
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right">
            {part.is_connected ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                <Wifi className="w-3 h-3" />
                <span>{t('pvp.status_online')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 tabular-nums-meta">
                <WifiOff className="w-3 h-3" />
                <span>
                  {t('pvp.status_offline')}
                  {forfeitSecs !== null ? ` (${formatDurationClock(forfeitSecs)})` : ''}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-[11px] pt-1 border-t border-slate-900/10 dark:border-white/10">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {t('pvp.best_score_label')}
            </span>
            <strong className="font-mono text-slate-900 dark:text-white tabular-nums-meta">
              {formatCompactScore(part.best_score)} / {formatCompactScore(problem.points)}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {t('pvp.submissions_count_label')}
            </span>
            <strong className="font-mono text-slate-900 dark:text-white tabular-nums-meta">
              {part.submission_count}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">
              {t('pvp.wrong_subs_label')}
            </span>
            <strong className="font-mono text-amber-600 dark:text-amber-300 tabular-nums-meta">
              {part.wrong_subs_before_best} (+{part.penalty_secs}s)
            </strong>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 py-3">
      {/* Top Match HUD */}
      <div
        data-testid="pvp-match-hud"
        className="tyyoj-glass rounded-2xl p-4 sm:p-5 space-y-4 border-t-2 border-t-pink-500/80"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/pvp"
              className="tyyoj-btn-secondary px-3 py-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('pvp.back_to_lobby')}</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25">
              <Swords className="w-3.5 h-3.5" />
              <span>1v1 · ±{match.stake_points} {t('pvp.pts_unit')}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl tyyoj-glass-subtle border border-sky-500/30 text-xs font-bold tabular-nums-meta">
              <Clock className="w-4 h-4 text-sky-500" />
              <span className="text-slate-600 dark:text-slate-300">{t('pvp.match_time_left')}:</span>
              <span
                data-testid="pvp-match-timer"
                className="font-mono text-sm text-slate-900 dark:text-white"
              >
                {formatDurationClock(matchTimeLeftSecs)}
              </span>
            </div>

            {!isFinished && (
              <button
                type="button"
                onClick={() => setPvpChatOpen((v) => !v)}
                data-testid="pvp-toggle-chat-btn"
                className="tyyoj-btn-secondary px-3.5 py-1.5 text-xs"
              >
                <MessageSquare className="w-3.5 h-3.5 text-pink-500" />
                <span>{t('chat.match_chat_title')}</span>
              </button>
            )}

            {!isFinished && (
              <button
                type="button"
                onClick={() => setSurrenderOpen(true)}
                data-testid="pvp-surrender-btn"
                className="tyyoj-btn-secondary px-3.5 py-1.5 text-xs text-rose-600 dark:text-rose-400 border-rose-500/25 hover:bg-rose-500/10"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{t('pvp.surrender')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Finished Result Summary Banner */}
        {isFinished && (
          <div
            data-testid="pvp-finished-banner"
            className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
              isWinner
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                : isDraw
                  ? 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
                  : 'bg-rose-500/12 border-rose-500/35 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <Trophy className="w-5 h-5 shrink-0" />
              <div>
                <div className="text-sm font-bold">
                  {isWinner
                    ? t('pvp.result_victory')
                    : isDraw
                      ? t('pvp.result_draw')
                      : t('pvp.result_defeat')}{' '}
                  · {t(resolveReasonKey(match.finish_reason))}
                </div>
                {me && (
                  <div className="text-xs opacity-90 tabular-nums-meta">
                    {t('pvp.points_change')}:{' '}
                    <strong className="font-mono">
                      {me.points_delta > 0 ? `+${me.points_delta}` : me.points_delta}{' '}
                      {t('pvp.pts_unit')}
                    </strong>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/pvp')}
              className="tyyoj-btn-primary px-4 py-1.5 text-xs font-bold"
            >
              {t('pvp.back_to_lobby')}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {renderParticipantCard(me, true)}
          {renderParticipantCard(opponent, false)}
        </div>

        {pvpChatOpen && pvpChatChannelId && (
          <div data-testid="pvp-embedded-chat" className="space-y-2 pt-2">
            <div className="px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 font-medium">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{t('chat.lock_pvp_banner')}</span>
            </div>
            <ChatPanel
              mode="embedded"
              fixedChannelId={pvpChatChannelId}
              embeddedTitle={t('chat.match_chat_title')}
            />
          </div>
        )}
      </div>

      {/* Main Split Workspace: Statement (Left) + Editor & Submissions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Statement Column */}
        <div className="lg:col-span-6 space-y-5 min-w-0">
          <div className="tyyoj-glass rounded-2xl p-5 sm:p-6 space-y-3.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display-page text-slate-900 dark:text-white">
                {problem.name}
              </h1>
              {problem.difficulty_rating !== null && (
                <DifficultyRatingBadge rating={problem.difficulty_rating} />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums-meta">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle">
                <Award className="w-3.5 h-3.5 text-pink-500" />
                <span>
                  {formatCompactScore(problem.points)} {t('pvp.pts_unit')}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle">
                <Clock className="w-3.5 h-3.5 text-sky-500" />
                <span>{problem.time_limit}s</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle">
                <HardDrive className="w-3.5 h-3.5 text-amber-500" />
                <span>{Math.ceil(problem.memory_limit / 1024)}MB</span>
              </span>
              {(problem.io_input_file || problem.io_output_file) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle font-mono">
                  {problem.io_input_file || 'stdin'} / {problem.io_output_file || 'stdout'}
                </span>
              )}
            </div>
          </div>

          <div className="tyyoj-glass rounded-2xl p-5 sm:p-6 min-w-0">
            <MathMarkdown content={problem.description} problemCode={problem.code} />
          </div>

          {(problem.input_format || problem.output_format) && (
            <div className="grid grid-cols-1 gap-4">
              {problem.input_format && (
                <div className="tyyoj-glass rounded-2xl p-5 space-y-2 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-pink-500" />
                    {t('problem.input')}
                  </h4>
                  <div className="text-xs text-slate-700 dark:text-slate-300">
                    <MathMarkdown content={problem.input_format} problemCode={problem.code} />
                  </div>
                </div>
              )}
              {problem.output_format && (
                <div className="tyyoj-glass rounded-2xl p-5 space-y-2 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-pink-500" />
                    {t('problem.output')}
                  </h4>
                  <div className="text-xs text-slate-700 dark:text-slate-300">
                    <MathMarkdown content={problem.output_format} problemCode={problem.code} />
                  </div>
                </div>
              )}
            </div>
          )}

          {problem.constraints && (
            <div className="tyyoj-glass rounded-2xl p-5 space-y-2 min-w-0">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('problem.constraints')}
              </h4>
              <div className="text-xs text-slate-700 dark:text-slate-300">
                <MathMarkdown content={problem.constraints} problemCode={problem.code} />
              </div>
            </div>
          )}

          {problem.samples && problem.samples.length > 0 && (
            <div className="tyyoj-glass rounded-2xl p-5 space-y-4 min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('problem.samples')}
              </h3>
              {problem.samples.map((sample, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { id: `pvp-in-${idx}`, label: t('problem.sample_input'), val: sample.input },
                    { id: `pvp-out-${idx}`, label: t('problem.sample_output'), val: sample.output },
                  ].map((box) => (
                    <div
                      key={box.id}
                      className="rounded-xl tyyoj-glass-subtle p-3 space-y-1.5 min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span>{box.label}</span>
                        <button
                          type="button"
                          onClick={() => void copySample(box.val, box.id)}
                          className="inline-flex items-center gap-1 text-[10px] hover:text-pink-600 cursor-pointer"
                        >
                          {copiedSample === box.id ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                      <pre className="text-xs font-mono whitespace-pre-wrap break-all text-slate-800 dark:text-slate-100">
                        {box.val}
                      </pre>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Caller's Own Match Submissions */}
          <div className="tyyoj-glass rounded-2xl p-5 space-y-3 min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('pvp.my_submissions')}
            </h3>
            {my_submissions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('pvp.no_submissions_yet')}
              </p>
            ) : (
              <div className="space-y-2">
                {my_submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl tyyoj-glass-subtle px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <VerdictBadge verdict={sub.verdict} variant="compact" />
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums-meta">
                        {formatCompactScore(sub.points)} / {formatCompactScore(problem.points)}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">{sub.language}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums-meta">
                      <span>{sub.time_taken.toFixed(2)}s</span>
                      <span>{formatDateTime(sub.submitted_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Code Editor + Custom Runner + Submit Column */}
        <div className="lg:col-span-6 space-y-4 min-w-0 lg:sticky lg:top-16">
          <div className="tyyoj-glass rounded-2xl p-5 space-y-4 min-w-0">
            <ApiErrorAlert error={apiError} onDismiss={() => setApiError(null)} />

            <form onSubmit={handleSubmitPvp} className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('problem.language')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSourceCode(
                        DEFAULT_CODE_TEMPLATES[language] ?? DEFAULT_CODE_TEMPLATES.CPP14 ?? ''
                      );
                      isEditorDirtyRef.current = false;
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-pink-600 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t('problem.reset_to_template')}</span>
                  </button>
                </div>
                <select
                  value={language}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setLanguage(nextLang);
                    if (!isEditorDirtyRef.current) {
                      setSourceCode(
                        DEFAULT_CODE_TEMPLATES[nextLang] ?? DEFAULT_CODE_TEMPLATES.CPP14 ?? ''
                      );
                    }
                  }}
                  className="w-full tyyoj-select"
                >
                  {languageOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-full min-w-0 rounded-xl overflow-hidden border border-slate-300/80 dark:border-white/15 text-sm">
                <CodeMirror
                  value={sourceCode}
                  height="340px"
                  theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
                  extensions={editorExtensions}
                  onCreateEditor={(view) => {
                    editorViewRef.current = view;
                  }}
                  onChange={(val) => {
                    isEditorDirtyRef.current = true;
                    setSourceCode(val);
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !sourceCode.trim() || isFinished}
                data-testid="pvp-submit-btn"
                className="w-full tyyoj-btn-primary py-2.5 text-sm font-bold disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{submitting ? t('problem.submitting') : t('pvp.submit_pvp')}</span>
              </button>
            </form>

            {submittedId && (
              <InlineSubmissionStatusCard
                key={submittedPublicId || submittedId}
                submissionId={submittedId}
                publicId={submittedPublicId}
                shortId={submittedShortId}
                problemCode={problem.code}
                problemPoints={problem.points}
                initialSeed={submittedSeed}
                onFinalAccepted={() => {
                  void fetchMatch();
                }}
              />
            )}

            {/* Custom Test Runner */}
            <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 min-w-0">
              <div
                onClick={() => setIsCustomTestOpen(!isCustomTestOpen)}
                className="flex items-center justify-between gap-2 cursor-pointer select-none py-1"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Terminal className="w-4 h-4 text-pink-500" />
                  <span>{t('ide.custom_test')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-mono tabular-nums-meta px-2 py-0.5 rounded-md tyyoj-glass-subtle text-slate-600 dark:text-slate-300">
                    <Lock className="w-3 h-3 text-amber-500" />
                    {problem.time_limit}s / {Math.ceil(problem.memory_limit / 1024)}MB
                  </span>
                  {isCustomTestOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </div>

              {isCustomTestOpen && (
                <div className="mt-3 rounded-xl tyyoj-glass-subtle overflow-hidden flex flex-col min-w-0">
                  <IdeTestRunnerPanel
                    testcases={testcases}
                    activeTestId={activeTest?.id || testcases[0]?.id || ''}
                    onSelectTest={setActiveTestId}
                    onUpdateTest={(id, patch) =>
                      setTestcases((prev) =>
                        prev.map((tc) => (tc.id === id ? { ...tc, ...patch } : tc))
                      )
                    }
                    onAddTest={() => {
                      if (testcases.length >= MAX_IDE_TESTCASES) return;
                      const newId = `tc-${Date.now()}`;
                      const nextIdx = testcases.length + 1;
                      setTestcases((prev) => [
                        ...prev,
                        {
                          id: newId,
                          name: `${t('ide.test_prefix')} ${nextIdx}`,
                          input: '',
                          expected: '',
                          isSample: false,
                        },
                      ]);
                      setActiveTestId(newId);
                    }}
                    onDeleteTest={(tcId) => {
                      if (testcases.length <= 1) return;
                      const next = testcases.filter((tc) => tc.id !== tcId);
                      setTestcases(next);
                      if (activeTestId === tcId && next[0]) setActiveTestId(next[0].id);
                    }}
                    resultsByTestId={resultsByTestId}
                    consoleTab={consoleTab}
                    onConsoleTabChange={setConsoleTab}
                    runningMode={ideRunningMode}
                    onRunActive={() => void handleRunActiveTest()}
                    onRunAll={() => void handleRunAllTests()}
                    onJumpToLine={jumpToLine}
                    errorMsg={ideError}
                    canRun={Boolean(token && sourceCode.trim())}
                    isAuthenticated={Boolean(token)}
                    hasSamples={hasRealSamples}
                    onRestoreSamples={handleRestoreSamples}
                    showExecutionBar
                    compact
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Surrender Modal */}
      <ModalOverlay
        isOpen={surrenderOpen}
        onClose={() => !surrendering && setSurrenderOpen(false)}
        role="alertdialog"
        ariaLabel={t('pvp.surrender_confirm_title')}
        containerClassName="max-w-md w-full"
      >
        <div className="tyyoj-glass-modal rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <Flag className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('pvp.surrender_confirm_title')}
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('pvp.surrender_confirm_desc').replace(
              '{stake}',
              String(match.stake_points)
            )}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSurrenderOpen(false)}
              disabled={surrendering}
              className="tyyoj-btn-secondary px-4 py-2 text-xs"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmSurrender()}
              disabled={surrendering}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
            >
              {t('pvp.surrender_confirm_btn')}
            </button>
          </div>
        </div>
      </ModalOverlay>

      {/* Match Result Summary Modal */}
      <ModalOverlay
        isOpen={resultModalOpen && isFinished}
        onClose={() => setResultModalOpen(false)}
        role="dialog"
        ariaLabel={t('pvp.result_victory')}
        containerClassName="max-w-lg w-full"
      >
        <div className="tyyoj-glass-modal rounded-2xl p-6 space-y-5">
          <div className="text-center space-y-2">
            <div
              className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
                isWinner
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : isDraw
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'bg-rose-500/15 text-rose-500'
              }`}
            >
              <Trophy className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {isWinner
                ? t('pvp.result_victory')
                : isDraw
                  ? t('pvp.result_draw')
                  : t('pvp.result_defeat')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t(resolveReasonKey(match.finish_reason))}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[me, opponent].map((p, idx) =>
              p ? (
                <div key={p.user_id} className="rounded-xl tyyoj-glass-subtle p-3.5 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {idx === 0 ? t('pvp.you_label') : t('pvp.opponent_label')} · {p.username}
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums-meta">
                    {formatCompactScore(p.best_score)} / {formatCompactScore(problem.points)}
                  </div>
                  <div
                    className={`text-xs font-mono font-bold tabular-nums-meta ${
                      p.points_delta > 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {p.points_delta > 0 ? `+${p.points_delta}` : p.points_delta}{' '}
                    {t('pvp.pts_unit')}
                  </div>
                </div>
              ) : null
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResultModalOpen(false)}
              className="tyyoj-btn-secondary px-4 py-2 text-xs"
            >
              {t('common.close')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/pvp')}
              className="tyyoj-btn-primary px-5 py-2 text-xs font-bold"
            >
              {t('pvp.back_to_lobby')}
            </button>
          </div>
        </div>
      </ModalOverlay>
    </div>
  );
};
