import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { User, Award, Calendar, Check, AlertCircle, Sun, Moon, Monitor, Edit3, CheckCircle2, Languages, Clock, Code2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { useI18n, Language } from '../context/I18nContext';
import { MathMarkdown } from '../components/MathMarkdown';

interface RecentSubmission {
  id: number;
  problem_code: string;
  problem_title: string;
  verdict: string;
  score: number;
  time_ms: number;
  memory_kb: number;
  language: string;
  created_at: string;
}

interface UserProfileData {
  id: number;
  username: string;
  display_rank: string;
  points: number;
  performance_points: number;
  rating: number;
  problem_count: number;
  about: string;
  site_theme?: string;
  language?: string;
  date_joined: string;
  organizations?: { slug: string; name: string }[];
  badges?: string[];
  solved_problems?: string[];
  submissions?: RecentSubmission[];
}

export const ProfileView: React.FC = () => {
  const { username } = useParams<{ username: string }>();
  const { user: currentUser, token, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { lang, setLang, t } = useI18n();

  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aboutInput, setAboutInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const isSelf = currentUser && username && currentUser.username.toLowerCase() === username.toLowerCase();

  useEffect(() => {
    if (!username) return;
    setLoading(true);
    setError(null);

    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    fetch(`/api/v2/user/${encodeURIComponent(username)}`, { headers })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(t('profile.not_found'));
        }
        return res.json();
      })
      .then((data) => {
        if (data && data.data) {
          setProfile(data.data);
          setAboutInput(data.data.about || '');
        }
      })
      .catch((err) => {
        setError(err.message || 'Failed to load user profile');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [username, token, t]);

  const handleThemeChange = async (newTheme: ThemeMode) => {
    setTheme(newTheme);
    if (isSelf && token) {
      try {
        await fetch('/api/v2/auth/me', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ site_theme: newTheme }),
        });
        await refreshUser();
      } catch (_) {}
    }
  };

  const handleLangChange = async (newLang: Language) => {
    setLang(newLang);
    if (isSelf && token) {
      try {
        await fetch('/api/v2/auth/me', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ language: newLang }),
        });
        await refreshUser();
      } catch (_) {}
    }
  };

  const handleSaveAbout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !isSelf) return;

    setSaving(true);
    setSaveSuccess(false);

    try {
      const res = await fetch('/api/v2/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ about: aboutInput }),
      });

      if (res.ok) {
        setSaveSuccess(true);
        if (profile) {
          setProfile({ ...profile, about: aboutInput });
        }
        await refreshUser();
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch (_) {
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">{t('profile.not_found')}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
          {t('profile.not_found_desc')}
        </p>
        <Link
          to="/rankings"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition"
        >
          {t('nav.rankings')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-6 max-w-5xl mx-auto">
      {/* Profile Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 md:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
              <User className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {profile.username}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-mono">
                  {profile.display_rank}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {t('profile.joined')}: {new Date(profile.date_joined).toLocaleDateString()}
                </span>
                {profile.organizations && profile.organizations.length > 0 && (
                  <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                    &bull; {profile.organizations.map(o => o.name).join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isSelf && (
            <div className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              {t('profile.title')} ({t('nav.profile')})
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              {t('profile.rating')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {profile.rating}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-rose-500" />
              {t('profile.points')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {profile.points.toFixed(1)}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <Award className="w-3.5 h-3.5 text-purple-500" />
              {t('profile.perf_points')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {(profile.performance_points || profile.points).toFixed(1)}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              {t('profile.solved_count')}
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white font-mono">
              {profile.problem_count || (profile.solved_problems ? profile.solved_problems.length : 0)}
            </div>
          </div>
        </div>
      </div>

      {/* About / Bio Section */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-rose-500" />
          {t('profile.about')}
        </h2>

        {isSelf ? (
          <form onSubmit={handleSaveAbout} className="space-y-4">
            <div>
              <textarea
                value={aboutInput}
                onChange={(e) => setAboutInput(e.target.value)}
                placeholder="Chia sẻ một chút về bản thân, sở thích thuật toán, hay công thức toán (LaTeX: $E = mc^2$)..."
                rows={4}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition font-mono"
              />
            </div>
            <div className="flex items-center justify-between">
              {saveSuccess ? (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {t('profile.save_success')}
                </span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Hỗ trợ công thức toán học KaTeX ($...$ và $$...$$).
                </span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-sm transition disabled:opacity-50 cursor-pointer active:scale-[0.97]"
              >
                {saving ? t('profile.saving') : t('profile.save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {profile.about ? (
              <MathMarkdown content={profile.about} />
            ) : (
              <span className="italic text-slate-400">{t('profile.no_about')}</span>
            )}
          </div>
        )}
      </div>

      {/* Solved Problems Grid */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Code2 className="w-4 h-4 text-emerald-500" />
          {t('profile.solved_problems')}
        </h2>

        {!profile.solved_problems || profile.solved_problems.length === 0 ? (
          <div className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
            {t('profile.no_solved')}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.solved_problems.map((code) => (
              <Link
                key={code}
                to={`/problem/${code}`}
                className="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20 transition"
              >
                {code}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Submissions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-rose-500" />
          {t('profile.recent_submissions')}
        </h2>

        {!profile.submissions || profile.submissions.length === 0 ? (
          <div className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
            {t('profile.no_submissions')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">{t('submissions.problem')}</th>
                  <th className="py-2.5 px-3">{t('submissions.language')}</th>
                  <th className="py-2.5 px-3">{t('submissions.verdict')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.score')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.time')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.memory')}</th>
                  <th className="py-2.5 px-3 text-right">{t('submissions.submitted_at')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {profile.submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                    <td className="py-2.5 px-3 text-slate-400">#{sub.id}</td>
                    <td className="py-2.5 px-3">
                      <Link to={`/problem/${sub.problem_code}`} className="font-semibold text-rose-600 dark:text-rose-400 hover:underline">
                        {sub.problem_code}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">{sub.language}</td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        sub.verdict === 'AC'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                      }`}>
                        {sub.verdict}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-800 dark:text-slate-200">{sub.score}</td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">{sub.time_ms.toFixed(2)}s</td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400">{sub.memory_kb} KB</td>
                    <td className="py-2.5 px-3 text-right text-slate-400 dark:text-slate-500">
                      {new Date(sub.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Account Settings if Self */}
      {isSelf && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Theme Settings */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Sun className="w-4 h-4 text-rose-500" />
              {t('profile.theme_settings')}
            </h2>
            <div className="grid grid-cols-3 gap-2 mt-4">
              {[
                { mode: 'light' as ThemeMode, label: 'Light', icon: Sun },
                { mode: 'dark' as ThemeMode, label: 'Dark', icon: Moon },
                { mode: 'system' as ThemeMode, label: 'System', icon: Monitor },
              ].map((opt) => {
                const Icon = opt.icon;
                const isSelected = theme === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => handleThemeChange(opt.mode)}
                    className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language Settings */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Languages className="w-4 h-4 text-rose-500" />
              {t('profile.lang_settings')}
            </h2>
            <div className="grid grid-cols-2 gap-3 mt-4">
              {[
                { code: 'vi' as Language, label: 'Tiếng Việt', sub: 'Vietnamese' },
                { code: 'en' as Language, label: 'English', sub: 'Tiếng Anh' },
              ].map((opt) => {
                const isSelected = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleLangChange(opt.code)}
                    className={`flex flex-col items-center gap-1 p-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="font-bold text-sm">{opt.label}</span>
                    <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">{opt.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
