import React from 'react';

interface TournamentLogoProps {
  compact?: boolean;
}

export const TournamentLogo: React.FC<TournamentLogoProps> = ({ compact = false }) => {
  if (compact) {
    return (
      <div className="flex items-center gap-2.5 select-none">
        <svg
          viewBox="0 0 64 64"
          className="w-9 h-9 shrink-0 drop-shadow-[0_2px_10px_rgba(244,196,78,0.35)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="tkCompactGold" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFF0B3" />
              <stop offset="48%" stopColor="#EBB43B" />
              <stop offset="100%" stopColor="#A96E12" />
            </linearGradient>
          </defs>
          <path
            d="M8 18 L56 18 L52 46 L32 58 L12 46 Z"
            fill="#0A0F1B"
            stroke="url(#tkCompactGold)"
            strokeWidth="2.5"
          />
          <path
            d="M17 36 L21 22 L28 30 L32 16 L36 30 L43 22 L47 36 Z"
            fill="url(#tkCompactGold)"
          />
          <rect x="18" y="38" width="28" height="4.5" rx="2" fill="url(#tkCompactGold)" />
          <polygon points="32,46 36,50 32,54 28,50" fill="url(#tkCompactGold)" />
        </svg>
        <div className="leading-none">
          <span
            className="block text-sm font-bold tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFF1B5] via-[#EBB33A] to-[#B77A14] whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            TOURNAMENT
          </span>
          <span className="block text-[10px] font-semibold tracking-[0.34em] text-slate-300 mt-0.5 whitespace-nowrap">
            KARTU
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center select-none w-full max-w-[268px] sm:max-w-[296px] mx-auto">
      <svg
        viewBox="0 0 420 272"
        className="w-full h-auto drop-shadow-[0_14px_34px_rgba(0,0,0,0.75)]"
        role="img"
        aria-label="Logo Tournament Kartu"
      >
        <defs>
          <linearGradient id="tkGoldBright" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF6C9" />
            <stop offset="32%" stopColor="#F8D264" />
            <stop offset="68%" stopColor="#D69421" />
            <stop offset="100%" stopColor="#8E5609" />
          </linearGradient>
          <linearGradient id="tkGoldHorizontal" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9A610C" />
            <stop offset="25%" stopColor="#F6CF62" />
            <stop offset="50%" stopColor="#FFF5C4" />
            <stop offset="75%" stopColor="#E6A92E" />
            <stop offset="100%" stopColor="#8F570B" />
          </linearGradient>
          <linearGradient id="tkGoldText" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF8D6" />
            <stop offset="40%" stopColor="#FAD66B" />
            <stop offset="75%" stopColor="#D4911C" />
            <stop offset="100%" stopColor="#A66A0D" />
          </linearGradient>
          <linearGradient id="tkSilverText" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#DCE4F0" />
            <stop offset="100%" stopColor="#8E9CB3" />
          </linearGradient>
          <linearGradient id="tkCardBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1B2232" />
            <stop offset="50%" stopColor="#0C101B" />
            <stop offset="100%" stopColor="#070A12" />
          </linearGradient>
          <linearGradient id="tkShieldFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#161C2B" />
            <stop offset="45%" stopColor="#090D16" />
            <stop offset="100%" stopColor="#05070D" />
          </linearGradient>
          <linearGradient id="tkWingDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#262E40" />
            <stop offset="100%" stopColor="#090D16" />
          </linearGradient>
          <radialGradient id="tkCrestAura" cx="50%" cy="44%" r="48%">
            <stop offset="0%" stopColor="#F5C44E" stopOpacity="0.24" />
            <stop offset="65%" stopColor="#D4911C" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#050811" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle radial crest backlight */}
        <ellipse cx="210" cy="126" rx="188" ry="118" fill="url(#tkCrestAura)" />

        {/* Left & Right Obsidian Backing Blades */}
        <g>
          <polygon points="104,136 74,78 96,92 126,136" fill="url(#tkWingDark)" stroke="#3B455B" strokeWidth="1" />
          <polygon points="122,136 100,66 118,86 140,136" fill="url(#tkWingDark)" stroke="#475569" strokeWidth="1" />
          <polygon points="316,136 346,78 324,92 294,136" fill="url(#tkWingDark)" stroke="#3B455B" strokeWidth="1" />
          <polygon points="298,136 320,66 302,86 280,136" fill="url(#tkWingDark)" stroke="#475569" strokeWidth="1" />
        </g>

        {/* 4 Fanned Black & Gold Ace Cards */}
        {/* Card 1: Ace of Spades */}
        <g transform="translate(154, 78) rotate(-21)">
          <rect x="-26" y="-44" width="52" height="78" rx="6" fill="url(#tkCardBg)" stroke="url(#tkGoldBright)" strokeWidth="1.6" />
          <text x="-17" y="-23" fill="#F8E7B5" fontSize="14" fontWeight="700" fontFamily="Cinzel, Georgia, serif">A</text>
          <text x="-17" y="-7" fill="#E5ECF6" fontSize="14">♠</text>
        </g>
        {/* Card 2: Ace of Hearts */}
        <g transform="translate(190, 62) rotate(-7)">
          <rect x="-26" y="-44" width="52" height="78" rx="6" fill="url(#tkCardBg)" stroke="url(#tkGoldBright)" strokeWidth="1.7" />
          <text x="-17" y="-23" fill="#F8E7B5" fontSize="14" fontWeight="700" fontFamily="Cinzel, Georgia, serif">A</text>
          <text x="-16" y="-7" fill="#F5C34B" fontSize="13">♥</text>
        </g>
        {/* Card 3: Ace of Clubs */}
        <g transform="translate(230, 62) rotate(7)">
          <rect x="-26" y="-44" width="52" height="78" rx="6" fill="url(#tkCardBg)" stroke="url(#tkGoldBright)" strokeWidth="1.7" />
          <text x="-17" y="-23" fill="#F8E7B5" fontSize="14" fontWeight="700" fontFamily="Cinzel, Georgia, serif">A</text>
          <text x="-17" y="-7" fill="#CBD5E1" fontSize="13">♣</text>
        </g>
        {/* Card 4: Ace of Diamonds */}
        <g transform="translate(266, 78) rotate(21)">
          <rect x="-26" y="-44" width="52" height="78" rx="6" fill="url(#tkCardBg)" stroke="url(#tkGoldBright)" strokeWidth="1.6" />
          <text x="-17" y="-23" fill="#F8E7B5" fontSize="14" fontWeight="700" fontFamily="Cinzel, Georgia, serif">A</text>
          <text x="-16" y="-7" fill="#F5C34B" fontSize="13">♦</text>
        </g>

        {/* Metallic Gold Angular Wings (Left) */}
        <g fill="url(#tkGoldBright)" stroke="#FFF5C4" strokeWidth="0.6">
          <polygon points="104,142 52,66 86,102 120,142" />
          <polygon points="94,145 50,94 82,118 112,145" />
          <polygon points="88,148 56,118 82,132 104,148" />
          <polygon points="130,140 106,96 124,116 144,140" />
        </g>

        {/* Metallic Gold Angular Wings (Right) */}
        <g fill="url(#tkGoldBright)" stroke="#FFF5C4" strokeWidth="0.6">
          <polygon points="316,142 368,66 334,102 300,142" />
          <polygon points="326,145 370,94 338,118 308,145" />
          <polygon points="332,148 364,118 338,132 316,148" />
          <polygon points="290,140 314,96 296,116 276,140" />
        </g>

        {/* Central 3D Gold Crown */}
        <g>
          <polygon points="168,124 181,82 199,112 210,72 221,112 239,82 252,124" fill="#6F4307" />
          <path
            d="M162 124 L147 84 L179 107 L210 62 L241 107 L273 84 L258 124 Z"
            fill="url(#tkGoldBright)"
            stroke="#FFF5C4"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M210 66 L224 106 L210 120 L196 106 Z"
            fill="url(#tkGoldHorizontal)"
            opacity="0.72"
          />
          <circle cx="146" cy="82" r="4" fill="#FFF2B8" stroke="#B67610" strokeWidth="1" />
          <circle cx="210" cy="59" r="5" fill="#FFF7D4" stroke="#B67610" strokeWidth="1.2" />
          <circle cx="274" cy="82" r="4" fill="#FFF2B8" stroke="#B67610" strokeWidth="1" />
          <polygon points="210,95 217,104 210,113 203,104" fill="#FFF9DE" stroke="#9A5F09" strokeWidth="1.2" />
          <polygon points="178,108 183,113 178,118 173,113" fill="#FFF2B8" stroke="#9A5F09" strokeWidth="0.9" />
          <polygon points="242,108 247,113 242,118 237,113" fill="#FFF2B8" stroke="#9A5F09" strokeWidth="0.9" />
          <path
            d="M162 123 Q210 116 258 123 L255 135 Q210 128 165 135 Z"
            fill="url(#tkGoldHorizontal)"
            stroke="#FFF2B8"
            strokeWidth="1"
          />
          <path
            d="M167 134 Q210 128 253 134 L250 140 Q210 135 170 140 Z"
            fill="#694007"
          />
        </g>

        {/* Heraldic Shield Plaque (Widened to contain TOURNAMENT cleanly) */}
        <g>
          <path
            d="M24 146 L158 138 L210 143 L262 138 L396 146 L368 218 L256 236 L210 266 L164 236 L52 218 Z"
            fill="url(#tkShieldFill)"
            stroke="url(#tkGoldHorizontal)"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M34 152 L160 145 L210 149 L260 145 L386 152 L361 213 L252 230 L210 258 L168 230 L59 213 Z"
            fill="none"
            stroke="#F6D063"
            strokeWidth="0.9"
            opacity="0.55"
          />

          {/* TOURNAMENT Primary Display Wordmark */}
          <text
            x="210"
            y="193"
            textAnchor="middle"
            fill="url(#tkGoldText)"
            fontSize="32"
            fontWeight="800"
            letterSpacing="1.8"
            fontFamily="Cinzel, Georgia, serif"
            stroke="#422603"
            strokeWidth="0.7"
          >
            TOURNAMENT
          </text>

          {/* Tapered gold horizontal lines flanking KARTU */}
          <polygon points="84,214 146,212 146,216" fill="url(#tkGoldHorizontal)" />
          <polygon points="336,214 274,212 274,216" fill="url(#tkGoldHorizontal)" />

          {/* KARTU Silver Wordmark */}
          <text
            x="210"
            y="221"
            textAnchor="middle"
            fill="url(#tkSilverText)"
            fontSize="19"
            fontWeight="700"
            letterSpacing="7"
            fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
          >
            KARTU
          </text>

          {/* Bottom Shield Diamond Jewel */}
          <polygon
            points="210,234 221,247 210,260 199,247"
            fill="url(#tkGoldBright)"
            stroke="#FFF8D6"
            strokeWidth="1.2"
          />
          <polygon points="210,239 216,247 210,255 204,247" fill="#FFF5C4" opacity="0.7" />
        </g>
      </svg>
    </div>
  );
};
