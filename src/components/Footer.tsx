import React from 'react';
import { Heart } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-auto border-t border-slate-800 bg-slate-950/80 py-8 text-xs text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span>&copy; 2026 Toi Yêu Yuriiiii Online Judge (TYYOJ)</span>
          <span className="text-slate-600">&bull;</span>
          <span>AGPL-3.0 License</span>
        </div>
        <div className="flex items-center gap-1 text-slate-500">
          <span>Rewritten with</span>
          <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
          <span>from Vietnam Online Judge (VNOJ) &amp; DMOJ</span>
        </div>
      </div>
    </footer>
  );
};
