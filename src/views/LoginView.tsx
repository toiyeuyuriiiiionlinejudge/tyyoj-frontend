/**
 * @file Sign-in, registration, and interactive password-policy checklist view (/login).
 */

import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, CheckCircle, AlertCircle, Check, X, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/useAuth';

export const LoginView: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);

  // Password Policy Analysis
  const passwordAnalysis = useMemo(() => {
    const trimmedUser = username.trim().toLowerCase();
    const emailLocal = email.split('@')[0].trim().toLowerCase();
    const pwdLower = password.toLowerCase();

    const isLengthValid = password.length >= 10 && password.length <= 128;
    const hasUppercase = /[A-Z]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSpecial = /[!@#$%^&*()_+\-=[\]{}|;':",./<>?~`]/.test(password);
    const containsUsername = trimmedUser.length >= 3 && pwdLower.includes(trimmedUser);
    const containsEmail = emailLocal.length >= 3 && pwdLower.includes(emailLocal);
    const isContextSafe = !containsUsername && !containsEmail;
    const commonWeakList = ['password', '12345678', '123456789', 'qwertyuiop', 'admin12345', 'welcome123', 'iloveyou123'];
    const isNotCommon = !commonWeakList.includes(pwdLower);
    const passwordsMatch = password.length > 0 && password === confirmPassword;

    let score = 0;
    if (isLengthValid) score += 1;
    if (hasUppercase && hasLowercase) score += 1;
    if (hasDigit) score += 1;
    if (hasSpecial) score += 1;
    if (isContextSafe && isNotCommon) score += 1;

    const allRulesPass = isLengthValid && hasUppercase && hasLowercase && hasDigit && hasSpecial && isContextSafe && isNotCommon;

    return {
      isLengthValid,
      hasUppercase,
      hasLowercase,
      hasDigit,
      hasSpecial,
      isContextSafe,
      isNotCommon,
      passwordsMatch,
      score,
      allRulesPass,
    };
  }, [password, confirmPassword, username, email]);

  const strengthLabel = useMemo(() => {
    if (password.length === 0) return { label: 'Chưa nhập / Empty', color: 'bg-slate-300 dark:bg-zinc-700', text: 'text-slate-400 dark:text-zinc-500', width: 'w-0' };
    switch (passwordAnalysis.score) {
      case 1:
        return { label: 'Rất yếu / Very Weak', color: 'bg-rose-500', text: 'text-rose-500 dark:text-rose-400', width: 'w-1/5' };
      case 2:
        return { label: 'Yếu / Weak', color: 'bg-orange-500', text: 'text-orange-500 dark:text-orange-400', width: 'w-2/5' };
      case 3:
        return { label: 'Trung bình / Fair', color: 'bg-amber-500', text: 'text-amber-500 dark:text-amber-400', width: 'w-3/5' };
      case 4:
        return { label: 'Tốt / Good', color: 'bg-blue-500', text: 'text-blue-500 dark:text-blue-400', width: 'w-4/5' };
      case 5:
        return { label: 'Rất mạnh / Very Strong', color: 'bg-emerald-500', text: 'text-emerald-500 dark:text-emerald-400', width: 'w-full' };
      default:
        return { label: 'Rất yếu / Very Weak', color: 'bg-rose-500', text: 'text-rose-500 dark:text-rose-400', width: 'w-1/5' };
    }
  }, [password, passwordAnalysis.score]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegister && (!passwordAnalysis.allRulesPass || !passwordAnalysis.passwordsMatch)) {
      setStatus({ text: 'Please ensure all password strength requirements and confirmation match.', isError: true });
      return;
    }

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
          setPassword('');
          setConfirmPassword('');
        } else {
          login(data.token, data.user);
          setStatus({ text: `Logged in as ${data.user.username}`, isError: false });
          setTimeout(() => navigate('/'), 600);
        }
      } else {
        setStatus({ text: data.error || 'Invalid request. Please check your input and try again.', isError: true });
      }
    } catch {
      setStatus({ text: 'An unexpected server error occurred. Please try again later.', isError: true });
    } finally {
      setLoading(false);
    }
  };

  const isSubmitDisabled = loading || (isRegister
    ? !username.trim() || !email.trim() || !passwordAnalysis.allRulesPass || !passwordAnalysis.passwordsMatch
    : !username.trim() || !password);

  return (
    <div className="max-w-md mx-auto py-12 space-y-6">
      <div className="text-center space-y-2">
        <img
          src="/logo.webp"
          alt="Toi Yêu Yuri Online Judge (TYYOJ) Logo"
          className="w-12 h-12 rounded-2xl object-cover ring-2 ring-rose-500/30 mx-auto"
        />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center justify-center gap-2">
          {isRegister ? <UserPlus className="w-5 h-5 text-rose-500" /> : <LogIn className="w-5 h-5 text-rose-500" />}
          <span>{isRegister ? 'Create Account' : 'Sign In'}</span>
        </h1>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Access competitive programming contests, practice problems, and community scoreboards
        </p>
      </div>

      <div className="flex border-b border-slate-200 dark:border-zinc-800 text-sm font-medium">
        <button
          type="button"
          onClick={() => { setIsRegister(false); setStatus(null); }}
          className={`flex-1 pb-3 text-center transition cursor-pointer ${
            !isRegister ? 'border-b-2 border-rose-500 text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => { setIsRegister(true); setStatus(null); }}
          className={`flex-1 pb-3 text-center transition cursor-pointer ${
            isRegister ? 'border-b-2 border-rose-500 text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
          }`}
        >
          Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-6 space-y-4 shadow-xl">
        {status && (
          <div
            className={`rounded-xl border p-3 text-xs flex items-center gap-2 ${
              status.isError
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {status.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
            {status.text}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoComplete="username"
            placeholder="e.g. tyyoj_coder"
            className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-rose-500"
          />
        </div>

        {isRegister && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="e.g. user@tyyoj.local"
              className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-rose-500"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete={isRegister ? "new-password" : "current-password"}
            placeholder="••••••••••••"
            className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-rose-500"
          />
        </div>

        {isRegister && (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
                placeholder="••••••••••••"
                className="w-full bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-rose-500"
              />
            </div>

            {/* Real-time Password Strength Meter */}
            <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-zinc-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400" />
                  Độ mạnh mật khẩu / Strength:
                </span>
                <span className={`font-semibold ${strengthLabel.text}`}>
                  {strengthLabel.label}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div className={`h-full transition-all duration-300 ${strengthLabel.color} ${strengthLabel.width}`} />
              </div>

              {/* Requirement Checklist */}
              <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.isLengthValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.isLengthValid ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Tối thiểu 10 ký tự (10–128 chars)</span>
                </div>
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.hasUppercase ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.hasUppercase ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Chữ cái in hoa A-Z (Uppercase letter)</span>
                </div>
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.hasLowercase ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.hasLowercase ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Chữ cái in thường a-z (Lowercase letter)</span>
                </div>
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.hasDigit ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.hasDigit ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Chữ số 0-9 (Numeric digit)</span>
                </div>
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.hasSpecial ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.hasSpecial ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Ký tự đặc biệt (Special char e.g. !@#$%^&*)</span>
                </div>
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.isContextSafe && passwordAnalysis.isNotCommon ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.isContextSafe && passwordAnalysis.isNotCommon ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Không chứa username/email &amp; không quá phổ biến</span>
                </div>
                <div className={`flex items-center gap-1.5 ${passwordAnalysis.passwordsMatch ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'}`}>
                  {passwordAnalysis.passwordsMatch ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                  <span>Mật khẩu xác nhận khớp nhau (Passwords match)</span>
                </div>
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={isSubmitDisabled}
          className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed text-white py-2.5 rounded-lg text-sm font-semibold transition active:scale-[0.97] cursor-pointer shadow-lg shadow-rose-600/20"
        >
          {loading ? 'Processing...' : isRegister ? 'Register Account' : 'Sign In'}
        </button>
      </form>
    </div>
  );
};
