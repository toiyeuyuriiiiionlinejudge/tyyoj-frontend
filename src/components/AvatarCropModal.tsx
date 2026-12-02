/**
 * @file Interactive 1:1 square avatar cropper and live preview modal sending
 * explicit crop coordinates to the server-side WebP encoder upon user confirmation.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crop, Loader2, Upload, ZoomIn } from 'lucide-react';
import { ModalShell } from './ModalShell';
import { useI18n } from '../context/useI18n';

interface AvatarCropModalProps {
  isOpen: boolean;
  file: File | null;
  token: string;
  onClose: () => void;
  onUploaded: (avatarUrl: string) => void;
}

const VIEWPORT_SIZE = 280;
const PREVIEW_SIZE = 96;

interface AvatarCropSessionProps {
  file: File;
  token: string;
  onClose: () => void;
  onUploaded: (avatarUrl: string) => void;
}

const AvatarCropSession: React.FC<AvatarCropSessionProps> = ({
  file,
  token,
  onClose,
  onUploaded,
}) => {
  const { t } = useI18n();
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const imageUrl = useMemo(() => URL.createObjectURL(file), [file]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  const baseScale = useMemo(() => {
    if (!naturalSize) return 1;
    const minSide = Math.min(naturalSize.w, naturalSize.h);
    return VIEWPORT_SIZE / minSide;
  }, [naturalSize]);

  const effectiveScale = baseScale * zoom;

  const clampOffset = useCallback(
    (nx: number, ny: number, scale: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const dispW = naturalSize.w * scale;
      const dispH = naturalSize.h * scale;
      const maxX = Math.max(0, (dispW - VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (dispH - VIEWPORT_SIZE) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nx)),
        y: Math.max(-maxY, Math.min(maxY, ny)),
      };
    },
    [naturalSize]
  );

  const cropRect = useMemo(() => {
    if (!naturalSize) {
      return { x: 0, y: 0, size: 512, outSize: 512 };
    }
    const dispW = naturalSize.w * effectiveScale;
    const dispH = naturalSize.h * effectiveScale;
    const imgLeft = VIEWPORT_SIZE / 2 - dispW / 2 + offset.x;
    const imgTop = VIEWPORT_SIZE / 2 - dispH / 2 + offset.y;

    const rawSize = Math.round(VIEWPORT_SIZE / effectiveScale);
    const size = Math.max(1, Math.min(rawSize, naturalSize.w, naturalSize.h));
    const maxX = Math.max(0, naturalSize.w - size);
    const maxY = Math.max(0, naturalSize.h - size);
    const x = Math.max(0, Math.min(maxX, Math.round(-imgLeft / effectiveScale)));
    const y = Math.max(0, Math.min(maxY, Math.round(-imgTop / effectiveScale)));
    return { x, y, size, outSize: Math.min(size, 512) };
  }, [naturalSize, effectiveScale, offset]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !naturalSize) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.drawImage(
      img,
      cropRect.x,
      cropRect.y,
      cropRect.size,
      cropRect.size,
      0,
      0,
      PREVIEW_SIZE,
      PREVIEW_SIZE
    );
  }, [cropRect, naturalSize, imageUrl]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, effectiveScale));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleConfirm = async () => {
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('avatar', file);
      if (naturalSize) {
        form.append('crop_x', String(cropRect.x));
        form.append('crop_y', String(cropRect.y));
        form.append('crop_size', String(cropRect.size));
      }
      const res = await fetch('/api/v2/user/settings/avatar', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('settings.avatar_upload_failed'));
        return;
      }
      onUploaded(String(json.avatar_url || ''));
      onClose();
    } catch {
      setError(t('settings.avatar_upload_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-5">
      <p className="text-xs text-slate-600 dark:text-slate-400">
        {t('settings.avatar_crop_hint')}
      </p>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
        {/* Interactive 1:1 Crop Viewport */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
          className="relative overflow-hidden rounded-2xl border-2 border-rose-500/70 bg-slate-100 dark:bg-zinc-950 select-none touch-none cursor-grab active:cursor-grabbing shrink-0"
        >
          {naturalSize && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop source"
              draggable={false}
              style={{
                width: naturalSize.w * effectiveScale,
                height: naturalSize.h * effectiveScale,
                maxWidth: 'none',
                transform: `translate(${VIEWPORT_SIZE / 2 - (naturalSize.w * effectiveScale) / 2 + offset.x}px, ${VIEWPORT_SIZE / 2 - (naturalSize.h * effectiveScale) / 2 + offset.y}px)`,
              }}
              className="pointer-events-none select-none"
            />
          )}
          {!naturalSize && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Loading source"
              className="hidden"
              onLoad={(e) => {
                const target = e.currentTarget;
                if (target.naturalWidth > 0 && target.naturalHeight > 0) {
                  setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                } else {
                  setError(t('settings.avatar_invalid_image'));
                }
              }}
              onError={() => setError(t('settings.avatar_invalid_image'))}
            />
          )}
          <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/40" />
        </div>

        {/* Live Output Preview */}
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('settings.avatar_preview')}
          </span>
          <canvas
            ref={previewCanvasRef}
            width={PREVIEW_SIZE}
            height={PREVIEW_SIZE}
            className="w-24 h-24 rounded-full border-2 border-slate-900/15 dark:border-white/15 bg-slate-100 dark:bg-zinc-950 object-cover shadow-sm"
          />
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {cropRect.outSize} × {cropRect.outSize} px
          </span>
        </div>
      </div>

      {/* Zoom Slider */}
      <div className="flex items-center gap-3 px-2">
        <ZoomIn className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
        <input
          type="range"
          min={1}
          max={3}
          step={0.05}
          value={zoom}
          onChange={(e) => {
            const nextZoom = Number(e.target.value);
            const nextScale = baseScale * nextZoom;
            setZoom(nextZoom);
            setOffset((prev) => clampOffset(prev.x, prev.y, nextScale));
          }}
          className="w-full accent-pink-600 cursor-pointer"
        />
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 w-12 text-right">
          {zoom.toFixed(1)}×
        </span>
      </div>

      {error && (
        <div className="px-3.5 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-900/10 dark:border-white/10">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-900/15 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
        >
          {t('settings.avatar_cancel')}
        </button>
        <button
          type="button"
          disabled={submitting || !naturalSize}
          onClick={handleConfirm}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
        >
          {submitting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          <span>{submitting ? t('settings.saving') : t('settings.avatar_confirm')}</span>
        </button>
      </div>
    </div>
  );
};

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  isOpen,
  file,
  token,
  onClose,
  onUploaded,
}) => {
  const { t } = useI18n();
  const fileKey = file ? `${file.name}-${file.size}-${file.lastModified}` : 'none';

  return (
    <ModalShell
      isOpen={isOpen && Boolean(file)}
      onClose={onClose}
      icon={<Crop className="w-5 h-5 text-rose-500" />}
      title={t('settings.avatar_crop_title')}
    >
      {isOpen && file && (
        <AvatarCropSession
          key={fileKey}
          file={file}
          token={token}
          onClose={onClose}
          onUploaded={onUploaded}
        />
      )}
    </ModalShell>
  );
};
