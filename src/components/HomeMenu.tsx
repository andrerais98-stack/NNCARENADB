import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  ClipboardList,
  Edit3,
  LogIn,
  LogOut,
  PlusCircle,
  RotateCw,
  Trash2,
  Trophy,
  User,
} from 'lucide-react';
import type { AuthenticatedSession } from '../types/auth';
import type {
  AdSlot,
  AppBranding,
  AppSectionId,
  ScreenOrientationMode,
  TournamentItem,
  TournamentLifecycleStatus,
} from '../types/tournament';
import {
  ASSET_PATHS,
  getNextSlideIndex,
  HERO_SLIDES,
  HOME_MENU_ITEMS,
  type HomeSectionId,
} from '../utils/menuConfig';
import { MenuSpriteIcon } from './MenuSpriteIcon';
import { ResilientImage } from './ResilientImage';

interface HomeMenuProps {
  session: AuthenticatedSession | null;
  activeSection: AppSectionId;
  branding: AppBranding;
  adSlots: AdSlot[];
  orientationMode: ScreenOrientationMode;
  onCycleOrientation: () => void;
  onSelectSection: (section: AppSectionId) => void;
  onOpenLogin: () => void;
  onSignOut: () => Promise<void>;
  approvedCount: number;
  maxPlayers: number;
  tournaments: TournamentItem[];
  activeTournamentId: string;
  onSelectTournament: (id: string) => void;
  onEditTournament?: (id: string) => void;
  onDeleteTournament?: (id: string) => void;
}

const HOME_STATUS_LABEL: Record<TournamentLifecycleStatus, string> = {
  open: 'Dibuka',
  ongoing: 'Berlangsung',
  completed: 'Selesai',
};

const HOME_STATUS_TONE: Record<TournamentLifecycleStatus, string> = {
  open: 'text-emerald-300',
  ongoing: 'text-amber-300',
  completed: 'text-slate-400',
};

function mapSpriteIdToAppSection(id: HomeSectionId, isAdmin: boolean): AppSectionId {
  switch (id) {
    case 'home':
      return 'home';
    case 'peserta':
      return isAdmin ? 'peserta' : 'registrasi';
    case 'bagan':
      return 'bagan';
    case 'live_score':
      return 'livescore';
    case 'wildcard':
      return 'wildcard';
    case 'pengaturan':
      return isAdmin ? 'pengaturan' : 'rekap_juara';
  }
}

export const HomeMenu: React.FC<HomeMenuProps> = ({
  session,
  branding,
  adSlots,
  orientationMode,
  onCycleOrientation,
  onSelectSection,
  onOpenLogin,
  onSignOut,
  approvedCount,
  maxPlayers,
  tournaments,
  activeTournamentId,
  onSelectTournament,
  onEditTournament,
  onDeleteTournament,
}) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [bannerStatus, setBannerStatus] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isAdmin = Boolean(session?.verifiedRole);
  const activeTournament =
    tournaments.find((t) => t.id === activeTournamentId) ?? tournaments[0];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => getNextSlideIndex(prev, HERO_SLIDES.length));
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = HERO_SLIDES[slideIndex] ?? HERO_SLIDES[0];

  const handleCardClick = (sectionId: HomeSectionId) => {
    if (sectionId === 'home') {
      setBannerStatus('Anda sedang berada di Beranda Aplikasi Turnamen Kartu Song.');
      window.setTimeout(() => setBannerStatus(null), 2600);
      return;
    }
    onSelectSection(mapSpriteIdToAppSection(sectionId, isAdmin));
  };

  return (
    <div
      className={`relative min-h-screen w-full bg-[#040915] text-slate-100 overflow-x-hidden flex flex-col ${
        orientationMode === 'landscape' ? 'orientation-landscape-forced' : ''
      }`}
    >
      {/* Full-bleed Customizable Background Artwork */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden">
        <ResilientImage
          src={branding.backgroundUrl}
          fallbackSrc={ASSET_PATHS.background}
          alt=""
          aria-hidden="true"
          style={{ opacity: branding.backgroundOpacity }}
          className="w-full h-full object-cover object-center transition-opacity duration-200"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 75% at 50% 48%, rgba(4, 10, 24, 0.14) 0%, rgba(3, 7, 16, 0.62) 100%)',
          }}
        />
      </div>

      {/* Top Navigation Header matching desain-menu */}
      <header className="relative z-20 w-full bg-gradient-to-b from-[#070E1F]/95 via-[#070E1F]/90 to-[#060B18]/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-18 sm:h-24 flex items-center justify-between gap-2 sm:gap-4">
          {/* Top-Left Customizable App Logo */}
          <button
            type="button"
            onClick={() => onSelectSection('home')}
            aria-label="Beranda Tournament Kartu"
            className="flex items-center shrink-0 focus-visible:rounded-lg"
          >
            <ResilientImage
              src={branding.logoUrl}
              fallbackSrc={ASSET_PATHS.logo}
              alt="Logo NNC Arena Tournament Kartu"
              style={{ opacity: branding.logoOpacity }}
              className="h-11 sm:h-16 md:h-18 w-auto object-contain drop-shadow-[0_4px_14px_rgba(244,196,78,0.35)] transition-opacity duration-200"
            />
          </button>

          {/* Center: TOURNAMENT KARTU + APP MANAJEMEN TURNAMEN */}
          <div className="flex flex-col items-center justify-center min-w-0 flex-1 text-center">
            <h1
              className="text-[13px] sm:text-2xl md:text-[28px] font-bold tracking-[0.06em] sm:tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#FFF1C7] to-[#E6B23D] whitespace-nowrap drop-shadow-[0_2px_10px_rgba(245,197,68,0.28)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              TOURNAMENT KARTU
            </h1>
            <div className="flex items-center justify-center gap-1.5 sm:gap-3 mt-0.5 sm:mt-1 w-full max-w-[300px]">
              <span
                className="h-px flex-1 bg-gradient-to-r from-transparent to-[#E5B13A]/80"
                aria-hidden="true"
              />
              <span className="text-[8px] sm:text-[11px] font-medium tracking-[0.14em] sm:tracking-[0.26em] text-slate-300 uppercase whitespace-nowrap">
                APP MANAJEMEN TURNAMEN
              </span>
              <span
                className="h-px flex-1 bg-gradient-to-l from-transparent to-[#E5B13A]/80"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Right: Rotasi Layar + Auth Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onCycleOrientation}
              title="Rotasi Tampilan Layar"
              aria-label="Rotasi Tampilan Layar"
              className="h-9 sm:h-11 w-9 sm:w-11 rounded-xl border border-[#F2C34F]/55 bg-[#0E162B]/90 hover:border-[#FFE48E] text-[#F5C544] inline-flex items-center justify-center transition-all"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Logout"
                className="shrink-0 h-9 sm:h-11 px-2.5 sm:px-4 rounded-xl border border-[#F2C34F]/85 bg-gradient-to-b from-[#171B2A]/95 to-[#0A0E19]/95 hover:from-[#232535] hover:to-[#101626] hover:border-[#FFE48E] text-slate-100 text-[11px] sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 shadow-[0_0_16px_rgba(242,195,79,0.22)] transition-all duration-150 whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F5C544] shrink-0" aria-hidden="true" />
                <span>Logout</span>
                <LogOut className="w-4 h-4 text-slate-200 shrink-0 hidden sm:inline" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="gold-cta-button shrink-0 h-9 sm:h-11 px-3 sm:px-4 rounded-xl text-[#0A0E19] text-[11px] sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                <span>Login Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* Luminous Gold Header Divider Line */}
        <div className="relative h-[2px] w-full bg-gradient-to-r from-[#5D3D08] via-[#FCE181] to-[#5D3D08] shadow-[0_2px_14px_rgba(244,196,78,0.45)]" />
      </header>

      {/* Main Centered Content Canvas */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-10 sm:pb-14 flex flex-col justify-between gap-5">
        {/* Hero Promotional Banner Card */}
        <section aria-label="Sorotan turnamen aktif" className="w-full">
          <div className="relative overflow-hidden rounded-2xl border-[1.5px] border-[#EAB642]/80 bg-gradient-to-r from-[#0B1224] via-[#1B0914] to-[#0B1325] shadow-[0_16px_42px_rgba(0,0,0,0.72)]">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 26% 52%, rgba(245, 197, 68, 0.24) 0%, transparent 52%), radial-gradient(circle at 86% 14%, rgba(190, 18, 38, 0.5) 0%, transparent 48%), radial-gradient(circle at 10% 85%, rgba(165, 14, 30, 0.45) 0%, transparent 45%)',
              }}
              aria-hidden="true"
            />
            <div
              className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FFF2B5] to-transparent opacity-80"
              aria-hidden="true"
            />

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 items-center gap-4 px-5 sm:px-8 py-5 sm:py-6 min-h-[180px] sm:min-h-[205px]">
              <div className="md:col-span-5 flex items-center justify-center">
                <div className="relative flex items-center justify-center">
                  <div
                    className="absolute w-44 h-44 rounded-full bg-amber-400/18 blur-2xl"
                    aria-hidden="true"
                  />
                  <img
                    src={branding.logoUrl}
                    alt="Emblem Turnamen Kartu Song NNC Arena"
                    referrerPolicy="no-referrer"
                    style={{ opacity: branding.logoOpacity }}
                    className="relative h-28 sm:h-36 md:h-40 w-auto object-contain drop-shadow-[0_10px_24px_rgba(0,0,0,0.8)]"
                  />
                </div>
              </div>

              <div className="md:col-span-7 flex flex-col items-center text-center">
                <div className="flex items-center justify-center gap-2.5 w-full max-w-[260px] mb-1.5">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#F5C544]" />
                  <span className="text-[#F5C544] text-sm leading-none" aria-hidden="true">
                    ♠
                  </span>
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#F5C544]" />
                </div>

                <p className="text-[10px] sm:text-xs font-semibold tracking-[0.26em] text-amber-200/85 uppercase">
                  {currentSlide.eyebrow}
                </p>

                <h2
                  className="mt-1 text-xl sm:text-2xl md:text-[30px] font-bold tracking-[0.06em] text-slate-100 leading-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {currentSlide.headlineTop}
                </h2>

                <p
                  className="text-2xl sm:text-4xl md:text-[42px] font-extrabold tracking-[0.04em] leading-none text-transparent bg-clip-text bg-gradient-to-b from-[#FFF7CE] via-[#F7CB56] to-[#C28114] drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)] mt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {currentSlide.headlineGold}
                </p>

                <div className="mt-3 inline-flex items-center justify-center px-6 py-1.5 rounded-sm bg-gradient-to-r from-[#A86B0E] via-[#FBE07D] to-[#A86B0E] border border-[#FFF4C2]/80 shadow-[0_6px_18px_rgba(234,177,56,0.35)] max-w-full">
                  <span className="text-xs sm:text-sm font-extrabold tracking-[0.14em] text-[#0B0F1A] uppercase truncate">
                    {slideIndex === 0 && activeTournament ? activeTournament.name : currentSlide.ribbon}
                  </span>
                </div>

                {/* Quick Direct CTAs for Registrasi Pemain & Rekap Juara */}
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectSection('registrasi')}
                    className="h-9 px-4 rounded-lg border border-[#F5C544]/80 bg-[#0D1830]/90 hover:bg-[#18294F] text-[#FFE48E] text-xs font-bold inline-flex items-center gap-1.5 transition-all"
                  >
                    <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Registrasi Pemain ({approvedCount}/{maxPlayers})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSection('rekap_juara')}
                    className="h-9 px-4 rounded-lg border border-amber-400/45 bg-[#121D36]/85 hover:bg-[#1B2B50] text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
                  >
                    <Award className="w-3.5 h-3.5 text-[#F5C544]" aria-hidden="true" />
                    <span>Rekap Juara 1–5</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Carousel Pagination Dots */}
          <div
            role="tablist"
            aria-label="Pilih slide banner turnamen"
            className="flex items-center justify-center gap-2.5 mt-3"
          >
            {HERO_SLIDES.map((slide, idx) => {
              const active = idx === slideIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Slide ${idx + 1}: ${slide.headlineTop} ${slide.headlineGold}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`rounded-full transition-all duration-200 ${
                    active
                      ? 'w-3 h-3 bg-[#F6C84C] shadow-[0_0_10px_rgba(246,200,76,0.75)]'
                      : 'w-2.5 h-2.5 bg-slate-200/80 hover:bg-amber-200'
                  }`}
                />
              );
            })}
          </div>
        </section>

        {bannerStatus && (
          <p
            role="status"
            className="text-center text-xs text-amber-200/95 bg-[#091224]/85 border border-amber-400/35 rounded-lg py-2 px-4 max-w-md mx-auto"
          >
            {bannerStatus}
          </p>
        )}

        {/* Slot Iklan / Sponsor Aktif (Sinkron dari Firestore app_settings/branding) */}
        {adSlots.some((slot) => slot.active) && (
          <section aria-label="Sponsor dan informasi mitra" className="w-full">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {adSlots
                .filter((slot) => slot.active)
                .map((slot) => {
                  const content = (
                    <div className="arena-panel-subtle rounded-xl p-3 border border-amber-400/40 hover:border-[#FCE082] transition-colors flex items-center gap-3 h-full">
                      {slot.imageUrl && (
                        <ResilientImage
                          src={slot.imageUrl}
                          alt={slot.title}
                          className="w-14 h-14 rounded-lg object-cover border border-amber-400/40 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-[#FCE286] truncate">
                          {slot.title}
                        </p>
                        {slot.subtitle && (
                          <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5">
                            {slot.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  );

                  return slot.linkUrl ? (
                    <a
                      key={slot.id}
                      href={slot.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      {content}
                    </a>
                  ) : (
                    <div key={slot.id}>{content}</div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Daftar Turnamen di Menu Utama */}
        <section
          aria-label="Daftar turnamen tersedia"
          className="w-full arena-panel rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-400/30">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#F5C544]" aria-hidden="true" />
              <h2 className="text-sm sm:text-base font-bold text-[#FCE286] tracking-wide">
                Daftar Turnamen
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                · {tournaments.length} tersedia
              </span>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => onSelectSection('turnamen')}
                className="gold-cta-button h-9 px-3.5 rounded-lg text-[#0A0E19] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buat Turnamen</span>
              </button>
            )}
          </div>

          {tournaments.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#091224]/85 px-4 py-7 text-center space-y-2">
              <Trophy className="w-7 h-7 text-slate-500 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-200">
                Belum ada turnamen tersedia di database.
              </p>
              <p className="text-xs text-slate-400">
                {isAdmin
                  ? 'Klik tombol "Buat Turnamen" di atas untuk menambahkan turnamen baru ke Cloud Firestore.'
                  : 'Turnamen baru dari panitia akan tampil otomatis secara real-time di halaman ini.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tournaments.map((trn) => {
                const selected = trn.id === activeTournamentId;
                const rosterApproved = trn.state.participants.filter(
                  (p) => p.status === 'approved'
                ).length;
                const approved =
                  trn.state.participants.length > 0
                    ? rosterApproved
                    : (trn.registeredPlayers ?? 0);
                const isConfirmingDelete = confirmDeleteId === trn.id;

                return (
                  <div
                    key={trn.id}
                    className={`rounded-xl border transition-all duration-150 flex flex-col justify-between ${
                      selected
                        ? 'bg-amber-500/15 border-[#F5C544] shadow-[0_0_18px_rgba(245,197,68,0.2)]'
                        : 'bg-[#091224]/90 border-slate-800 hover:border-amber-400/55 hover:bg-[#0D1A33]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTournament(trn.id);
                        setBannerStatus(`Turnamen aktif dipilih: ${trn.name}`);
                        window.setTimeout(() => setBannerStatus(null), 2600);
                      }}
                      aria-pressed={selected}
                      className="w-full text-left p-3 focus-visible:outline-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-1">
                          {trn.name}
                        </span>
                        {selected && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#FCE286] shrink-0">
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Aktif
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 tabular-nums">
                        <span className={`font-semibold ${HOME_STATUS_TONE[trn.status]}`}>
                          {HOME_STATUS_LABEL[trn.status]}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" aria-hidden="true" />
                          {trn.scheduledDate}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
                        <span className="truncate text-[#FCE286]/90 font-semibold">
                          {trn.prizePool}
                        </span>
                        <span className="shrink-0">
                          {approved}/{trn.state.maxPlayers} Pemain
                        </span>
                      </div>
                    </button>

                    {isAdmin && (onEditTournament || onDeleteTournament) && (
                      <div className="px-3 py-2 border-t border-slate-800/80 flex items-center justify-end gap-1.5">
                        {isConfirmingDelete ? (
                          <>
                            <span className="text-[11px] text-red-200 mr-auto">
                              Hapus turnamen?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTournament?.(trn.id);
                                setConfirmDeleteId(null);
                                setBannerStatus(`Turnamen "${trn.name}" telah dihapus.`);
                                window.setTimeout(() => setBannerStatus(null), 2600);
                              }}
                              className="h-7 px-2.5 rounded-md bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-7 px-2 rounded-md border border-slate-700 text-slate-300 text-[11px] font-semibold"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <>
                            {onEditTournament && (
                              <button
                                type="button"
                                onClick={() => onEditTournament(trn.id)}
                                aria-label={`Edit ${trn.name}`}
                                className="h-7 px-2.5 rounded-md border border-slate-700 bg-[#0D1830] hover:border-amber-400 text-slate-200 hover:text-[#FCE286] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Edit3 className="w-3 h-3" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                            {onDeleteTournament && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(trn.id)}
                                aria-label={`Hapus ${trn.name}`}
                                title={`Hapus ${trn.name}`}
                                className="h-7 px-2.5 rounded-md border border-red-500/40 bg-red-950/50 hover:bg-red-900/75 text-red-200 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 6-Card Menu Grid matching desain-menu */}
        <section aria-label="Menu utama aplikasi" className="w-full">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
            {HOME_MENU_ITEMS.map((item) => {
              const labelTitle =
                !isAdmin && item.id === 'peserta'
                  ? 'Registrasi'
                  : !isAdmin && item.id === 'pengaturan'
                  ? 'Rekap Juara'
                  : item.title;
              const labelSub =
                !isAdmin && item.id === 'peserta'
                  ? 'Daftar & Kuota Pemain'
                  : !isAdmin && item.id === 'pengaturan'
                  ? 'Klasemen Juara 1–5'
                  : item.subtitle;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleCardClick(item.id)}
                  className="group relative overflow-hidden rounded-2xl px-3.5 sm:px-5 py-4 sm:py-5 flex flex-col items-center justify-center text-center transition-all duration-200 focus-visible:ring-2 focus-visible:ring-amber-400 border border-[#D9A436]/75 bg-gradient-to-b from-[#0F192E]/90 via-[#09101E]/92 to-[#19150C]/92 hover:border-[#FCE082] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(234,177,56,0.22)]"
                >
                  <span
                    className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-[#FFF2B5]/70 to-transparent"
                    aria-hidden="true"
                  />
                  <span
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#D49523]/28 to-transparent"
                    aria-hidden="true"
                  />

                  <MenuSpriteIcon
                    col={item.spriteCol}
                    row={item.spriteRow}
                    label={labelTitle}
                    sizeClassName="w-20 h-20 sm:w-24 sm:h-24"
                  />

                  <span className="mt-2.5 text-base sm:text-lg font-bold text-white tracking-wide group-hover:text-[#FFE48E] transition-colors">
                    {labelTitle}
                  </span>
                  <span className="mt-0.5 text-[11px] sm:text-xs text-slate-300/90 leading-snug">
                    {labelSub}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Quiet Operator Footer — ZERO Gmail displayed */}
        <footer className="text-center pt-1 pb-2">
          <p className="text-[11px] text-slate-300/80">
            <span>
              {session?.verifiedRole === 'super_admin'
                ? 'Mode Super Admin'
                : session?.verifiedRole === 'admin'
                ? `Mode Admin · ${session.displayName}`
                : 'Mode Portal Publik'}
            </span>
            <span className="mx-2 text-amber-400/80" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-300">NNC Arena Turnamen Kartu Song</span>
          </p>
        </footer>
      </main>
    </div>
  );
};
