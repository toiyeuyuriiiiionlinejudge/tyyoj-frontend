/**
 * @file Compact monospace submission hash badge showing the 7-char SHA-256 prefix
 * with full 64-char tooltip, canonical route link, and optional one-click copy.
 */

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { useI18n } from '../context/useI18n';
import {
  getSubmissionPath,
  getSubmissionPublicHash,
  getSubmissionShortHash,
  SubmissionIdentityLike,
} from '../utils/submissionUrl';

interface SubmissionHashBadgeProps {
  submission: SubmissionIdentityLike;
  problemCode?: string | null;
  asLink?: boolean;
  showCopy?: boolean;
  showLegacyIdInTitle?: boolean;
  className?: string;
}

export const SubmissionHashBadge: React.FC<SubmissionHashBadgeProps> = ({
  submission,
  problemCode,
  asLink = true,
  showCopy = false,
  showLegacyIdInTitle = false,
  className = '',
}) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const shortHash = getSubmissionShortHash(submission);
  const fullHash = getSubmissionPublicHash(submission);
  const path = getSubmissionPath(submission, problemCode);

  const tooltip = fullHash
    ? showLegacyIdInTitle && submission.id != null
      ? `${fullHash} (#${submission.id})`
      : fullHash
    : shortHash;

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const textToCopy = fullHash || (submission.id != null ? String(submission.id) : shortHash);
    if (!textToCopy || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(textToCopy)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {
        // Ignore clipboard permission denials in headless browsers.
      });
  };

  const pillClass =
    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-xs font-semibold ' +
    'bg-slate-900/5 dark:bg-white/8 border border-slate-900/10 dark:border-white/10 ' +
    'text-pink-700 dark:text-pink-300 transition';

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {asLink ? (
        <Link
          to={path}
          title={tooltip}
          className={`${pillClass} hover:bg-pink-500/12 hover:border-pink-400/40`}
        >
          {shortHash}
        </Link>
      ) : (
        <span title={tooltip} className={pillClass}>
          {shortHash}
        </span>
      )}
      {showCopy && (fullHash || submission.id != null) && (
        <button
          type="button"
          onClick={handleCopy}
          title={copied ? t('data.copied') : t('submission.copy_full_hash')}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition"
          aria-label={t('submission.copy_full_hash')}
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-500" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      )}
    </span>
  );
};
