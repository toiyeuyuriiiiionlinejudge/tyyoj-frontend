/**
 * @file Lightweight, lazy-loaded Canvas2D seasonal holiday backdrop overlay.
 * Respects reduced-motion accessibility settings and pauses when the tab is hidden.
 */

import React, { useEffect, useRef } from 'react';
import { usePageVisibility } from '../hooks/usePageVisibility';
import type { HolidayId } from '../utils/holidayDetector';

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
  shape: 'petal' | 'snow' | 'star' | 'heart' | 'lantern' | 'spark';
}

interface Props {
  holidayId: HolidayId;
}

function getPaletteAndShape(holidayId: HolidayId): {
  colors: string[];
  shape: Particle['shape'];
  upward?: boolean;
} {
  switch (holidayId) {
    case 'tet':
      return {
        colors: ['#f9a8d4', '#fbcfe8', '#fde047', '#f43f5e'],
        shape: 'petal',
      };
    case 'lantern_festival':
    case 'mid_autumn':
      return {
        colors: ['#fbbf24', '#f59e0b', '#fb7185', '#fde68a'],
        shape: 'lantern',
        upward: true,
      };
    case 'vn_national_day':
    case 'vn_reunification':
      return {
        colors: ['#ef4444', '#facc15', '#fb7185', '#fde047'],
        shape: 'star',
      };
    case 'vn_teachers_day':
      return {
        colors: ['#f9a8d4', '#c084fc', '#60a5fa', '#fbcfe8'],
        shape: 'petal',
      };
    case 'valentine':
      return {
        colors: ['#f43f5e', '#ec4899', '#fb7185', '#f9a8d4'],
        shape: 'heart',
        upward: true,
      };
    case 'halloween':
      return {
        colors: ['#fb923c', '#a855f7', '#f59e0b', '#c084fc'],
        shape: 'spark',
      };
    case 'christmas':
      return {
        colors: ['#e2e8f0', '#f8fafc', '#bae6fd', '#ffffff'],
        shape: 'snow',
      };
    case 'new_year':
    default:
      return {
        colors: ['#f472b6', '#38bdf8', '#facc15', '#c084fc'],
        shape: 'spark',
      };
  }
}

export const HolidayEffectsOverlay: React.FC<Props> = ({ holidayId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVisible = usePageVisibility();

  useEffect(() => {
    if (!isVisible) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { colors, shape, upward } = getPaletteAndShape(holidayId);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = width < 640 ? 18 : 30;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: upward ? -(0.35 + Math.random() * 0.55) : 0.45 + Math.random() * 0.75,
      size: shape === 'lantern' ? 7 + (i % 5) : 4 + (i % 5),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.025,
      alpha: 0.25 + Math.random() * 0.28,
      color: colors[i % colors.length],
      shape,
    }));

    let rafId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx + Math.sin(p.y * 0.015) * 0.18;
        p.y += p.vy;
        p.rot += p.vrot;

        if (!upward && p.y > height + 20) {
          p.y = -15;
          p.x = Math.random() * width;
        } else if (upward && p.y < -20) {
          p.y = height + 15;
          p.x = Math.random() * width;
        }
        if (p.x < -20) p.x = width + 15;
        if (p.x > width + 20) p.x = -15;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'snow') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'lantern') {
          ctx.beginPath();
          ctx.roundRect(-p.size * 0.45, -p.size * 0.6, p.size * 0.9, p.size * 1.2, 3);
          ctx.fill();
        } else if (p.shape === 'heart') {
          const s = p.size * 0.55;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.6);
          ctx.bezierCurveTo(s * 1.4, -s * 0.6, s * 0.8, -s * 1.5, 0, -s * 0.5);
          ctx.bezierCurveTo(-s * 0.8, -s * 1.5, -s * 1.4, -s * 0.6, 0, s * 0.6);
          ctx.fill();
        } else {
          // star / spark diamond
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
        }
        ctx.restore();
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [holidayId, isVisible]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="holiday-effects-overlay"
      data-holiday={holidayId}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[5]"
    />
  );
};

export default HolidayEffectsOverlay;
