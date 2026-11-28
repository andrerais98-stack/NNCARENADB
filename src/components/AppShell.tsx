import React, { useState } from 'react';
import {
  Award,
  Check,
  ClipboardList,
  Edit3,
  GitBranch,
  Home,
  LogIn,
  LogOut,
  Menu,
  PlusCircle,
  RotateCw,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { AuthenticatedSession } from '../types/auth';
import type {
  AppBranding,
  AppSectionId,
  ScreenOrientationMode,
  TournamentItem,
  TournamentLifecycleStatus,
} from '../types/tournament';
import { ASSET_PATHS } from '../utils/menuConfig';
import { ResilientImage } from './ResilientImage';

interface AppShellProps {
  session: AuthenticatedSession | null;
  activeSection: AppSectionId;
  onSelectSection: (section: AppSectionId) => void;
  branding: AppBranding;
  orientationMode: ScreenOrientationMode;
  onCycleOrientation: () => void;
  title: string;
  subtitle: string;
  tournaments: TournamentItem[];
  activeTournamentId: string;
  onSelectTournament: (id: string) => void;
  onEditTournament?: (id: string) => void;
  onDeleteTournament?: (id: string) => void;
  onOpenLogin: () => void;
  onSignOut: () => Promise<void>;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

interface NavEntry {
  id: AppSectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'home', label: 'Dashboard', icon: Home },
  { id: 'turnamen', label: 'Buat Turnamen', icon: PlusCircle, adminOnly: true },
  { id: 'registrasi', label: 'Registrasi', icon: ClipboardList },
  { id: 'peserta', label: 'Peserta', icon: Users, adminOnly: true },
  { id: 'bagan', label: 'Bagan / Rolling', icon: GitBranch },
  { id: 'livescore', label: 'Livescore', icon: Trophy },
  { id: 'wildcard', label: 'Wildcard', icon: Sparkles },
  { id: 'rekap_juara', label: 'Rekap Juara', icon: Award },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings, adminOnly: true },
];

const TOURNAMENT_STATUS_SHORT: Record<TournamentLifecycleStatus, string> = {
  open: 'Dibuka',
  ongoing: 'Berlangsung',
  completed: 'Selesai',
};

const TOURNAMENT_STATUS_COLOR: Record<TournamentLifecycleStatus, string> = {
  open: 'text-emerald-300',
  ongoing: 'text-amber-300',
  completed: 'text-slate-400',
};

export const AppShell: React.FC<AppShellProps> = ({
  session,
  activeSection,
  onSelectSection,
  branding,
  orientationMode,
  onCycleOrientation,
  title,
  subtitle,
  tournaments,
  activeTournamentId,
  onSelectTournament,
  onEditTournament,
  onDeleteTournament,
  onOpenLogin,
  onSignOut,
  headerExtra,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmSidebarDeleteId, setConfirmSidebarDeleteId] = useState<string | null>(null);

  const isAdmin = Boolean(session?.verifiedRole);
  const activeTournament =
    tournaments.find((t) => t.id === activeTournamentId) ?? tournaments[0];
  const roleLabel =
    session?.verifiedRole === 'super_admin'
      ? 'Super Admin'
      : session?.verifiedRole === 'admin'
      ? 'Admin Panitia'
      : 'Portal Publik';

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const handleNavClick = (id: AppSectionId) => {
    onSelectSection(id);
    setMobileNavOpen(false);
  };

  const handleTournamentPick = (id: string) => {
    onSelectTournament(id);
    setMobileNavOpen(false);
  };

  const orientationLabel =
    orientationMode === 'landscape'
      ? 'Lanskap'
      : orientationMode === 'portrait'
      ? 'Potret'
      : 'Auto';

  const renderTournamentListSection = () => (
    <div className="mt-4 pt-3 border-t border-[#EAB642]/25">
      <div className="flex items-center justify-between px-1 mb-2">
        <span className="text-[11px] font-bold tracking-wider uppercase text-[#FCE286]">
          Daftar Turnamen ({tournaments.length})
        </span>
        {isAdmin && (
          <button
            type="button"
            onClick={() => handleNavClick('turnamen')}
            className="text-[11px] font-bold text-amber-300 hover:text-white transition-colors whitespace-nowrap"
          >
            + Buat
          </button>
        )}
      </div>

      {tournaments.length === 0 ? (
        <div className="rounded-lg border border-slate-800/90 bg-[#0A1326]/70 px-2.5 py-3 text-[11px] text-slate-400 text-center">
          Belum ada turnamen di Firestore.
        </div>
      ) : (
        <div
          role="listbox"
          aria-label="Daftar turnamen di menu"
          className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5"
        >
          {tournaments.map((trn) => {
            const selected = trn.id === activeTournamentId;
            const rosterApproved = trn.state.participants.filter(
              (p) => p.status === 'approved'
            ).length;
            const approved =
              trn.state.participants.length > 0
                ? rosterApproved
                : (trn.registeredPlayers ?? 0);
            const confirming = confirmSidebarDeleteId === trn.id;

            return (
              <div
                key={trn.id}
                className={`rounded-lg border transition-all ${
                  selected
                    ? 'bg-amber-500/15 border-[#F5C544]/80 text-white'
                    : 'bg-[#0A1326]/70 border-slate-800/90 text-slate-300 hover:border-amber-400/45 hover:text-white'
                }`}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => handleTournamentPick(trn.id)}
                  className="w-full text-left px-2.5 pt-2 pb-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold truncate">{trn.name}</span>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-[#F5C544] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10px] tabular-nums text-slate-400">
                    <span className={`font-semibold ${TOURNAMENT_STATUS_COLOR[trn.status]}`}>
                      {TOURNAMENT_STATUS_SHORT[trn.status]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {approved}/{trn.state.maxPlayers} pemain
                    </span>
                  </div>
                </button>

                {isAdmin && (onEditTournament || onDeleteTournament) && (
                  <div className="px-2 pb-1.5 pt-1 border-t border-slate-800/70 flex items-center justify-end gap-1">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTournament?.(trn.id);
                            setConfirmSidebarDeleteId(null);
                          }}
                          className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold"
                        >
                          Hapus?
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmSidebarDeleteId(null)}
                          className="px-1.5 py-0.5 rounded border border-slate-700 text-slate-300 text-[10px]"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        {onEditTournament && (
                          <button
                            type="button"
                            onClick={() => {
                              onEditTournament(trn.id);
                              setMobileNavOpen(false);
                            }}
                            aria-label={`Edit ${trn.name} dari menu`}
                            title={`Edit ${trn.name}`}
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-300 hover:text-[#FCE286] hover:bg-slate-800/80 inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        )}
                        {onDeleteTournament && (
                          <button
                            type="button"
                            onClick={() => setConfirmSidebarDeleteId(trn.id)}
                            aria-label={`Hapus ${trn.name} dari menu`}
                            title={`Hapus ${trn.name}`}
                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-red-300 hover:text-red-100 hover:bg-red-950/70 inline-flex items-center gap-1"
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
    </div>
  );

  return (
    <div
      className={`relative min-h-screen w-full bg-[#040915] text-slate-100 overflow-x-hidden flex ${
        orientationMode === 'landscape' ? 'orientation-landscape-forced' : ''
      }`}
    >
      {/* Full-bleed Customizable Background */}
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
              'radial-gradient(ellipse 80% 80% at 50% 42%, rgba(5, 11, 26, 0.34) 0%, rgba(3, 7, 17, 0.78) 100%)',
          }}
        />
      </div>

      {/* Desktop Left Sidebar matching uploaded NNC ARENA mockup */}
      <aside className="hidden lg:flex lg:flex-col lg:w-56 xl:w-60 shrink-0 sticky top-0 h-screen z-30 border-r border-[#EAB642]/40 bg-gradient-to-b from-[#070E1F]/96 via-[#081023]/95 to-[#060B17]/98 backdrop-blur-md">
        {/* Top-left customizable App Logo */}
        <div className="px-4 pt-4 pb-3 border-b border-[#EAB642]/30 flex flex-col items-center">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            aria-label="Beranda NNC Arena"
            className="flex flex-col items-center gap-1 focus-visible:rounded-lg"
          >
            <ResilientImage
              src={branding.logoUrl}
              fallbackSrc={ASSET_PATHS.logo}
              alt="Logo Turnamen Kartu Song"
              style={{ opacity: branding.logoOpacity }}
              className="h-20 w-auto object-contain drop-shadow-[0_4px_16px_rgba(244,196,78,0.4)] transition-opacity duration-200"
            />
          </button>
          <div className="mt-2 w-full rounded-lg border border-[#F2C34F]/60 bg-gradient-to-r from-[#2D2006]/80 via-[#3F2E0A]/85 to-[#2D2006]/80 py-1 px-2 text-center">
            <span className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#FCE286]">
              {roleLabel}
            </span>
          </div>
        </div>

        {/* Navigation Links + Daftar Turnamen di Menu */}
        <nav aria-label="Navigasi utama turnamen" className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 ${
                  active
                    ? 'gold-cta-button text-[#0A0E19] shadow-[0_0_20px_rgba(244,196,78,0.35)]'
                    : 'text-slate-200 hover:bg-[#13203B]/80 hover:text-[#FFE48E] border border-transparent hover:border-[#EAB642]/30'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#0A0E19]' : 'text-[#F5C544]'}`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {renderTournamentListSection()}
        </nav>

        {/* Bottom Auth Action */}
        <div className="p-3 border-t border-[#EAB642]/25">
          {isAdmin ? (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-10 rounded-xl border border-red-400/50 bg-gradient-to-r from-red-950/80 to-red-900/70 hover:from-red-900 hover:to-red-800 text-red-100 text-xs font-bold tracking-wider uppercase inline-flex items-center justify-center gap-2 transition-all"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="gold-cta-button w-full h-10 rounded-xl text-[#0A0E19] text-xs font-bold tracking-wider uppercase inline-flex items-center justify-center gap-2 transition-all"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Login Admin</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full bg-[#070E1F] border-r border-[#EAB642]/50 flex flex-col shadow-2xl">
            <div className="p-4 border-b border-[#EAB642]/30 flex items-center justify-between">
              <ResilientImage
                src={branding.logoUrl}
                fallbackSrc={ASSET_PATHS.logo}
                alt="Logo Turnamen Kartu Song"
                style={{ opacity: branding.logoOpacity }}
                className="h-12 w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Tutup menu"
                className="p-2 rounded-lg text-slate-300 hover:text-amber-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                      active
                        ? 'gold-cta-button text-[#0A0E19]'
                        : 'text-slate-200 hover:bg-[#13203B]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#0A0E19]' : 'text-[#F5C544]'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {renderTournamentListSection()}
            </nav>
            <div className="p-3 border-t border-[#EAB642]/25">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    void onSignOut();
                  }}
                  className="w-full h-10 rounded-xl border border-red-400/50 bg-red-950/80 text-red-100 text-xs font-bold uppercase inline-flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onOpenLogin();
                  }}
                  className="gold-cta-button w-full h-10 rounded-xl text-[#0A0E19] text-xs font-bold uppercase inline-flex items-center justify-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login Admin</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Royal Gold Top Header */}
        <header className="sticky top-0 z-20 bg-[#070E1F]/92 backdrop-blur-md border-b border-[#EAB642]/45 shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
          <div className="px-3 sm:px-5 lg:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: Mobile Drawer Toggle + Mobile Logo + Title */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden p-2 rounded-lg border border-[#EAB642]/40 bg-[#0D1830] text-[#F5C544]"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => onSelectSection('home')}
                className="lg:hidden shrink-0"
                aria-label="Beranda"
              >
                <ResilientImage
                  src={branding.logoUrl}
                  fallbackSrc={ASSET_PATHS.logo}
                  alt="Logo Aplikasi"
                  style={{ opacity: branding.logoOpacity }}
                  className="h-10 w-auto object-contain drop-shadow-[0_2px_10px_rgba(244,196,78,0.35)]"
                />
              </button>

              <div className="min-w-0">
                <h1
                  className="text-sm sm:text-xl md:text-2xl font-bold tracking-[0.08em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#FFF2C4] to-[#E6B23D] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {title}
                </h1>
                <p className="text-[10px] sm:text-xs text-slate-300/90 truncate">
                  {activeTournament ? (
                    <>
                      <span className="text-[#FCE286] font-semibold">{activeTournament.name}</span>
                      <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                    </>
                  ) : null}
                  {subtitle}
                </p>
              </div>
            </div>

            {/* Right: Optional header extra + Rotasi Layar + Role + Auth Button */}
            <div className="flex items-center gap-2 shrink-0">
              {headerExtra}

              <button
                type="button"
                onClick={onCycleOrientation}
                title="Rotasi Tampilan Layar (Auto / Lanskap / Potret)"
                className="h-9 px-2.5 sm:px-3 rounded-lg border border-[#EAB642]/50 bg-[#0D1830]/90 hover:bg-[#17284B] text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5 text-[#F5C544]" aria-hidden="true" />
                <span className="hidden sm:inline">Rotasi: {orientationLabel}</span>
              </button>

              <div className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-700/80 bg-[#0B1427]/90 text-xs text-slate-200">
                <Shield className="w-3.5 h-3.5 text-[#F5C544]" aria-hidden="true" />
                <span className="font-semibold">
                  {session ? session.displayName : 'Portal Publik'}
                </span>
                {session && session.displayName.toLowerCase() !== roleLabel.toLowerCase() && (
                  <span className="text-[10px] text-amber-300/90 uppercase">({roleLabel})</span>
                )}
              </div>

              {isAdmin ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="h-9 px-3 rounded-lg border border-red-400/60 bg-gradient-to-b from-red-700/90 to-red-900/90 hover:from-red-600 hover:to-red-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
                >
                  <span className="hidden sm:inline">Logout</span>
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="gold-cta-button h-9 px-3 rounded-lg text-[#0B0F1A] text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Login</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
          {children}
        </main>
      </div>
    </div>
  );
};
