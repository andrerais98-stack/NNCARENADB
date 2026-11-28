import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Globe,
  LogOut,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';
import type { AuthenticatedSession } from '../types/auth';
import { AuthBackdrop } from './AuthBackdrop';
import { TournamentLogo } from './TournamentLogo';

interface AccessGateProps {
  session: AuthenticatedSession;
  onResendVerification: () => Promise<void>;
  onSwitchToAllowedRole?: () => void;
  onOpenPublicPortal: () => void;
  onSignOut: () => Promise<void>;
}

export const AccessGate: React.FC<AccessGateProps> = ({
  session,
  onResendVerification,
  onSwitchToAllowedRole,
  onOpenPublicPortal,
  onSignOut,
}) => {
  const [copiedUid, setCopiedUid] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const needsEmailVerification = !session.emailVerified;
  const canUseAdminRole = session.verifiedRole === 'admin' && session.selectedRole === 'super_admin';

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(session.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleResend = async () => {
    setIsSending(true);
    try {
      await onResendVerification();
      setVerificationSent(true);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center px-4 py-10">
      <AuthBackdrop />
      <main className="relative z-10 w-full max-w-md flex flex-col items-center">
        <div className="mb-6">
          <TournamentLogo compact />
        </div>

        <section className="w-full rounded-2xl border border-slate-700/70 bg-[#0A0F1A]/95 p-6 shadow-2xl">
          <div className="flex items-center gap-3 text-amber-400 mb-3">
            {needsEmailVerification ? (
              <MailCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
            <h1 className="text-base font-semibold tracking-wide text-slate-100">
              {needsEmailVerification
                ? 'Verifikasi Akun Diperlukan'
                : canUseAdminRole
                ? 'Akses Super Admin Terbatas'
                : 'Akun Belum Terdaftar Sebagai Admin'}
            </h1>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed mb-5">
            {needsEmailVerification
              ? 'Akun Anda belum terverifikasi. Demi keamanan akses, silakan verifikasi akun Google Anda terlebih dahulu lalu muat ulang halaman.'
              : canUseAdminRole
              ? 'Akun Anda terdaftar sebagai Admin Turnamen dan tidak memiliki hak akses Super Admin.'
              : 'Akun Google ini belum terdaftar sebagai Super Admin atau Admin aktif. Silakan gunakan akun Google Super Admin yang berwenang atau masuk dengan ID Admin.'}
          </p>

          <div className="border-t border-b border-slate-800 py-3.5 mb-5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Nama Akun</span>
              <span className="font-semibold text-slate-200 truncate">{session.displayName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">ID Referensi</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono text-slate-200 truncate max-w-[170px]">
                  {session.uid}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  aria-label="Salin ID Referensi"
                  className="p-1 text-slate-400 hover:text-amber-300 transition-colors"
                >
                  {copiedUid ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {verificationSent && (
            <p className="text-xs text-emerald-300 mb-4">
              Tautan verifikasi baru telah dikirim. Periksa kotak masuk Anda.
            </p>
          )}

          <div className="space-y-2.5">
            {needsEmailVerification && (
              <button
                type="button"
                onClick={handleResend}
                disabled={isSending}
                className="gold-cta-button w-full h-11 rounded-lg text-[#0B0F1A] font-semibold text-xs tracking-wider uppercase transition-all"
              >
                {isSending ? 'Mengirim...' : 'Kirim Ulang Verifikasi'}
              </button>
            )}

            {canUseAdminRole && onSwitchToAllowedRole && (
              <button
                type="button"
                onClick={onSwitchToAllowedRole}
                className="gold-cta-button w-full h-11 rounded-lg text-[#0B0F1A] font-semibold text-xs tracking-wider uppercase transition-all"
              >
                Masuk ke Konsol Admin
              </button>
            )}

            <button
              type="button"
              onClick={onOpenPublicPortal}
              className="w-full h-10 rounded-lg border border-amber-400/35 bg-[#0E1629] hover:border-amber-300/70 text-amber-200 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Globe className="w-4 h-4" aria-hidden="true" />
              <span>Lanjut ke Portal Publik</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full h-11 rounded-lg border border-slate-700 bg-[#0E1524] hover:border-amber-400/50 text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Keluar &amp; Ganti Akun</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
