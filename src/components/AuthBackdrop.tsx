import React from 'react';

export const AuthBackdrop: React.FC = () => {
  return (
    <div
      className="fixed inset-0 overflow-hidden pointer-events-none select-none z-0"
      aria-hidden="true"
    >
      {/* Deep obsidian atmospheric base */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 48% at 50% 18%, rgba(28, 38, 60, 0.52) 0%, rgba(8, 12, 22, 0.92) 55%, #04070E 100%)',
        }}
      />

      {/* Top-Left Diagonal Gold Architectural Frame */}
      <svg
        viewBox="0 0 260 220"
        className="absolute top-0 left-0 w-44 sm:w-64 md:w-72 h-auto opacity-85"
      >
        <defs>
          <linearGradient id="cornerGoldTL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0AE" />
            <stop offset="45%" stopColor="#D49523" />
            <stop offset="100%" stopColor="#4F3207" />
          </linearGradient>
        </defs>
        <polygon points="0,0 165,0 0,152" fill="#0B101C" />
        <polygon points="0,104 114,0 132,0 0,120" fill="url(#cornerGoldTL)" opacity="0.92" />
        <polygon points="0,156 170,0 176,0 0,162" fill="url(#cornerGoldTL)" opacity="0.55" />
        <polygon points="0,68 74,0 82,0 0,76" fill="#1C2436" />
      </svg>

      {/* Top-Right Diagonal Gold Architectural Frame */}
      <svg
        viewBox="0 0 260 220"
        className="absolute top-0 right-0 w-44 sm:w-64 md:w-72 h-auto opacity-85 scale-x-[-1]"
      >
        <defs>
          <linearGradient id="cornerGoldTR" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0AE" />
            <stop offset="45%" stopColor="#D49523" />
            <stop offset="100%" stopColor="#4F3207" />
          </linearGradient>
        </defs>
        <polygon points="0,0 165,0 0,152" fill="#0B101C" />
        <polygon points="0,104 114,0 132,0 0,120" fill="url(#cornerGoldTR)" opacity="0.92" />
        <polygon points="0,156 170,0 176,0 0,162" fill="url(#cornerGoldTR)" opacity="0.55" />
        <polygon points="0,68 74,0 82,0 0,76" fill="#1C2436" />
      </svg>

      {/* Bottom-Left Blurred Tilted Playing Cards & Gold Bevel */}
      <div className="absolute -bottom-10 -left-10 w-56 sm:w-72 h-64 opacity-70">
        <div
          className="absolute bottom-8 left-4 w-32 h-44 rounded-xl border border-amber-400/45 bg-gradient-to-br from-[#141A29] to-[#070A12] shadow-2xl flex items-center justify-center blur-[1.5px]"
          style={{ transform: 'rotate(-24deg)' }}
        >
          <span className="text-5xl text-amber-400/55">♠</span>
        </div>
        <div
          className="absolute bottom-20 left-10 w-28 h-40 rounded-xl border border-amber-300/25 bg-[#0A0F1A]/80 blur-[2.5px]"
          style={{ transform: 'rotate(-36deg)' }}
        />
        <svg viewBox="0 0 220 180" className="absolute bottom-0 left-0 w-48 h-auto">
          <polygon points="0,180 0,92 104,180" fill="#070B14" />
          <polygon points="0,98 96,180 82,180 0,110" fill="#D49523" opacity="0.65" />
        </svg>
      </div>

      {/* Bottom-Right Blurred Tilted Playing Cards & Gold Bevel */}
      <div className="absolute -bottom-10 -right-10 w-56 sm:w-72 h-64 opacity-70">
        <div
          className="absolute bottom-8 right-4 w-32 h-44 rounded-xl border border-amber-400/45 bg-gradient-to-br from-[#141A29] to-[#070A12] shadow-2xl flex items-center justify-center blur-[1.5px]"
          style={{ transform: 'rotate(24deg)' }}
        >
          <span className="text-5xl text-amber-400/55">♣</span>
        </div>
        <div
          className="absolute bottom-20 right-10 w-28 h-40 rounded-xl border border-amber-300/25 bg-[#0A0F1A]/80 blur-[2.5px]"
          style={{ transform: 'rotate(36deg)' }}
        />
        <svg viewBox="0 0 220 180" className="absolute bottom-0 right-0 w-48 h-auto scale-x-[-1]">
          <polygon points="0,180 0,92 104,180" fill="#070B14" />
          <polygon points="0,98 96,180 82,180 0,110" fill="#D49523" opacity="0.65" />
        </svg>
      </div>
    </div>
  );
};
