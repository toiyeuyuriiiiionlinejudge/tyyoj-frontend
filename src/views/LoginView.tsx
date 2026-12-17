/**
 * @file Sign-in, registration (/login & /register), and interactive password-strength checklist (Độ mạnh mật khẩu).
 */

import React, { useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, CheckCircle, AlertCircle, Check, X, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import type { UserInfo } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSiteConfig } from '../context/useSiteConfig';

export const LoginView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const { t } = useI18n();
  const { siteConfig } = useSiteConfig();
  const [isRegister, setIsRegister] = useState<boolean>(() => location.pathname === '/register');
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);

  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    setIsRegister(location.pathname === '/register');
    setStatus(null);
  }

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
    const commonWeakList = [
      'password',
      '12345678',
      '123456789',
      'qwertyuiop',
      'admin12345',
      'welcome123',
      'iloveyou123',
    ];
    const isNotCommon = !commonWeakList.includes(pwdLower);
    const passwordsMatch = password.length > 0 && password === confirmPassword;

    let score = 0;
    if (isLengthValid) score += 1;
    if (hasUppercase && hasLowercase) score += 1;
    if (hasDigit) score += 1;
    if (hasSpecial) score += 1;
    if (isContextSafe && isNotCommon) score += 1;

    const allRulesPass =
      isLengthValid &&
      hasUppercase &&
      hasLowercase &&
      hasDigit &&
      hasSpecial &&
      isContextSafe &&
      isNotCommon;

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
    if (password.length === 0) {
      return {
        label: t('auth.strength_empty'),
        color: 'bg-slate-300 dark:bg-slate-700',
        text: 'text-slate-500 dark:text-slate-400',
        width: 'w-0',
      };
    }
    switch (passwordAnalysis.score) {
      case 1:
        return { label: t('auth.strength_very_weak'), color: 'bg-rose-500', text: 'text-rose-500 dark:text-rose-400', width: 'w-1/5' };
      case 2:
        return { label: t('auth.strength_weak'), color: 'bg-orange-500', text: 'text-orange-500 dark:text-orange-400', width: 'w-2/5' };
      case 3:
        return { label: t('auth.strength_fair'), color: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', width: 'w-3/5' };
      case 4:
        return { label: t('auth.strength_good'), color: 'bg-sky-500', text: 'text-sky-600 dark:text-sky-400', width: 'w-4/5' };
      case 5:
        return { label: t('auth.strength_very_strong'), color: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', width: 'w-full' };
      default:
        return { label: t('auth.strength_very_weak'), color: 'bg-rose-500', text: 'text-rose-500 dark:text-rose-400', width: 'w-1/5' };
    }
  }, [password.length, passwordAnalysis.score, t]);

  const resolveSessionUser = async (authToken: string, inlineUser: unknown): Promise<UserInfo | null> => {
    if (inlineUser && typeof inlineUser === 'object') {
      return inlineUser as UserInfo;
    }
    try {
      const meRes = await fetch('/api/v2/auth/me', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (meRes.ok) {
        const meJson = (await meRes.json()) as { data?: UserInfo };
        if (meJson?.data) return meJson.data;
      }
    } catch {
      // Fallback handled by caller
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegister && (!passwordAnalysis.allRulesPass || !passwordAnalysis.passwordsMatch)) {
      setStatus({ text: t('auth.validation_error'), isError: true });
      return;
    }

    setLoading(true);
    setStatus(null);

    try {
      const endpoint = isRegister ? '/api/v2/auth/register' : '/api/v2/auth/login';
      const body = isRegister
        ? {
            username: username.trim(),
            email: email.trim(),
            password,
            confirm_password: confirmPassword,
          }
        : { username: username.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }

      const isSuccess = res.ok && (data.status === 'success' || typeof data.token === 'string');
      if (isSuccess) {
        const returnedToken = typeof data.token === 'string' ? data.token : '';
        if (isRegister) {
          if (returnedToken) {
            const resolvedUser = await resolveSessionUser(returnedToken, data.user);
            if (resolvedUser) {
              login(returnedToken, resolvedUser);
              setStatus({ text: t('auth.register_success_logged_in'), isError: false });
              setTimeout(() => navigate('/'), 300);
              return;
            }
          }
          setStatus({ text: t('auth.register_success_login'), isError: false });
          setIsRegister(false);
          setPassword('');
          setConfirmPassword('');
          if (location.pathname === '/register') {
            navigate('/login', { replace: true });
          }
        } else if (returnedToken) {
          const resolvedUser = await resolveSessionUser(returnedToken, data.user);
          if (resolvedUser) {
            login(returnedToken, resolvedUser);
            setStatus({ text: `${t('auth.logged_in_as')} ${resolvedUser.username}`, isError: false });
            setTimeout(() => navigate('/'), 400);
          } else {
            setStatus({ text: t('auth.invalid_request'), isError: true });
          }
        } else {
          setStatus({ text: t('auth.invalid_request'), isError: true });
        }
      } else {
        const errMsg =
          (typeof data.error === 'string' && data.error.trim()) ||
          (typeof data.message === 'string' && data.message.trim()) ||
          t('auth.invalid_request');
        setStatus({ text: errMsg, isError: true });
      }
    } catch {
      setStatus({ text: t('auth.server_error'), isError: true });
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (registerMode: boolean) => {
    setIsRegister(registerMode);
    setStatus(null);
    const targetPath = registerMode ? '/register' : '/login';
    if (location.pathname !== targetPath) {
      navigate(targetPath, { replace: true });
    }
  };

  const isSubmitDisabled =
    loading ||
    (isRegister
      ? !username.trim() || !email.trim() || !passwordAnalysis.allRulesPass || !passwordAnalysis.passwordsMatch
      : !username.trim() || !password);

  return (
    <div className="max-w-md mx-auto py-8 sm:py-12 space-y-6">
      <div className="text-center space-y-2.5">
        <img
          src={siteConfig.logo_url || '/logo.webp'}
          alt={`${siteConfig.site_name} Logo`}
          className="w-14 h-14 rounded-2xl object-cover ring-2 ring-pink-400/40 mx-auto shadow-md"
        />
        <h1 className="font-display-page text-slate-900 dark:text-white flex items-center justify-center gap-2">
          {isRegister ? (
            <UserPlus className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          ) : (
            <LogIn className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          )}
          <span>{isRegister ? t('auth.signup') : t('auth.signin')}</span>
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isRegister ? t('auth.subtitle_register') : t('auth.subtitle_signin')}
        </p>
      </div>

      <div className="rounded-2xl tyyoj-glass overflow-hidden">
        <div className="flex border-b border-slate-900/10 dark:border-white/10 text-sm font-medium bg-white/40 dark:bg-black/20">
          <button
            type="button"
            onClick={() => switchMode(false)}
            className={`flex-1 py-3 text-center transition cursor-pointer ${
              !isRegister
                ? 'border-b-2 border-pink-500 dark:border-pink-400 text-pink-700 dark:text-pink-300 font-bold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('auth.tab_signin')}
          </button>
          <button
            type="button"
            disabled={!siteConfig.features.registration}
            onClick={() => switchMode(true)}
            className={`flex-1 py-3 text-center transition ${
              !siteConfig.features.registration
                ? 'opacity-45 cursor-not-allowed text-slate-400'
                : isRegister
                  ? 'border-b-2 border-pink-500 dark:border-pink-400 text-pink-700 dark:text-pink-300 font-bold cursor-pointer'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer'
            }`}
          >
            {t('auth.tab_register')}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {status && (
            <div
              className={`rounded-xl border p-3 text-xs flex items-center gap-2 ${
                status.isError
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {status.isError ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{status.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              {t('auth.username')}
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              placeholder="tyyoj_coder"
              className="w-full tyyoj-input"
            />
          </div>

          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                {t('auth.email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="user@tyyoj.local"
                className="w-full tyyoj-input"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              {t('auth.password')}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              placeholder="••••••••••••"
              className="w-full tyyoj-input"
            />
          </div>

          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  {t('auth.confirm_password')}
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  className="w-full tyyoj-input"
                />
              </div>

              {/* Password Strength Meter (Độ mạnh mật khẩu) */}
              <div className="space-y-2 pt-2 border-t border-slate-900/10 dark:border-white/10">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
                    {t('auth.strength_label')}
                  </span>
                  <span className={`font-semibold ${strengthLabel.text}`}>{strengthLabel.label}</span>
                </div>
                <div className="h-1.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden">
                  <div className={`h-full transition-all duration-300 ${strengthLabel.color} ${strengthLabel.width}`} />
                </div>

                <div className="grid grid-cols-1 gap-1 text-[11px] pt-1">
                  {[
                    { ok: passwordAnalysis.isLengthValid, text: t('auth.req_len') },
                    { ok: passwordAnalysis.hasUppercase, text: t('auth.req_upper') },
                    { ok: passwordAnalysis.hasLowercase, text: t('auth.req_lower') },
                    { ok: passwordAnalysis.hasDigit, text: t('auth.req_digit') },
                    { ok: passwordAnalysis.hasSpecial, text: t('auth.req_special') },
                    { ok: passwordAnalysis.isContextSafe && passwordAnalysis.isNotCommon, text: t('auth.req_safe') },
                    { ok: passwordAnalysis.passwordsMatch, text: t('auth.req_match') },
                  ].map((rule, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center gap-1.5 ${
                        rule.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {rule.ok ? <Check className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                      <span>{rule.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <button type="submit" disabled={isSubmitDisabled} className="w-full tyyoj-btn-primary py-2.5">
            {loading ? t('auth.processing') : isRegister ? t('auth.signup_btn') : t('auth.signin_btn')}
          </button>
        </form>
      </div>
    </div>
  );
};
