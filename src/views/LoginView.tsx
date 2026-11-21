import React, { useState } from 'react';
import { LogIn } from 'lucide-react';

export const LoginView: React.FC = () => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin');
  const [status, setStatus] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('Verifying credentials...');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setStatus(`Successfully logged in as ${data.user.username} (Token: ${data.token.slice(0, 16)}...)`);
      } else {
        setStatus(`Login failed: ${data.error || 'Invalid credentials'}`);
      }
    } catch (err: any) {
      setStatus(`Network error: ${err.message}`);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12 space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
          <LogIn className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-white">Sign In to TYYOJ</h1>
        <p className="text-xs text-slate-400">
          Supports Django PBKDF2 (demo.json) &amp; Argon2 passwords
        </p>
      </div>

      <form onSubmit={handleLogin} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
        {status && (
          <div className="rounded-xl border border-slate-700 bg-slate-800/80 p-3 text-xs text-slate-300">
            {status}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-rose-600 hover:bg-rose-500 text-white py-2.5 rounded-lg text-sm font-semibold transition active:scale-[0.97]"
        >
          Authenticate
        </button>
      </form>
    </div>
  );
};
