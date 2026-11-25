import React from 'react';
import { Languages } from 'lucide-react';
import { useI18n, Language } from '../context/I18nContext';

export const LanguageSwitcher: React.FC = () => {
  const { lang, setLang } = useI18n();

  const toggleLanguage = () => {
    const nextLang: Language = lang === 'vi' ? 'en' : 'vi';
    setLang(nextLang);
  };

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-zinc-800/80 border border-slate-200 dark:border-zinc-800 transition cursor-pointer"
      title={lang === 'vi' ? 'Chuyển sang Tiếng Anh (Switch to English)' : 'Switch to Vietnamese (Chuyển sang Tiếng Việt)'}
      aria-label="Toggle Language"
    >
      <Languages className="w-3.5 h-3.5 text-rose-500" />
      <span className="font-mono uppercase">{lang}</span>
    </button>
  );
};
