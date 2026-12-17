/**
 * @file Problem statement reader, PDF viewer, sample I/O copy controls, drag-and-drop
 * upload, toggleable full-viewport resizable split-pane coding IDE, and submission panel.
 */

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Send,
  ArrowLeft,
  Clock,
  HardDrive,
  Award,
  Copy,
  Check,
  ShieldAlert,
  AlertTriangle,
  Ban,
  Globe,
  BookOpen,
  FileText,
  Terminal,
  Lock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Download,
  Tag,
  Users,
  Upload,
  Columns2,
  Minimize2,
  ListChecks,
  RotateCcw,
  Loader2,
  Pencil,
} from 'lucide-react';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { LIVEIDE_HANDOFF_STORAGE_KEY, MathMarkdown } from '../components/MathMarkdown';
import { IdeTestRunnerPanel } from '../components/IdeTestRunnerPanel';
import { formatDateTime } from '../utils/format';
import {
  InlineSubmissionInitialSeed,
  InlineSubmissionStatusCard,
} from '../components/InlineSubmissionStatusCard';
import { TranslationModal } from '../components/TranslationModal';
import { Portal } from '../components/Portal';
import { DifficultyRatingBadge } from '../components/DifficultyRatingBadge';
import { ApiErrorAlert } from '../components/ApiErrorAlert';
import { useAuth } from '../context/useAuth';
import { useSiteConfig } from '../context/useSiteConfig';
import { useTheme } from '../context/useTheme';
import { useI18n, Language } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { getCodeMirrorTheme } from '../utils/editorThemes';
import { hasAnyEffectivePermission, isGlobalAdmin } from '../utils/permissions';
import { parseApiError, reportClientError, type ParsedApiError } from '../utils/apiError';
import { exportProblemToPdf } from '../utils/olympiadPdfExporter';
import {
  readStoredPdfMathEngine,
  resolveEffectiveMathEngine,
  resolvePdfMathEngine,
  writeStoredPdfMathEngine,
  type PdfMathEngineOption,
} from '../utils/mathEngine';
import { queryClient } from '../utils/realtime';
import {
  CaseExecutionResult,
  DEFAULT_CODE_TEMPLATES,
  IdeTestCase,
  MAX_IDE_TESTCASES,
  detectLanguageFromFilename,
  executeBatchIdeRun,
  executeSingleIdeRun,
  extractProblemSampleTestCases,
} from '../utils/liveIdeUtils';

type ProblemContext = {type:'contest'|'practice'|'organization';contest_key?:string;contest_id?:number;name?:string;can_submit:boolean};
const drafts=new Map<string,{language:string;source:string}>();
interface ProblemDetail {
  uid:string;
  group_shortname?:string;
  access_context?:ProblemContext;
  available_contexts?:ProblemContext[];
  requires_context_selection?:boolean;
  code: string;
  name: string;
  description: string;
  input_format?: string;
  output_format?: string;
  constraints?: string;
  notes?: string;
  editorial?: string;
  points: number;
  time_limit: number;
  memory_limit: number;
  is_public: boolean;
  author_id?: number;
  difficulty_rating: number | null;
  difficulty_tier?: string;
  io_method?: string;
  io_input_file?: string;
  io_output_file?: string;
  last_submission?: {
    id: number;
    public_id?: string | null;
    short_id?: string | null;
    language: string;
    source_code: string;
    verdict: string;
    grading_phase?: string | null;
    pretest_passed?: boolean | null;
    include_pretest_points?: boolean | null;
    submitted_at: string;
  } | null;
  pdf_url?: string;
  source?: string;
  license?: string;
  partial_points?: boolean;
  short_circuit?: boolean;
  problem_group?: string;
  problem_types?: string[];
  problem_tags?: string[];
  authors?: string[];
  allowed_languages?: string[];
  is_organization_private?: boolean;
  organization_name?: string;
  is_authenticated?: boolean;
  can_edit?: boolean;
  can_manage_data?: boolean;
  can_manage_translations?: boolean;
  can_rejudge?: boolean;
  can_submit?: boolean;
  is_solved?: boolean;
  lang?: string;
  available_languages?: string[];
  translations?: Record<string, Record<string, string | undefined>>;
  samples?: { input: string; output: string }[];
  contest_banned_until?: string | null;
  contest_ban_reason?: string | null;
}

export const ProblemDetailView: React.FC = () => {
  const { code, key: pathContestKey } = useParams<{ code: string; key?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedContest = (pathContestKey || searchParams.get('contest') || '').trim();
  const { token, user } = useAuth();
  const { siteConfig } = useSiteConfig();
  const { resolvedTheme } = useTheme();
  const { t, lang: globalLang } = useI18n();
  const [problem, setProblem] = useState<ProblemDetail | null>(null);
  const practice=searchParams.get('practice')==='true';
  const contestKey=requestedContest || (problem?.code===code?problem?.access_context?.contest_key:'') || '';
  const draftKey=`${user?.id}:${problem?.uid}`;
  const [isTranslationModalOpen, setIsTranslationModalOpen] = useState(false);
  const [sourceCode, setSourceCode] = useState(
    DEFAULT_CODE_TEMPLATES.CPP14,
  );
  const [language, setLanguage] = useState<string>(user?.default_language || 'CPP14');
  const [loadedFromSubmission, setLoadedFromSubmission] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);
  const [submittedPublicId, setSubmittedPublicId] = useState<string | null>(null);
  const [submittedShortId, setSubmittedShortId] = useState<string | null>(null);
  const [submittedSeed, setSubmittedSeed] = useState<InlineSubmissionInitialSeed | null>(null);
  const isEditorDirtyRef = useRef(false);
  const autoLoadedKeyRef = useRef('');
  const prevProblemAuthKeyRef = useRef('');
  const [apiError, setApiError] = useState<ParsedApiError | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [forbiddenStatus, setForbiddenStatus] = useState<number | null>(null);
  const [forbiddenMessage, setForbiddenMessage] = useState<string | null>(null);
  const [submitBannedUntil, setSubmitBannedUntil] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const { copiedKey: copiedSample, copy: copySample } = useCopyToClipboard(2000);
  const [isCustomTestOpen, setIsCustomTestOpen] = useState<boolean>(true);
  const [splitWorkspace, setSplitWorkspace] = useState<boolean>(false);
  const [splitPct, setSplitPct] = useState<number>(48);
  const [draggingSplit, setDraggingSplit] = useState<boolean>(false);
  const [noJudgesOnline, setNoJudgesOnline] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v2/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { online_judges?: number } | null) => {
        if (!active || !d) return;
        setNoJudgesOnline((d.online_judges ?? 0) === 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const runnerSectionRef = useRef<HTMLDivElement | null>(null);
  const [testcases, setTestcases] = useState<IdeTestCase[]>([
    { id: 'tc-1', name: 'Test 1', input: '', expected: '', isSample: false },
  ]);
  const [activeTestId, setActiveTestId] = useState<string>('tc-1');
  const [resultsByTestId, setResultsByTestId] = useState<Record<string, CaseExecutionResult>>({});
  const [consoleTab, setConsoleTab] = useState<'output' | 'diff' | 'stderr'>('output');
  const [ideRunningMode, setIdeRunningMode] = useState<'single' | 'all' | null>(null);
  const [ideError, setIdeError] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [pdfMathOption, setPdfMathOption] = useState<PdfMathEngineOption>(() =>
    readStoredPdfMathEngine(),
  );

  const preferredLang = (user?.default_language || 'CPP14').toUpperCase();
  const problemAuthKey = `${code || ''}:${requestedContest}:${practice}:${token ? user?.id ?? 'auth' : 'guest'}`;

  const resolveAllowedLanguage = useCallback(
    (candidate: string | undefined | null, allowedRaw?: string[]): string => {
      const upperCandidate = (candidate || preferredLang || 'CPP14').toUpperCase();
      const normalized =
        upperCandidate === 'CPP'
          ? 'CPP14'
          : upperCandidate === 'C'
            ? 'C11'
            : upperCandidate === 'PYTHON3'
              ? 'PY3'
              : upperCandidate === 'PASCAL'
                ? 'PAS'
                : upperCandidate;
      if (!Array.isArray(allowedRaw) || allowedRaw.length === 0) {
        return normalized;
      }
      const allowed = allowedRaw.map((l) => l.toUpperCase());
      if (allowed.includes(normalized)) return normalized;
      if (normalized === 'CPP20' && allowed.includes('CPP14')) return 'CPP20';
      if (normalized === 'C' && allowed.includes('C11')) return 'C';
      const fallback = allowed.includes(preferredLang) ? preferredLang : allowed[0];
      return fallback || normalized;
    },
    [preferredLang],
  );

  const applyProblemData = useCallback(
    (data: ProblemDetail, targetKey: string) => {
      setProblem(data);
      setSubmitBannedUntil(data.contest_banned_until || null);
      setNowMs(Date.now());
      const extracted = extractProblemSampleTestCases(data, t('ide.test_prefix'));
      setTestcases(extracted);
      setActiveTestId(extracted[0]?.id || 'tc-1');
      setResultsByTestId({});
      setIdeError(null);

      const draft=drafts.get(`${user?.id}:${data.uid}`);
      if(draft && !isEditorDirtyRef.current){
        setLanguage(draft.language);
        setSourceCode(draft.source);
        isEditorDirtyRef.current=true;
        setLoadedFromSubmission(false);
      }
      if (!isEditorDirtyRef.current && autoLoadedKeyRef.current !== targetKey) {
        autoLoadedKeyRef.current = targetKey;
        const lastSub = data.last_submission;
        if (lastSub && typeof lastSub.source_code === 'string' && lastSub.source_code.length > 0) {
          const resolvedLang = resolveAllowedLanguage(lastSub.language, data.allowed_languages);
          setLanguage(resolvedLang);
          setSourceCode(lastSub.source_code);
          setLoadedFromSubmission(true);
        } else {
          const resolvedLang = resolveAllowedLanguage(preferredLang, data.allowed_languages);
          setLanguage(resolvedLang);
          setSourceCode(
            DEFAULT_CODE_TEMPLATES[resolvedLang] ?? DEFAULT_CODE_TEMPLATES.CPP14 ?? '',
          );
          setLoadedFromSubmission(false);
        }
      } else if (Array.isArray(data.allowed_languages) && data.allowed_languages.length > 0) {
        setLanguage((prev) => resolveAllowedLanguage(prev, data.allowed_languages));
      }
    },
    [preferredLang, resolveAllowedLanguage, t,user?.id],
  );

  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (ev: MouseEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(32, Math.min(68, Math.round(pct))));
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingSplit]);

  useEffect(() => {
    if (!splitWorkspace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        setSplitWorkspace(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [splitWorkspace]);

  const fetchProblem = useCallback(
    async (targetLang: Language) => {
      if (!code) return;
      setIsForbidden(false);
      setForbiddenStatus(null);
      setForbiddenMessage(null);
      setApiError(null);

      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      try {
        const endpoint = contestKey
          ? `/api/v2/contest/${encodeURIComponent(contestKey)}/problem/${encodeURIComponent(code)}?lang=${targetLang}`
          : `/api/v2/problem/${encodeURIComponent(code)}?lang=${targetLang}`;
        const res = await fetch(endpoint, { headers });
        if (res.status === 403 || res.status === 401) {
          let detail: string | null = null;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (typeof errJson?.error === 'string' && errJson.error.trim()) {
              detail = errJson.error;
            }
          } catch {
            // ignore non-JSON body
          }
          setForbiddenStatus(res.status);
          setForbiddenMessage(detail);
          setIsForbidden(true);
          return;
        }
        const d = await res.json();
        if (!res.ok) {
          setApiError(parseApiError(d, t('auth.invalid_request'), res.status));
          return;
        }
        if (d && d.data) {
          applyProblemData(d.data, problemAuthKey);
        }
      } catch (err) {
        setApiError(parseApiError(null, t('auth.server_error')));
        void reportClientError(token, {
          subsystem: 'problem',
          user_message: t('auth.server_error'),
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [code, token, contestKey, t, applyProblemData, problemAuthKey],
  );

  useEffect(() => {
    if (!code) return;
    if (prevProblemAuthKeyRef.current !== problemAuthKey) {
      prevProblemAuthKeyRef.current = problemAuthKey;
      isEditorDirtyRef.current = false;
      autoLoadedKeyRef.current = '';
      setLoadedFromSubmission(false);
      setUploadedFileName(null);
    }
    let active = true;
    const controller=new AbortController();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const endpoint = requestedContest
      ? `/api/v2/contest/${encodeURIComponent(requestedContest)}/problem/${encodeURIComponent(code)}?lang=${globalLang}`
      : `/api/v2/problem/${encodeURIComponent(code)}?lang=${globalLang}&practice=${practice}`;
    fetch(endpoint, { headers,signal:controller.signal })
      .then(async (res) => {
        if (!active) return null;
        if (res.status === 403 || res.status === 401) {
          let detail: string | null = null;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (typeof errJson?.error === 'string' && errJson.error.trim()) {
              detail = errJson.error;
            }
          } catch {
            // ignore non-JSON body
          }
          if (active) {
            setForbiddenStatus(res.status);
            setForbiddenMessage(detail);
            setIsForbidden(true);
          }
          return null;
        }
        if (!res.ok) {
          let errPayload: unknown = null;
          try {
            errPayload = await res.json();
          } catch {
            // ignore non-JSON body
          }
          if (active) {
            setApiError(parseApiError(errPayload, t('auth.invalid_request'), res.status));
          }
          return null;
        }
        return res.json();
      })
      .then((d) => {
        if (!active || !d?.data) return;
        setIsForbidden(false);
        setForbiddenStatus(null);
        setForbiddenMessage(null);
        setApiError(null);
        applyProblemData(d.data, problemAuthKey);
      })
      .catch((err) => {
        if (active) {
          setApiError(parseApiError(null, t('auth.server_error')));
          void reportClientError(token, {
            subsystem: 'problem',
            user_message: t('auth.server_error'),
            detail: err instanceof Error ? err.message : String(err),
          });
        }
      });

    return () => {
      active = false;controller.abort();
    };
  }, [code, token, globalLang, requestedContest, practice,t, applyProblemData, problemAuthKey]);

  const canEditProblem = Boolean(token && user && problem?.can_edit === true);
  const canManageData = Boolean(token && user && (problem?.can_manage_data ?? problem?.can_edit));
  const canTranslate = Boolean(
    token &&
      user &&
      (problem?.can_manage_translations ||
        problem?.can_edit ||
        hasAnyEffectivePermission(user, ['edit_all_problem', 'edit_own_problem']) ||
        (problem && problem.author_id === user.id)),
  );
  const effectiveBanUntil = submitBannedUntil || problem?.contest_banned_until || null;
  const isContestBanned = Boolean(
    contestKey &&
      effectiveBanUntil &&
      (new Date(effectiveBanUntil).getTime() > nowMs || problem?.can_submit === false),
  );
  const canSubmit = Boolean(token && user && problem && !problem.requires_context_selection && problem?.can_submit !== false && !isContestBanned);

  const handleResetToTemplate = () => {
    const tmpl = DEFAULT_CODE_TEMPLATES[language] ?? DEFAULT_CODE_TEMPLATES.CPP14 ?? '';
    drafts.delete(draftKey);setSourceCode(tmpl);
    isEditorDirtyRef.current = false;
    setLoadedFromSubmission(false);
    setUploadedFileName(null);
  };

  const handleLoadSolutionFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        isEditorDirtyRef.current = true;
        setLoadedFromSubmission(false);
        drafts.set(draftKey,{language,source:reader.result});setSourceCode(reader.result);
        setUploadedFileName(file.name);
        const detected = detectLanguageFromFilename(file.name);
        if (detected) setLanguage(detected);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !code || !sourceCode.trim()) return;
    setSubmitting(true);
    setSubmittedId(null);
    setSubmittedPublicId(null);
    setSubmittedShortId(null);
    setSubmittedSeed(null);
    setApiError(null);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      const submitEndpoint = contestKey
        ? `/api/v2/contest/${encodeURIComponent(contestKey)}/problem/${encodeURIComponent(code)}/submit`
        : `/api/v2/problem/${encodeURIComponent(code)}/submit`;

      const res = await fetch(submitEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language,
          problem_uid:problem?.uid,
          contest_id:problem?.access_context?.contest_id,
          practice:!contestKey,
          source_code: sourceCode,
          async: true,
        }),
      });

      const data = await res.json();
      if (res.ok && data.submission_id) {
        drafts.delete(draftKey);
        const pubId = typeof data.public_id === 'string' ? data.public_id : null;
        const shortId = typeof data.short_id === 'string' ? data.short_id : null;
        setSubmittedSeed({
          public_id: pubId,
          short_id: shortId,
          problem_code: code,
          status: data.status,
          result: data.result,
          verdict: data.verdict,
          grading_phase: data.grading_phase,
          pretest_passed: data.pretest_passed,
          include_pretest_points: data.include_pretest_points,
          is_virtual: data.is_virtual,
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
        setLoadedFromSubmission(true);
        isEditorDirtyRef.current = false;
        setProblem((prev) =>
          prev
            ? {
                ...prev,
                last_submission: {
                  id: data.submission_id,
                  public_id: pubId,
                  short_id: shortId,
                  language,
                  source_code: sourceCode,
                  verdict: String(data.verdict || 'QU'),
                  grading_phase: data.grading_phase,
                  pretest_passed: data.pretest_passed,
                  include_pretest_points: data.include_pretest_points,
                  submitted_at: new Date().toISOString(),
                },
              }
            : prev,
        );
      } else {
        if (typeof data.banned_until === 'string' && data.banned_until) {
          setSubmitBannedUntil(data.banned_until);
          setNowMs(Date.now());
        }
        setApiError(parseApiError(data, t('auth.invalid_request'), res.status));
      }
    } catch (err) {
      setApiError(parseApiError(null, t('auth.server_error')));
      void reportClientError(token, {
        subsystem: 'submission',
        user_message: t('auth.server_error'),
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalAccepted = useCallback(() => {
    setProblem((prev) => (prev ? { ...prev, is_solved: true } : prev));
    void queryClient.invalidateQueries({ queryKey: ['submissions'] });
    void queryClient.invalidateQueries({ queryKey: ['problems'] });
    void queryClient.invalidateQueries({ queryKey: ['profile'] });
    if (!code) return;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const refreshEndpoint = contestKey
      ? `/api/v2/contest/${encodeURIComponent(contestKey)}/problem/${encodeURIComponent(code)}?lang=${globalLang}`
      : `/api/v2/problem/${encodeURIComponent(code)}?lang=${globalLang}`;
    void fetch(refreshEndpoint, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d?.data) {
          setProblem((prev) =>
            prev ? { ...prev, is_solved: Boolean(d.data.is_solved) } : d.data,
          );
        }
      })
      .catch(() => {});
  }, [code, contestKey, globalLang, token]);

  const activeTest = useMemo(
    () => testcases.find((tc) => tc.id === activeTestId) || testcases[0],
    [testcases, activeTestId],
  );

  const problemSampleCases = useMemo(
    () => extractProblemSampleTestCases(problem, t('ide.test_prefix')),
    [problem, t],
  );
  const hasRealSamples = useMemo(
    () => problemSampleCases.some((tc) => Boolean(tc.isSample)),
    [problemSampleCases],
  );

  const handleRestoreSamples = useCallback(() => {
    setTestcases(problemSampleCases);
    if (problemSampleCases[0]) {
      setActiveTestId(problemSampleCases[0].id);
    }
    setResultsByTestId({});
    setIdeError(null);
  }, [problemSampleCases]);

  const handleTrySampleInLiveIde = useCallback(
    (sampleIn: string, sampleOut: string) => {
      setIsCustomTestOpen(true);
      setTestcases((prev) => {
        const existing = prev.find(
          (tc) => tc.input === sampleIn && tc.expected === sampleOut,
        );
        if (existing) {
          setActiveTestId(existing.id);
          return prev;
        }
        const tcId = `sample-${Date.now()}`;
        const label = `${t('ide.test_prefix')} ${
          prev.length === 1 && !prev[0].input && !prev[0].expected ? 1 : prev.length + 1
        }`;
        if (prev.length === 1 && !prev[0].input && !prev[0].expected) {
          setActiveTestId(tcId);
          return [{ id: tcId, name: label, input: sampleIn, expected: sampleOut, isSample: true }];
        }
        const nextList = prev.length >= MAX_IDE_TESTCASES ? prev.slice(0, MAX_IDE_TESTCASES - 1) : prev;
        setActiveTestId(tcId);
        return [...nextList, { id: tcId, name: label, input: sampleIn, expected: sampleOut, isSample: true }];
      });
      setTimeout(() => {
        runnerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    },
    [t],
  );

  const handleOpenFullLiveIde = useCallback(() => {
    try {
      localStorage.setItem(
        LIVEIDE_HANDOFF_STORAGE_KEY,
        JSON.stringify({
          code: sourceCode,
          language,
          testcases,
          activeTestId,
          problem_code: problem?.code || code || undefined,
          ts: Date.now(),
        }),
      );
    } catch {
      // ignore storage errors
    }
    navigate('/liveide');
  }, [activeTestId, code, language, navigate, problem, sourceCode, testcases]);

  const handleRunActiveTest = useCallback(async () => {
    if (!code || !sourceCode.trim() || !token || !activeTest) return;
    setIdeRunningMode('single');
    setIdeError(null);
    try {
      const outcome = await executeSingleIdeRun({
        token,
        language,
        code: sourceCode,
        activeTest,
        problemCode: code,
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
  }, [activeTest, code, language, sourceCode, t, token]);

  const handleRunAllTests = useCallback(async () => {
    if (!code || !sourceCode.trim() || !token || testcases.length === 0) return;
    setIdeRunningMode('all');
    setIdeError(null);
    try {
      const outcome = await executeBatchIdeRun({
        token,
        language,
        code: sourceCode,
        testcases,
        problemCode: code,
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
  }, [activeTest, code, language, sourceCode, t, testcases, token]);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "'") {
        e.preventDefault();
        void handleRunActiveTest();
      }
    };
    const onRunEvent = () => {
      void handleRunActiveTest();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('tyyoj:problem-run-active', onRunEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('tyyoj:problem-run-active', onRunEvent);
    };
  }, [handleRunActiveTest]);

  const editorExtensions = useMemo(() => {
    const exts = [];
    if (language.startsWith('PY')) {
      exts.push(python());
    } else if (language.startsWith('CPP') || language.startsWith('C')) {
      exts.push(cpp());
    }
    exts.push(
      keymap.of([
        {
          key: "Ctrl-'",
          mac: "Cmd-'",
          run: () => {
            window.dispatchEvent(new CustomEvent('tyyoj:problem-run-active'));
            return true;
          },
        },
      ]),
    );
    return exts;
  }, [language]);

  const handleCopySample = (text: string, id: string) => {
    void copySample(text, id);
  };

  if (isForbidden) {
    return (
      <div className="max-w-2xl mx-auto py-14 px-4 text-center">
        <div className="rounded-3xl tyyoj-glass p-8 space-y-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-500/12 text-pink-600 dark:text-pink-400">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="font-display-page text-slate-900 dark:text-white">
            {contestKey ? t('problem.contest_forbidden_title') : t('problem.private_title')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {contestKey
              ? forbiddenMessage || t('problem.contest_forbidden_desc')
              : t('problem.private_desc')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {contestKey && (
              <Link to={`/contest/${contestKey}`} className="tyyoj-btn-primary">
                <ArrowLeft className="w-4 h-4" />
                <span>{t('problem.back_to_contest')}</span>
              </Link>
            )}
            {(!token || forbiddenStatus === 401) && (
              <Link to="/login" className="tyyoj-btn-secondary">
                {t('auth.signin')}
              </Link>
            )}
            <Link
              to="/problems"
              className={contestKey ? 'tyyoj-btn-secondary' : 'tyyoj-btn-primary'}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('problem.return_problems')}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!problem) {
    return (
      <div className="py-12 text-center text-slate-600 dark:text-slate-400">
        {t('problem.loading_details')}{' '}
        <span className="font-mono text-pink-600 dark:text-pink-300">{code}</span>...
      </div>
    );
  }

  const isValidPdfUrl = (url?: string): url is string => {
    if (!url) return false;
    const trimmed = url.trim();
    return (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/media/')
    );
  };

  const hasValidPdf = isValidPdfUrl(problem.pdf_url);

  const handleExportProblemPdf = async () => {
    if (exportingPdf) return;
    const {
      code,
      name,
      points,
      time_limit,
      memory_limit,
      io_method,
      io_input_file,
      io_output_file,
      description,
      input_format,
      output_format,
      constraints,
      notes,
      samples,
      pdf_url,
    } = problem;
    const hasStatementContent = Boolean(
      description?.trim() ||
        input_format?.trim() ||
        output_format?.trim() ||
        constraints?.trim() ||
        notes?.trim() ||
        (samples && samples.length > 0),
    );
    if (!hasStatementContent && hasValidPdf) {
      window.open(pdf_url, '_blank', 'noopener,noreferrer');
      return;
    }

    setExportingPdf(true);
    const activeMathEngine = resolveEffectiveMathEngine({
      userEngine: user?.math_engine,
      defaultEngine: siteConfig.default_math_engine,
    });
    const pdfMathEngine = resolvePdfMathEngine(pdfMathOption, activeMathEngine);
    try {
      await exportProblemToPdf(
        {
          code,
          name,
          points,
          time_limit,
          memory_limit,
          io_method,
          io_input_file,
          io_output_file,
          statement: description,
          input_format,
          output_format,
          constraints,
          notes,
          samples,
          pdf_url,
        },
        globalLang === 'en' ? 'en' : 'vi',
        { mathEngine: pdfMathEngine },
      );
    } catch (err) {
      setApiError(parseApiError({ message: err instanceof Error ? err.message : t('problem.export_pdf_err') }, t('problem.export_pdf_err')));
    } finally {
      setExportingPdf(false);
    }
  };

  const ALL_LANGUAGE_OPTIONS = [
    { value: 'CPP14', label: 'C++14 (GCC 14)' },
    { value: 'C11', label: 'C11 (GCC 14)' },
    { value: 'PAS', label: 'Free Pascal (.pas)' },
    { value: 'PP', label: 'Free Pascal (.pp)' },
    { value: 'PY3', label: 'Python 3 (3.13)' },
    { value: 'JAVA', label: 'Java 21 (OpenJDK)' },
    { value: 'CPP20', label: 'C++20 (GCC 14)' },
    { value: 'C', label: 'C (GCC 14)' },
  ];

  const allowedLangsSet =
    problem.allowed_languages && problem.allowed_languages.length > 0
      ? new Set(problem.allowed_languages.map((l) => l.toUpperCase()))
      : null;

  const displayedLanguageOptions = allowedLangsSet
    ? ALL_LANGUAGE_OPTIONS.filter(
        (opt) =>
          allowedLangsSet.has(opt.value) ||
          (opt.value === 'CPP20' && allowedLangsSet.has('CPP14')) ||
          (opt.value === 'C' && allowedLangsSet.has('C11')),
      )
    : ALL_LANGUAGE_OPTIONS;

  const statementSections = (
    <div className="min-w-0 space-y-6">
      {/* Editorial Problem Header */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-3.5">
        <h1 className="font-display-page text-slate-900 dark:text-white">
          {problem.name}
        </h1>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums-meta text-slate-600 dark:text-slate-300">
          <DifficultyRatingBadge rating={problem.difficulty_rating} showTier />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tyyoj-glass-subtle">
            <Clock className="w-3.5 h-3.5 text-sky-500" />
            {problem.time_limit}s
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tyyoj-glass-subtle">
            <HardDrive className="w-3.5 h-3.5 text-purple-500" />
            {Math.round(problem.memory_limit / 1024)}MB
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-500/25 text-amber-700 dark:text-amber-300 font-semibold">
            <Award className="w-3.5 h-3.5" />
            {problem.points} {t('problems.points')}
          </span>
          {problem.is_solved && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-sans font-semibold">
              <Check className="w-3.5 h-3.5" />
              {t('problem.solved_badge')}
            </span>
          )}
          {!problem.is_public && (
            <span className="px-2 py-0.5 rounded bg-pink-500/12 border border-pink-500/25 text-pink-700 dark:text-pink-300 font-sans font-medium text-[11px]">
              {t('problems.private_badge')}
            </span>
          )}
          {problem.is_organization_private && problem.organization_name && (
            <span className="px-2 py-0.5 rounded bg-indigo-500/12 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-sans font-medium text-[11px]">
              {t('problems.org_badge')}: {problem.organization_name}
            </span>
          )}
        </div>

        {/* Input / Output Method Format Strip */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Terminal className="w-3.5 h-3.5 text-pink-500" />
            {t('problem.io_format')}:
          </span>
          {problem.io_method === 'file' && (problem.io_input_file || problem.io_output_file) ? (
            <div className="flex flex-wrap items-center gap-2">
              {problem.io_input_file && (
                <button
                  type="button"
                  onClick={() => handleCopySample(problem.io_input_file || '', 'io-input-file')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tyyoj-glass-subtle border border-pink-500/25 font-mono text-xs text-slate-800 dark:text-slate-100 hover:border-pink-400/60 transition cursor-pointer"
                  title={t('ide.copy')}
                >
                  <span className="text-[10px] font-sans uppercase text-slate-500 dark:text-slate-400">IN:</span>
                  <span className="font-semibold text-pink-700 dark:text-pink-300">{problem.io_input_file}</span>
                  {copiedSample === 'io-input-file' ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-70" />
                  )}
                </button>
              )}
              {problem.io_output_file && (
                <button
                  type="button"
                  onClick={() => handleCopySample(problem.io_output_file || '', 'io-output-file')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tyyoj-glass-subtle border border-indigo-500/25 font-mono text-xs text-slate-800 dark:text-slate-100 hover:border-indigo-400/60 transition cursor-pointer"
                  title={t('ide.copy')}
                >
                  <span className="text-[10px] font-sans uppercase text-slate-500 dark:text-slate-400">OUT:</span>
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">{problem.io_output_file}</span>
                  {copiedSample === 'io-output-file' ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-70" />
                  )}
                </button>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg tyyoj-glass-subtle font-mono text-xs text-slate-700 dark:text-slate-200">
              {t('problem.io_standard_pill')}
            </span>
          )}
        </div>

        {token && problem.available_contexts && problem.available_contexts.length>0 && <label className="flex flex-wrap items-center gap-2 text-sm my-3">
          {globalLang==='vi'?'Nộp bài cho':'Submit to'}
          <select className="tyyoj-input max-w-full" required value={problem.requires_context_selection?'':contestKey||'@practice'}
            onChange={e=>navigate('/problem/'+code+(e.target.value==='@practice'?'?practice=true':'?contest='+encodeURIComponent(e.target.value)))}>
            <option value="" disabled>{globalLang==='vi'?'Chọn kỳ thi':'Select contest'}</option>
            {problem.available_contexts.map(ctx=><option key={ctx.contest_id??'practice'} value={ctx.contest_key||'@practice'}>{ctx.name || (globalLang==='vi'?'Luyện tập':'Practice')}{ctx.can_submit?'':globalLang==='vi'?' · Chỉ xem':' · View only'}</option>)}
          </select>
        </label>}
        {(Boolean(problem.authors?.length) ||
          Boolean(problem.problem_group) ||
          Boolean(problem.problem_types?.length) ||
          Boolean(problem.problem_tags?.length) ||
          Boolean(problem.source) ||
          Boolean(problem.license)) && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
            {problem.authors && problem.authors.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg tyyoj-glass-subtle font-medium">
                <Users className="w-3 h-3 text-emerald-500" />
                {t('problem.author')}: {problem.authors.join(', ')}
              </span>
            )}
            {problem.problem_group && (
              <span className="px-2.5 py-1 rounded-lg tyyoj-glass-subtle font-mono">
                {t('problem.group')}: {problem.group_shortname?<Link className="underline" to={'/problems?group='+problem.group_shortname}>{problem.problem_group}</Link>:problem.problem_group}
              </span>
            )}
            {problem.source && (
              <span className="px-2.5 py-1 rounded-lg tyyoj-glass-subtle">
                {t('problem.source')}: {problem.source}
              </span>
            )}
            {problem.license && (
              <span className="px-2.5 py-1 rounded-lg tyyoj-glass-subtle font-mono">
                {problem.license}
              </span>
            )}
            {problem.problem_types?.map((pt) => (
              <span
                key={pt}
                className="px-2.5 py-0.5 rounded-full bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 font-mono font-semibold"
              >
                {pt}
              </span>
            ))}
            {problem.problem_tags?.map((tg) => (
              <span
                key={tg}
                className="inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full tyyoj-glass-subtle font-mono"
              >
                <Tag className="w-2.5 h-2.5" />
                {tg}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-6">
        {/* Embedded PDF Statement Viewer directly above Problem Description when pdf_url is set */}
        {hasValidPdf && (
          <div className="tyyoj-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-900/10 dark:border-white/10">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <FileText className="w-4 h-4 text-pink-500" />
                <span>{t('problem.pdf_statement')}</span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <a
                  href={problem.pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tyyoj-btn-secondary px-2.5 py-1 min-h-[30px] text-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {t('problem.open_pdf')}
                </a>
                <a
                  href={problem.pdf_url}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tyyoj-btn-primary px-2.5 py-1 min-h-[30px] text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t('problem.download_pdf')}
                </a>
              </div>
            </div>
            <iframe
              src={problem.pdf_url}
              title={problem.name}
              className="w-full h-[760px] rounded-xl border border-slate-200 dark:border-white/10 bg-white"
            />
          </div>
        )}

        <div className="tyyoj-glass rounded-2xl p-6 sm:p-7 min-w-0">
          <MathMarkdown
            content={problem.description}
            problemCode={problem.code}
            defaultLanguage={language}
            onTrySample={handleTrySampleInLiveIde}
          />
        </div>

        {(problem.input_format || problem.output_format) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {problem.input_format && (
              <div className="tyyoj-glass rounded-2xl p-5 space-y-2 min-w-0">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-pink-500" />
                  {t('problem.input')}
                </h4>
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  <MathMarkdown
                    content={problem.input_format}
                    problemCode={problem.code}
                    defaultLanguage={language}
                    onTrySample={handleTrySampleInLiveIde}
                  />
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
                  <MathMarkdown
                    content={problem.output_format}
                    problemCode={problem.code}
                    defaultLanguage={language}
                    onTrySample={handleTrySampleInLiveIde}
                  />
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
              <MathMarkdown
                content={problem.constraints}
                problemCode={problem.code}
                defaultLanguage={language}
                onTrySample={handleTrySampleInLiveIde}
              />
            </div>
          </div>
        )}

        <section
          className="rounded-xl bg-white/82 dark:bg-[#0f1420]/80 backdrop-blur-md border border-slate-900/10 dark:border-white/10 shadow-sm dark:shadow-[0_14px_40px_-14px_rgba(2,6,23,0.72)] p-5 space-y-4 min-w-0"
          data-sample-io="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
            <h2 className="font-display font-medium text-[1.35rem] sm:text-[1.6rem] tracking-[-0.015em] leading-[1.15] text-slate-900 dark:text-white">
              {t('problem.samples')}
            </h2>
            {problem.samples && problem.samples.length === 1 && (
              <button
                type="button"
                onClick={() =>
                  handleTrySampleInLiveIde(
                    problem.samples![0].input,
                    problem.samples![0].output,
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-pink-500/12 hover:bg-pink-500/20 text-pink-700 dark:text-pink-300 border border-pink-500/25 transition cursor-pointer"
              >
                <Terminal className="w-3 h-3 shrink-0" />
                <span>{t('markdown.run_in_liveide')}</span>
              </button>
            )}
          </div>

          {!problem.samples || problem.samples.length === 0 ? (
            <div className="rounded-xl bg-slate-900/[0.035] dark:bg-[#070b14]/50 border border-slate-900/10 dark:border-white/10 p-4 text-xs text-slate-500 dark:text-slate-400">
              {t('problem.no_samples')}
            </div>
          ) : (
            <div className="space-y-5">
              {problem.samples.map((sample, idx) => {
                const isMulti = (problem.samples?.length ?? 0) > 1;
                const pairs = [
                  {
                    id: `sample-in-${idx}`,
                    label: t('problem.sample_input'),
                    value: sample.input,
                  },
                  {
                    id: `sample-out-${idx}`,
                    label: t('problem.sample_output'),
                    value: sample.output,
                  },
                ];

                return (
                  <div
                    key={idx}
                    className={
                      isMulti && idx > 0
                        ? 'pt-4 border-t border-slate-900/10 dark:border-white/10 space-y-3'
                        : 'space-y-3'
                    }
                  >
                    {isMulti && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display font-medium text-base tracking-[-0.015em] text-slate-800 dark:text-slate-100">
                          {t('problem.sample_case')} {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTrySampleInLiveIde(sample.input, sample.output)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-pink-500/12 hover:bg-pink-500/20 text-pink-700 dark:text-pink-300 border border-pink-500/25 transition cursor-pointer"
                        >
                          <Terminal className="w-3 h-3 shrink-0" />
                          <span>{t('markdown.run_in_liveide')}</span>
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {pairs.map((side) => (
                        <div
                          key={side.id}
                          className="rounded-xl bg-slate-900/[0.035] dark:bg-[#070b14]/50 border border-slate-900/10 dark:border-white/10 p-4 min-w-0"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                              {side.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySample(side.value, side.id)}
                              className="text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
                              title={t('ide.copy')}
                            >
                              {copiedSample === side.id ? (
                                <Check className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          <pre className="font-mono text-sm text-slate-900 dark:text-slate-100 bg-white/80 dark:bg-[#070b14]/85 border border-slate-900/10 dark:border-white/10 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap">
                            {side.value || t('problem.empty_sample')}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {problem.notes && (
          <div className="tyyoj-glass rounded-2xl p-5 space-y-2 min-w-0">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('translations.notes')}
            </h4>
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <MathMarkdown
                content={problem.notes}
                problemCode={problem.code}
                defaultLanguage={language}
                onTrySample={handleTrySampleInLiveIde}
              />
            </div>
          </div>
        )}

        {problem.editorial && (
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 backdrop-blur-md p-5 space-y-2 min-w-0">
            <h4 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-amber-500" />
              {t('problem.editorial')}
            </h4>
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <MathMarkdown
                content={problem.editorial}
                problemCode={problem.code}
                defaultLanguage={language}
                onTrySample={handleTrySampleInLiveIde}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const editorAndSubmitPanel = (
    <div className="min-w-0 w-full space-y-5">
      <div className="rounded-2xl tyyoj-glass p-4 sm:p-5 space-y-4 min-w-0 overflow-x-clip">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
            <Send className="w-4 h-4 text-pink-500 dark:text-pink-400 shrink-0" />
            <span className="truncate">{t('problem.submit')}</span>
          </h3>
          <button
            type="button"
            onClick={() => setSplitWorkspace((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 hover:bg-pink-500/20 transition cursor-pointer shrink-0"
          >
            {splitWorkspace ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{t('problem.exit_split')}</span>
              </>
            ) : (
              <>
                <Columns2 className="w-3.5 h-3.5" />
                <span>{t('problem.code_here')}</span>
              </>
            )}
          </button>
        </div>

        {submittedId && (
          <InlineSubmissionStatusCard
            key={submittedPublicId || submittedId}
            submissionId={submittedId}
            publicId={submittedPublicId}
            shortId={submittedShortId}
            problemCode={problem.code}
            problemPoints={problem.points}
            initialSeed={submittedSeed}
            onFinalAccepted={handleFinalAccepted}
          />
        )}

        {isContestBanned && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <Ban className="w-4 h-4 shrink-0" />
              <span>{t('problem.contest_banned_title')}</span>
            </div>
            {problem.contest_ban_reason && <p className="opacity-90">{problem.contest_ban_reason}</p>}
            {effectiveBanUntil && (
              <p className="font-mono text-[11px]">
                {t('problem.contest_banned_until')}: {formatDateTime(effectiveBanUntil)}
              </p>
            )}
          </div>
        )}

        <ApiErrorAlert
          error={apiError}
          isAdmin={isGlobalAdmin(user)}
          onDismiss={() => setApiError(null)}
        />

        {!token && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
            {t('problem.guest_notice')}{' '}
            <Link to="/login" className="underline font-bold">
              {t('problem.guest_signin_link')}
            </Link>{' '}
            {t('problem.guest_after')}
          </div>
        )}

        {noJudgesOnline && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>{t('problem.no_judge_notice')}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Language Picker */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('problem.language')}
              </label>
              <button
                type="button"
                onClick={handleResetToTemplate}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition cursor-pointer"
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
                if (!isEditorDirtyRef.current && !loadedFromSubmission) {
                  setSourceCode(
                    DEFAULT_CODE_TEMPLATES[nextLang] ?? DEFAULT_CODE_TEMPLATES.CPP14 ?? '',
                  );
                }
              }}
              className="w-full tyyoj-select"
            >
              {displayedLanguageOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Drag-and-drop File Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleLoadSolutionFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-w-0 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-white/40 dark:bg-white/5 hover:border-pink-400/70 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 cursor-pointer transition overflow-hidden"
          >
            <span className="inline-flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
              <Upload className="w-3.5 h-3.5 text-pink-500 shrink-0" />
              <span className="truncate">
                {uploadedFileName
                  ? `${t('problem.drop_file_loaded')}: ${uploadedFileName}`
                  : t('problem.drop_file_title')}
              </span>
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".cpp,.cc,.cxx,.c,.py,.pas,.pp,.java,.txt"
              className="hidden"
              onChange={(e) => handleLoadSolutionFile(e.target.files?.[0])}
            />
          </div>

          {/* Code Editor */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('problem.source_code')}
              </label>
              {loadedFromSubmission && (
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  {t('problem.loaded_last_submission')}
                </span>
              )}
            </div>
            <div className="w-full min-w-0 rounded-xl overflow-hidden border border-slate-300/80 dark:border-white/15 text-sm">
              <CodeMirror
                value={sourceCode}
                height={splitWorkspace ? '380px' : '260px'}
                theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
                extensions={editorExtensions}
                onCreateEditor={(view) => {
                  editorViewRef.current = view;
                }}
                onChange={(val) => {
                  isEditorDirtyRef.current = true;
                  drafts.set(draftKey,{language,source:val});setSourceCode(val);
                }}
              />
            </div>
          </div>

          <div className="flex flex-col xl:flex-row gap-2 min-w-0">
            <button
              type="submit"
              disabled={submitting || !sourceCode.trim() || !canSubmit}
              className="flex-1 min-w-0 tyyoj-btn-primary"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {submitting
                  ? t('problem.submitting')
                  : !token
                    ? t('auth.signin')
                    : !canSubmit
                      ? t('auth.forbidden_title')
                      : t('problem.submit_button')}
              </span>
            </button>
            <Link to="/submissions" className="tyyoj-btn-secondary text-xs min-w-0 justify-center">
              <ListChecks className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('problem.open_submit_tab')}</span>
            </Link>
          </div>
        </form>

        {/* Unified Multi-Testcase Custom Test Runner */}
        <div
          id="problem-ide-runner"
          ref={runnerSectionRef}
          className="pt-4 border-t border-slate-900/10 dark:border-white/10 min-w-0"
        >
          <div
            onClick={() => setIsCustomTestOpen(!isCustomTestOpen)}
            className="flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none py-1 min-w-0"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white min-w-0">
              <Terminal className="w-4 h-4 text-pink-500 shrink-0" />
              <span className="truncate">{t('ide.custom_test')}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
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
                  setTestcases((prev) => prev.map((tc) => (tc.id === id ? { ...tc, ...patch } : tc)))
                }
                onAddTest={() => {
                  if (testcases.length >= MAX_IDE_TESTCASES) return;
                  const newId = `tc-${Date.now()}`;
                  const nextIdx = testcases.length + 1;
                  setTestcases((prev) => [
                    ...prev,
                    { id: newId, name: `${t('ide.test_prefix')} ${nextIdx}`, input: '', expected: '', isSample: false },
                  ]);
                  setActiveTestId(newId);
                }}
                onDeleteTest={(tcId) => {
                  if (testcases.length <= 1) return;
                  const next = testcases.filter((tc) => tc.id !== tcId);
                  setTestcases(next);
                  if (activeTestId === tcId && next[0]) {
                    setActiveTestId(next[0].id);
                  }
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
                onOpenFullIde={handleOpenFullLiveIde}
                showExecutionBar
                compact={!splitWorkspace}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 py-4 sm:py-6">
      {/* Breadcrumb Bar + Author Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 min-w-0 text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Link to="/" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('problem.breadcrumb_home')}
          </Link>
          <span>/</span>
          <Link to="/problems" className="hover:text-pink-600 dark:hover:text-pink-300 transition">
            {t('problem.breadcrumb_problems')}
          </Link>
          <span>/</span>
          <span className="text-slate-900 dark:text-white font-bold">{problem.code}</span>
          {contestKey && (
            <Link
              to={`/contest/${contestKey}`}
              className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-bold hover:bg-amber-500/20 transition"
            >
              {t('problem.contest_mode')}: {contestKey}
            </Link>
          )}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-pink-500/25 bg-white/70 dark:bg-slate-900/60 px-2 py-0.5 min-h-[32px]">
            <select
              aria-label={t('pdf.math_engine_label')}
              data-testid="problem-pdf-math-select"
              value={pdfMathOption}
              onChange={(e) => {
                const next = e.target.value as PdfMathEngineOption;
                setPdfMathOption(next);
                writeStoredPdfMathEngine(next);
              }}
              className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="auto" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_auto')}</option>
              <option value="katex" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_katex')}</option>
              <option value="mathjax" className="bg-white dark:bg-slate-900">{t('pdf.math_engine_mathjax')}</option>
            </select>
          </div>
          <button
            type="button"
            data-testid="problem-export-pdf-btn"
            onClick={() => void handleExportProblemPdf()}
            disabled={exportingPdf}
            className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] text-xs font-semibold border border-pink-500/25 hover:border-pink-400/60 disabled:opacity-60 cursor-pointer"
          >
            {exportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-500" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-pink-500" />
            )}
            <span>{exportingPdf ? t('problem.export_pdf_loading') : t('problem.export_pdf')}</span>
          </button>
          {canEditProblem && problem && (
            <Link
              to={`/admin/problems/${encodeURIComponent(problem.code)}`}
              data-testid="problem-edit-btn"
              className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] text-xs font-semibold border border-pink-500/30 dark:border-pink-400/30 text-pink-700 dark:text-pink-300 hover:border-pink-400/70 transition"
            >
              <Pencil className="w-3.5 h-3.5 text-pink-500 shrink-0" />
              <span>{t('problem.edit_btn')}</span>
            </Link>
          )}
          {canManageData && problem && (
            <Link
              to={`/admin/problems/${problem.code}/data`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
            >
              {t('admin.edit_data')}
            </Link>
          )}
          {canTranslate && (
            <button
              type="button"
              onClick={() => setIsTranslationModalOpen(true)}
              className="tyyoj-btn-secondary px-3 py-1.5 min-h-[32px] text-xs"
            >
              <Globe className="w-3.5 h-3.5 text-pink-500" />
              <span>{t('translations.manage')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Standard 12-Col + Optional Portaled Full-Viewport Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-8 min-w-0">{statementSections}</div>
        <div className="lg:col-span-4 min-w-0 lg:sticky lg:top-16">{editorAndSubmitPanel}</div>
      </div>

      {splitWorkspace && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${problem.code} — ${t('problem.code_here')}`}
            className="fixed inset-0 z-[60] flex p-2 sm:p-4"
          >
            <div
              aria-hidden="true"
              onMouseDown={() => setSplitWorkspace(false)}
              className="absolute inset-0 z-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm"
            />
            <div className="relative z-10 w-full h-full flex flex-col rounded-2xl tyyoj-glass-modal overflow-hidden shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Columns2 className="w-4 h-4 text-pink-500 shrink-0" />
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-pink-500/12 text-pink-700 dark:text-pink-300 shrink-0">
                    {problem.code}
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {problem.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSplitWorkspace(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 hover:bg-pink-500/20 transition cursor-pointer shrink-0"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>{t('problem.exit_split')}</span>
                </button>
              </div>

              <div
                ref={splitContainerRef}
                className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 lg:gap-0 p-3 sm:p-4 overflow-hidden"
              >
                <div
                  className="min-w-0 min-h-0 flex-1 lg:flex-none lg:basis-[var(--prob-split)] lg:grow-0 lg:shrink-0 overflow-y-auto lg:pr-3"
                  style={{ ['--prob-split' as string]: `${splitPct}%` }}
                >
                  {statementSections}
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onMouseDown={() => setDraggingSplit(true)}
                  className="hidden lg:flex w-3 shrink-0 items-center justify-center cursor-col-resize group"
                >
                  <div className="w-1 h-24 rounded-full bg-slate-300 dark:bg-white/15 group-hover:bg-pink-400 transition" />
                </div>
                <div className="flex-1 min-w-0 min-h-0 overflow-y-auto lg:pl-3">
                  {editorAndSubmitPanel}
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {code && (
        <TranslationModal
          isOpen={isTranslationModalOpen}
          onClose={() => setIsTranslationModalOpen(false)}
          entityType="problem"
          entityId={code}
          initialLang={globalLang}
          existingTranslations={problem.translations}
          onSuccess={() => fetchProblem(globalLang)}
        />
      )}
    </div>
  );
};
