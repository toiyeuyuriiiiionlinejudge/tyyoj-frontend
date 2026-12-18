/**
 * @file Lazy-loaded Canvas2D seasonal holiday overlay rendered above page cards
 * (`pointer-events: none`, `z-[45]`) with Light/Dark contrast, tab-visibility pause,
 * gentle motion for reduced-motion accessibility, and full speed during explicit preview.
 */

import React, { useEffect, useRef, useState } from 'react';
import { usePageVisibility } from '../hooks/usePageVisibility';
import { resolveHolidayMotionConfig, type HolidayId } from '../utils/holidayDetector';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  alpha: number;
  color: string;
  stroke: string;
  shape: 'petal' | 'snow' | 'star' | 'heart' | 'lantern' | 'spark';
}

interface Props {
  holidayId: HolidayId;
  isPreview?: boolean;
}

function getPaletteAndShape(holidayId: HolidayId): {
  colors: string[];
  stroke: string;
  shadow: string;
  shape: Particle['shape'];
  upward?: boolean;
} {
  switch (holidayId) {
    case 'tet':
      return {
        colors: ['#f472b6', '#fb7185', '#facc15', '#fbcfe8'],
        stroke: 'rgba(190, 24, 93, 0.28)',
        shadow: 'rgba(244, 114, 182, 0.45)',
        shape: 'petal',
      };
    case 'hung_kings':
      return {
        colors: ['#f59e0b', '#fbbf24', '#ef4444', '#fde047'],
        stroke: 'rgba(180, 83, 9, 0.35)',
        shadow: 'rgba(245, 158, 11, 0.45)',
        shape: 'petal',
      };
    case 'lantern_festival':
    case 'mid_autumn':
      return {
        colors: ['#f59e0b', '#fbbf24', '#fb7185', '#fde047'],
        stroke: 'rgba(180, 83, 9, 0.35)',
        shadow: 'rgba(251, 191, 36, 0.5)',
        shape: 'lantern',
        upward: true,
      };
    case 'vn_national_day':
    case 'vn_reunification':
      return {
        colors: ['#ef4444', '#facc15', '#fb7185', '#fde047'],
        stroke: 'rgba(185, 28, 28, 0.3)',
        shadow: 'rgba(250, 204, 21, 0.45)',
        shape: 'star',
      };
    case 'vn_teachers_day':
      return {
        colors: ['#ec4899', '#a855f7', '#3b82f6', '#f472b6'],
        stroke: 'rgba(126, 34, 206, 0.28)',
        shadow: 'rgba(168, 85, 247, 0.4)',
        shape: 'petal',
      };
    case 'valentine':
      return {
        colors: ['#e11d48', '#ec4899', '#fb7185', '#f472b6'],
        stroke: 'rgba(190, 18, 60, 0.3)',
        shadow: 'rgba(244, 63, 94, 0.45)',
        shape: 'heart',
        upward: true,
      };
    case 'halloween':
      return {
        colors: ['#f97316', '#9333ea', '#f59e0b', '#c084fc'],
        stroke: 'rgba(124, 45, 18, 0.35)',
        shadow: 'rgba(249, 115, 22, 0.45)',
        shape: 'spark',
      };
    case 'christmas':
      return {
        colors: ['#ffffff', '#e0f2fe', '#bae6fd', '#7dd3fc'],
        stroke: 'rgba(14, 165, 233, 0.42)',
        shadow: 'rgba(56, 189, 248, 0.55)',
        shape: 'snow',
      };
    case 'new_year':
    default:
      return {
        colors: ['#ec4899', '#0ea5e9', '#eab308', '#a855f7'],
        stroke: 'rgba(51, 65, 85, 0.25)',
        shadow: 'rgba(236, 72, 153, 0.45)',
        shape: 'spark',
      };
  }
}

export const HolidayEffectsOverlay: React.FC<Props> = ({ holidayId, isPreview = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVisible = usePageVisibility();
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setPrefersReducedMotion(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const motionCfg = resolveHolidayMotionConfig(isPreview, prefersReducedMotion);

  useEffect(() => {
    if (!isVisible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { colors, stroke, shadow, shape, upward } = getPaletteAndShape(holidayId);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const baseCount = width < 640 ? 22 : 36;
    const count = Math.max(10, Math.round(baseCount * motionCfg.densityScale));
    const speedScale = motionCfg.speedScale;

    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.65 * speedScale,
      vy: (upward ? -(0.65 + Math.random() * 0.75) : 0.7 + Math.random() * 0.95) * speedScale,
      size: shape === 'lantern' ? 8 + (i % 5) : shape === 'snow' ? 4.5 + (i % 5) : 5 + (i % 5),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.03 * speedScale,
      alpha: motionCfg.mode === 'gentle' ? 0.48 + Math.random() * 0.24 : 0.58 + Math.random() * 0.28,
      color: colors[i % colors.length],
      stroke,
      shape,
    }));

    const renderFrame = (dtFactor: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += (p.vx + Math.sin(p.y * 0.015) * 0.25 * speedScale) * dtFactor;
        p.y += p.vy * dtFactor;
        p.rot += p.vrot * dtFactor;

        if (!upward && p.y > height + 24) {
          p.y = -18;
          p.x = Math.random() * width;
        } else if (upward && p.y < -24) {
          p.y = height + 18;
          p.x = Math.random() * width;
        }
        if (p.x < -24) p.x = width + 18;
        if (p.x > width + 24) p.x = -18;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.stroke;
        ctx.lineWidth = 0.85;
        ctx.shadowColor = shadow;
        ctx.shadowBlur = 4;

        if (p.shape === 'snow') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.shape === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.shape === 'lantern') {
          ctx.beginPath();
          ctx.roundRect(-p.size * 0.45, -p.size * 0.62, p.size * 0.9, p.size * 1.24, 3);
          ctx.fill();
          ctx.stroke();
        } else if (p.shape === 'heart') {
          const s = p.size * 0.6;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.6);
          ctx.bezierCurveTo(s * 1.4, -s * 0.6, s * 0.8, -s * 1.5, 0, -s * 0.5);
          ctx.bezierCurveTo(-s * 0.8, -s * 1.5, -s * 1.4, -s * 0.6, 0, s * 0.6);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          for (let j = 0; j < 5; j++) {
            const ang = (j * Math.PI * 2) / 5 - Math.PI / 2;
            const inner = ang + Math.PI / 5;
            const ox = Math.cos(ang) * p.size;
            const oy = Math.sin(ang) * p.size;
            const ix = Math.cos(inner) * (p.size * 0.42);
            const iy = Math.sin(inner) * (p.size * 0.42);
            if (j === 0) ctx.moveTo(ox, oy);
            else ctx.lineTo(ox, oy);
            ctx.lineTo(ix, iy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    renderFrame(0);
    let lastTime = performance.now();
    let rafId = 0;
    const loop = (now: number) => {
      const dtFactor = Math.max(0.25, Math.min(3, (now - lastTime) / 16.667));
      lastTime = now;
      renderFrame(dtFactor);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [holidayId, isVisible, motionCfg.densityScale, motionCfg.mode, motionCfg.speedScale]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="holiday-effects-overlay"
      data-holiday={holidayId}
      data-motion-mode={motionCfg.mode}
      aria-hidden="true"
      className="fixed inset-0 w-screen h-screen pointer-events-none z-[45]"
    />
  );
};

export default HolidayEffectsOverlay;
