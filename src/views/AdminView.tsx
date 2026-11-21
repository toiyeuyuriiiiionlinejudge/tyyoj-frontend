import React, { useEffect, useState } from 'react';
import { Shield, RefreshCw, UserCheck, Ban, VolumeX, Server, CheckCircle, AlertTriangle } from 'lucide-react';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';

export const AdminView: React.FC = () => {
  const { token } = useAuth();
  const [systemInfo, setSystemInfo] = useState<any>(null);
  const [judges, setJudges] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [targetUser, setTargetUser] = useState('contestant');
  const [impersonateMsg, setImpersonateMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const fetchAdminData = () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };

    fetch('/api/admin/system', { headers })
      .then((r) => r.json())
      .then((d) => setSystemInfo(d))
      .catch(() => {});

    fetch('/api/admin/judges', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setJudges(d.data);
      })
      .catch(() => {});

    fetch('/api/admin/users', { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setUsersList(d.data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchAdminData();
  }, [token]);

  const handleImpersonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setImpersonateMsg(null);

    const res = await fetch('/api/admin/impersonate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ target_username: targetUser }),
    });
    const d = await res.json();
    if (res.ok) {
      setImpersonateMsg({ text: d.message || 'Impersonation active', isError: false });
    } else {
      setImpersonateMsg({ text: d.error || 'Impersonation failed', isError: true });
    }
  };

  const handleBan = async (username: string) => {
    if (!token) return;
    const res = await fetch('/api/admin/ban', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ username, reason: 'Administrative suspension' }),
    });
    const d = await res.json();
    if (res.ok) {
      setActionMsg({ text: d.message || `User ${username} banned`, isError: false });
      fetchAdminData();
    } else {
      setActionMsg({ text: d.error || 'Failed to ban user', isError: true });
    }
  };

  const handleMute = async (username: string) => {
    if (!token) return;
    const res = await fetch('/api/admin/mute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ username, reason: 'Administrative mute' }),
    });
    const d = await res.json();
    if (res.ok) {
      setActionMsg({ text: d.message || `User ${username} muted`, isError: false });
      fetchAdminData();
    } else {
      setActionMsg({ text: d.error || 'Failed to mute user', isError: true });
    }
  };

  return (
    <ProtectedRoute requireStaff>
      <div className="max-w-6xl mx-auto py-8 space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Shield className="w-6 h-6 text-rose-500" />
            Administrative Operations Panel
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">Staff impersonation, user moderation, judge status, and diagnostics</p>
        </div>

        {actionMsg && (
          <div
            className={`p-4 rounded-xl text-sm flex items-center gap-2 ${
              actionMsg.isError
                ? 'bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300'
                : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {actionMsg.isError ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle className="w-5 h-5" />}
            {actionMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Impersonation Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 space-y-4 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              Staff User Impersonation
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Impersonate regular contestant accounts for debugging. Impersonating staff/superusers is strictly blocked.
            </p>
            {impersonateMsg && (
              <div
                className={`p-3 rounded-lg text-xs ${
                  impersonateMsg.isError
                    ? 'bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300'
                    : 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                }`}
              >
                {impersonateMsg.text}
              </div>
            )}
            <form onSubmit={handleImpersonate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 mb-1">Target Username</label>
                <input
                  type="text"
                  value={targetUser}
                  onChange={(e) => setTargetUser(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-amber-600 hover:bg-amber-500 text-white py-2 rounded-lg text-xs font-bold transition active:scale-[0.97] cursor-pointer shadow-sm"
              >
                Begin Impersonation Session
              </button>
            </form>
          </div>

          {/* Connected Judges */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 space-y-4 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Server className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
              Connected Judge Instances
            </h3>
            <div className="space-y-3">
              {judges.length === 0 ? (
                <div className="text-xs text-slate-400 dark:text-zinc-500 py-4">No judges currently reporting.</div>
              ) : (
                judges.map((j, idx) => (
                  <div key={idx} className="bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 p-3.5 rounded-xl text-xs space-y-1.5 font-mono">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-zinc-200">{j.name}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px]">
                        {j.status}
                      </span>
                    </div>
                    <div className="text-slate-500 dark:text-zinc-400 flex items-center gap-4 text-[11px]">
                      <span>Load: {j.load}</span>
                      <span>Ping: {j.ping_ms}ms</span>
                      <span>Sandbox: {j.sandboxed ? 'ptrace/unshare' : 'standard'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* User Moderation List */}
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">User Moderation &amp; Role Management</h3>
          </div>
          <table className="w-full text-left text-xs text-slate-700 dark:text-zinc-300">
            <thead className="bg-slate-100 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 uppercase border-b border-slate-200 dark:border-zinc-800">
              <tr>
                <th className="px-6 py-3">ID</th>
                <th className="px-6 py-3">Username</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-zinc-800/60 font-medium">
              {usersList.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-zinc-800/20">
                  <td className="px-6 py-3.5 font-mono text-slate-400 dark:text-slate-500">#{u.id}</td>
                  <td className="px-6 py-3.5 font-bold text-slate-900 dark:text-zinc-100">{u.username}</td>
                  <td className="px-6 py-3.5 text-slate-500 dark:text-zinc-400">{u.email}</td>
                  <td className="px-6 py-3.5">
                    {u.is_superuser ? (
                      <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">Superuser</span>
                    ) : u.is_staff ? (
                      <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">Staff</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400">User</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5">
                    {u.is_banned ? (
                      <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold">Banned</span>
                    ) : u.is_muted ? (
                      <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">Muted</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">Active</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-right space-x-2">
                    {!u.is_staff && !u.is_superuser && !u.is_banned && (
                      <button
                        onClick={() => handleBan(u.username)}
                        className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-medium transition cursor-pointer"
                        title="Ban User"
                      >
                        <Ban className="w-3.5 h-3.5" /> Ban
                      </button>
                    )}
                    {!u.is_staff && !u.is_superuser && !u.is_muted && (
                      <button
                        onClick={() => handleMute(u.username)}
                        className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 font-medium transition cursor-pointer"
                        title="Mute User"
                      >
                        <VolumeX className="w-3.5 h-3.5" /> Mute
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* System Diagnostics */}
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-6 space-y-3 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
            System Diagnostics
          </h3>
          <pre className="p-4 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl text-xs font-mono text-slate-800 dark:text-zinc-300 overflow-x-auto leading-relaxed">
            {JSON.stringify(systemInfo, null, 2) || 'Loading diagnostics...'}
          </pre>
        </div>
      </div>
    </ProtectedRoute>
  );
};
