/**
 * @file Platform overview, verdict legend, contest formats, and open-source attribution page.
 */

import React from 'react';
import { Info, GitFork, Trophy, CheckCircle, HelpCircle, AlertTriangle } from 'lucide-react';
import { MathMarkdown } from '../components/MathMarkdown';
import { useI18n } from '../context/useI18n';

export const AboutView: React.FC = () => {
  const { t } = useI18n();

  return (
    <div className="max-w-4xl mx-auto py-6 space-y-8">
      {/* Page Title */}
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
          <Info className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
          <span>{t('about.title')}</span>
        </h1>
        <p className="text-slate-600 dark:text-slate-300 text-sm">{t('about.subtitle')}</p>
      </div>

      {/* Mission & Purpose */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-3.5">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          <span>{t('about.mission_title')}</span>
        </h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {t('about.mission_p1')}
        </p>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {t('about.mission_p2')}
        </p>
      </div>

      {/* Supported Contest Formats */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CheckCircle className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          <span>{t('about.formats_title')}</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl tyyoj-glass-subtle p-4 space-y-2 border-t-2 border-t-pink-400/70">
            <h3 className="text-sm font-bold text-pink-700 dark:text-pink-300">
              {t('about.format_tyyoj_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('about.format_tyyoj_desc')}
            </p>
          </div>

          <div className="rounded-xl tyyoj-glass-subtle p-4 space-y-2 border-t-2 border-t-emerald-400/70">
            <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
              {t('about.format_icpc_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('about.format_icpc_desc')}
            </p>
          </div>

          <div className="rounded-xl tyyoj-glass-subtle p-4 space-y-2 border-t-2 border-t-sky-400/70">
            <h3 className="text-sm font-bold text-sky-700 dark:text-sky-300">
              {t('about.format_ioi_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('about.format_ioi_desc')}
            </p>
          </div>

          <div className="rounded-xl tyyoj-glass-subtle p-4 space-y-2 border-t-2 border-t-purple-400/70">
            <h3 className="text-sm font-bold text-purple-700 dark:text-purple-300">
              {t('about.format_atcoder_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('about.format_atcoder_desc')}
            </p>
          </div>
        </div>
      </div>

      {/* Submission Verdict Guide */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-sky-500 dark:text-sky-400" />
          <span>{t('about.verdicts_title')}</span>
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">{t('about.verdicts_sub')}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
          {[
            { code: 'AC', title: t('about.verdict_ac_title'), desc: t('about.verdict_ac_desc'), cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25' },
            { code: 'WA', title: t('about.verdict_wa_title'), desc: t('about.verdict_wa_desc'), cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25' },
            { code: 'TLE', title: t('about.verdict_tle_title'), desc: t('about.verdict_tle_desc'), cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25' },
            { code: 'MLE', title: t('about.verdict_mle_title'), desc: t('about.verdict_mle_desc'), cls: 'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25' },
            { code: 'RTE', title: t('about.verdict_rte_title'), desc: t('about.verdict_rte_desc'), cls: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25' },
            { code: 'CE', title: t('about.verdict_ce_title'), desc: t('about.verdict_ce_desc'), cls: 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25' },
          ].map((v) => (
            <div key={v.code} className="p-3 rounded-xl tyyoj-glass-subtle flex items-start gap-3">
              <span className={`font-mono font-bold px-2 py-0.5 rounded border shrink-0 ${v.cls}`}>
                {v.code}
              </span>
              <div className="text-slate-600 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">{v.title}</strong> {v.desc}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Academic Integrity & Fair Play */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          <span>{t('about.rules')}</span>
        </h2>
        <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
          <li>
            <strong className="text-slate-900 dark:text-white">{t('about.rule_1_title')}</strong>{' '}
            {t('about.rule_1_desc')}
          </li>
          <li>
            <strong className="text-slate-900 dark:text-white">{t('about.rule_2_title')}</strong>{' '}
            {t('about.rule_2_desc')}
          </li>
          <li>
            <strong className="text-slate-900 dark:text-white">{t('about.rule_3_title')}</strong>{' '}
            {t('about.rule_3_desc')}
          </li>
          <li>
            <strong className="text-slate-900 dark:text-white">{t('about.rule_4_title')}</strong>{' '}
            {t('about.rule_4_desc')}
          </li>
        </ul>
      </div>

      {/* Frequently Asked Questions */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
          <span>{t('about.faq')}</span>
        </h2>
        <div className="space-y-3 text-xs">
          <div className="p-4 rounded-xl tyyoj-glass-subtle space-y-1">
            <h4 className="font-bold text-slate-900 dark:text-white">{t('about.faq_rating_q')}</h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t('about.faq_rating_a')}</p>
          </div>

          <div className="p-4 rounded-xl tyyoj-glass-subtle space-y-1">
            <h4 className="font-bold text-slate-900 dark:text-white">{t('about.faq_virtual_q')}</h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t('about.faq_virtual_a')}</p>
          </div>

          <div className="p-4 rounded-xl tyyoj-glass-subtle space-y-1">
            <h4 className="font-bold text-slate-900 dark:text-white">{t('about.faq_math_q')}</h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t('about.faq_math_a')}</p>
            <div className="pt-2">
              <MathMarkdown content={'$$\\sum_{i=1}^n i = \\frac{n(n+1)}{2}, \\quad \\mathcal{O}(n \\log n)$$'} />
            </div>
          </div>
        </div>
      </div>

      {/* Attribution & Legal Notice */}
      <div className="rounded-2xl tyyoj-glass p-6 space-y-3">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <GitFork className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          <span>{t('about.attribution_title')}</span>
        </h2>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {t('about.attribution_p1')}
        </p>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {t('about.attribution_p2')}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-500">{t('about.attribution_copy')}</p>
      </div>
    </div>
  );
};
