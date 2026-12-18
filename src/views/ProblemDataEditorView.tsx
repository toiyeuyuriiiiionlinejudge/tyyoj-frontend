/**
 * @file Problem test-data manager (/admin/problems/:code/data) with Scenic Twilight Glass,
 * single top sticky save bar, drag-and-drop .zip upload zone, uniform 38px 2-column config grid, and testcase editor.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  Edit,
  FileArchive,
  FileCode2,
  FolderPlus,
  Plus,
  Save,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { SearchableFileSelect } from '../components/SearchableFileSelect';
import { ChunkedUploadProgress } from '../components/ChunkedUploadProgress';
import { useChunkedUpload } from '../utils/chunkedUpload';
import { ModalOverlay } from '../components/Portal';

export interface ProblemTestcaseItem {
  id?: number;
  order_index: number;
  case_type: 'normal' | 'batch_start' | 'batch_end';
  input_file: string;
  output_file: string;
  points: number;
  is_pretest: boolean;
  batch_number: number;
  _deleted?: boolean;
  _uid: string;
}

interface ProblemDataPayload {
  problem_id: number;
  problem_code: string;
  problem_uid: string;
  problem_name: string;
  zip_filename: string;
  zip_size: number;
  zip_download_url: string;
  archive_format: 'auto' | 'themis' | 'codeforces';
  grader: string;
  io_method: 'standard' | 'file';
  io_input_file: string;
  io_output_file: string;
  checker: string;
  checker_args: string;
  custom_checker_file: string;
  checker_status?: string;
  checker_compile_log?: string;
  checker_updated_at?: string | null;
  checker_source?: string | null;
  valid?: boolean;
  compile_time_ms?: number;
  compiler_output?: string;
  checker_file?: string;
  output_limit_length: number | null;
  short_circuit?: boolean;
  partial_points?: boolean;
  testcase_visibility?: string;
  archive_files: string[];
  generated_yaml: string;
  testcases: Array<{
    id?: number;
    order_index: number;
    case_type: 'normal' | 'batch_start' | 'batch_end';
    input_file: string;
    output_file: string;
    points: number;
    is_pretest: boolean;
    batch_number: number;
  }>;
}

function makeUid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeTestcaseVisibility(raw?: string | null): string {
  switch (raw) {
    case 'summary_only':
    case 'subtask_only':
    case 'case_verdict_only':
    case 'full_detail':
      return raw;
    case 'everyone':
      return 'full_detail';
    case 'authors':
    case 'hidden':
      return 'summary_only';
    default:
      return 'case_verdict_only';
  }
}

export const ProblemDataEditorView: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const { token } = useAuth();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [problemUid, setProblemUid] = useState('');
  const [problemName, setProblemName] = useState('');
  const [zipFilename, setZipFilename] = useState('');
  const [zipSize, setZipSize] = useState(0);
  const [zipDownloadUrl, setZipDownloadUrl] = useState('');
  const [clearZip, setClearZip] = useState(false);

  const [selectedZipFile, setSelectedZipFile] = useState<File | null>(null);
  const [selectedCheckerFile, setSelectedCheckerFile] = useState<File | null>(null);
  const [archiveFormat, setArchiveFormat] = useState<'auto' | 'themis' | 'codeforces'>('auto');
  const [autoPopulate, setAutoPopulate] = useState(true);

  const [grader, setGrader] = useState('standard');
  const [ioMethod, setIoMethod] = useState<'standard' | 'file'>('standard');
  const [ioInputFile, setIoInputFile] = useState('');
  const [ioOutputFile, setIoOutputFile] = useState('');
  const [checker, setChecker] = useState('standard');
  const [checkerArgs, setCheckerArgs] = useState('');
  const [customCheckerFile, setCustomCheckerFile] = useState('');
  const [checkerStatus, setCheckerStatus] = useState<'none' | 'pending' | 'compiled' | 'error'>('none');
  const [checkerCompileLog, setCheckerCompileLog] = useState('');
  const [checkerUpdatedAt, setCheckerUpdatedAt] = useState<string | null>(null);
  const [checkerCompileTimeMs, setCheckerCompileTimeMs] = useState<number | null>(null);
  const [checkerSourceCode, setCheckerSourceCode] = useState('');
  const [checkerSourceDirty, setCheckerSourceDirty] = useState(false);
  const [compilingChecker, setCompilingChecker] = useState(false);
  const [outputLimitInput, setOutputLimitInput] = useState('');
  const [shortCircuit, setShortCircuit] = useState(false);
  const [partialPoints, setPartialPoints] = useState(true);
  const [testcaseVisibility, setTestcaseVisibility] = useState('case_verdict_only');

  const [archiveFiles, setArchiveFiles] = useState<string[]>([]);
  const [generatedYaml, setGeneratedYaml] = useState('');
  const [rows, setRows] = useState<ProblemTestcaseItem[]>([]);

  const [isYamlOpen, setIsYamlOpen] = useState(false);
  const [yamlCopied, setYamlCopied] = useState(false);

  const [isBuildModalOpen, setIsBuildModalOpen] = useState(false);
  const [looseFiles, setLooseFiles] = useState<File[]>([]);
  const [buildingZip, setBuildingZip] = useState(false);
  const [isDragOverZip, setIsDragOverZip] = useState(false);
  const zipInputRef = useRef<HTMLInputElement | null>(null);

  const applyServerState = useCallback((d: ProblemDataPayload) => {
    if (d.problem_uid) setProblemUid(d.problem_uid);
    setProblemName(d.problem_name || '');
    setZipFilename(d.zip_filename || '');
    setZipSize(d.zip_size || 0);
    setZipDownloadUrl(d.zip_download_url || '');
    setClearZip(false);
    setArchiveFormat((d.archive_format as 'auto' | 'themis' | 'codeforces') || 'auto');
    setGrader(d.grader || 'standard');
    setIoMethod((d.io_method as 'standard' | 'file') || 'standard');
    setIoInputFile(d.io_input_file || '');
    setIoOutputFile(d.io_output_file || '');
    setChecker(d.checker || 'standard');
    setCheckerArgs(d.checker_args || '');
    setCustomCheckerFile(d.custom_checker_file || d.checker_file || '');
    const normalizedStatus: 'none' | 'pending' | 'compiled' | 'error' =
      d.valid === true || d.checker_status === 'compiled'
        ? 'compiled'
        : d.valid === false || d.checker_status === 'error'
          ? 'error'
          : d.checker_status === 'pending'
            ? 'pending'
            : 'none';
    setCheckerStatus(normalizedStatus);
    setCheckerCompileLog(d.compiler_output ?? d.checker_compile_log ?? '');
    setCheckerUpdatedAt(d.checker_updated_at ?? null);
    setCheckerCompileTimeMs(typeof d.compile_time_ms === 'number' ? d.compile_time_ms : null);
    if (typeof d.checker_source === 'string') {
      setCheckerSourceCode(d.checker_source);
      setCheckerSourceDirty(false);
    }
    setOutputLimitInput(d.output_limit_length != null ? String(d.output_limit_length) : '');
    setShortCircuit(Boolean(d.short_circuit ?? false));
    setPartialPoints(d.partial_points ?? true);
    setTestcaseVisibility(normalizeTestcaseVisibility(d.testcase_visibility));
    setArchiveFiles(d.archive_files || []);
    setGeneratedYaml(d.generated_yaml || '');
    setRows(
      (d.testcases || []).map((tc, idx) => ({
        ...tc,
        order_index: idx + 1,
        _deleted: false,
        _uid: makeUid(),
      })),
    );
  }, []);

  useEffect(() => {
    if (!code || !token) return;
    let active = true;
    fetch(`/api/v2/admin/problems/${code}/data`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        setErrorMsg(null);
        if (!ok) {
          setErrorMsg(json.error || t('data.load_failed'));
        } else if (json.data) {
          applyServerState(json.data);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : t('data.load_failed'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code, token, applyServerState, t]);

  const {
    uploads: chunkUploads,
    startUpload: startChunkUpload,
    pauseUpload: pauseChunkUpload,
    resumeUpload: resumeChunkUpload,
    cancelUpload: cancelChunkUpload,
    retryUpload: retryChunkUpload,
    dismissUpload: dismissChunkUpload,
  } = useChunkedUpload();

  const handleUploadArchive = async () => {
    if (!code || !token || (!selectedZipFile && !selectedCheckerFile)) return;
    setUploading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (selectedZipFile) {
        let latestJson: { data?: ProblemDataPayload } | null = null;
        let uploadFailedMsg: string | null = null;
        await startChunkUpload({
          file: selectedZipFile,
          purpose: 'problem_data',
          token,
          targetCode: code,
          targetUid: problemUid,
          archiveFormat,
          autoPopulate,
          onSuccess: (json) => {
            latestJson = json as { data?: ProblemDataPayload };
          },
          onError: (msg) => {
            uploadFailedMsg = msg;
          },
        });

        if (uploadFailedMsg) {
          setErrorMsg(uploadFailedMsg);
          return;
        }

        if (selectedCheckerFile) {
          const fd = new FormData();
          fd.append('format', archiveFormat);
          fd.append('auto_populate', 'false');
          fd.append('custom_checker', selectedCheckerFile);
          const checkerRes = await fetch(`/api/v2/admin/problems/${code}/data/upload`, {
            method: 'POST',
            headers: { 'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}` },
            body: fd,
          });
          const checkerJson = await checkerRes.json();
          if (!checkerRes.ok) {
            setErrorMsg(checkerJson.error || t('data.upload_failed'));
            return;
          }
          latestJson = checkerJson;
        }

        if (latestJson?.data) {
          applyServerState(latestJson.data);
          setSelectedZipFile(null);
          setSelectedCheckerFile(null);
          setSuccessMsg(
            `${latestJson.data.testcases?.length || 0} ${t('data.uploaded_count')} (${latestJson.data.archive_format})`,
          );
        }
      } else if (selectedCheckerFile) {
        const fd = new FormData();
        fd.append('checker', selectedCheckerFile);
        const res = await fetch(`/api/v2/admin/problems/${code}/checker`, {
          method: 'POST',
          headers: { 'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}` },
          body: fd,
        });
        const json = await res.json();
        if (!res.ok) {
          setErrorMsg(json.error || t('data.upload_failed'));
        } else {
          if (json.data) {
            applyServerState({
              ...json.data,
              valid: json.valid,
              compile_time_ms: json.compile_time_ms,
              compiler_output: json.compiler_output,
              checker_file: json.checker_file,
            });
          }
          setSelectedCheckerFile(null);
          if (json.valid) {
            setSuccessMsg(t('data.checker_saved'));
          } else {
            setErrorMsg(t('data.checker_status_error'));
          }
        }
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('data.upload_failed'));
    } finally {
      setUploading(false);
    }
  };

  const handleCompileCheckerImmediate = async (overrideFile?: File | null) => {
    if (!code || !token || compilingChecker) return;
    const fileToSend = overrideFile ?? selectedCheckerFile;
    if (!fileToSend && !checkerSourceCode.trim()) return;

    setCompilingChecker(true);
    setCheckerStatus('pending');
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      let res: Response;
      if (fileToSend && !checkerSourceDirty) {
        const fd = new FormData();
        fd.append('checker', fileToSend);
        res = await fetch(`/api/v2/admin/problems/${code}/checker`, {
          method: 'POST',
          headers: { 'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}` },
          body: fd,
        });
      } else {
        const filename = (fileToSend?.name || customCheckerFile || 'check.cpp').trim();
        res = await fetch(`/api/v2/admin/problems/${code}/checker`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            filename,
            source_code: checkerSourceCode,
          }),
        });
      }

      const json = await res.json();
      if (!res.ok) {
        setCheckerStatus('error');
        setErrorMsg(json.error || t('data.upload_failed'));
        return;
      }

      if (json.data) {
        applyServerState({
          ...json.data,
          valid: json.valid,
          compile_time_ms: json.compile_time_ms,
          compiler_output: json.compiler_output,
          checker_file: json.checker_file,
        });
      } else {
        setCheckerStatus(json.valid ? 'compiled' : 'error');
        setCheckerCompileLog(json.compiler_output || '');
        setCheckerCompileTimeMs(
          typeof json.compile_time_ms === 'number' ? json.compile_time_ms : null,
        );
      }

      setSelectedCheckerFile(null);
      setCheckerSourceDirty(false);
      if (checker === 'standard') {
        setChecker('custom');
      }
      if (json.valid) {
        setSuccessMsg(t('data.checker_saved'));
      } else {
        setErrorMsg(t('data.checker_status_error'));
      }
    } catch (err: unknown) {
      setCheckerStatus('error');
      setErrorMsg(err instanceof Error ? err.message : t('data.upload_failed'));
    } finally {
      setCompilingChecker(false);
    }
  };

  const handleBuildZip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !token || looseFiles.length === 0) return;
    setBuildingZip(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const fd = new FormData();
      fd.append('format', archiveFormat);
      fd.append('auto_populate', 'true');
      looseFiles.forEach((f) => fd.append('files', f, f.name));
      const res = await fetch(`/api/v2/admin/problems/${code}/data/build-zip`, {
        method: 'POST',
        headers: { 'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || t('data.build_zip_failed'));
      } else if (json.data) {
        applyServerState(json.data);
        setLooseFiles([]);
        setIsBuildModalOpen(false);
        setSuccessMsg(
          `${t('data.packaged_prefix')} ${json.data.zip_filename} (${json.data.testcases?.length || 0} ${t('data.uploaded_count')})`,
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('data.build_zip_failed'));
    } finally {
      setBuildingZip(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code || !token) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedOutLimit = outputLimitInput.trim() === '' ? null : Number(outputLimitInput.trim());
    if (parsedOutLimit !== null && (!Number.isFinite(parsedOutLimit) || parsedOutLimit <= 0)) {
      setErrorMsg(t('data.output_limit_err'));
      setSaving(false);
      return;
    }

    const activeRows = rows
      .filter((r) => !r._deleted)
      .map((r, idx) => ({
        order_index: idx + 1,
        case_type: r.case_type,
        input_file: r.case_type === 'normal' ? r.input_file : '',
        output_file: r.case_type === 'normal' ? r.output_file : '',
        points: Number(r.points) || 0,
        is_pretest: r.is_pretest,
        batch_number: r.batch_number || 0,
      }));

    try {
      const res = await fetch(`/api/v2/admin/problems/${code}/data`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          grader,
          io_method: ioMethod,
          io_input_file: ioInputFile.trim(),
          io_output_file: ioOutputFile.trim(),
          checker,
          checker_args: checkerArgs,
          custom_checker_file: customCheckerFile.trim(),
          ...(checkerSourceDirty && checkerSourceCode.trim()
            ? { checker_source_code: checkerSourceCode }
            : {}),
          output_limit_length: parsedOutLimit,
          short_circuit: shortCircuit,
          partial_points: partialPoints,
          testcase_visibility: testcaseVisibility,
          clear_zip: clearZip,
          testcases: activeRows,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || t('data.save_failed'));
      } else if (json.data) {
        applyServerState(json.data);
        setSuccessMsg(t('data.saved_success'));
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : t('data.save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCurrentZip = async () => {
    if (!zipDownloadUrl || !token) return;
    try {
      const res = await fetch(zipDownloadUrl, {
        headers: { 'X-Problem-Uid': problemUid, Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipFilename || `${code}-data.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  };

  const makeBlankRow = (): ProblemTestcaseItem => ({
    order_index: 1,
    case_type: 'normal',
    input_file: '',
    output_file: '',
    points: 10,
    is_pretest: false,
    batch_number: 0,
    _deleted: false,
    _uid: makeUid(),
  });

  const insertRowAt = (idx: number) => {
    setRows((prev) => {
      const next = [...prev];
      next.splice(idx, 0, makeBlankRow());
      return next.map((r, i) => ({ ...r, order_index: i + 1 }));
    });
  };

  const moveRow = (idx: number, delta: -1 | 1) => {
    setRows((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next.map((r, i) => ({ ...r, order_index: i + 1 }));
    });
  };

  const updateRow = (uid: string, patch: Partial<ProblemTestcaseItem>) => {
    setRows((prev) => prev.map((r) => (r._uid === uid ? { ...r, ...patch } : r)));
  };

  const allDeleted = rows.length > 0 && rows.every((r) => Boolean(r._deleted));
  const toggleDeleteAll = (checked: boolean) => {
    setRows((prev) => prev.map((r) => ({ ...r, _deleted: checked })));
  };

  const [pretestSelectCount, setPretestSelectCount] = useState<string>('2');
  const activeNormalRows = rows.filter((r) => !r._deleted && r.case_type === 'normal');
  const activePretestCount = activeNormalRows.filter((r) => r.is_pretest).length;

  const markFirstNPretests = () => {
    const n = Math.max(0, Math.floor(Number(pretestSelectCount) || 0));
    setRows((prev) => {
      let seenNormal = 0;
      const markedBatches = new Set<number>();
      const next = prev.map((r) => {
        if (r._deleted) return r;
        if (r.case_type === 'normal') {
          seenNormal += 1;
          const isPt = seenNormal <= n;
          if (isPt && r.batch_number > 0) markedBatches.add(r.batch_number);
          return { ...r, is_pretest: isPt };
        }
        return r;
      });
      return next.map((r) =>
        !r._deleted && r.case_type === 'batch_start' && r.batch_number > 0
          ? { ...r, is_pretest: markedBatches.has(r.batch_number) }
          : r,
      );
    });
  };

  const clearAllPretests = () => {
    setRows((prev) => prev.map((r) => ({ ...r, is_pretest: false })));
  };

  const toggleRowPretest = (rowUid: string, checked: boolean) => {
    setRows((prev) => {
      const idx = prev.findIndex((r) => r._uid === rowUid);
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target.case_type !== 'batch_start') {
        return prev.map((r) => (r._uid === rowUid ? { ...r, is_pretest: checked } : r));
      }
      // Propagate batch_start pretest toggle down through its matching batch_end block
      const next = [...prev];
      next[idx] = { ...target, is_pretest: checked };
      let depth = 1;
      for (let i = idx + 1; i < next.length && depth > 0; i++) {
        if (next[i].case_type === 'batch_start') {
          depth += 1;
        } else if (next[i].case_type === 'batch_end') {
          depth -= 1;
        }
        next[i] = { ...next[i], is_pretest: checked };
      }
      return next;
    });
  };

  const rowDepths = useMemo(() => {
    const out: number[] = [];
    let activeBatch = false;
    for (const r of rows) {
      if (r.case_type === 'batch_start') {
        activeBatch = true;
        out.push(0);
      } else if (r.case_type === 'batch_end') {
        activeBatch = false;
        out.push(0);
      } else {
        out.push(activeBatch ? 1 : 0);
      }
    }
    return out;
  }, [rows]);

  const handleCopyYaml = async () => {
    try {
      await navigator.clipboard.writeText(generatedYaml);
      setYamlCopied(true);
      setTimeout(() => setYamlCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleDownloadYaml = () => {
    const blob = new Blob([generatedYaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'init.yml';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="py-14 text-center text-sm text-slate-600 dark:text-slate-400">
        {t('data.loading')} <span className="font-mono font-bold">{code}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6 py-4">
      {/* Single Sticky Top Header + Primary Save Action */}
      <div className="sticky top-14 z-20 tyyoj-glass-header rounded-2xl border p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <Link to="/admin" className="tyyoj-btn-secondary px-3 py-1.5 min-h-[34px] text-xs shrink-0">
            <ArrowLeft className="w-4 h-4" />
            <span>{t('data.back_to_admin')}</span>
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-[1.45rem] sm:text-[1.75rem] font-medium tracking-[-0.015em] leading-[1.15] text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <span>{t('data.editing_title')}</span>
              <span className="font-mono text-pink-600 dark:text-pink-300">[{code}]</span>
              {problemName && (
                <span className="text-slate-600 dark:text-slate-300 font-semibold font-sans text-base">
                  — {problemName}
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/problem/${code}`} className="tyyoj-btn-secondary px-3 py-1.5 min-h-[36px] text-xs">
            <Edit className="w-3.5 h-3.5" />
            <span>{t('problem.statement')}</span>
          </Link>
          <button
            type="button"
            onClick={() => setIsYamlOpen(true)}
            className="tyyoj-btn-secondary px-3 py-1.5 min-h-[36px] text-xs text-indigo-700 dark:text-indigo-300"
          >
            <FileCode2 className="w-4 h-4" />
            <span>{t('data.view_yaml')}</span>
          </button>
          <button
            type="submit"
            form="problem-data-form"
            disabled={saving}
            className="tyyoj-btn-primary text-xs min-h-[36px]"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? t('data.saving') : t('data.save')}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-sm text-emerald-700 dark:text-emerald-300 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form id="problem-data-form" onSubmit={handleSaveConfig} className="space-y-6">
        {/* Top Configuration & Drag-and-Drop ZIP Archive Zone */}
        <div className="p-6 rounded-2xl tyyoj-glass space-y-6">
          <h2 className="font-display-section text-slate-900 dark:text-white border-b border-slate-900/10 dark:border-white/10 pb-3">
            {t('data.config_section')}
          </h2>

          {/* ZIP Archive Dropzone Card */}
          <div className="p-5 rounded-2xl tyyoj-glass-subtle space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {t('data.zip_file')}
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{t('data.currently')}:</span>
                  {zipFilename ? (
                    <button
                      type="button"
                      onClick={handleDownloadCurrentZip}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-pink-600 dark:text-pink-300 hover:underline cursor-pointer tabular-nums-meta"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      {zipFilename} ({formatBytes(zipSize)})
                    </button>
                  ) : (
                    <span className="text-slate-400 italic">{t('data.no_zip')}</span>
                  )}
                </div>
              </div>

              {zipFilename && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={clearZip}
                    onChange={(e) => setClearZip(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 text-pink-600 focus:ring-pink-500"
                  />
                  {t('data.clear_zip')}
                </label>
              )}
            </div>

            {/* Drag-and-drop .zip box */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOverZip(true);
              }}
              onDragLeave={() => setIsDragOverZip(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOverZip(false);
                const file = e.dataTransfer.files?.[0];
                if (file) setSelectedZipFile(file);
              }}
              onClick={() => zipInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition cursor-pointer ${
                isDragOverZip
                  ? 'border-pink-400 bg-pink-500/10'
                  : 'border-slate-300 dark:border-white/20 bg-white/40 dark:bg-white/5 hover:border-pink-400/70'
              }`}
            >
              <Upload className="w-6 h-6 text-pink-500 mx-auto mb-2" />
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {selectedZipFile
                  ? `${t('data.drop_zip_selected')}: ${selectedZipFile.name} (${formatBytes(selectedZipFile.size)})`
                  : t('data.drop_zip_title')}
              </div>
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => setSelectedZipFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-8">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {t('data.format_label')}
                </label>
                <select
                  value={archiveFormat}
                  onChange={(e) =>
                    setArchiveFormat(e.target.value as 'auto' | 'themis' | 'codeforces')
                  }
                  className="w-full tyyoj-select text-xs"
                >
                  <option value="auto">{t('data.format_auto')}</option>
                  <option value="themis">{t('data.format_themis')}</option>
                  <option value="codeforces">{t('data.format_codeforces')}</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <button
                  type="button"
                  disabled={uploading || (!selectedZipFile && !selectedCheckerFile)}
                  onClick={handleUploadArchive}
                  className="w-full tyyoj-btn-primary text-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? t('data.uploading') : t('data.upload_detect')}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPopulate}
                  onChange={(e) => setAutoPopulate(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-pink-600 focus:ring-pink-500"
                />
                {t('data.auto_populate')}
              </label>

              <button
                type="button"
                onClick={() => setIsBuildModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-600 dark:text-pink-300 hover:underline cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{t('data.or_build_zip')}</span>
              </button>
            </div>

            <ChunkedUploadProgress
              uploads={chunkUploads}
              onPause={pauseChunkUpload}
              onResume={resumeChunkUpload}
              onCancel={cancelChunkUpload}
              onRetry={retryChunkUpload}
              onDismiss={dismissChunkUpload}
            />
          </div>

          {/* Uniform 38px 2-Column Grader & Checker Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                {t('data.grader')}
              </label>
              <select
                value={grader}
                onChange={(e) => setGrader(e.target.value)}
                className="w-full tyyoj-select"
              >
                <option value="standard">Standard</option>
                <option value="interactive">Interactive</option>
                <option value="communication">Communication</option>
                <option value="signature">Signature</option>
                <option value="output_only">Output Only</option>
                <option value="bridged">Bridged</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                {t('data.io_method')}
              </label>
              <select
                value={ioMethod}
                onChange={(e) => setIoMethod(e.target.value as 'standard' | 'file')}
                className="w-full tyyoj-select"
              >
                <option value="standard">{t('data.io_standard')}</option>
                <option value="file">{t('data.io_file')}</option>
              </select>
            </div>

            {ioMethod === 'file' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {t('data.io_input_file')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={ioInputFile}
                    onChange={(e) => setIoInputFile(e.target.value)}
                    placeholder="problem.INP"
                    className="w-full tyyoj-input font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {t('data.io_output_file')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={ioOutputFile}
                    onChange={(e) => setIoOutputFile(e.target.value)}
                    placeholder="problem.OUT"
                    className="w-full tyyoj-input font-mono"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                {t('data.checker')}
              </label>
              <select
                value={checker}
                onChange={(e) => setChecker(e.target.value)}
                className="w-full tyyoj-select"
              >
                <option value="standard">Standard</option>
                <option value="floats">Floats</option>
                <option value="floatsabs">Floats (abs)</option>
                <option value="floatsrel">Floats (rel)</option>
                <option value="identical">Identical</option>
                <option value="custom">{t('data.checker_custom')}</option>
                <option value="bridged">Bridged (testlib.h)</option>
                <option value="themis">Themis Custom Checker</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                {t('data.output_limit')}
              </label>
              <input
                type="number"
                min={1}
                step={1024}
                value={outputLimitInput}
                onChange={(e) => setOutputLimitInput(e.target.value)}
                placeholder="20971520"
                className="w-full tyyoj-input font-mono"
              />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {t('data.output_limit_help')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('data.checker_args')}
              </label>
              <input
                type="text"
                value={checkerArgs}
                onChange={(e) => setCheckerArgs(e.target.value)}
                placeholder="precision=6"
                className="w-full tyyoj-input font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('data.custom_checker')}
              </label>
              <div className="flex flex-wrap items-center gap-2 min-h-[38px]">
                <input
                  type="file"
                  accept=".cpp,.cc,.cxx,.c,.pas,.pp"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setSelectedCheckerFile(file);
                    if (file) {
                      setCustomCheckerFile(file.name);
                      if (checker === 'standard') setChecker('custom');
                      void file
                        .text()
                        .then((src) => {
                          setCheckerSourceCode(src);
                          setCheckerSourceDirty(false);
                        })
                        .catch(() => {});
                    }
                  }}
                  className="block flex-1 text-xs text-slate-600 dark:text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-pink-500/12 file:text-pink-700 dark:file:text-pink-300 cursor-pointer"
                />
                {selectedCheckerFile && (
                  <button
                    type="button"
                    disabled={compilingChecker}
                    onClick={() => void handleCompileCheckerImmediate(selectedCheckerFile)}
                    className="tyyoj-btn-primary px-3 py-1.5 min-h-[32px] text-xs disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {compilingChecker
                        ? t('data.checker_status_pending')
                        : t('data.checker_upload_btn')}
                    </span>
                  </button>
                )}
                {customCheckerFile && (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/12 border border-indigo-500/25 text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                    {customCheckerFile}
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('data.testcase_visibility')}
              </label>
              <select
                value={testcaseVisibility}
                onChange={(e) => setTestcaseVisibility(e.target.value)}
                className="w-full tyyoj-select text-xs"
              >
                <option value="case_verdict_only">{t('wpadmin.tc_vis_case_verdict_only')}</option>
                <option value="subtask_only">{t('wpadmin.tc_vis_subtask_only')}</option>
                <option value="summary_only">{t('wpadmin.tc_vis_summary_only')}</option>
                <option value="full_detail">{t('wpadmin.tc_vis_full_detail')}</option>
              </select>
            </div>

            <div className="flex flex-col justify-center gap-2 rounded-xl tyyoj-glass-subtle p-3.5 border border-slate-900/10 dark:border-white/10">
              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shortCircuit}
                  onChange={(e) => setShortCircuit(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-pink-600 focus:ring-pink-500"
                />
                <span>{t('data.short_circuit')}</span>
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t('data.short_circuit_help')}
              </p>
            </div>
          </div>

          {/* Custom Checker Live Compiler & Source Diagnostic Panel */}
          {(checker === 'custom' ||
            checker === 'bridged' ||
            checker === 'themis' ||
            Boolean(customCheckerFile) ||
            Boolean(checkerSourceCode) ||
            Boolean(checkerCompileLog)) && (
            <div className="p-5 rounded-2xl tyyoj-glass-subtle border border-slate-900/10 dark:border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {t('data.checker_status_label')}:
                  </span>
                  {checkerStatus === 'pending' || compilingChecker ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 animate-pulse">
                      {t('data.checker_status_pending')}
                    </span>
                  ) : checkerStatus === 'compiled' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {t('data.checker_status_compiled')}
                        {checkerCompileTimeMs !== null ? ` (${checkerCompileTimeMs}ms)` : ''}
                      </span>
                    </span>
                  ) : checkerStatus === 'error' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{t('data.checker_status_error')}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/12 text-slate-600 dark:text-zinc-400 border border-slate-400/30 dark:border-zinc-700">
                      {t('data.checker_status_none')}
                    </span>
                  )}
                  {checkerUpdatedAt && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {t('data.checker_updated_at')}: {new Date(checkerUpdatedAt).toLocaleString()}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={customCheckerFile}
                    onChange={(e) => setCustomCheckerFile(e.target.value)}
                    placeholder="check.cpp"
                    aria-label={t('data.checker_filename')}
                    className="w-40 tyyoj-input font-mono text-xs py-1.5"
                  />
                  <button
                    type="button"
                    disabled={compilingChecker || !checkerSourceCode.trim()}
                    onClick={() => void handleCompileCheckerImmediate(null)}
                    className="tyyoj-btn-primary px-3 py-1.5 min-h-[34px] text-xs disabled:opacity-50"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    <span>
                      {compilingChecker
                        ? t('data.checker_status_pending')
                        : t('data.checker_compile_save_btn')}
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t('data.checker_source_editor')}
                </label>
                <textarea
                  value={checkerSourceCode}
                  onChange={(e) => {
                    setCheckerSourceCode(e.target.value);
                    setCheckerSourceDirty(true);
                  }}
                  rows={10}
                  spellCheck={false}
                  placeholder={`#include "testlib.h"\nint main(int argc, char* argv[]) {\n  registerTestlibCmd(argc, argv);\n  ...\n}`}
                  className="w-full tyyoj-textarea font-mono text-xs leading-relaxed"
                />
              </div>

              {(checkerCompileLog || checkerStatus === 'error') && (
                <div
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    checkerStatus === 'error'
                      ? 'border-rose-500/35 bg-rose-500/10'
                      : 'border-emerald-500/30 bg-emerald-500/8'
                  }`}
                >
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      checkerStatus === 'error'
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {t('data.checker_compiler_output')}
                  </div>
                  <pre className="font-mono text-xs max-h-56 overflow-auto whitespace-pre-wrap break-words text-slate-800 dark:text-slate-100">
                    {checkerCompileLog || t('data.checker_status_error')}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Testcases Table */}
        <div className="rounded-2xl tyyoj-glass overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-900/10 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {t('data.testcases_section')} ({activeNormalRows.length})
              </h2>
              <span
                data-testid="problem-pretest-counter"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-cyan-500/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 tabular-nums-meta"
              >
                {t('data.pretest_counter', {
                  pretest: activePretestCount,
                  total: activeNormalRows.length,
                })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={0}
                max={Math.max(1, activeNormalRows.length)}
                value={pretestSelectCount}
                onChange={(e) => setPretestSelectCount(e.target.value)}
                aria-label={t('data.pretest_first_n_placeholder')}
                className="w-20 tyyoj-input h-[32px] text-xs font-mono"
              />
              <button
                type="button"
                onClick={markFirstNPretests}
                className="px-2.5 py-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-xs font-semibold transition cursor-pointer"
              >
                {t('data.pretest_select_first_n')}
              </button>
              <button
                type="button"
                onClick={clearAllPretests}
                disabled={activePretestCount === 0}
                className="tyyoj-btn-secondary px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                {t('data.pretest_clear_all')}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/50 dark:bg-black/25 text-slate-600 dark:text-slate-300 border-b border-slate-900/10 dark:border-white/10 font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3 w-28">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => insertRowAt(0)}
                        title={t('data.add_row_top')}
                        className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-xs transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <span>#</span>
                    </div>
                  </th>
                  <th className="py-3 px-3 w-36">{t('data.col_type')}</th>
                  <th className="py-3 px-3">{t('data.col_input')}</th>
                  <th className="py-3 px-3">{t('data.col_output')}</th>
                  <th className="py-3 px-3 w-24">{t('data.col_points')}</th>
                  <th className="py-3 px-3 w-24 text-center">{t('data.col_pretest')}</th>
                  <th className="py-3 px-3 w-24 text-center">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={allDeleted}
                        onChange={(e) => toggleDeleteAll(e.target.checked)}
                        className="rounded border-slate-300 dark:border-slate-700 text-pink-600 focus:ring-pink-500"
                      />
                      <span>{t('data.col_delete')}</span>
                    </label>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-900/8 dark:divide-white/8">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400 italic">
                      {t('data.empty_rows')}
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const isNormal = row.case_type === 'normal';
                    const isBatchBoundary = !isNormal;
                    const depth = rowDepths[idx] || 0;
                    return (
                      <tr
                        key={row._uid}
                        className={`transition ${
                          row._deleted
                            ? 'bg-rose-500/10 opacity-60 line-through'
                            : row.case_type === 'batch_start'
                              ? 'bg-indigo-500/8'
                              : row.case_type === 'batch_end'
                                ? 'bg-slate-900/5 dark:bg-white/5'
                                : 'hover:bg-white/40 dark:hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => insertRowAt(idx + 1)}
                              title={t('data.insert_below')}
                              className="inline-flex items-center justify-center w-6 h-6 rounded border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveRow(idx, -1)}
                              title={t('data.move_up')}
                              className="p-1 rounded tyyoj-glass-subtle disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === rows.length - 1}
                              onClick={() => moveRow(idx, 1)}
                              title={t('data.move_down')}
                              className="p-1 rounded tyyoj-glass-subtle disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <span className="ml-1 font-mono font-bold tabular-nums-meta text-slate-700 dark:text-slate-200">
                              {idx + 1}
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-3">
                          <div className={depth > 0 ? 'pl-3 border-l-2 border-indigo-400' : ''}>
                            <select
                              value={row.case_type}
                              onChange={(e) => {
                                const ct = e.target.value as ProblemTestcaseItem['case_type'];
                                updateRow(row._uid, {
                                  case_type: ct,
                                  input_file: ct === 'normal' ? row.input_file : '',
                                  output_file: ct === 'normal' ? row.output_file : '',
                                  points: ct === 'batch_end' ? 0 : row.points || 10,
                                });
                              }}
                              className="w-full tyyoj-select h-[34px] text-xs font-medium"
                            >
                              <option value="normal">{t('data.type_normal')}</option>
                              <option value="batch_start">{t('data.type_batch_start')}</option>
                              <option value="batch_end">{t('data.type_batch_end')}</option>
                            </select>
                          </div>
                        </td>

                        <td className="py-2.5 px-3">
                          <SearchableFileSelect
                            value={row.input_file}
                            options={archiveFiles}
                            disabled={isBatchBoundary}
                            placeholder={t('data.select_file')}
                            filterPlaceholder={t('data.search_file')}
                            onChange={(val) => updateRow(row._uid, { input_file: val })}
                          />
                        </td>

                        <td className="py-2.5 px-3">
                          <SearchableFileSelect
                            value={row.output_file}
                            options={archiveFiles}
                            disabled={isBatchBoundary}
                            placeholder={t('data.select_file')}
                            filterPlaceholder={t('data.search_file')}
                            onChange={(val) => updateRow(row._uid, { output_file: val })}
                          />
                        </td>

                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            step="any"
                            min={0}
                            disabled={row.case_type === 'batch_end'}
                            value={row.case_type === 'batch_end' ? 0 : row.points}
                            onChange={(e) =>
                              updateRow(row._uid, { points: Number(e.target.value) || 0 })
                            }
                            className="w-20 tyyoj-input h-[34px] text-xs font-mono disabled:opacity-40"
                          />
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={row.case_type === 'batch_end'}
                            checked={row.is_pretest}
                            title={row.case_type === 'batch_start' ? t('data.pretest_toggle_batch') : undefined}
                            onChange={(e) => toggleRowPretest(row._uid, e.target.checked)}
                            className="rounded border-slate-300 dark:border-slate-700 text-cyan-600 focus:ring-cyan-500"
                          />
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(row._deleted)}
                            onChange={(e) =>
                              updateRow(row._uid, { _deleted: e.target.checked })
                            }
                            className="rounded border-slate-300 dark:border-slate-700 text-pink-600 focus:ring-pink-500"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </form>

      {/* View YAML Modal */}
      <ModalOverlay
        isOpen={isYamlOpen}
        onClose={() => setIsYamlOpen(false)}
        containerClassName="max-w-3xl"
      >
          <div className="tyyoj-glass-modal rounded-2xl max-h-[90vh] overflow-y-auto w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-900/10 dark:border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-indigo-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('data.yaml_modal_title')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsYamlOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <pre className="max-h-[60vh] overflow-auto rounded-xl border border-slate-900/10 dark:border-white/10 bg-[#070b14] text-emerald-300 p-4 text-xs font-mono leading-relaxed">
              {generatedYaml || '# Empty'}
            </pre>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={handleCopyYaml} className="tyyoj-btn-secondary text-xs">
                <Copy className="w-3.5 h-3.5" />
                <span>{yamlCopied ? t('data.copied') : t('data.copy_yaml')}</span>
              </button>
              <button type="button" onClick={handleDownloadYaml} className="tyyoj-btn-primary text-xs">
                <Download className="w-3.5 h-3.5" />
                <span>{t('data.download_yaml')}</span>
              </button>
            </div>
          </div>
      </ModalOverlay>

      {/* Multi-file Build ZIP Modal */}
      <ModalOverlay
        isOpen={isBuildModalOpen}
        onClose={() => setIsBuildModalOpen(false)}
        containerClassName="max-w-xl"
      >
          <form
            onSubmit={handleBuildZip}
            className="tyyoj-glass-modal rounded-2xl max-h-[90vh] overflow-y-auto w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-900/10 dark:border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-pink-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('data.build_zip_title')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBuildModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">{t('data.build_zip_desc')}</p>

            <input
              type="file"
              multiple
              onChange={(e) => setLooseFiles(e.target.files ? Array.from(e.target.files) : [])}
              className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-pink-500/12 file:text-pink-700 dark:file:text-pink-300 cursor-pointer"
            />

            {looseFiles.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-xl tyyoj-glass-subtle p-3 space-y-1 text-xs font-mono text-slate-700 dark:text-slate-200">
                {looseFiles.map((f, i) => (
                  <div key={i} className="flex justify-between">
                    <span className="truncate">{f.name}</span>
                    <span className="text-slate-500 dark:text-slate-400">{formatBytes(f.size)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBuildModalOpen(false)}
                className="tyyoj-btn-secondary text-xs"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={buildingZip || looseFiles.length === 0}
                className="tyyoj-btn-primary text-xs"
              >
                {buildingZip ? t('data.uploading') : t('data.build_zip_submit')}
              </button>
            </div>
          </form>
      </ModalOverlay>
    </div>
  );
};
