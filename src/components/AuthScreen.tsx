import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { AdminRole } from '../types/auth';
import { mapFirebaseAuthError } from '../utils/validation';
import { AuthBackdrop } from './AuthBackdrop';
import { TournamentLogo } from './TournamentLogo';

interface AuthScreenProps {
  selectedRole: AdminRole;
  onSelectRole: (role: AdminRole) => void;
  onAdminIdLogin: (adminId: string, password: string) => Promise<void>;
  onGoogleLogin: (role: AdminRole) => Promise<void>;
  onOpenPublicPortal: () => void;
}

const AdminUserShieldIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg
    viewBox="0 0 48 48"
    className={`w-10 h-10 transition-colors duration-200 ${
      active ? 'text-[#F5C544]' : 'text-slate-300'
    }`}
    fill="currentColor"
    aria-hidden="true"
  >
    <circle cx="20" cy="14" r="7.5" />
    <path d="M7.5 36.5c0-6.8 5.4-11.5 12.5-11.5 2.4 0 4.6.5 6.4 1.4-.9 1.6-1.4 3.5-1.4 5.5 0 2.5.7 4.7 1.8 6.6H9.5c-1.1 0-2-.9-2-2z" />
    <path
      d="M35.5 23.2l7 2.8v6.2c0 4.9-3 8.9-7 10.6-4-1.7-7-5.7-7-10.6V26l7-2.8z"
      fill="currentColor"
    />
    <path
      d="M35.5 28.2l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4 1.2-2.4z"
      fill="#0B101C"
    />
  </svg>
);

const SuperAdminCrownIcon: React.FC<{ active: boolean }> = ({ active }) => (
  <svg
    viewBox="0 0 48 48"
    className={`w-10 h-10 transition-colors duration-200 ${
      active ? 'text-[#F5C544]' : 'text-slate-300'
    }`}
    fill="currentColor"
    aria-hidden="true"
  >
    <circle cx="8" cy="17" r="2.7" />
    <circle cx="24" cy="11.5" r="3" />
    <circle cx="40" cy="17" r="2.7" />
    <path d="M9.2 20.5 L17.6 25.5 L24 15.2 L30.4 25.5 L38.8 20.5 L35.2 34.5 H12.8 Z" />
    <rect x="12.5" y="36.2" width="23" height="3.2" rx="1.6" />
  </svg>
);

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.4c-.2 1.2-.9 2.3-2 3l3.2 2.5c1.9-1.7 3-4.3 3-7.3 0-.7-.1-1.4-.2-2.1H12z"
    />
    <path
      fill="#34A853"
      d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2l-3.3 2.6C4.7 19.8 8.1 22 12 22z"
    />
    <path
      fill="#FBBC05"
      d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9L3 7.5C2.4 8.8 2 10.4 2 12s.4 3.2 1 4.5l3.3-2.6z"
    />
    <path
      fill="#4285F4"
      d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 3 14.7 2 12 2 8.1 2 4.7 4.2 3 7.5l3.3 2.6c.8-2.4 3.1-4.2 5.7-4.2z"
    />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({
  selectedRole,
  onSelectRole,
  onAdminIdLogin,
  onGoogleLogin,
  onOpenPublicPortal,
}) => {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const handleRoleSwitch = (role: AdminRole) => {
    onSelectRole(role);
    setFormError(null);
    setFieldErrors({});
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    const trimmedId = adminId.trim();
    if (!trimmedId) {
      errors.adminId = 'ID Admin wajib diisi.';
    }
    if (!password) {
      errors.password = 'Password wajib diisi.';
    } else if (password.length < 4) {
      errors.password = 'Password minimal 4 karakter.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await onAdminIdLogin(trimmedId, password);
    } catch (err) {
      if (err instanceof Error && err.message && !err.message.includes('@gmail')) {
        setFormError(err.message);
      } else {
        const mapped = mapFirebaseAuthError(err);
        setFormError(mapped.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setFormError(null);
    setFieldErrors({});
    setIsGoogleLoading(true);
    try {
      await onGoogleLogin('super_admin');
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setFormError(mapped.message);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center px-4 py-4 sm:py-6 overflow-x-hidden">
      <AuthBackdrop />

      <main className="relative z-10 w-full max-w-[430px] flex flex-col items-center">
        {/* Top Emblem Crest */}
        <header className="w-full flex flex-col items-center">
          <TournamentLogo />

          {/* Gold-Flanked Subtitle */}
          <div className="w-full flex items-center justify-center gap-3 mt-1.5 mb-5 px-2">
            <span
              className="h-px flex-1 max-w-[54px] bg-gradient-to-r from-transparent to-[#E5B13A]"
              aria-hidden="true"
            />
            <p className="text-[11px] sm:text-xs font-medium tracking-[0.24em] text-slate-300/95 uppercase text-center whitespace-nowrap">
              SISTEM ADMINISTRASI TURNAMEN
            </p>
            <span
              className="h-px flex-1 max-w-[54px] bg-gradient-to-l from-transparent to-[#E5B13A]"
              aria-hidden="true"
            />
          </div>
        </header>

        {/* Dual Role Selector (ADMIN vs SUPER ADMIN) */}
        <section
          aria-label="Pilih peran autentikasi"
          className="w-full grid grid-cols-2 gap-3.5 mb-4"
        >
          {/* ADMIN Role Button */}
          <div className="relative flex flex-col items-center">
            <button
              type="button"
              aria-pressed={selectedRole === 'admin'}
              onClick={() => handleRoleSwitch('admin')}
              className={`w-full min-h-[100px] sm:min-h-[108px] rounded-xl px-4 py-3.5 flex flex-col items-center justify-center gap-2 transition-all duration-200 ${
                selectedRole === 'admin' ? 'gold-card-active' : 'slate-card-inactive'
              }`}
            >
              <AdminUserShieldIcon active={selectedRole === 'admin'} />
              <span
                className={`text-xs sm:text-[13px] font-semibold tracking-[0.2em] uppercase whitespace-nowrap ${
                  selectedRole === 'admin' ? 'text-[#F5C544]' : 'text-slate-300'
                }`}
              >
                ADMIN
              </span>
            </button>
            {selectedRole === 'admin' && (
              <div
                className="gold-pointer-glow -mt-[1px] pointer-events-none"
                aria-hidden="true"
              >
                <svg width="24" height="12" viewBox="0 0 26 14">
                  <path
                    d="M1 0 L25 0 L13 13 Z"
                    fill="#EAB138"
                    stroke="#FFF0B0"
                    strokeWidth="1.2"
                  />
                </svg>
              </div>
            )}
          </div>

          {/* SUPER ADMIN Role Button */}
          <div className="relative flex flex-col items-center">
            <button
              type="button"
              aria-pressed={selectedRole === 'super_admin'}
              onClick={() => handleRoleSwitch('super_admin')}
              className={`w-full min-h-[100px] sm:min-h-[108px] rounded-xl px-4 py-3.5 flex flex-col items-center justify-center gap-2 transition-all duration-200 ${
                selectedRole === 'super_admin' ? 'gold-card-active' : 'slate-card-inactive'
              }`}
            >
              <SuperAdminCrownIcon active={selectedRole === 'super_admin'} />
              <span
                className={`text-xs sm:text-[13px] font-semibold tracking-[0.18em] uppercase whitespace-nowrap ${
                  selectedRole === 'super_admin' ? 'text-[#F5C544]' : 'text-slate-300'
                }`}
              >
                SUPER ADMIN
              </span>
            </button>
            {selectedRole === 'super_admin' && (
              <div
                className="gold-pointer-glow -mt-[1px] pointer-events-none"
                aria-hidden="true"
              >
                <svg width="24" height="12" viewBox="0 0 26 14">
                  <path
                    d="M1 0 L25 0 L13 13 Z"
                    fill="#EAB138"
                    stroke="#FFF0B0"
                    strokeWidth="1.2"
                  />
                </svg>
              </div>
            )}
          </div>
        </section>

        {/* Main Form Container */}
        <section
          aria-label="Formulir autentikasi"
          className="w-full rounded-2xl border border-slate-700/65 bg-[#0A0F1A]/90 backdrop-blur-md p-4 sm:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
        >
          {/* Global Error Alert */}
          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-500/40 bg-red-950/45 px-3.5 py-3 text-xs sm:text-[13px] text-red-200 leading-relaxed flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{formError}</p>
            </div>
          )}

          {selectedRole === 'super_admin' ? (
            /* SUPER ADMIN: Google Gmail Sign-In ONLY, ZERO Gmail ID visible */
            <div className="space-y-4 py-1">
              <div className="rounded-xl border border-amber-400/25 bg-[#0E1629]/80 p-3.5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#F5C544] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs text-slate-300 leading-relaxed">
                  <p className="font-semibold text-amber-200 mb-0.5">
                    Otorisasi Khusus Super Admin
                  </p>
                  <p>
                    Masuk menggunakan akun Google yang telah terdaftar sebagai Super Admin. Identitas email disembunyikan demi keamanan sistem.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={isGoogleLoading}
                className="gold-cta-button w-full h-12 rounded-xl text-[#0B0F1A] font-bold text-xs sm:text-sm tracking-[0.12em] uppercase inline-flex items-center justify-center gap-3 transition-all duration-150 disabled:opacity-60 whitespace-nowrap"
              >
                {isGoogleLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>MENGHUBUNGKAN GOOGLE...</span>
                  </>
                ) : (
                  <>
                    <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shadow-sm">
                      <GoogleMark />
                    </span>
                    <span>LOGIN GOOGLE SUPER ADMIN</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            /* ADMIN: ID Admin & Password created by Super Admin */
            <form onSubmit={handleAdminSubmit} noValidate className="space-y-3">
              <div>
                <label htmlFor="auth-admin-id" className="sr-only">
                  ID Admin
                </label>
                <div className="relative">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-admin-id"
                    name="adminId"
                    type="text"
                    autoComplete="username"
                    value={adminId}
                    onChange={(e) => {
                      setAdminId(e.target.value);
                      if (fieldErrors.adminId) {
                        setFieldErrors((prev) => ({ ...prev, adminId: '' }));
                      }
                    }}
                    placeholder="ID Admin"
                    aria-invalid={Boolean(fieldErrors.adminId)}
                    className={`w-full h-11 rounded-lg bg-[#0D1320] pl-11 pr-4 text-sm text-slate-100 placeholder:text-slate-400 border transition-colors ${
                      fieldErrors.adminId
                        ? 'border-red-500/80 focus:border-red-400'
                        : 'border-slate-600/70 focus:border-amber-400/80'
                    }`}
                  />
                </div>
                {fieldErrors.adminId && (
                  <p className="mt-1 text-xs text-red-400">{fieldErrors.adminId}</p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="sr-only">
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: '' }));
                      }
                    }}
                    placeholder="Password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={`w-full h-11 rounded-lg bg-[#0D1320] pl-11 pr-11 text-sm text-slate-100 placeholder:text-slate-400 border transition-colors ${
                      fieldErrors.password
                        ? 'border-red-500/80 focus:border-red-400'
                        : 'border-slate-600/70 focus:border-amber-400/80'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {showPassword ? (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-400">{fieldErrors.password}</p>
                )}
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="gold-cta-button w-full h-11 rounded-lg text-[#0B0F1A] font-bold text-sm tracking-[0.18em] uppercase inline-flex items-center justify-center gap-2.5 transition-all duration-150 disabled:opacity-60 whitespace-nowrap"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>MEMPROSES...</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" strokeWidth={2.4} aria-hidden="true" />
                      <span>LOGIN ADMIN</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[11px] text-center text-slate-400 pt-0.5">
                ID Admin &amp; password dibuat oleh Super Admin di menu Pengaturan.
              </p>
            </form>
          )}

          {/* Public Portal Access Link */}
          <div className="mt-4 pt-3.5 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onOpenPublicPortal}
              className="w-full h-10 rounded-lg border border-amber-400/35 bg-[#0E1629]/85 hover:bg-[#15223D] hover:border-amber-300/70 text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all"
            >
              <Globe className="w-4 h-4 text-[#F5C544]" aria-hidden="true" />
              <span>Buka Portal Publik (Daftar, Bagan &amp; Livescore)</span>
            </button>
          </div>
        </section>

        {/* Bottom Gold Diamond Divider & Tagline */}
        <footer className="w-full flex flex-col items-center mt-5">
          <div className="w-full max-w-[260px] flex items-center justify-center gap-3 mb-2">
            <span
              className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D49523]/70 to-[#F5C544]"
              aria-hidden="true"
            />
            <span
              className="w-2.5 h-2.5 rotate-45 bg-gradient-to-br from-[#FFF2B5] to-[#C88816] shadow-[0_0_10px_rgba(245,197,68,0.55)]"
              aria-hidden="true"
            />
            <span
              className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D49523]/70 to-[#F5C544]"
              aria-hidden="true"
            />
          </div>
          <p className="text-[10px] sm:text-[11px] font-medium tracking-[0.22em] text-slate-400 uppercase text-center">
            FAIR PLAY <span className="text-amber-400/80 mx-1.5">·</span> BIG DREAMS{' '}
            <span className="text-amber-400/80 mx-1.5">·</span> ONE CHAMPION
          </p>
        </footer>
      </main>
    </div>
  );
};
