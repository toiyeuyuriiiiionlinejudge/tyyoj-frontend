/**
 * @file Portaled fullscreen lightbox modal for crisp lossless WebP & media inspection.
 */

import React from 'react';
import { Copy, ExternalLink, X } from 'lucide-react';
import { ModalOverlay } from './Portal';
import { useI18n } from '../context/useI18n';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';

export interface LightboxImageInfo {
  url: string;
  filename?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  originalSizeBytes?: number;
  isAnimated?: boolean;
}

export interface ImageLightboxModalProps {
  image: LightboxImageInfo | null;
  onClose: () => void;
}

function fmtSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({ image, onClose }) => {
  const { t } = useI18n();
  const { copiedKey, copy } = useCopyToClipboard(1600);

  return (
    <ModalOverlay
      isOpen={Boolean(image)}
      onClose={onClose}
      ariaLabel={image?.filename || t('media.preview')}
      zClass="z-[66]"
      containerClassName="max-w-5xl w-full"
    >
      {image && (
        <div
          data-testid="image-lightbox-modal"
          className="w-full rounded-2xl tyyoj-glass-modal overflow-hidden flex flex-col max-h-[92vh]"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-900/10 dark:border-white/10 shrink-0">
            <div className="min-w-0">
              <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                {image.filename || t('media.preview')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 font-mono">
                {image.width && image.height ? (
                  <span>
                    {image.width}x{image.height}
                  </span>
                ) : null}
                {typeof image.sizeBytes === 'number' && image.sizeBytes > 0 ? (
                  <span>{fmtSize(image.sizeBytes)}</span>
                ) : null}
                {typeof image.originalSizeBytes === 'number' &&
                typeof image.sizeBytes === 'number' &&
                image.originalSizeBytes > image.sizeBytes ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    ({fmtSize(image.originalSizeBytes)} → {fmtSize(image.sizeBytes)})
                  </span>
                ) : null}
                {image.isAnimated ? (
                  <span className="px-1.5 py-0.2 rounded bg-pink-500/15 text-pink-600 dark:text-pink-300">
                    ANIMATED
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void copy(image.url, 'url')}
                className="tyyoj-btn-secondary px-2.5 py-1.5 text-xs"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedKey === 'url' ? t('common.copied') : t('media.copy_url')}</span>
              </button>
              <a
                href={image.url}
                target="_blank"
                rel="noopener noreferrer"
                className="tyyoj-btn-secondary px-2.5 py-1.5 text-xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('media.open_raw')}</span>
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-4 flex-1 min-h-0 flex items-center justify-center bg-slate-950/5 dark:bg-black/30 overflow-auto">
            <img
              src={image.url}
              alt={image.filename || t('media.preview')}
              className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-lg"
            />
          </div>
        </div>
      )}
    </ModalOverlay>
  );
};
