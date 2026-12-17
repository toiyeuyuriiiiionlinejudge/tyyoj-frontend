/**
 * @file Full-viewport Scenic Twilight Glass Live IDE Workbench (`/liveide`):
 * Multi-tab persisted scratchpads, resizable horizontal/vertical split panes,
 * starter templates, file upload/download, Ctrl+' shortcut, multi-testcase batch
 * runner (up to 10 cases), line-by-line diff viewer, and clickable compiler errors.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { indentUnit } from '@codemirror/language';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Cloud,
  Columns2,
  Download,
  FileCode2,
  ListChecks,
  Loader2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Rows2,
  Save,
  SlidersHorizontal,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import {
  CloudFileDetail,
  CloudFileSummary,
  CloudQuota,
  IdeCloudDrawer,
} from '../components/IdeCloudDrawer';
import { IdeTestRunnerPanel } from '../components/IdeTestRunnerPanel';
import { ModalShell } from '../components/ModalShell';
import { FloatingPopover } from '../components/Portal';
import { LIVEIDE_HANDOFF_STORAGE_KEY } from '../components/MathMarkdown';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useTheme } from '../context/useTheme';
import { getCodeMirrorTheme } from '../utils/editorThemes';
import {
  CaseExecutionResult,
  DEFAULT_CODE_TEMPLATES,
  IDE_LANGUAGE_OPTIONS,
  IdeTestCase,
  LiveIdeHandoffPayload,
  MAX_IDE_TESTCASES,
  QUICK_TEMPLATES,
  defaultFilenameForLanguage,
  detectLanguageFromFilename,
  executeBatchIdeRun,
  executeSingleIdeRun,
  isCppSyntaxLanguage,
  normalizeIdeLanguageKey,
} from '../utils/liveIdeUtils';

const WORKSPACE_STORAGE_KEY = 'tyyoj_liveide_workspace_v2';

interface ScratchTab {
  id: string;
  name: string;
  language: string;
  code: string;
  cloudId?: number | null;
  folder?: string;
}

interface IdeSettingsState {
  fontSize: number;
  tabWidth: 2 | 4;
  wordWrap: boolean;
  timeLimit: number;
  memoryLimit: number;
  splitDirection: 'horizontal' | 'vertical';
  splitPct: number;
}

interface PersistedWorkspace {
  tabs: ScratchTab[];
  activeTabId: string;
  testcases: IdeTestCase[];
  activeTestId: string;
  settings: IdeSettingsState;
}

const DEFAULT_SETTINGS: IdeSettingsState = {
  fontSize: 14,
  tabWidth: 4,
  wordWrap: false,
  timeLimit: 2.0,
  memoryLimit: 256,
  splitDirection: 'horizontal',
  splitPct: 54,
};

type CloudModalState =
  | { mode: 'save_new' | 'new_empty'; filename: string; folder: string; language: string }
  | { mode: 'rename_move'; file: CloudFileSummary; filename: string; folder: string }
  | null;

function buildCloudSignature(
  filename: string,
  folder: string | undefined,
  language: string,
  code: string,
  cases: IdeTestCase[],
): string {
  return JSON.stringify({
    filename: filename.trim(),
    folder: (folder || '').trim(),
    language: normalizeIdeLanguageKey(language),
    code,
    testcases: cases.map((tc) => ({ name: tc.name, stdin: tc.input, expected: tc.expected })),
  });
}

function createInitialWorkspace(preferredLang: string): PersistedWorkspace {
  const safeLang = DEFAULT_CODE_TEMPLATES[preferredLang] ? preferredLang : 'CPP14';
  const defaultTab: ScratchTab = {
    id: 'tab-1',
    name: defaultFilenameForLanguage(safeLang),
    language: safeLang,
    code: DEFAULT_CODE_TEMPLATES[safeLang],
  };
  const defaultTest: IdeTestCase = {
    id: 'tc-1',
    name: 'Test 1',
    input: '12 30',
    expected: '42',
  };

  let base: PersistedWorkspace = {
    tabs: [defaultTab],
    activeTabId: defaultTab.id,
    testcases: [defaultTest],
    activeTestId: defaultTest.id,
    settings: DEFAULT_SETTINGS,
  };

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
        if (Array.isArray(parsed.tabs) && parsed.tabs.length > 0) {
          base.tabs = parsed.tabs.slice(0, 12);
          base.activeTabId =
            parsed.activeTabId && base.tabs.some((tb) => tb.id === parsed.activeTabId)
              ? parsed.activeTabId
              : base.tabs[0].id;
        }
        if (Array.isArray(parsed.testcases) && parsed.testcases.length > 0) {
          base.testcases = parsed.testcases.slice(0, MAX_IDE_TESTCASES);
          base.activeTestId =
            parsed.activeTestId && base.testcases.some((tc) => tc.id === parsed.activeTestId)
              ? parsed.activeTestId
              : base.testcases[0].id;
        }
        if (parsed.settings && typeof parsed.settings === 'object') {
          base.settings = {
            ...DEFAULT_SETTINGS,
            ...parsed.settings,
            fontSize: Math.max(12, Math.min(20, Number(parsed.settings.fontSize) || 14)),
            tabWidth: parsed.settings.tabWidth === 2 ? 2 : 4,
            timeLimit: Math.max(0.5, Math.min(5.0, Number(parsed.settings.timeLimit) || 2.0)),
            memoryLimit: Math.max(16, Math.min(512, Number(parsed.settings.memoryLimit) || 256)),
            splitDirection:
              parsed.settings.splitDirection === 'vertical' ? 'vertical' : 'horizontal',
            splitPct: Math.max(28, Math.min(72, Number(parsed.settings.splitPct) || 54)),
          };
        }
      }

      const handoffRaw = localStorage.getItem(LIVEIDE_HANDOFF_STORAGE_KEY);
      if (handoffRaw) {
        const handoff = JSON.parse(handoffRaw) as LiveIdeHandoffPayload;
        localStorage.removeItem(LIVEIDE_HANDOFF_STORAGE_KEY);

        if (Array.isArray(handoff.testcases) && handoff.testcases.length > 0) {
          const validCases = handoff.testcases.slice(0, MAX_IDE_TESTCASES);
          base = {
            ...base,
            testcases: validCases,
            activeTestId:
              handoff.activeTestId && validCases.some((tc) => tc.id === handoff.activeTestId)
                ? handoff.activeTestId
                : validCases[0].id,
          };
        } else if (typeof handoff.input === 'string' || typeof handoff.expected === 'string') {
          const tcId = `tc-sample-${Date.now()}`;
          const importedCase: IdeTestCase = {
            id: tcId,
            name: handoff.problem_code ? `${handoff.problem_code}` : 'Sample',
            input: typeof handoff.input === 'string' ? handoff.input : '',
            expected: typeof handoff.expected === 'string' ? handoff.expected : '',
          };
          const withoutOldDup = base.testcases.slice(0, MAX_IDE_TESTCASES - 1);
          base = {
            ...base,
            testcases: [importedCase, ...withoutOldDup],
            activeTestId: tcId,
          };
        }

        const curIdx = base.tabs.findIndex((tb) => tb.id === base.activeTabId);
        const targetLangRaw = handoff.language ? normalizeIdeLanguageKey(handoff.language) : '';
        const targetLang =
          targetLangRaw && DEFAULT_CODE_TEMPLATES[targetLangRaw] ? targetLangRaw : undefined;
        if (typeof handoff.code === 'string' && handoff.code.trim()) {
          const lang = targetLang || (curIdx >= 0 ? base.tabs[curIdx].language : 'CPP14');
          const ext = IDE_LANGUAGE_OPTIONS.find((o) => o.value === lang)?.ext || 'cpp';
          const handoffTab: ScratchTab = {
            id: `tab-handoff-${Date.now()}`,
            name: handoff.problem_code
              ? `${handoff.problem_code}.${ext}`
              : defaultFilenameForLanguage(lang),
            language: lang,
            code: handoff.code,
          };
          base = {
            ...base,
            tabs: [handoffTab, ...base.tabs.slice(0, 11)],
            activeTabId: handoffTab.id,
          };
        } else if (targetLang && curIdx >= 0 && DEFAULT_CODE_TEMPLATES[base.tabs[curIdx].language] === base.tabs[curIdx].code) {
          base.tabs[curIdx] = {
            ...base.tabs[curIdx],
            language: targetLang,
            name: defaultFilenameForLanguage(targetLang),
            code: DEFAULT_CODE_TEMPLATES[targetLang],
          };
        }
      }
    } catch {
      // ignore corrupted localStorage state
    }
  }

  return base;
}

export const LiveIdeView: React.FC = () => {
  const { token, user } = useAuth();
  const { resolvedTheme } = useTheme();
  const { t } = useI18n();

  const initialState = useMemo(() => {
    const normPref = normalizeIdeLanguageKey(user?.default_language);
    const pref = DEFAULT_CODE_TEMPLATES[normPref] ? normPref : 'CPP14';
    return createInitialWorkspace(pref);
  }, [user?.default_language]);

  const [tabs, setTabs] = useState<ScratchTab[]>(() => initialState.tabs);
  const [activeTabId, setActiveTabId] = useState<string>(() => initialState.activeTabId);
  const [testcases, setTestcases] = useState<IdeTestCase[]>(() => initialState.testcases);
  const [activeTestId, setActiveTestId] = useState<string>(() => initialState.activeTestId);
  const [settings, setSettings] = useState<IdeSettingsState>(() => initialState.settings);

  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [consoleTab, setConsoleTab] = useState<'output' | 'diff' | 'stderr'>('output');

  const [resultsByTestId, setResultsByTestId] = useState<Record<string, CaseExecutionResult>>({});
  const [runningMode, setRunningMode] = useState<'single' | 'all' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noRunnerOnline, setNoRunnerOnline] = useState(false);
  const [draggingSplit, setDraggingSplit] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v2/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ide_runner?: string; online_ide_runners?: number } | null) => {
        if (!active || !d) return;
        setNoRunnerOnline(d.ide_runner !== 'up' && (d.online_ide_runners ?? 0) === 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Cloud Code Storage state
  const [cloudDrawerOpen, setCloudDrawerOpen] = useState(false);
  const [cloudFiles, setCloudFiles] = useState<CloudFileSummary[]>([]);
  const [cloudFolders, setCloudFolders] = useState<string[]>([]);
  const [cloudQuota, setCloudQuota] = useState<CloudQuota | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudSaving, setCloudSaving] = useState(false);
  const [cloudSnapshots, setCloudSnapshots] = useState<Record<number, string>>({});
  const [cloudModal, setCloudModal] = useState<CloudModalState>(null);
  const [cloudDialogErr, setCloudDialogErr] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const templatesRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);

  const activeTab = useMemo(
    () => tabs.find((tb) => tb.id === activeTabId) || tabs[0],
    [tabs, activeTabId],
  );
  const activeTest = useMemo(
    () => testcases.find((tc) => tc.id === activeTestId) || testcases[0],
    [testcases, activeTestId],
  );

  // Load authenticated user's Cloud Code Storage file catalog
  const refreshCloudList = useCallback(async () => {
    if (!token) return;
    setCloudLoading(true);
    setCloudError(null);
    try {
      const res = await fetch('/api/v2/ide/cloud', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setCloudError(data.error || t('ide.cloud_load_err'));
        return;
      }
      setCloudFiles(Array.isArray(data.files) ? data.files : []);
      setCloudFolders(Array.isArray(data.folders) ? data.folders : []);
      if (data.quota) setCloudQuota(data.quota);
      setNowTick(Date.now());
    } catch {
      setCloudError(t('ide.cloud_load_err'));
    } finally {
      setCloudLoading(false);
    }
  }, [t, token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/v2/ide/cloud', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setCloudFiles(Array.isArray(data.files) ? data.files : []);
        setCloudFolders(Array.isArray(data.folders) ? data.folders : []);
        if (data.quota) setCloudQuota(data.quota);
        setNowTick(Date.now());
      })
      .catch(() => {
        // silent initial cloud fetch failure; drawer retry available
      });
    return () => {
      active = false;
    };
  }, [token]);

  const activeCloudSignature = useMemo(
    () =>
      buildCloudSignature(
        activeTab.name,
        activeTab.folder,
        activeTab.language,
        activeTab.code,
        testcases,
      ),
    [activeTab.code, activeTab.folder, activeTab.language, activeTab.name, testcases],
  );

  const cloudSyncState: 'saving' | 'synced' | 'unsaved' = cloudSaving
    ? 'saving'
    : activeTab.cloudId && cloudSnapshots[activeTab.cloudId] === activeCloudSignature
      ? 'synced'
      : 'unsaved';

  // Persist workspace automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify({ tabs, activeTabId, testcases, activeTestId, settings }),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [tabs, activeTabId, testcases, activeTestId, settings]);

  // Resizable split drag listener
  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (ev: MouseEvent) => {
      const box = splitContainerRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      if (settings.splitDirection === 'horizontal') {
        if (rect.width <= 0) return;
        const pct = ((ev.clientX - rect.left) / rect.width) * 100;
        setSettings((prev) => ({
          ...prev,
          splitPct: Math.max(28, Math.min(72, Math.round(pct))),
        }));
      } else {
        if (rect.height <= 0) return;
        const pct = ((ev.clientY - rect.top) / rect.height) * 100;
        setSettings((prev) => ({
          ...prev,
          splitPct: Math.max(28, Math.min(72, Math.round(pct))),
        }));
      }
    };
    const onUp = () => setDraggingSplit(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingSplit, settings.splitDirection]);

  const updateActiveTab = useCallback(
    (updater: (prev: ScratchTab) => ScratchTab) => {
      setTabs((prev) => prev.map((tb) => (tb.id === activeTab.id ? updater(tb) : tb)));
    },
    [activeTab.id],
  );

  const handleLanguageChange = (newLang: string) => {
    updateActiveTab((prev) => {
      const isUntouchedDefault = Object.values(DEFAULT_CODE_TEMPLATES).includes(prev.code);
      const isDefaultName = /^main\.(cpp|c|py|pas|pp)|Main\.java$/i.test(prev.name);
      return {
        ...prev,
        language: newLang,
        name: isDefaultName ? defaultFilenameForLanguage(newLang) : prev.name,
        code: isUntouchedDefault ? DEFAULT_CODE_TEMPLATES[newLang] || prev.code : prev.code,
      };
    });
  };

  const handleCreateTab = () => {
    const nextNum = tabs.length + 1;
    const newId = `tab-${Date.now()}`;
    const lang = activeTab.language;
    const ext =
      IDE_LANGUAGE_OPTIONS.find((o) => o.value === lang)?.ext || 'cpp';
    const newTab: ScratchTab = {
      id: newId,
      name: `scratch${nextNum}.${ext}`,
      language: lang,
      code: DEFAULT_CODE_TEMPLATES[lang] || '',
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newId);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length <= 1) return;
    const idx = tabs.findIndex((tb) => tb.id === tabId);
    const nextTabs = tabs.filter((tb) => tb.id !== tabId);
    setTabs(nextTabs);
    if (activeTabId === tabId) {
      const fallback = nextTabs[Math.max(0, idx - 1)] || nextTabs[0];
      setActiveTabId(fallback.id);
    }
  };

  const commitRename = (tabId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      setTabs((prev) => prev.map((tb) => (tb.id === tabId ? { ...tb, name: trimmed } : tb)));
    }
    setRenamingTabId(null);
  };

  const handleUploadSource = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const detectedLang = detectLanguageFromFilename(file.name) || activeTab.language;
      updateActiveTab((prev) => ({
        ...prev,
        name: file.name,
        language: detectedLang,
        code: reader.result as string,
      }));
    };
    reader.readAsText(file);
  };

  const handleDownloadSource = () => {
    const blob = new Blob([activeTab.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = activeTab.name || defaultFilenameForLanguage(activeTab.language);
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleRunActiveTest = useCallback(async () => {
    if (!activeTab?.code.trim() || !token || !activeTest) return;
    setRunningMode('single');
    setErrorMsg(null);

    try {
      const outcome = await executeSingleIdeRun({
        token,
        language: activeTab.language,
        code: activeTab.code,
        activeTest,
        timeLimit: settings.timeLimit,
        memoryLimit: settings.memoryLimit,
      });
      if (!outcome.ok) {
        setErrorMsg(outcome.error || t('auth.invalid_request'));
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
      setErrorMsg(err instanceof Error ? err.message : t('auth.server_error'));
    } finally {
      setRunningMode(null);
    }
  }, [activeTab, activeTest, settings.memoryLimit, settings.timeLimit, t, token]);

  const handleRunAllTests = useCallback(async () => {
    if (!activeTab?.code.trim() || !token || testcases.length === 0) return;
    setRunningMode('all');
    setErrorMsg(null);

    try {
      const outcome = await executeBatchIdeRun({
        token,
        language: activeTab.language,
        code: activeTab.code,
        testcases,
        timeLimit: settings.timeLimit,
        memoryLimit: settings.memoryLimit,
      });
      if (!outcome.ok) {
        setErrorMsg(outcome.error || t('auth.invalid_request'));
        return;
      }

      setResultsByTestId((prev) => ({ ...prev, ...outcome.results }));
      if (outcome.batchStatus === 'CE') {
        setConsoleTab('stderr');
      } else if (activeTest && outcome.results[activeTest.id]?.matched === false) {
        setConsoleTab('diff');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.server_error'));
    } finally {
      setRunningMode(null);
    }
  }, [activeTab, activeTest, settings.memoryLimit, settings.timeLimit, t, testcases, token]);

  const handleSaveCloudShortcut = useCallback(async () => {
    if (!token) {
      setCloudDrawerOpen(true);
      return;
    }
    if (!activeTab) return;
    if (activeTab.cloudId) {
      setCloudSaving(true);
      setCloudError(null);
      try {
        const res = await fetch(`/api/v2/ide/cloud/${activeTab.cloudId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            folder: activeTab.folder || '',
            filename: activeTab.name,
            language: activeTab.language,
            source_code: activeTab.code,
            testcases: testcases.map((tc) => ({
              id: tc.id,
              name: tc.name,
              stdin: tc.input,
              expected: tc.expected,
            })),
          }),
        });
        if (res.status === 404) {
          updateActiveTab((prev) => ({ ...prev, cloudId: null }));
          setCloudDialogErr(null);
          setCloudModal({
            mode: 'save_new',
            filename: activeTab.name,
            folder: activeTab.folder || '',
            language: activeTab.language,
          });
          return;
        }
        const data = (await res.json()) as CloudFileDetail & { error?: string };
        if (!res.ok) {
          setErrorMsg(data.error || t('ide.cloud_save_err'));
          return;
        }
        const sig = buildCloudSignature(
          data.filename,
          data.folder,
          data.language,
          data.source_code,
          testcases,
        );
        setCloudSnapshots((prev) => ({ ...prev, [data.id]: sig }));
        await refreshCloudList();
      } catch {
        setErrorMsg(t('ide.cloud_save_err'));
      } finally {
        setCloudSaving(false);
      }
      return;
    }

    setCloudDialogErr(null);
    setCloudModal({
      mode: 'save_new',
      filename: activeTab.name,
      folder: activeTab.folder || '',
      language: activeTab.language,
    });
  }, [activeTab, refreshCloudList, t, testcases, token, updateActiveTab]);

  const handleOpenCloudFile = useCallback(
    async (fileId: number) => {
      if (!token) return;
      const existingTab = tabs.find((tb) => tb.cloudId === fileId);
      if (existingTab) {
        setActiveTabId(existingTab.id);
        return;
      }
      setCloudLoading(true);
      setCloudError(null);
      try {
        const res = await fetch(`/api/v2/ide/cloud/${fileId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as CloudFileDetail & { error?: string };
        if (!res.ok) {
          setCloudError(data.error || t('ide.cloud_load_err'));
          return;
        }
        const nextCases: IdeTestCase[] =
          Array.isArray(data.testcases) && data.testcases.length > 0
            ? data.testcases.slice(0, MAX_IDE_TESTCASES).map((tc, idx) => ({
                id: tc.id || `cloud-tc-${data.id}-${idx}`,
                name: tc.name || `${t('ide.test_prefix')} ${idx + 1}`,
                input: String(tc.stdin ?? ''),
                expected: String(tc.expected ?? ''),
              }))
            : testcases;
        if (Array.isArray(data.testcases) && data.testcases.length > 0) {
          setTestcases(nextCases);
          setActiveTestId(nextCases[0].id);
          setResultsByTestId({});
        }
        const newTabId = `tab-cloud-${data.id}-${Date.now()}`;
        const loadedTab: ScratchTab = {
          id: newTabId,
          name: data.filename,
          language: data.language,
          code: data.source_code,
          cloudId: data.id,
          folder: data.folder,
        };
        const isSingleUntouchedDefault =
          tabs.length === 1 &&
          !tabs[0].cloudId &&
          DEFAULT_CODE_TEMPLATES[tabs[0].language] === tabs[0].code;
        if (isSingleUntouchedDefault) {
          setTabs([loadedTab]);
        } else {
          setTabs((prev) => [...prev.slice(0, 11), loadedTab]);
        }
        setActiveTabId(newTabId);
        const sig = buildCloudSignature(
          data.filename,
          data.folder,
          data.language,
          data.source_code,
          nextCases,
        );
        setCloudSnapshots((prev) => ({ ...prev, [data.id]: sig }));
      } catch {
        setCloudError(t('ide.cloud_load_err'));
      } finally {
        setCloudLoading(false);
      }
    },
    [t, tabs, testcases, token],
  );

  const handleToggleCloudPin = useCallback(
    async (file: CloudFileSummary) => {
      if (!token) return;
      try {
        const res = await fetch(`/api/v2/ide/cloud/${file.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ is_pinned: !file.is_pinned }),
        });
        if (res.ok) {
          await refreshCloudList();
        }
      } catch {
        setCloudError(t('ide.cloud_save_err'));
      }
    },
    [refreshCloudList, t, token],
  );

  const handleDuplicateCloudFile = useCallback(
    async (file: CloudFileSummary) => {
      if (!token) return;
      setCloudLoading(true);
      setCloudError(null);
      try {
        const detailRes = await fetch(`/api/v2/ide/cloud/${file.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!detailRes.ok) return;
        const detail = (await detailRes.json()) as CloudFileDetail;
        const dotIdx = detail.filename.lastIndexOf('.');
        const baseName = dotIdx > 0 ? detail.filename.slice(0, dotIdx) : detail.filename;
        const ext = dotIdx > 0 ? detail.filename.slice(dotIdx) : '';
        const copyName = `${baseName.slice(0, 96)}_${t('ide.cloud_copy_suffix')}${ext}`;
        const createRes = await fetch('/api/v2/ide/cloud', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            folder: detail.folder,
            filename: copyName,
            language: detail.language,
            source_code: detail.source_code,
            testcases: detail.testcases,
            is_pinned: false,
          }),
        });
        if (!createRes.ok) {
          const errJson = await createRes.json().catch(() => ({}));
          setCloudError(errJson.error || t('ide.cloud_save_err'));
          return;
        }
        await refreshCloudList();
      } catch {
        setCloudError(t('ide.cloud_save_err'));
      } finally {
        setCloudLoading(false);
      }
    },
    [refreshCloudList, t, token],
  );

  const handleDeleteCloudFile = useCallback(
    async (fileId: number) => {
      if (!token) return;
      try {
        const res = await fetch(`/api/v2/ide/cloud/${fileId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          setCloudError(errJson.error || t('ide.cloud_save_err'));
          return;
        }
        setTabs((prev) =>
          prev.map((tb) => (tb.cloudId === fileId ? { ...tb, cloudId: null } : tb)),
        );
        await refreshCloudList();
      } catch {
        setCloudError(t('ide.cloud_save_err'));
      }
    },
    [refreshCloudList, t, token],
  );

  const handleSubmitCloudModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !cloudModal) return;
    setCloudDialogErr(null);
    setCloudSaving(true);
    try {
      if (cloudModal.mode === 'rename_move') {
        const res = await fetch(`/api/v2/ide/cloud/${cloudModal.file.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            filename: cloudModal.filename,
            folder: cloudModal.folder,
          }),
        });
        const data = (await res.json()) as CloudFileDetail & { error?: string };
        if (!res.ok) {
          setCloudDialogErr(data.error || t('ide.cloud_save_err'));
          return;
        }
        setTabs((prev) =>
          prev.map((tb) =>
            tb.cloudId === data.id
              ? { ...tb, name: data.filename, folder: data.folder }
              : tb,
          ),
        );
        setCloudSnapshots((prev) => ({
          ...prev,
          [data.id]: buildCloudSignature(
            data.filename,
            data.folder,
            data.language,
            data.source_code,
            testcases,
          ),
        }));
        setCloudModal(null);
        await refreshCloudList();
        return;
      }

      const isNewEmpty = cloudModal.mode === 'new_empty';
      const targetLang = isNewEmpty ? cloudModal.language : activeTab.language;
      const targetCode = isNewEmpty ? DEFAULT_CODE_TEMPLATES[targetLang] || '' : activeTab.code;
      const targetCases = isNewEmpty ? [] : testcases;

      const res = await fetch('/api/v2/ide/cloud', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          folder: cloudModal.folder,
          filename: cloudModal.filename,
          language: targetLang,
          source_code: targetCode,
          testcases: targetCases.map((tc) => ({
            id: tc.id,
            name: tc.name,
            stdin: tc.input,
            expected: tc.expected,
          })),
        }),
      });
      const data = (await res.json()) as CloudFileDetail & { error?: string };
      if (!res.ok) {
        setCloudDialogErr(data.error || t('ide.cloud_save_err'));
        return;
      }

      if (isNewEmpty) {
        const newTabId = `tab-cloud-${data.id}-${Date.now()}`;
        setTabs((prev) => [
          ...prev.slice(0, 11),
          {
            id: newTabId,
            name: data.filename,
            language: data.language,
            code: data.source_code,
            cloudId: data.id,
            folder: data.folder,
          },
        ]);
        setActiveTabId(newTabId);
      } else {
        updateActiveTab((prev) => ({
          ...prev,
          name: data.filename,
          folder: data.folder,
          cloudId: data.id,
        }));
      }

      const sig = buildCloudSignature(
        data.filename,
        data.folder,
        data.language,
        data.source_code,
        isNewEmpty ? testcases : targetCases,
      );
      setCloudSnapshots((prev) => ({ ...prev, [data.id]: sig }));
      setCloudModal(null);
      await refreshCloudList();
    } catch {
      setCloudDialogErr(t('ide.cloud_save_err'));
    } finally {
      setCloudSaving(false);
    }
  };

  // Global Ctrl+' / Ctrl+S shortcuts & CodeMirror keymap custom event bridge
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "'") {
        e.preventDefault();
        void handleRunActiveTest();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveCloudShortcut();
      }
    };
    const onIdeShortcut = () => {
      void handleRunActiveTest();
    };
    const onCloudSaveShortcut = () => {
      void handleSaveCloudShortcut();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('tyyoj:liveide-run-active', onIdeShortcut);
    window.addEventListener('tyyoj:liveide-save-cloud', onCloudSaveShortcut);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('tyyoj:liveide-run-active', onIdeShortcut);
      window.removeEventListener('tyyoj:liveide-save-cloud', onCloudSaveShortcut);
    };
  }, [handleRunActiveTest, handleSaveCloudShortcut]);

  const jumpToLine = (lineNum: number, colNum?: number) => {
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
  };

  const editorExtensions = useMemo(() => {
    const exts = [];
    if (isCppSyntaxLanguage(activeTab.language)) {
      exts.push(cpp());
    } else if (activeTab.language.toUpperCase().startsWith('PY')) {
      exts.push(python());
    }
    exts.push(EditorState.tabSize.of(settings.tabWidth));
    exts.push(indentUnit.of(' '.repeat(settings.tabWidth)));
    if (settings.wordWrap) {
      exts.push(EditorView.lineWrapping);
    }
    exts.push(
      EditorView.theme({
        '&': { fontSize: `${settings.fontSize}px`, height: '100%' },
        '.cm-scroller': { overflow: 'auto', fontFamily: '"JetBrains Mono", monospace' },
      }),
    );
    exts.push(
      keymap.of([
        {
          key: "Ctrl-'",
          mac: "Cmd-'",
          run: () => {
            window.dispatchEvent(new CustomEvent('tyyoj:liveide-run-active'));
            return true;
          },
        },
        {
          key: 'Ctrl-s',
          mac: 'Cmd-s',
          run: () => {
            window.dispatchEvent(new CustomEvent('tyyoj:liveide-save-cloud'));
            return true;
          },
        },
      ]),
    );
    return exts;
  }, [activeTab.language, settings.fontSize, settings.tabWidth, settings.wordWrap]);

  const addTestCase = () => {
    if (testcases.length >= MAX_IDE_TESTCASES) return;
    const id = `tc-${Date.now()}`;
    const idx = testcases.length + 1;
    setTestcases((prev) => [
      ...prev,
      { id, name: `${t('ide.test_prefix')} ${idx}`, input: '', expected: '' },
    ]);
    setActiveTestId(id);
  };

  const removeTestCase = (tcId: string) => {
    if (testcases.length <= 1) return;
    const next = testcases.filter((tc) => tc.id !== tcId);
    setTestcases(next);
    if (activeTestId === tcId) {
      setActiveTestId(next[0].id);
    }
  };

  const isHorizontal = settings.splitDirection === 'horizontal';

  return (
    <div className="w-full max-w-[1680px] mx-auto px-2.5 sm:px-4 py-2.5 lg:h-[calc(100dvh-3.5rem)] min-h-[calc(100dvh-3.5rem)] flex flex-col gap-2.5 min-w-0">
      {/* Slim Command Studio Header */}
      <div className="tyyoj-glass rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 min-w-0 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-2 pr-2 border-r border-slate-300/70 dark:border-white/10">
            <div className="p-1.5 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-300">
              <Terminal className="w-4 h-4" />
            </div>
            <h1 className="font-display text-base sm:text-lg font-medium tracking-[-0.015em] text-slate-900 dark:text-white whitespace-nowrap">
              {t('nav.liveide')}
            </h1>
          </div>

          <select
            value={activeTab.language}
            onChange={(e) => handleLanguageChange(e.target.value)}
            aria-label={t('ide.language')}
            className="tyyoj-select h-8 min-h-[32px] py-0 text-xs font-semibold"
          >
            {IDE_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Templates Dropdown */}
          <div ref={templatesRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setTemplatesOpen((v) => !v);
                setSettingsOpen(false);
              }}
              className="tyyoj-btn-secondary h-8 min-h-[32px] px-2.5 py-0 text-xs"
            >
              <FileCode2 className="w-3.5 h-3.5 text-pink-500" />
              <span className="hidden sm:inline">{t('ide.templates')}</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            <FloatingPopover
              isOpen={templatesOpen}
              anchorRef={templatesRef}
              onClose={() => setTemplatesOpen(false)}
              align="left"
              dataMenuAttr="data-ide-templates-menu"
              className="w-60 rounded-xl tyyoj-glass-modal p-1.5 space-y-0.5"
            >
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      updateActiveTab((prev) => ({
                        ...prev,
                        language: tpl.language,
                        name: tpl.defaultFilename,
                        code: tpl.code,
                      }));
                      setTemplatesOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-pink-500/12 hover:text-pink-700 dark:hover:text-pink-300 transition cursor-pointer flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{t(tpl.labelKey)}</span>
                    <span className="font-mono text-[10px] opacity-60">{tpl.language}</span>
                  </button>
                ))}
            </FloatingPopover>
          </div>

          <input
            ref={fileUploadRef}
            type="file"
            accept=".cpp,.cc,.cxx,.c,.py,.java,.pas,.pp,.txt"
            className="hidden"
            onChange={(e) => {
              handleUploadSource(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileUploadRef.current?.click()}
            title={t('ide.upload_file')}
            aria-label={t('ide.upload_file')}
            className="tyyoj-btn-secondary h-8 min-h-[32px] px-2.5 py-0 text-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t('ide.upload_file')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSource}
            title={t('ide.download_file')}
            aria-label={t('ide.download_file')}
            className="tyyoj-btn-secondary h-8 min-h-[32px] px-2.5 py-0 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t('ide.download_file')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !cloudDrawerOpen;
              setCloudDrawerOpen(next);
              if (next && token) {
                void refreshCloudList();
              }
            }}
            className={`h-8 min-h-[32px] px-2.5 py-0 text-xs rounded-lg border font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
              cloudDrawerOpen
                ? 'bg-pink-500/16 text-pink-700 dark:text-pink-200 border-pink-500/35'
                : 'bg-white/65 dark:bg-white/8 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-white/12 hover:border-pink-400'
            }`}
          >
            <Cloud className="w-3.5 h-3.5 text-pink-500" />
            <span>{t('ide.cloud_drawer_btn')}</span>
            {token && (
              <span className="px-1.5 py-0 rounded-full text-[10px] font-mono bg-pink-500/15 text-pink-700 dark:text-pink-300">
                {cloudQuota?.used_files ?? cloudFiles.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleSaveCloudShortcut()}
            disabled={cloudSaving}
            className="tyyoj-btn-secondary h-8 min-h-[32px] px-2.5 py-0 text-xs font-semibold"
          >
            {cloudSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-500" />
            ) : (
              <Save className="w-3.5 h-3.5 text-pink-500" />
            )}
            <span className="hidden sm:inline">{t('ide.cloud_save_shortcut')}</span>
          </button>

          {token && (
            <span
              className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                cloudSyncState === 'saving'
                  ? 'bg-sky-500/12 border-sky-500/25 text-sky-700 dark:text-sky-300'
                  : cloudSyncState === 'synced'
                    ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/12 border-amber-500/25 text-amber-700 dark:text-amber-300'
              }`}
            >
              {cloudSyncState === 'synced' ? (
                <Check className="w-3 h-3" />
              ) : (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    cloudSyncState === 'saving' ? 'bg-sky-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
              )}
              <span>
                {cloudSyncState === 'saving'
                  ? t('ide.cloud_saving')
                  : cloudSyncState === 'synced'
                    ? t('ide.cloud_synced')
                    : t('ide.cloud_unsaved')}
              </span>
            </span>
          )}
        </div>

        {/* Right Controls: Editor Settings, Split Toggle, Run Buttons */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div ref={settingsRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setSettingsOpen((v) => !v);
                setTemplatesOpen(false);
              }}
              title={t('ide.editor_settings')}
              aria-label={t('ide.editor_settings')}
              className="tyyoj-btn-secondary h-8 min-h-[32px] px-2.5 py-0 text-xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t('ide.editor_settings')}</span>
            </button>
            <FloatingPopover
              isOpen={settingsOpen}
              anchorRef={settingsRef}
              onClose={() => setSettingsOpen(false)}
              align="right"
              dataMenuAttr="data-ide-settings-popover"
              className="w-72 rounded-xl tyyoj-glass-modal p-4 space-y-3 text-xs"
            >
                <div>
                  <div className="flex justify-between font-semibold mb-1">
                    <span>{t('ide.font_size')}</span>
                    <span className="font-mono text-pink-600 dark:text-pink-300">{settings.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={20}
                    step={1}
                    value={settings.fontSize}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
                    }
                    className="w-full accent-pink-500"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{t('ide.tab_width')}</span>
                  <div className="inline-flex rounded-lg p-0.5 bg-slate-900/5 dark:bg-white/10">
                    {([2, 4] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, tabWidth: w }))}
                        className={`px-2.5 py-0.5 rounded-md font-mono font-bold cursor-pointer ${
                          settings.tabWidth === w
                            ? 'bg-pink-600 text-white dark:bg-pink-400 dark:text-[#070b14]'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-semibold">{t('ide.word_wrap')}</span>
                  <input
                    type="checkbox"
                    checked={settings.wordWrap}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, wordWrap: e.target.checked }))
                    }
                    className="accent-pink-500 w-4 h-4 rounded"
                  />
                </label>

                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span>{t('ide.time_limit')}</span>
                      <span className="font-mono text-pink-600 dark:text-pink-300">{settings.timeLimit}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={5.0}
                      step={0.5}
                      value={settings.timeLimit}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, timeLimit: Number(e.target.value) }))
                      }
                      className="w-full accent-pink-500"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span>{t('ide.memory_limit')}</span>
                      <span className="font-mono text-pink-600 dark:text-pink-300">{settings.memoryLimit} MB</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={512}
                      step={16}
                      value={settings.memoryLimit}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, memoryLimit: Number(e.target.value) }))
                      }
                      className="w-full accent-pink-500"
                    />
                  </div>
                </div>
            </FloatingPopover>
          </div>

          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({
                ...prev,
                splitDirection: prev.splitDirection === 'horizontal' ? 'vertical' : 'horizontal',
              }))
            }
            title={isHorizontal ? t('ide.split_vertical') : t('ide.split_horizontal')}
            aria-label={isHorizontal ? t('ide.split_vertical') : t('ide.split_horizontal')}
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/65 dark:bg-white/8 border border-slate-300/80 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:border-pink-400 transition cursor-pointer"
          >
            {isHorizontal ? <Rows2 className="w-4 h-4" /> : <Columns2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => void handleRunAllTests()}
            disabled={runningMode !== null || !activeTab.code.trim() || !token}
            className="tyyoj-btn-secondary h-8 min-h-[32px] px-3 py-0 text-xs font-semibold"
          >
            <ListChecks className={`w-3.5 h-3.5 ${runningMode === 'all' ? 'animate-spin' : 'text-pink-500'}`} />
            <span>{runningMode === 'all' ? t('ide.running') : t('ide.run_all_tests')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunActiveTest()}
            disabled={runningMode !== null || !activeTab.code.trim() || !token}
            className="tyyoj-btn-primary h-8 min-h-[32px] px-3.5 py-0 text-xs"
          >
            <Play className={`w-3.5 h-3.5 ${runningMode === 'single' ? 'animate-spin' : ''}`} />
            <span>
              {runningMode === 'single'
                ? t('ide.running')
                : !token
                  ? t('auth.signin')
                  : t('ide.run_shortcut')}
            </span>
          </button>
        </div>
      </div>

      {!token && (
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-xs shrink-0">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {t('auth.signin')} {t('ide.signin_notice')}
          </span>
        </div>
      )}

      {noRunnerOnline && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-900 dark:text-sky-200 text-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-4 h-4 text-sky-500 shrink-0" />
            <div className="min-w-0">
              <span className="font-bold">{t('ide.no_runner_banner_title')}: </span>
              <span>{t('ide.no_runner_banner_desc')}</span>
            </div>
          </div>
          {(user?.admin_tier === 'owner' || user?.admin_tier === 'super_admin' || user?.is_superuser) && (
            <Link
              to="/admin?tab=judges"
              className="tyyoj-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0"
            >
              {t('ide.open_admin_runners')}
            </Link>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs shrink-0">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Resizable Studio Workbench + Optional Cloud Drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5 min-w-0">
        {cloudDrawerOpen && (
          <IdeCloudDrawer
            isAuthenticated={Boolean(token)}
            loading={cloudLoading}
            errorMsg={cloudError}
            files={cloudFiles}
            folders={cloudFolders}
            quota={cloudQuota}
            activeCloudId={activeTab.cloudId}
            nowTick={nowTick}
            onClose={() => setCloudDrawerOpen(false)}
            onCreateNew={() => {
              setCloudDialogErr(null);
              setCloudModal({
                mode: 'new_empty',
                filename: defaultFilenameForLanguage(activeTab.language),
                folder: activeTab.folder || '',
                language: activeTab.language,
              });
            }}
            onOpenFile={(id) => void handleOpenCloudFile(id)}
            onTogglePin={(file) => void handleToggleCloudPin(file)}
            onRenameMove={(file) => {
              setCloudDialogErr(null);
              setCloudModal({
                mode: 'rename_move',
                file,
                filename: file.filename,
                folder: file.folder,
              });
            }}
            onDuplicate={(file) => void handleDuplicateCloudFile(file)}
            onDelete={(id) => void handleDeleteCloudFile(id)}
          />
        )}

        <div
          ref={splitContainerRef}
          className={`flex-1 min-h-0 flex flex-col ${isHorizontal ? 'lg:flex-row' : ''} gap-2.5 lg:gap-0 min-w-0`}
        >
          {/* Editor Pane (Left or Top) */}
        <section
          className="tyyoj-glass rounded-2xl overflow-hidden flex flex-col min-w-0 min-h-[360px] lg:min-h-0 lg:basis-[var(--ide-split)] lg:grow-0 lg:shrink-0"
          style={{ ['--ide-split' as string]: `${settings.splitPct}%` }}
        >
          {/* Multi-Tab Scratchpad Bar */}
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-900/[0.03] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto min-w-0 py-0.5">
              {tabs.map((tb) => {
                const isActive = tb.id === activeTab.id;
                return (
                  <div
                    key={tb.id}
                    className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border transition shrink-0 ${
                      isActive
                        ? 'bg-pink-500/14 dark:bg-pink-400/16 text-pink-700 dark:text-pink-200 border-pink-500/30 font-semibold'
                        : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/8'
                    }`}
                  >
                    {renamingTabId === tb.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => commitRename(tb.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(tb.id);
                          if (e.key === 'Escape') setRenamingTabId(null);
                        }}
                        className="w-28 bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded text-xs font-mono border border-pink-400 focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTabId(tb.id)}
                        onDoubleClick={() => {
                          setRenamingTabId(tb.id);
                          setRenameDraft(tb.name);
                        }}
                        className="cursor-pointer truncate max-w-[140px]"
                      >
                        {tb.name}
                      </button>
                    )}

                    {renamingTabId !== tb.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingTabId(tb.id);
                          setRenameDraft(tb.name);
                        }}
                        title={t('ide.rename_tab')}
                        aria-label={t('ide.rename_tab')}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                      </button>
                    )}

                    {tabs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleCloseTab(tb.id)}
                        title={t('ide.close_tab')}
                        aria-label={t('ide.close_tab')}
                        className="opacity-60 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={handleCreateTab}
                title={t('ide.new_tab')}
                aria-label={t('ide.new_tab')}
                className="inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-500 hover:text-pink-600 dark:hover:text-pink-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                updateActiveTab((prev) => ({
                  ...prev,
                  code: DEFAULT_CODE_TEMPLATES[prev.language] || '',
                }))
              }
              title={t('ide.reset')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{t('ide.reset')}</span>
            </button>
          </div>

          {/* CodeMirror 6 Studio Canvas */}
          <div className="flex-1 min-h-0 w-full overflow-hidden">
            <CodeMirror
              value={activeTab.code}
              height="100%"
              className="h-full"
              basicSetup={{ tabSize: settings.tabWidth }}
              theme={getCodeMirrorTheme(user?.ace_theme, resolvedTheme)}
              extensions={editorExtensions}
              onCreateEditor={(view) => {
                editorViewRef.current = view;
              }}
              onChange={(val) => updateActiveTab((prev) => ({ ...prev, code: val }))}
            />
          </div>
        </section>

        {/* Draggable Divider */}
        <div
          role="separator"
          aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
          onMouseDown={() => setDraggingSplit(true)}
          className={`hidden lg:flex shrink-0 items-center justify-center group ${
            isHorizontal ? 'w-3 cursor-col-resize' : 'h-3 cursor-row-resize'
          }`}
        >
          <div
            className={`rounded-full bg-slate-300/80 dark:bg-white/15 group-hover:bg-pink-400 transition ${
              isHorizontal ? 'w-1 h-20' : 'h-1 w-20'
            }`}
          />
        </div>

        {/* Execution & Testcase Console Pane (Right or Bottom) */}
        <section className="flex-1 min-w-0 min-h-[380px] lg:min-h-0 tyyoj-glass rounded-2xl overflow-hidden flex flex-col">
          <IdeTestRunnerPanel
            testcases={testcases}
            activeTestId={activeTest?.id || testcases[0]?.id || ''}
            onSelectTest={setActiveTestId}
            onUpdateTest={(id, patch) =>
              setTestcases((prev) => prev.map((tc) => (tc.id === id ? { ...tc, ...patch } : tc)))
            }
            onAddTest={addTestCase}
            onDeleteTest={removeTestCase}
            resultsByTestId={resultsByTestId}
            consoleTab={consoleTab}
            onConsoleTabChange={setConsoleTab}
            runningMode={runningMode}
            onRunActive={() => void handleRunActiveTest()}
            onRunAll={() => void handleRunAllTests()}
            onJumpToLine={jumpToLine}
            errorMsg={errorMsg}
            canRun={Boolean(token && activeTab.code.trim())}
            isAuthenticated={Boolean(token)}
            showExecutionBar={false}
          />
        </section>
        </div>
      </div>

      {/* Save / New Cloud File / Rename & Move Modal */}
      <ModalShell
        isOpen={Boolean(cloudModal)}
        onClose={() => setCloudModal(null)}
        icon={<Cloud className="w-5 h-5 text-pink-500" />}
        title={
          cloudModal?.mode === 'rename_move'
            ? t('ide.cloud_edit_modal_title')
            : cloudModal?.mode === 'new_empty'
              ? t('ide.cloud_new_file').replace(/^\+\s*/, '')
              : t('ide.cloud_save_modal_title')
        }
        maxWidthClass="max-w-md"
      >
        {cloudModal && (
          <form onSubmit={(e) => void handleSubmitCloudModal(e)} className="space-y-4 text-xs">
            {cloudDialogErr && (
              <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300">
                {cloudDialogErr}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700 dark:text-slate-200">
                {t('ide.cloud_filename_label')}
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={cloudModal.filename}
                onChange={(e) =>
                  setCloudModal((prev) => (prev ? { ...prev, filename: e.target.value } : prev))
                }
                className="w-full tyyoj-input font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700 dark:text-slate-200">
                {t('ide.cloud_folder_label')}
              </label>
              <input
                type="text"
                maxLength={80}
                list="cloud-folder-suggestions"
                placeholder={t('ide.cloud_folder_placeholder')}
                value={cloudModal.folder}
                onChange={(e) =>
                  setCloudModal((prev) => (prev ? { ...prev, folder: e.target.value } : prev))
                }
                className="w-full tyyoj-input font-mono text-xs"
              />
              <datalist id="cloud-folder-suggestions">
                {cloudFolders.map((folder) => (
                  <option key={folder} value={folder} />
                ))}
              </datalist>
            </div>

            {cloudModal.mode === 'new_empty' && (
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700 dark:text-slate-200">
                  {t('ide.language')}
                </label>
                <select
                  value={cloudModal.language}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setCloudModal((prev) =>
                      prev && prev.mode === 'new_empty'
                        ? {
                            ...prev,
                            language: nextLang,
                            filename: defaultFilenameForLanguage(nextLang),
                          }
                        : prev,
                    );
                  }}
                  className="w-full tyyoj-select text-xs font-semibold"
                >
                  {IDE_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCloudModal(null)}
                className="tyyoj-btn-secondary h-8 min-h-[32px] px-3 py-0 text-xs"
              >
                {t('admin.cancel') || 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={cloudSaving || !cloudModal.filename.trim()}
                className="tyyoj-btn-primary h-8 min-h-[32px] px-4 py-0 text-xs"
              >
                {cloudSaving ? t('ide.cloud_saving') : t('ide.cloud_confirm_save')}
              </button>
            </div>
          </form>
        )}
      </ModalShell>
    </div>
  );
};

export default LiveIdeView;
