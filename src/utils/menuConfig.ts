export type HomeSectionId =
  | 'home'
  | 'peserta'
  | 'bagan'
  | 'live_score'
  | 'wildcard'
  | 'pengaturan';

export interface HomeMenuItem {
  id: HomeSectionId;
  title: string;
  subtitle: string;
  spriteCol: 0 | 1 | 2;
  spriteRow: 0 | 1;
}

export interface HeroSlide {
  id: string;
  eyebrow: string;
  headlineTop: string;
  headlineGold: string;
  ribbon: string;
  caption: string;
}

export const ASSET_PATHS = {
  background: '/assets/aistudio/background_3e119cdf.png',
  logo: '/assets/aistudio/logo_ad44c807.png',
  iconsSprite: '/assets/aistudio/ikon_02d36f38.png',
} as const;

export const HOME_MENU_ITEMS: readonly HomeMenuItem[] = [
  {
    id: 'home',
    title: 'Home',
    subtitle: 'Beranda Aplikasi',
    spriteCol: 0,
    spriteRow: 0,
  },
  {
    id: 'peserta',
    title: 'Peserta',
    subtitle: 'Data & Daftar Peserta',
    spriteCol: 1,
    spriteRow: 0,
  },
  {
    id: 'bagan',
    title: 'Bagan',
    subtitle: 'Struktur Pertandingan',
    spriteCol: 2,
    spriteRow: 0,
  },
  {
    id: 'live_score',
    title: 'Live Score',
    subtitle: 'Skor Pertandingan Real-Time',
    spriteCol: 0,
    spriteRow: 1,
  },
  {
    id: 'wildcard',
    title: 'Wildcard',
    subtitle: 'Pemain Wild Card',
    spriteCol: 1,
    spriteRow: 1,
  },
  {
    id: 'pengaturan',
    title: 'Pengaturan',
    subtitle: 'Atur Turnamen',
    spriteCol: 2,
    spriteRow: 1,
  },
] as const;

export const HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: 'nnc-arena',
    eyebrow: 'NNC ARENA OFFICIAL',
    headlineTop: 'TURNAMEN',
    headlineGold: 'KARTU SONG',
    ribbon: 'NNC ARENA',
    caption: 'Kompetisi resmi Kartu Song dengan sistem bagan & skor real-time.',
  },
  {
    id: 'qualifier',
    eyebrow: 'REGISTRASI PESERTA',
    headlineTop: 'BABAK',
    headlineGold: 'KUALIFIKASI',
    ribbon: 'MEJA UTAMA',
    caption: 'Kelola daftar pemain, pembagian meja, dan kuota wildcard secara terpadu.',
  },
  {
    id: 'grand-final',
    eyebrow: 'PEREBUTAN JUARA',
    headlineTop: 'GRAND FINAL',
    headlineGold: 'CHAMPIONSHIP',
    ribbon: 'LIVE SCORE',
    caption: 'Pantau perolehan poin setiap ronde langsung tersinkronisasi untuk panitia.',
  },
] as const;

/**
 * Computes exact CSS background-position percentages for a 3x2 sprite grid
 * rendered with `background-size: 300% 200%`.
 */
export function getSpriteBackgroundPosition(col: 0 | 1 | 2, row: 0 | 1): string {
  const xPercent = col === 0 ? 0 : col === 1 ? 50 : 100;
  const yPercent = row === 0 ? 0 : 100;
  return `${xPercent}% ${yPercent}%`;
}

export function getNextSlideIndex(current: number, total: number): number {
  if (total <= 0) return 0;
  return (current + 1) % total;
}
