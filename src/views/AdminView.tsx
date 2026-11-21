import React, { useEffect, useState } from 'react';
import { Shield, RefreshCw, UserCheck } from 'lucide-react';

export const AdminView: React.FC = () => {
  const [systemInfo, setSystemInfo] = useState<any>(null);
  const [targetUser, setTargetUser] = useState('contestant');
  const [impersonateMsg, setImpersonateMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/system')
      .then((r) => r.json())
      .then((d) => setSystemInfo(d))
      .catch(() => {});
  }, []);

  const handleImpersonate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/impersonate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_username: targetUser }),
    });
    const d = await res.json();
    setImpersonateMsg(d.message || d.error);
  };

  return (
    <div className="max-w-4xl mx-auto py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Shield className="w-6 h-6 text-rose-500" />
          Administrative Operations Panel
        </h1>
        <p className="text-sm text-slate-400">Staff impersonation, system metrics, and submission rejudge</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Impersonation Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-400" />
            Staff User Impersonation
          </h3>
          {impersonateMsg && (
            <div className="p-3 bg-slate-800 rounded-lg text-xs text-rose-300">{impersonateMsg}</div>
          )}
          <form onSubmit={handleImpersonate} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Target Username</label>
              <input
                type="text"
                value={targetUser}
                onChange={(e) => setTargetUser(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-amber-600 hover:bg-amber-500 text-white py-2 rounded-lg text-xs font-bold transition active:scale-[0.97]"
            >
              Impersonate User
            </button>
          </form>
        </div>

        {/* System Diagnostics */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-emerald-400" />
            System Diagnostics
          </h3>
          <pre className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-slate-300 overflow-x-auto">
            {JSON.stringify(systemInfo, null, 2) || 'Loading diagnostics...'}
          </pre>
        </div>
      </div>
    </div>
  );
};
