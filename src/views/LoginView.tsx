import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, CheckCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginView: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatus(null);

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const body = isRegister ? { username, email, password } : { username, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (res.ok && data.status === 'success') {
        if (isRegister) {
          setStatus({ text: 'Registration successful! You may now sign in.', isError: false });
          setIsRegister(false);
        } else {
          login(data.token, data.user);
          setStatus({ text: `Logged in as ${data.user.username}`, isError: false });
          setTimeout(() => navigate('/'), 600);
        }
      } else {
        setStatus({ text: data.error || 'Authentication failed', isError: true });
      }
    } catch (err: any) {
      setStatus({ text: `Network error: ${err.message}`, isError: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12 space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
          {isRegister ? <UserPlus className="w-6 h-6" /> : <LogIn className="w-6 h-6" />}
        </div>
        <h1 className="text-2xl font-bold text-zinc-100">
          {isRegister ? 'Create TYYOJ Account' : 'Sign In to TYYOJ'}
        </h1>
        <p className="text-xs text-zinc-400">
          Supports Django PBKDF2 (demo.json) &amp; Argon2id passwords
        </p>
      </div>

      <div className="flex border-b border-zinc-800 text-sm font-medium">
        <button
          onClick={() => { setIsRegister(false); setStatus(null); }}
          className={`flex-1 pb-3 text-center transition ${
            !isRegister ? 'border-b-2 border-rose-500 text-rose-400 font-bold' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Sign In
        </button>
        <button
          onClick={() => { setIsRegister(true); setStatus(null); }}
          className={`flex-1 pb-3 text-center transition ${
            isRegister ? 'border-b-2 border-rose-500 text-rose-400 font-bold' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4 shadow-xl">
        {status && (
          <div
            className={`rounded-xl border p-3 text-xs flex items-center gap-2 ${
              status.isError
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {status.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
            {status.text}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-rose-500"
          />
        </div>

        {isRegister && (
          <div>
            <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-rose-500"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-rose-500"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-semibold transition active:scale-[0.97] cursor-pointer shadow-lg shadow-rose-600/20"
        >
          {loading ? 'Authenticating...' : isRegister ? 'Register Account' : 'Authenticate'}
        </button>
      </form>
    </div>
  );
};
