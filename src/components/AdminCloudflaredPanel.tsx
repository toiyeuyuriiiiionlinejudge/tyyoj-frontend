/**
 * @file Owner-only Cloudflare Tunnel (`cloudflared`) administration panel.
 *
 * Manages Zero Trust Token vs locally-managed credentials JSON, edge/transport flags,
 * `originRequest` tuning, ordered ingress rules (`http://tyyoj-nginx:7729`), generated
 * `config.yml` preview, Podman container restart, and sanitized runtime logs.
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  Network,
  Plus,
  RefreshCw,
  Save,
  Server,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { parseApiError, type ParsedApiError } from '../utils/apiError';
import { ApiErrorAlert } from './ApiErrorAlert';
import { ModalOverlay } from './Portal';

export interface CloudflaredIngressRule {
  hostname: string;
  path: string;
  service: string;
  no_tls_verify?: boolean;
  origin_server_name?: string;
  http_host_header?: string;
}

export interface CloudflaredRuntimeStatus {
  container_exists: boolean;
  running: boolean;
  status: string;
  uptime: string;
  health: string;
  network?: string;
  networks?: string[];
  nginx_container?: string;
  resolution_mode?: string;
  origin_url?: string;
  origin_reachable?: boolean;
  origin_status?: string;
  last_error?: string;
}

export interface CloudflaredConfigData {
  enabled: boolean;
  auth_mode: 'token' | 'credentials';
  has_token: boolean;
  has_credentials: boolean;
  tunnel_id: string;
  protocol: 'auto' | 'quic' | 'http2';
  edge_ip_version: 'auto' | '4' | '6';
  ha_connections: number;
  loglevel: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  transport_loglevel: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  metrics_enabled: boolean;
  metrics_port: number;
  no_autoupdate: boolean;
  grace_period_seconds: number;
  retries: number;
  warp_routing_enabled: boolean;
  connect_timeout_seconds: number;
  tls_timeout_seconds: number;
  tcp_keepalive_seconds: number;
  keepalive_connections: number;
  keepalive_timeout_seconds: number;
  no_tls_verify: boolean;
  origin_server_name: string;
  http_host_header: string;
  disable_chunked_encoding: boolean;
  proxy_address: string;
  ingress_rules: CloudflaredIngressRule[];
  updated_at?: string;
  config_yml_preview: string;
  runtime: CloudflaredRuntimeStatus;
}

interface AdminCloudflaredPanelProps {
  token: string;
  onToast: (msg: string, isError?: boolean) => void;
}

const DEFAULT_FORM: CloudflaredConfigData = {
  enabled: false,
  auth_mode: 'token',
  has_token: false,
  has_credentials: false,
  tunnel_id: '',
  protocol: 'auto',
  edge_ip_version: 'auto',
  ha_connections: 4,
  loglevel: 'info',
  transport_loglevel: 'warn',
  metrics_enabled: true,
  metrics_port: 2000,
  no_autoupdate: true,
  grace_period_seconds: 30,
  retries: 5,
  warp_routing_enabled: false,
  connect_timeout_seconds: 30,
  tls_timeout_seconds: 10,
  tcp_keepalive_seconds: 30,
  keepalive_connections: 100,
  keepalive_timeout_seconds: 90,
  no_tls_verify: false,
  origin_server_name: '',
  http_host_header: '',
  disable_chunked_encoding: false,
  proxy_address: '127.0.0.1',
  ingress_rules: [
    { hostname: '', path: '', service: 'http://tyyoj-nginx:7729' },
    { hostname: '', path: '', service: 'http_status:404' },
  ],
  config_yml_preview: '',
  runtime: {
    container_exists: false,
    running: false,
    status: 'stopped',
    uptime: '',
    health: 'none',
    network: '',
    networks: [],
    nginx_container: '',
    resolution_mode: '',
    origin_url: '',
    origin_reachable: false,
    origin_status: '',
  },
};

const RESOLUTION_MODE_META: Record<
  string,
  { labelKey: string; badgeCls: string }
> = {
  nginx_container_dns: {
    labelKey: 'cf.resolution_nginx_dns',
    badgeCls:
      'bg-slate-200/75 dark:bg-zinc-700/80 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-zinc-600',
  },
  nginx_container_bridge: {
    labelKey: 'cf.resolution_nginx_bridge',
    badgeCls:
      'bg-slate-200/75 dark:bg-zinc-700/80 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-zinc-600',
  },
  host_gateway_fallback: {
    labelKey: 'cf.resolution_host_gateway',
    badgeCls:
      'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  env_override: {
    labelKey: 'cf.resolution_env_override',
    badgeCls:
      'bg-slate-200/75 dark:bg-zinc-700/80 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-zinc-600',
  },
};

/**
 * Resolves the localized badge label and Tailwind styling for a Podman upstream
 * resolution strategy, falling back cleanly for unmapped backend values.
 */
function getResolutionModeMeta(
  mode: string | undefined,
  t: (key: string) => string,
): { label: string; badgeCls: string } | null {
  const normalized = mode?.trim();
  if (!normalized) return null;
  const entry = RESOLUTION_MODE_META[normalized];
  if (!entry) {
    return {
      label: normalized,
      badgeCls:
        'bg-slate-200/75 dark:bg-zinc-700/80 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-zinc-600',
    };
  }
  return {
    label: t(entry.labelKey),
    badgeCls: entry.badgeCls,
  };
}

/**
 * Parses a numeric input value with a finite fallback so empty or invalid entries
 * never propagate `NaN` into component state or JSON payloads.
 */
function parseFiniteNumber(raw: string | number, fallback: number): number {
  if (typeof raw === 'string' && raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Bilingual Cloudflared tunnel control panel restricted to `owner` accounts.
 */
export const AdminCloudflaredPanel: React.FC<AdminCloudflaredPanelProps> = ({
  token,
  onToast,
}) => {
  const { t } = useI18n();
  const [form, setForm] = useState<CloudflaredConfigData>(DEFAULT_FORM);
  const [tunnelTokenInput, setTunnelTokenInput] = useState('');
  const [credentialsInput, setCredentialsInput] = useState('');
  const [clearToken, setClearToken] = useState(false);
  const [clearCreds, setClearCreds] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [showCreds, setShowCreds] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [showTransport, setShowTransport] = useState(true);
  const [showOriginReq, setShowOriginReq] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [panelError, setPanelError] = useState<ParsedApiError | null>(null);
  const { copiedKey, copy } = useCopyToClipboard(2000);

  useEffect(() => {
    let active = true;
    fetch('/api/v2/admin/cloudflared', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, d })))
      .then(({ ok, status, d }) => {
        if (!active) return;
        if (ok && d?.data) {
          setForm(d.data as CloudflaredConfigData);
        } else if (!ok) {
          setPanelError(parseApiError(d, t('cf.save_failed'), status));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t, token]);

  const fetchLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await fetch('/api/v2/admin/cloudflared/logs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json();
      if (res.ok && Array.isArray(d?.logs)) {
        setLogs(d.logs);
      } else {
        const parsed = parseApiError(d, t('cf.logs_error'), res.status);
        setPanelError(parsed);
        onToast(parsed.message, true);
      }
    } catch {
      onToast(t('cf.logs_error'), true);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        enabled: form.enabled,
        auth_mode: form.auth_mode,
        tunnel_id: form.tunnel_id,
        protocol: form.protocol,
        edge_ip_version: form.edge_ip_version,
        ha_connections: parseFiniteNumber(form.ha_connections, DEFAULT_FORM.ha_connections),
        loglevel: form.loglevel,
        transport_loglevel: form.transport_loglevel,
        metrics_enabled: form.metrics_enabled,
        metrics_port: parseFiniteNumber(form.metrics_port, DEFAULT_FORM.metrics_port),
        no_autoupdate: form.no_autoupdate,
        grace_period_seconds: parseFiniteNumber(form.grace_period_seconds, DEFAULT_FORM.grace_period_seconds),
        retries: parseFiniteNumber(form.retries, DEFAULT_FORM.retries),
        warp_routing_enabled: form.warp_routing_enabled,
        connect_timeout_seconds: parseFiniteNumber(form.connect_timeout_seconds, DEFAULT_FORM.connect_timeout_seconds),
        tls_timeout_seconds: parseFiniteNumber(form.tls_timeout_seconds, DEFAULT_FORM.tls_timeout_seconds),
        tcp_keepalive_seconds: parseFiniteNumber(form.tcp_keepalive_seconds, DEFAULT_FORM.tcp_keepalive_seconds),
        keepalive_connections: parseFiniteNumber(form.keepalive_connections, DEFAULT_FORM.keepalive_connections),
        keepalive_timeout_seconds: parseFiniteNumber(form.keepalive_timeout_seconds, DEFAULT_FORM.keepalive_timeout_seconds),
        no_tls_verify: form.no_tls_verify,
        origin_server_name: form.origin_server_name,
        http_host_header: form.http_host_header,
        disable_chunked_encoding: form.disable_chunked_encoding,
        proxy_address: form.proxy_address,
        ingress_rules: form.ingress_rules,
        clear_token: clearToken,
        clear_credentials: clearCreds,
      };
      if (tunnelTokenInput.trim()) payload.tunnel_token = tunnelTokenInput.trim();
      if (credentialsInput.trim()) payload.credentials_json = credentialsInput.trim();

      const res = await fetch('/api/v2/admin/cloudflared', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (res.ok && d?.data) {
        setPanelError(null);
        setForm(d.data as CloudflaredConfigData);
        setTunnelTokenInput('');
        setCredentialsInput('');
        setClearToken(false);
        setClearCreds(false);
        onToast(d.message || t('cf.saved_ok'));
      } else {
        const parsed = parseApiError(d, t('cf.save_failed'), res.status);
        setPanelError(parsed);
        onToast(parsed.message, true);
      }
    } catch {
      setPanelError({ message: t('cf.save_failed') });
      onToast(t('cf.save_failed'), true);
    } finally {
      setSaving(false);
    }
  };

  const handleRestart = async () => {
    setRestarting(true);
    try {
      const res = await fetch('/api/v2/admin/cloudflared/restart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json();
      if (res.ok && d?.runtime) {
        setPanelError(null);
        setForm((prev) => ({ ...prev, runtime: d.runtime as CloudflaredRuntimeStatus }));
        onToast(t('cf.restarted_ok'));
      } else {
        const parsed = parseApiError(d, t('cf.restart_failed'), res.status);
        setPanelError(parsed);
        onToast(parsed.message, true);
      }
    } catch {
      setPanelError({ message: t('cf.restart_failed') });
      onToast(t('cf.restart_failed'), true);
    } finally {
      setRestarting(false);
    }
  };

  const updateRule = (idx: number, patch: Partial<CloudflaredIngressRule>) => {
    setForm((prev) => ({
      ...prev,
      ingress_rules: prev.ingress_rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));
  };

  const moveRule = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= form.ingress_rules.length) return;
    setForm((prev) => {
      const next = [...prev.ingress_rules];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return { ...prev, ingress_rules: next };
    });
  };

  const statusBadge = () => {
    const rt = form.runtime;
    if (saving || restarting) {
      return {
        label: t('cf.status_provisioning'),
        cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      };
    }
    if (rt.status === 'error' || rt.last_error) {
      return {
        label: t('cf.status_error'),
        cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
      };
    }
    if (rt.running) {
      return {
        label: t('cf.status_running'),
        cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    }
    return {
      label: t('cf.status_stopped'),
      cls: 'bg-slate-200/70 dark:bg-zinc-800 text-slate-700 dark:text-slate-300 border-slate-900/15 dark:border-white/15',
    };
  };

  const badge = statusBadge();
  const rt = form.runtime;
  const primaryNetwork = rt.network?.trim() || rt.networks?.[0]?.trim() || '';
  const extraNetworkCount =
    rt.networks && rt.networks.length > 1 ? rt.networks.length - 1 : 0;
  const nginxContainer = rt.nginx_container?.trim() || '';
  const resolutionMeta = getResolutionModeMeta(rt.resolution_mode, t);
  const originUrl = rt.origin_url?.trim() || '';
  const originStatus = rt.origin_status?.trim() || '';
  const hasOriginReachability = typeof rt.origin_reachable === 'boolean';
  const showTelemetryRow =
    hasOriginReachability ||
    Boolean(primaryNetwork || nginxContainer || resolutionMeta || originUrl || originStatus);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-slate-100 dark:bg-zinc-900 animate-pulse" />
        <div className="h-56 rounded-2xl bg-slate-100 dark:bg-zinc-900 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <ApiErrorAlert error={panelError} isAdmin onDismiss={() => setPanelError(null)} />
      {/* Status & Lifecycle Bar */}
      <div className="p-5 rounded-2xl tyyoj-glass shadow-sm space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('cf.title')}</h2>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('cf.subtitle')}</p>
              {rt.uptime && (
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-words [overflow-wrap:anywhere]">
                  {t('cf.uptime_label')}: {rt.uptime} · health: {rt.health}
                </p>
              )}
              {rt.last_error && (
                <p className="text-[11px] font-mono text-rose-600 dark:text-rose-400 break-words [overflow-wrap:anywhere]">
                  {rt.last_error}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-50 dark:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              {t('cf.preview_yml')}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !showLogsDrawer;
                setShowLogsDrawer(next);
                if (next) void fetchLogs();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-50 dark:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              {t('cf.view_logs')}
            </button>
            <button
              type="button"
              disabled={!form.enabled || restarting}
              onClick={handleRestart}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${restarting ? 'animate-spin' : ''}`} />
              {t('cf.restart_btn')}
            </button>
          </div>
        </div>

        {/* Podman Network & Upstream Origin Reachability Telemetry */}
        {showTelemetryRow && (
          <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {hasOriginReachability && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border max-w-full ${
                    rt.origin_reachable
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  }`}
                >
                  {rt.origin_reachable ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {rt.origin_reachable ? t('cf.origin_reachable') : t('cf.origin_unreachable')}
                  </span>
                </span>
              )}

              {primaryNetwork && (
                <span
                  title={rt.networks && rt.networks.length > 0 ? rt.networks.join(', ') : primaryNetwork}
                  className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] border border-slate-900/15 dark:border-white/15 bg-slate-100/80 dark:bg-zinc-800/80 text-slate-700 dark:text-slate-200 max-w-full min-w-0"
                >
                  <Network className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0">
                    {t('cf.network_label')}:
                  </span>
                  <code className="font-mono font-semibold break-all">{primaryNetwork}</code>
                  {extraNetworkCount > 0 && (
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      +{extraNetworkCount}
                    </span>
                  )}
                </span>
              )}

              {(nginxContainer || resolutionMeta) && (
                <span className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] border border-slate-900/15 dark:border-white/15 bg-slate-50 dark:bg-zinc-800/60 text-slate-700 dark:text-slate-200 max-w-full min-w-0">
                  <Server className="w-3 h-3 text-slate-500 dark:text-slate-400 shrink-0" />
                  {nginxContainer && (
                    <>
                      <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        {t('cf.nginx_label')}:
                      </span>
                      <code className="font-mono font-semibold break-all">{nginxContainer}</code>
                    </>
                  )}
                  {resolutionMeta && (
                    <span
                      title={rt.resolution_mode}
                      data-resolution-mode={rt.resolution_mode}
                      className={`px-1.5 py-px rounded-md text-[10px] font-mono font-semibold border ${resolutionMeta.badgeCls}`}
                    >
                      {resolutionMeta.label}
                    </span>
                  )}
                </span>
              )}
            </div>

            {(originUrl || originStatus) && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] min-w-0">
                {originUrl && (
                  <span className="inline-flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                    <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0">
                      {t('cf.origin_label')}:
                    </span>
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-slate-300 font-mono break-all max-w-full">
                      {originUrl}
                    </code>
                  </span>
                )}
                {originStatus && (
                  <span
                    className={`font-mono break-words [overflow-wrap:anywhere] max-w-full ${
                      rt.origin_reachable
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {originStatus}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Container Logs Drawer */}
      {showLogsDrawer && (
        <div className="p-4 rounded-2xl border border-slate-900/10 dark:border-white/10 bg-slate-950 text-zinc-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold font-mono text-zinc-300">
              tyyoj-cloudflared logs (tail 100)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchLogs()}
                disabled={logsLoading}
                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold cursor-pointer"
              >
                {logsLoading ? '...' : t('cf.refresh_logs')}
              </button>
              <button
                type="button"
                onClick={() => setShowLogsDrawer(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <pre className="max-h-60 overflow-y-auto text-[11px] font-mono leading-relaxed whitespace-pre-wrap text-emerald-300">
            {logs.length > 0 ? logs.join('\n') : t('cf.no_logs')}
          </pre>
        </div>
      )}

      {/* Configuration Form */}
      <form onSubmit={handleSave} className="space-y-5">
        {/* Master Enable Switch & Credentials Section */}
        <div className="p-5 rounded-2xl tyyoj-glass space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-900/10 dark:border-white/10">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="w-4 h-4 accent-pink-600 rounded"
              />
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('cf.enable_label')}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {t('cf.enable_hint')}
                </div>
              </div>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, auth_mode: 'token' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  form.auth_mode === 'token'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {t('cf.mode_token')}
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, auth_mode: 'credentials' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  form.auth_mode === 'credentials'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {t('cf.mode_credentials')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t('cf.tunnel_id_label')}
              </label>
              <input
                type="text"
                value={form.tunnel_id}
                onChange={(e) => setForm({ ...form, tunnel_id: e.target.value })}
                placeholder="optional-uuid-or-name"
                className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            {form.auth_mode === 'token' ? (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {t('cf.token_label')}
                  </label>
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                    {form.has_token ? t('cf.secret_stored') : t('cf.secret_empty')}
                  </span>
                </div>
                <div className="relative flex items-center gap-1.5">
                  <input
                    type={showToken ? 'text' : 'password'}
                    autoComplete="off"
                    value={tunnelTokenInput}
                    onChange={(e) => setTunnelTokenInput(e.target.value)}
                    placeholder={form.has_token ? '•••••••••••••••• (leave blank to keep stored)' : 'eyJhIjoi...'}
                    className="flex-1 rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((p) => !p)}
                    className="p-2 rounded-xl border border-slate-900/15 dark:border-white/15 text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {form.has_token && (
                  <label className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearToken}
                      onChange={(e) => setClearToken(e.target.checked)}
                    />
                    <span>{t('cf.clear_secret')}</span>
                  </label>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {t('cf.credentials_label')}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      {form.has_credentials ? t('cf.secret_stored') : t('cf.secret_empty')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCreds((p) => !p)}
                      className="text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      {showCreds ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={showCreds ? 4 : 2}
                  value={credentialsInput}
                  onChange={(e) => setCredentialsInput(e.target.value)}
                  placeholder='{"AccountTag":"...","TunnelSecret":"...","TunnelID":"..."}'
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                />
                {form.has_credentials && (
                  <label className="inline-flex items-center gap-1.5 mt-1 text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearCreds}
                      onChange={(e) => setClearCreds(e.target.checked)}
                    />
                    <span>{t('cf.clear_secret')}</span>
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Collapsible: Transport & Edge */}
        <div className="rounded-2xl tyyoj-glass overflow-hidden">
          <button
            type="button"
            onClick={() => setShowTransport((p) => !p)}
            className="w-full flex items-center justify-between px-5 py-3.5 text-left text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-800/50 cursor-pointer"
          >
            <span>{t('cf.section_transport')}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showTransport ? 'rotate-180' : ''}`} />
          </button>
          {showTransport && (
            <div className="p-5 pt-2 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">protocol</label>
                <select
                  value={form.protocol}
                  onChange={(e) => setForm({ ...form, protocol: e.target.value as CloudflaredConfigData['protocol'] })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-slate-900 dark:text-white"
                >
                  <option value="auto">auto</option>
                  <option value="quic">quic</option>
                  <option value="http2">http2</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">edge-ip-version</label>
                <select
                  value={form.edge_ip_version}
                  onChange={(e) => setForm({ ...form, edge_ip_version: e.target.value as CloudflaredConfigData['edge_ip_version'] })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-slate-900 dark:text-white"
                >
                  <option value="auto">auto</option>
                  <option value="4">4 (IPv4)</option>
                  <option value="6">6 (IPv6)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">ha-connections (1-8)</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={form.ha_connections}
                  onChange={(e) =>
                    setForm({ ...form, ha_connections: parseFiniteNumber(e.target.value, DEFAULT_FORM.ha_connections) })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">loglevel</label>
                <select
                  value={form.loglevel}
                  onChange={(e) => setForm({ ...form, loglevel: e.target.value as CloudflaredConfigData['loglevel'] })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-slate-900 dark:text-white"
                >
                  {['debug', 'info', 'warn', 'error', 'fatal'].map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">transport-loglevel</label>
                <select
                  value={form.transport_loglevel}
                  onChange={(e) => setForm({ ...form, transport_loglevel: e.target.value as CloudflaredConfigData['transport_loglevel'] })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-slate-900 dark:text-white"
                >
                  {['debug', 'info', 'warn', 'error', 'fatal'].map((lvl) => (
                    <option key={lvl} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">grace-period (s)</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={form.grace_period_seconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      grace_period_seconds: parseFiniteNumber(e.target.value, DEFAULT_FORM.grace_period_seconds),
                    })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">retries</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.retries}
                  onChange={(e) =>
                    setForm({ ...form, retries: parseFiniteNumber(e.target.value, DEFAULT_FORM.retries) })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">metrics port</label>
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={form.metrics_port}
                  onChange={(e) =>
                    setForm({ ...form, metrics_port: parseFiniteNumber(e.target.value, DEFAULT_FORM.metrics_port) })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.metrics_enabled}
                    onChange={(e) => setForm({ ...form, metrics_enabled: e.target.checked })}
                  />
                  <span>metrics enabled</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.no_autoupdate}
                    onChange={(e) => setForm({ ...form, no_autoupdate: e.target.checked })}
                  />
                  <span>no-autoupdate</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.warp_routing_enabled}
                    onChange={(e) => setForm({ ...form, warp_routing_enabled: e.target.checked })}
                  />
                  <span>warp-routing</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Collapsible: Origin Request Tuning */}
        <div className="rounded-2xl tyyoj-glass overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOriginReq((p) => !p)}
            className="w-full flex items-center justify-between px-5 py-3.5 text-left text-sm font-bold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-800/50 cursor-pointer"
          >
            <span>{t('cf.section_origin')}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showOriginReq ? 'rotate-180' : ''}`} />
          </button>
          {showOriginReq && (
            <div className="p-5 pt-2 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">connectTimeout (s)</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={form.connect_timeout_seconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      connect_timeout_seconds: parseFiniteNumber(e.target.value, DEFAULT_FORM.connect_timeout_seconds),
                    })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">tlsTimeout (s)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={form.tls_timeout_seconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tls_timeout_seconds: parseFiniteNumber(e.target.value, DEFAULT_FORM.tls_timeout_seconds),
                    })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">tcpKeepAlive (s)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={form.tcp_keepalive_seconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      tcp_keepalive_seconds: parseFiniteNumber(e.target.value, DEFAULT_FORM.tcp_keepalive_seconds),
                    })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">keepAliveConnections</label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={form.keepalive_connections}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      keepalive_connections: parseFiniteNumber(e.target.value, DEFAULT_FORM.keepalive_connections),
                    })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">keepAliveTimeout (s)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={form.keepalive_timeout_seconds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      keepalive_timeout_seconds: parseFiniteNumber(
                        e.target.value,
                        DEFAULT_FORM.keepalive_timeout_seconds
                      ),
                    })
                  }
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">originServerName</label>
                <input
                  type="text"
                  value={form.origin_server_name}
                  onChange={(e) => setForm({ ...form, origin_server_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">httpHostHeader</label>
                <input
                  type="text"
                  value={form.http_host_header}
                  onChange={(e) => setForm({ ...form, http_host_header: e.target.value })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">proxyAddress</label>
                <input
                  type="text"
                  value={form.proxy_address}
                  onChange={(e) => setForm({ ...form, proxy_address: e.target.value })}
                  className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.no_tls_verify}
                    onChange={(e) => setForm({ ...form, no_tls_verify: e.target.checked })}
                  />
                  <span>noTLSVerify</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.disable_chunked_encoding}
                    onChange={(e) => setForm({ ...form, disable_chunked_encoding: e.target.checked })}
                  />
                  <span>disableChunkedEncoding</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Ordered Ingress Rules Builder */}
        <div className="p-5 rounded-2xl tyyoj-glass space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('cf.section_ingress')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('cf.ingress_hint')}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  ingress_rules: [
                    { hostname: '', path: '', service: 'http://tyyoj-nginx:7729' },
                    ...prev.ingress_rules,
                  ],
                }))
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('cf.add_rule')}
            </button>
          </div>

          <div className="space-y-2.5">
            {form.ingress_rules.map((rule, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.03] space-y-2 text-xs"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-4">
                    <input
                      type="text"
                      value={rule.hostname}
                      onChange={(e) => updateRule(idx, { hostname: e.target.value })}
                      placeholder="hostname (e.g. oj.example.com)"
                      className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      value={rule.path}
                      onChange={(e) => updateRule(idx, { path: e.target.value })}
                      placeholder="path (optional e.g. /api/*)"
                      className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      value={rule.service}
                      onChange={(e) => updateRule(idx, { service: e.target.value })}
                      placeholder="http://tyyoj-nginx:7729"
                      className="w-full rounded-lg border border-slate-900/15 dark:border-white/15 tyyoj-glass px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveRule(idx, -1)}
                      className="p-1.5 rounded bg-white dark:bg-zinc-800 border border-slate-900/15 dark:border-white/15 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === form.ingress_rules.length - 1}
                      onClick={() => moveRule(idx, 1)}
                      className="p-1.5 rounded bg-white dark:bg-zinc-800 border border-slate-900/15 dark:border-white/15 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={form.ingress_rules.length <= 1}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          ingress_rules: prev.ingress_rules.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold shadow-lg shadow-pink-500/20 disabled:opacity-50 cursor-pointer active:scale-[0.98]"
          >
            <Save className="w-4 h-4" />
            {saving ? t('cf.saving') : t('cf.save_apply')}
          </button>
        </div>
      </form>

      {/* Preview config.yml Modal */}
      <ModalOverlay
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        containerClassName="max-w-2xl"
        backdropClass="bg-black/70 backdrop-blur-xs"
      >
          <div className="w-full max-h-[85vh] flex flex-col rounded-2xl tyyoj-glass-modal shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-900/10 dark:border-white/10">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('cf.preview_yml')} (/var/cloudflared/config.yml)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copy('cf-yml', form.config_yml_preview)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-xs font-semibold cursor-pointer"
                >
                  {copiedKey === 'cf-yml' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'cf-yml' ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="p-4 overflow-y-auto text-xs font-mono text-slate-800 dark:text-emerald-300 bg-slate-900/[0.03] dark:bg-white/[0.03] whitespace-pre-wrap">
              {form.config_yml_preview}
            </pre>
          </div>
      </ModalOverlay>
    </div>
  );
};
