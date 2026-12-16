/**
 * @file 100% offline procedural Scenic Twilight Glass fixed background layer with support
 * for authenticated custom user WebP wallpapers, adaptive scrim opacity, and blur radius.
 */

import React from 'react';
import { useAuth } from '../context/useAuth';

const SAFE_BG_PATH_RE = /^\/backgrounds\/[0-9a-f]{64}\.webp$/i;

const STARS: ReadonlyArray<{ x: number; y: number; r: number; o: number }> = [
  { x: 1120, y: 74, r: 1.2, o: 0.55 },
  { x: 1210, y: 118, r: 1.0, o: 0.45 },
  { x: 1325, y: 62, r: 1.4, o: 0.65 },
  { x: 1410, y: 138, r: 0.9, o: 0.4 },
  { x: 1495, y: 92, r: 1.2, o: 0.5 },
  { x: 1020, y: 152, r: 1.1, o: 0.35 },
  { x: 910, y: 88, r: 1.3, o: 0.48 },
  { x: 780, y: 110, r: 0.9, o: 0.35 },
  { x: 640, y: 68, r: 1.1, o: 0.38 },
  { x: 1280, y: 195, r: 0.85, o: 0.35 },
  { x: 1465, y: 215, r: 1.0, o: 0.42 },
  { x: 480, y: 95, r: 1.0, o: 0.3 },
  { x: 260, y: 140, r: 0.9, o: 0.25 },
  { x: 1155, y: 245, r: 0.8, o: 0.32 },
  { x: 1385, y: 270, r: 1.1, o: 0.3 },
];

const BOKEH_ORB: ReadonlyArray<{ cx: number; cy: number; r: number; fill: string; o: number }> = [
  { cx: 190, cy: 520, r: 14, fill: '#fb923c', o: 0.14 },
  { cx: 245, cy: 560, r: 22, fill: '#f472b6', o: 0.11 },
  { cx: 120, cy: 595, r: 18, fill: '#fbbf24', o: 0.12 },
  { cx: 330, cy: 505, r: 11, fill: '#f472b6', o: 0.1 },
  { cx: 295, cy: 610, r: 16, fill: '#fb923c', o: 0.09 },
];

export const TwilightBackdrop: React.FC = () => {
  const { token, user, backgroundPreview } = useAuth();

  const rawUrl =
    backgroundPreview && typeof backgroundPreview.background_url === 'string'
      ? backgroundPreview.background_url
      : token && user
        ? user.background_url || ''
        : '';

  const safeCustomUrl = SAFE_BG_PATH_RE.test(rawUrl.trim()) ? rawUrl.trim() : '';
  const opacityPct = Math.max(
    20,
    Math.min(
      95,
      Math.round(
        backgroundPreview?.background_opacity ?? user?.background_opacity ?? 78,
      ),
    ),
  );
  const blurPx = Math.max(
    0,
    Math.min(
      24,
      Math.round(
        backgroundPreview?.background_blur ?? user?.background_blur ?? 6,
      ),
    ),
  );

  if (safeCustomUrl) {
    return (
      <div
        aria-hidden="true"
        data-custom-backdrop="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      >
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-[filter,transform] duration-200"
          style={{
            backgroundImage: `url("${safeCustomUrl}")`,
            filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
            transform: blurPx > 0 ? 'scale(1.06)' : undefined,
          }}
        />
        {/* Adaptive Light Mode Scrim */}
        <div
          className="absolute inset-0 dark:hidden bg-gradient-to-br from-[#f1f5f9] via-[#fdf2f8] to-[#eef2ff] transition-opacity duration-200"
          style={{ opacity: opacityPct / 100 }}
        />
        {/* Adaptive Dark Mode Scrim */}
        <div
          className="hidden dark:block absolute inset-0 bg-gradient-to-br from-[#070b14] via-[#0f172a] to-[#171226] transition-opacity duration-200"
          style={{ opacity: opacityPct / 100 }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Base Atmospheric Canvas */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#f1f5f9] via-[#fdf2f8] to-[#eef2ff] dark:from-[#070b14] dark:via-[#0f172a] dark:to-[#171226] transition-colors duration-300" />

      {/* Warm Left Cherry-Lantern Horizon Glow */}
      <div
        className="absolute inset-0 opacity-85 dark:opacity-100"
        style={{
          background:
            'radial-gradient(ellipse 68% 50% at 14% 72%, rgba(251, 146, 60, 0.20), rgba(244, 114, 182, 0.13) 44%, transparent 74%)',
        }}
      />

      {/* Cool Right Moonlit Indigo Mist Glow */}
      <div
        className="absolute inset-0 opacity-80 dark:opacity-100"
        style={{
          background:
            'radial-gradient(ellipse 64% 52% at 86% 24%, rgba(56, 189, 248, 0.15), rgba(167, 139, 250, 0.14) 46%, transparent 76%)',
        }}
      />

      {/* Top Subtle Horizon Diffusion */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          background:
            'radial-gradient(ellipse 80% 40% at 50% 0%, rgba(255, 255, 255, 0.72), transparent 72%)',
        }}
      />

      {/* Crisp Procedural Twilight Scenic Horizon Vector */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full"
      >
        {/* Night starfield (dark mode emphasis) */}
        <g className="opacity-0 dark:opacity-100 transition-opacity duration-300">
          {STARS.map((s, idx) => (
            <circle key={idx} cx={s.x} cy={s.y} r={s.r} fill="#e2e8f0" opacity={s.o} />
          ))}
          {/* Moonlit crescent + halo */}
          <circle cx="1365" cy="148" r="56" fill="#a78bfa" opacity="0.06" />
          <circle cx="1365" cy="148" r="32" fill="#e0f2fe" opacity="0.11" />
          <path
            d="M1374 126 A22 22 0 1 0 1390 162 A18 18 0 1 1 1374 126 Z"
            fill="#f8fafc"
            opacity="0.32"
          />
        </g>

        {/* Warm bokeh orbs left horizon */}
        <g className="opacity-65 dark:opacity-100">
          {BOKEH_ORB.map((orb, idx) => (
            <circle key={idx} cx={orb.cx} cy={orb.cy} r={orb.r} fill={orb.fill} opacity={orb.o} />
          ))}
        </g>

        {/* Distant layered mountain silhouettes */}
        <path
          d="M0 680 Q 190 590 380 645 T 790 615 T 1220 650 T 1600 600 L 1600 900 L 0 900 Z"
          className="fill-rose-200/30 dark:fill-[#1e1b4b]/35"
        />
        <path
          d="M0 735 Q 240 665 490 710 T 980 685 T 1360 725 L 1600 690 L 1600 900 L 0 900 Z"
          className="fill-indigo-200/35 dark:fill-[#0f172a]/70"
        />

        {/* Subtle torii / eaves skyline accent on left horizon ridge */}
        <g className="opacity-20 dark:opacity-40" fill="#1e1b4b">
          <path d="M168 654 L232 654 L228 659 L172 659 Z" />
          <rect x="176" y="662" width="48" height="3.5" rx="1" />
          <rect x="182" y="658" width="4.5" height="34" />
          <rect x="213" y="658" width="4.5" height="34" />
        </g>

        {/* Foreground serene twilight ridge & calm lake shimmer */}
        <path
          d="M0 795 Q 320 755 680 795 T 1340 785 L 1600 805 L 1600 900 L 0 900 Z"
          className="fill-slate-200/45 dark:fill-[#070b14]/88"
        />
        <g className="opacity-25 dark:opacity-35">
          <line x1="140" y1="836" x2="290" y2="836" stroke="#f472b6" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="185" y1="852" x2="265" y2="852" stroke="#fb923c" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="1260" y1="842" x2="1440" y2="842" stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="1305" y1="858" x2="1395" y2="858" stroke="#a78bfa" strokeWidth="1.1" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
};
