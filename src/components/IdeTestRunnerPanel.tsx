/**
 * @file Unified Scenic Twilight Glass multi-testcase execution panel shared by
 * `/liveide` and `ProblemDetailView` (sidebar and split-pane coding workbench).
 */

import React, { useMemo } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  ListChecks,
  Play,
  RotateCcw,
  Terminal,
  X,
} from 'lucide-react';
import { VerdictBadge } from './VerdictBadge';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import {
  CaseExecutionResult,
  IdeTestCase,
  MAX_IDE_TESTCASES,
  computeLineDiff,
  parseDiagnosticLocations,
} from '../utils/liveIdeUtils';

export interface IdeTestRunnerPanelProps {
  testcases: IdeTestCase[];
  activeTestId: string;
  onSelectTest: (id: string) => void;
  onUpdateTest: (id: string, patch: Partial<Pick<IdeTestCase, 'input' | 'expected' | 'name'>>) => void;
  onAddTest: () => void;
  onDeleteTest: (id: string) => void;
  resultsByTestId: Record<string, CaseExecutionResult>;
  consoleTab: 'output' | 'diff' | 'stderr';
  onConsoleTabChange: (tab: 'output' | 'diff' | 'stderr') => void;
  runningMode: 'single' | 'all' | null;
  onRunActive: () => void;
  onRunAll: () => void;
  onJumpToLine?: (line: number, col?: number) => void;
  errorMsg?: string | null;
  canRun: boolean;
  isAuthenticated: boolean;
  hasSamples?: boolean;
  onRestoreSamples?: () => void;
  onOpenFullIde?: () => void;
  showExecutionBar?: boolean;
  compact?: boolean;
}

function renderTrailingSpaces(rawLine: string | null, highlightTrailing: boolean): React.ReactNode {
  if (rawLine === null) {
    return <span className="opacity-40">—</span>;
  }
  if (!highlightTrailing) {
    return rawLine.length > 0 ? rawLine : <span className="opacity-40">&nbsp;</span>;
  }
  const match = rawLine.match(/^(.*?)([ \t]+)$/);
  if (!match) {
    return rawLine.length > 0 ? rawLine : <span className="opacity-40">&nbsp;</span>;
  }
  const core = match[1];
  const trailing = match[2].replace(/ /g, '·').replace(/\t/g, '→');
  return (
    <>
      {core}
      <span className="bg-amber-500/25 text-amber-800 dark:text-amber-200 rounded px-0.5">
        {trailing}
      </span>
    </>
  );
}

export const IdeTestRunnerPanel: React.FC<IdeTestRunnerPanelProps> = ({
  testcases,
  activeTestId,
  onSelectTest,
  onUpdateTest,
  onAddTest,
  onDeleteTest,
  resultsByTestId,
  consoleTab,
  onConsoleTabChange,
  runningMode,
  onRunActive,
  onRunAll,
  onJumpToLine,
  errorMsg,
  canRun,
  isAuthenticated,
  hasSamples = false,
  onRestoreSamples,
  onOpenFullIde,
  showExecutionBar = true,
  compact = false,
}) => {
  const { t } = useI18n();
  const { isCopied, copy } = useCopyToClipboard(2000);
  const copiedStdout = isCopied('ide-runner-stdout');

  const activeTest = useMemo(
    () => testcases.find((tc) => tc.id === activeTestId) || testcases[0],
    [testcases, activeTestId],
  );
  const activeResult = activeTest ? resultsByTestId[activeTest.id] ?? null : null;

  const stderrCombined = useMemo(() => {
    if (!activeResult) return '';
    return [activeResult.compile_output, activeResult.stderr]
      .filter((s) => Boolean(s && s.trim()))
      .join('\n')
      .trim();
  }, [activeResult]);

  const diagnosticLocations = useMemo(
    () => parseDiagnosticLocations(stderrCombined),
    [stderrCombined],
  );

  const diffComputation = useMemo(() => {
    if (!activeTest || !activeResult || !activeTest.expected.trim()) return null;
    return computeLineDiff(activeTest.expected, activeResult.stdout);
  }, [activeResult, activeTest]);

  const displayVerdict = activeResult
    ? activeResult.status === 'RTE'
      ? 'RE'
      : activeResult.status
    : '';

  if (!activeTest) return null;

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0">
      {/* Testcase Pills & Actions Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-900/[0.03] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 py-0.5">
          {testcases.map((tc) => {
            const isSel = tc.id === activeTest.id;
            const tcRes = resultsByTestId[tc.id];
            const dotColor = !tcRes
              ? 'bg-slate-400/50'
              : tcRes.status !== 'OK'
                ? 'bg-amber-500'
                : tcRes.matched === false
                  ? 'bg-rose-500'
                  : 'bg-emerald-500';
            return (
              <div
                key={tc.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition shrink-0 ${
                  isSel
                    ? 'bg-pink-500/14 dark:bg-pink-400/16 text-pink-700 dark:text-pink-200 border-pink-500/30'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/8'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTest(tc.id)}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                  <span>{tc.name}</span>
                </button>
                {testcases.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteTest(tc.id)}
                    title={t('ide.delete_test')}
                    aria-label={t('ide.delete_test')}
                    className="opacity-60 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          {testcases.length < MAX_IDE_TESTCASES && (
            <button
              type="button"
              onClick={onAddTest}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-pink-600 dark:text-pink-300 hover:bg-pink-500/10 cursor-pointer shrink-0"
            >
              <span>{t('ide.add_test')}</span>
            </button>
          )}
        </div>

        {(hasSamples || onOpenFullIde) && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {hasSamples && onRestoreSamples && (
              <button
                type="button"
                onClick={onRestoreSamples}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 hover:bg-slate-900/5 dark:hover:bg-white/8 transition cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('ide.restore_samples')}</span>
              </button>
            )}
            {onOpenFullIde && (
              <button
                type="button"
                onClick={onOpenFullIde}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-pink-500/12 text-pink-700 dark:text-pink-300 border border-pink-500/25 hover:bg-pink-500/20 transition cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{t('problem.open_full_ide')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Stdin & Expected Output Editors */}
      <div
        className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} gap-2.5 p-3 border-b border-slate-900/10 dark:border-white/10 shrink-0 min-w-0`}
      >
        <div className="min-w-0 space-y-1">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('ide.stdin')}
          </label>
          <textarea
            value={activeTest.input}
            onChange={(e) => onUpdateTest(activeTest.id, { input: e.target.value })}
            rows={compact ? 3 : 4}
            placeholder={t('ide.stdin_placeholder')}
            className="w-full tyyoj-textarea font-mono text-xs resize-y min-h-[72px]"
          />
        </div>
        <div className="min-w-0 space-y-1">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('ide.expected')}
          </label>
          <textarea
            value={activeTest.expected}
            onChange={(e) => onUpdateTest(activeTest.id, { expected: e.target.value })}
            rows={compact ? 3 : 4}
            placeholder={t('ide.expected_placeholder')}
            className="w-full tyyoj-textarea font-mono text-xs resize-y min-h-[72px]"
          />
        </div>
      </div>

      {/* Optional Embedded Execution Action Bar */}
      {showExecutionBar && (
        <div className="px-3 py-2 flex flex-wrap items-center gap-2 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.015] dark:bg-white/[0.015] shrink-0">
          <button
            type="button"
            onClick={onRunActive}
            disabled={runningMode !== null || !canRun}
            className="flex-1 min-w-[140px] tyyoj-btn-primary h-8 min-h-[32px] px-3 py-0 text-xs"
          >
            <Play className={`w-3.5 h-3.5 shrink-0 ${runningMode === 'single' ? 'animate-spin' : ''}`} />
            <span className="truncate">
              {runningMode === 'single'
                ? t('ide.running')
                : !isAuthenticated
                  ? t('auth.signin')
                  : t('ide.run_shortcut')}
            </span>
          </button>
          <button
            type="button"
            onClick={onRunAll}
            disabled={runningMode !== null || !canRun || testcases.length === 0}
            className="tyyoj-btn-secondary h-8 min-h-[32px] px-3 py-0 text-xs font-semibold"
          >
            <ListChecks className={`w-3.5 h-3.5 shrink-0 ${runningMode === 'all' ? 'animate-spin' : 'text-pink-500'}`} />
            <span className="truncate">{runningMode === 'all' ? t('ide.running') : t('ide.run_all_tests')}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mx-3 mt-2.5 flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs shrink-0">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="break-words min-w-0">{errorMsg}</span>
        </div>
      )}

      {/* Telemetry Pills Bar */}
      {activeResult && (
        <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-slate-900/[0.02] dark:bg-white/[0.02] border-b border-slate-900/10 dark:border-white/10 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <VerdictBadge verdict={displayVerdict} variant="pill" />
            {activeResult.matched === true && activeResult.status === 'OK' && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                {t('ide.verdict_matched')}
              </span>
            )}
            {activeResult.matched === false && activeResult.status === 'OK' && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25">
                {t('ide.verdict_mismatched')}
              </span>
            )}
            {diffComputation?.trailingWhitespaceDiff && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                {t('ide.trailing_ws_hint')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums-meta text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1" title={t('ide.runtime')}>
              <Clock className="w-3.5 h-3.5 text-sky-500" />
              {activeResult.time_ms} ms
            </span>
            <span className="inline-flex items-center gap-1" title={t('ide.memory')}>
              <Cpu className="w-3.5 h-3.5 text-purple-500" />
              {(activeResult.memory_kb / 1024).toFixed(1)} MB
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-900/6 dark:bg-white/8">
              {t('ide.exit_code')}: {activeResult.exit_code}
            </span>
          </div>
        </div>
      )}

      {/* Diagnostic Console Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-900/10 dark:border-white/10 shrink-0">
        <div className="flex items-center gap-1 flex-wrap">
          {(
            [
              { id: 'output', label: t('ide.tab_output') },
              { id: 'diff', label: t('ide.tab_diff') },
              { id: 'stderr', label: t('ide.tab_stderr') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onConsoleTabChange(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                consoleTab === tab.id
                  ? 'bg-pink-600 text-white dark:bg-pink-400 dark:text-[#070b14]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8'
              }`}
            >
              {tab.label}
              {tab.id === 'stderr' && stderrCombined && (
                <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-rose-400" />
              )}
              {tab.id === 'diff' && activeResult?.matched === false && (
                <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-rose-400" />
              )}
            </button>
          ))}
        </div>

        {consoleTab === 'output' && activeResult?.stdout && (
          <button
            type="button"
            onClick={() => void copy(activeResult.stdout, 'ide-runner-stdout')}
            className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-pink-600 dark:hover:text-pink-300 cursor-pointer"
          >
            {copiedStdout ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedStdout ? t('ide.copied') : t('ide.copy_all_stdout')}</span>
          </button>
        )}
      </div>

      {/* Console Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3 font-mono text-xs">
        {!activeResult ? (
          <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 font-sans text-sm text-center px-4">
            <Terminal className="w-7 h-7 mb-2 opacity-50" />
            <span>{t('ide.empty_output')}</span>
          </div>
        ) : consoleTab === 'output' ? (
          activeResult.stdout ? (
            <pre className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
              {activeResult.stdout}
            </pre>
          ) : (
            <span className="text-slate-400 italic font-sans">{t('ide.stdout_empty')}</span>
          )
        ) : consoleTab === 'diff' ? (
          !diffComputation ? (
            <div className="text-slate-500 dark:text-slate-400 font-sans text-xs py-6 text-center">
              {t('ide.diff_no_expected')}
            </div>
          ) : (
            <div className="space-y-2">
              <div
                className={`px-3 py-1.5 rounded-lg text-xs font-sans font-semibold flex flex-wrap items-center justify-between gap-2 ${
                  diffComputation.exactMatch
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span>
                  {diffComputation.exactMatch ? t('ide.diff_match') : t('ide.diff_mismatch')}
                </span>
                {diffComputation.trailingWhitespaceDiff && (
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {t('ide.trailing_ws_hint')}
                  </span>
                )}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead className="bg-slate-900/5 dark:bg-white/6 text-[11px] font-sans uppercase text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-2.5 py-1.5 w-10">#</th>
                      <th className="px-2.5 py-1.5 w-1/2">{t('ide.diff_expected_col')}</th>
                      <th className="px-2.5 py-1.5 w-1/2">{t('ide.diff_actual_col')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffComputation.rows.map((r) => (
                      <tr
                        key={r.lineNo}
                        className={
                          r.kind === 'equal'
                            ? r.trailingWhitespaceChanged
                              ? 'border-t border-amber-500/20 bg-amber-500/6'
                              : 'border-t border-slate-900/6 dark:border-white/6'
                            : 'border-t border-rose-500/20 bg-rose-500/6'
                        }
                      >
                        <td className="px-2.5 py-1 text-slate-400 select-none">{r.lineNo}</td>
                        <td className="px-2.5 py-1 whitespace-pre-wrap text-emerald-700 dark:text-emerald-300">
                          {renderTrailingSpaces(r.expectedRawLine ?? r.expectedLine, true)}
                        </td>
                        <td
                          className={`px-2.5 py-1 whitespace-pre-wrap ${
                            r.kind === 'equal'
                              ? 'text-slate-800 dark:text-slate-200'
                              : 'text-rose-700 dark:text-rose-300 font-semibold'
                          }`}
                        >
                          {renderTrailingSpaces(r.actualRawLine ?? r.actualLine, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : stderrCombined ? (
          <div className="space-y-3">
            {diagnosticLocations.length > 0 && onJumpToLine && (
              <div className="flex flex-wrap gap-1.5 font-sans">
                {diagnosticLocations.map((loc, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onJumpToLine(loc.line, loc.col)}
                    title={`${t('ide.jump_to_line')} ${loc.line}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/14 hover:bg-rose-500/24 text-rose-700 dark:text-rose-300 border border-rose-500/25 transition cursor-pointer"
                  >
                    <span className="font-mono font-bold">
                      L{loc.line}
                      {loc.col ? `:${loc.col}` : ''}
                    </span>
                    <span className="truncate max-w-[260px]">{loc.rawLine}</span>
                  </button>
                ))}
              </div>
            )}
            <pre className="text-rose-700 dark:text-rose-300 whitespace-pre-wrap break-words p-3 rounded-xl bg-rose-500/8 border border-rose-500/20">
              {stderrCombined}
            </pre>
          </div>
        ) : (
          <div className="text-slate-500 dark:text-slate-400 font-sans text-xs py-6 text-center">
            {t('ide.stderr_empty')}
          </div>
        )}
      </div>
    </div>
  );
};

export default IdeTestRunnerPanel;
