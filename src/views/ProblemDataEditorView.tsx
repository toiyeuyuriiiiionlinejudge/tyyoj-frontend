/**
 * @file Problem test-data manager supporting chunked ZIP uploads, inline editor, and downloads.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  output_limit_length: number | null;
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

export const ProblemDataEditorView: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const { token } = useAuth();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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
  const [outputLimitInput, setOutputLimitInput] = useState('');

  const [archiveFiles, setArchiveFiles] = useState<string[]>([]);
  const [generatedYaml, setGeneratedYaml] = useState('');
  const [rows, setRows] = useState<ProblemTestcaseItem[]>([]);

  const [isYamlOpen, setIsYamlOpen] = useState(false);
  const [yamlCopied, setYamlCopied] = useState(false);

  const [isBuildModalOpen, setIsBuildModalOpen] = useState(false);
  const [looseFiles, setLooseFiles] = useState<File[]>([]);
  const [buildingZip, setBuildingZip] = useState(false);

  const applyServerState = useCallback((d: ProblemDataPayload) => {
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
    setCustomCheckerFile(d.custom_checker_file || '');
    setOutputLimitInput(
      d.output_limit_length != null ? String(d.output_limit_length) : ''
    );
    setArchiveFiles(d.archive_files || []);
    setGeneratedYaml(d.generated_yaml || '');
    setRows(
      (d.testcases || []).map((tc, idx) => ({
        ...tc,
        order_index: idx + 1,
        _deleted: false,
        _uid: makeUid(),
      }))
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
          setErrorMsg(json.error || 'Failed to load problem data');
        } else if (json.data) {
          applyServerState(json.data);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Network error loading problem data');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code, token, applyServerState]);

  const {
    uploads: chunkUploads,
    startUpload: startChunkUpload,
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
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          });
          const checkerJson = await checkerRes.json();
          if (!checkerRes.ok) {
            setErrorMsg(checkerJson.error || 'Custom checker upload failed');
            return;
          }
          latestJson = checkerJson;
        }

        if (latestJson?.data) {
          applyServerState(latestJson.data);
          setSelectedZipFile(null);
          setSelectedCheckerFile(null);
          setSuccessMsg(
            `Uploaded & detected ${latestJson.data.testcases?.length || 0} testcase entries (${latestJson.data.archive_format}).`
          );
        }
      } else if (selectedCheckerFile) {
        const fd = new FormData();
        fd.append('format', archiveFormat);
        fd.append('auto_populate', autoPopulate ? 'true' : 'false');
        fd.append('custom_checker', selectedCheckerFile);
        const res = await fetch(`/api/v2/admin/problems/${code}/data/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        const json = await res.json();
        if (!res.ok) {
          setErrorMsg(json.error || 'Checker upload failed');
        } else if (json.data) {
          applyServerState(json.data);
          setSelectedCheckerFile(null);
          setSuccessMsg('Custom checker uploaded successfully.');
        }
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error during upload');
    } finally {
      setUploading(false);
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
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed building ZIP archive');
      } else if (json.data) {
        applyServerState(json.data);
        setLooseFiles([]);
        setIsBuildModalOpen(false);
        setSuccessMsg(
          `Packaged ${json.data.zip_filename} & detected ${json.data.testcases?.length || 0} entries.`
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while building ZIP');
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

    const parsedOutLimit =
      outputLimitInput.trim() === '' ? null : Number(outputLimitInput.trim());
    if (
      parsedOutLimit !== null &&
      (!Number.isFinite(parsedOutLimit) || parsedOutLimit <= 0)
    ) {
      setErrorMsg('Output limit length must be a positive integer.');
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
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          grader,
          io_method: ioMethod,
          io_input_file: ioInputFile.trim(),
          io_output_file: ioOutputFile.trim(),
          checker,
          checker_args: checkerArgs,
          custom_checker_file: customCheckerFile.trim(),
          output_limit_length: parsedOutLimit,
          clear_zip: clearZip,
          testcases: activeRows,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed to save problem data');
      } else if (json.data) {
        applyServerState(json.data);
        setSuccessMsg(t('data.saved_success'));
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while saving data');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCurrentZip = async () => {
    if (!zipDownloadUrl || !token) return;
    try {
      const res = await fetch(zipDownloadUrl, {
        headers: { Authorization: `Bearer ${token}` },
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

  // Track batch depth per row without reassigning local state inside render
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
      <div className="py-14 text-center text-sm text-slate-500 dark:text-zinc-400">
        Loading test data for <span className="font-mono font-bold">{code}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6 py-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('data.back_to_admin')}
          </Link>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
              <span>{t('data.editing_title')}</span>
              <span className="font-mono text-rose-600 dark:text-rose-400">[{code}]</span>
              {problemName && (
                <span className="text-slate-600 dark:text-zinc-300 font-semibold">
                  - {problemName}
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={`/problem/${code}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition"
          >
            <Edit className="w-3.5 h-3.5" />
            {t('problem.statement')}
          </Link>
          <button
            type="button"
            onClick={() => setIsYamlOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" />
            {t('data.view_yaml')}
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

      {/* Top Configuration & Archive Card */}
      <form onSubmit={handleSaveConfig} className="space-y-6">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              {t('data.config_section')}
            </h2>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? t('data.saving') : t('data.save')}
            </button>
          </div>

          {/* DATA ZIP FILE Row */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                  {t('data.zip_file')}
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-zinc-400">{t('data.currently')}:</span>
                  {zipFilename ? (
                    <button
                      type="button"
                      onClick={handleDownloadCurrentZip}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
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
                    className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
                  />
                  {t('data.clear_zip')}
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  {t('data.choose_file')}
                </label>
                <input
                  type="file"
                  accept=".zip,application/zip"
                  onChange={(e) => setSelectedZipFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-600 dark:text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-200 dark:file:bg-zinc-800 file:text-slate-800 dark:file:text-zinc-200 hover:file:bg-slate-300 dark:hover:file:bg-zinc-700 cursor-pointer"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  {t('data.format_label')}
                </label>
                <select
                  value={archiveFormat}
                  onChange={(e) =>
                    setArchiveFormat(e.target.value as 'auto' | 'themis' | 'codeforces')
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                >
                  <option value="auto">{t('data.format_auto')}</option>
                  <option value="themis">{t('data.format_themis')}</option>
                  <option value="codeforces">{t('data.format_codeforces')}</option>
                </select>
              </div>

              <div className="md:col-span-3 flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={uploading || (!selectedZipFile && !selectedCheckerFile)}
                  onClick={handleUploadArchive}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? t('data.uploading') : t('data.upload_detect')}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPopulate}
                  onChange={(e) => setAutoPopulate(e.target.checked)}
                  className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
                />
                {t('data.auto_populate')}
              </label>

              <button
                type="button"
                onClick={() => setIsBuildModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {t('data.or_build_zip')}
              </button>
            </div>

            <ChunkedUploadProgress
              uploads={chunkUploads}
              onCancel={cancelChunkUpload}
              onRetry={retryChunkUpload}
              onDismiss={dismissChunkUpload}
            />
          </div>

          {/* GRADER / IO METHOD / CHECKER / OUTPUT LIMIT Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
                {t('data.grader')}
              </label>
              <select
                value={grader}
                onChange={(e) => setGrader(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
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
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
                {t('data.io_method')}
              </label>
              <select
                value={ioMethod}
                onChange={(e) => setIoMethod(e.target.value as 'standard' | 'file')}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
              >
                <option value="standard">{t('data.io_standard')}</option>
                <option value="file">{t('data.io_file')}</option>
              </select>
            </div>
          </div>

          {ioMethod === 'file' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl border border-amber-500/30 bg-amber-500/5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  {t('data.io_input_file')} *
                </label>
                <input
                  type="text"
                  required
                  value={ioInputFile}
                  onChange={(e) => setIoInputFile(e.target.value)}
                  placeholder="trappingrain.INP"
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  {t('data.io_output_file')} *
                </label>
                <input
                  type="text"
                  required
                  value={ioOutputFile}
                  onChange={(e) => setIoOutputFile(e.target.value)}
                  placeholder="trappingrain.OUT"
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
                  {t('data.checker')}
                </label>
                <select
                  value={checker}
                  onChange={(e) => setChecker(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                >
                  <option value="standard">Standard</option>
                  <option value="floats">Floats</option>
                  <option value="floatsabs">Floats (abs)</option>
                  <option value="floatsrel">Floats (rel)</option>
                  <option value="identical">Identical</option>
                  <option value="bridged">Bridged (testlib.h)</option>
                  <option value="themis">Themis Custom Checker</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  {t('data.checker_args')}
                </label>
                <input
                  type="text"
                  value={checkerArgs}
                  onChange={(e) => setCheckerArgs(e.target.value)}
                  placeholder="e.g. 1e-6 or precision=6"
                  className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  {t('data.custom_checker')}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    accept=".cpp,.cc,.c,.pas,.pp"
                    onChange={(e) => setSelectedCheckerFile(e.target.files?.[0] || null)}
                    className="block flex-1 text-xs text-slate-600 dark:text-zinc-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-200 dark:file:bg-zinc-800 file:text-slate-800 dark:file:text-zinc-200 cursor-pointer"
                  />
                  {customCheckerFile && (
                    <span className="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                      {customCheckerFile}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
                {t('data.output_limit')}
              </label>
              <input
                type="number"
                min={1}
                step={1024}
                value={outputLimitInput}
                onChange={(e) => setOutputLimitInput(e.target.value)}
                placeholder="20971520"
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
              />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                {t('data.output_limit_help')}
              </p>
            </div>
          </div>
        </div>

        {/* Interactive Testcases Table */}
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-visible">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                {t('data.testcases_section')} ({rows.filter((r) => !r._deleted).length})
              </h2>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? t('data.saving') : t('data.save')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-400 border-b border-slate-200 dark:border-zinc-800 font-bold uppercase tracking-wider">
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
                        className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
                      />
                      <span>{t('data.col_delete')}</span>
                    </label>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 px-4 text-center text-slate-400 italic"
                    >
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
                              ? 'bg-indigo-500/5'
                              : row.case_type === 'batch_end'
                                ? 'bg-slate-50/70 dark:bg-zinc-950/60'
                                : 'hover:bg-slate-50 dark:hover:bg-zinc-800/30'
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
                              className="p-1 rounded border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === rows.length - 1}
                              onClick={() => moveRow(idx, 1)}
                              title={t('data.move_down')}
                              className="p-1 rounded border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <span className="ml-1 font-mono font-bold text-slate-600 dark:text-zinc-300">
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
                              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5 text-xs font-medium text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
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
                              updateRow(row._uid, {
                                points: Number(e.target.value) || 0,
                              })
                            }
                            className="w-20 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 disabled:opacity-40 px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                          />
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={row.case_type === 'batch_end'}
                            checked={row.is_pretest}
                            onChange={(e) =>
                              updateRow(row._uid, { is_pretest: e.target.checked })
                            }
                            className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
                          />
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={Boolean(row._deleted)}
                            onChange={(e) =>
                              updateRow(row._uid, { _deleted: e.target.checked })
                            }
                            className="rounded border-slate-300 dark:border-zinc-700 text-rose-600 focus:ring-rose-500"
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
      {isYamlOpen && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-3xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-indigo-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  {t('data.yaml_modal_title')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsYamlOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <pre className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-950 text-emerald-300 p-4 text-xs font-mono leading-relaxed">
              {generatedYaml || '# Empty manifest'}
            </pre>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCopyYaml}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {yamlCopied ? t('data.copied') : t('data.copy_yaml')}
              </button>
              <button
                type="button"
                onClick={handleDownloadYaml}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t('data.download_yaml')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-file Build ZIP Modal */}
      {isBuildModalOpen && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleBuildZip}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-xl max-w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-rose-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  {t('data.build_zip_title')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBuildModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-zinc-400">
              {t('data.build_zip_desc')}
            </p>

            <input
              type="file"
              multiple
              onChange={(e) =>
                setLooseFiles(e.target.files ? Array.from(e.target.files) : [])
              }
              className="block w-full text-xs text-slate-600 dark:text-zinc-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-rose-500/10 file:text-rose-600 dark:file:text-rose-400 cursor-pointer"
            />

            {looseFiles.length > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3 space-y-1 text-xs font-mono text-slate-700 dark:text-zinc-300">
                {looseFiles.map((f, i) => (
                  <div key={i} className="flex justify-between">
                    <span className="truncate">{f.name}</span>
                    <span className="text-slate-400">{formatBytes(f.size)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBuildModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={buildingZip || looseFiles.length === 0}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {buildingZip ? t('data.uploading') : t('data.build_zip_submit')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
