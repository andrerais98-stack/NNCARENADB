import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Search,
  Send,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { BankAccount, BankType, KartuSongState, Participant } from '../types/tournament';
import { uploadImageToImgbb } from '../utils/imgbbUpload';
import { getAccessibleImageUrl } from '../utils/imageFallback';
import { ResilientImage } from './ResilientImage';
import {
  BANK_OPTIONS,
  buildWhatsappGroupInviteUrl,
  clampMaxPlayers,
  extractTeamFromName,
  formatPaymentCountdown,
  mergePublicRegistrationsForAdmin,
  PAYMENT_DURATION_MS,
  resolveTournamentLabel,
} from '../utils/tournamentEngine';

interface RegistrationPageProps {
  state: KartuSongState;
  activeTournamentId: string;
  activeTournamentName: string;
  tournaments: Array<{ id: string; name: string }>;
  cloudRegistrations: Participant[];
  isAdmin: boolean;
  onPublicRegister: (input: {
    name: string;
    whatsapp: string;
    proofUrl?: string;
    tournamentId: string;
  }) => Promise<Participant>;
  onAdminAddManual: (input: { name: string; whatsapp: string }) => void;
  onApproveParticipant: (participant: Participant) => Promise<void>;
  onRejectParticipant: (participant: Participant) => Promise<void>;
  onUpdateParticipant: (id: string, patch: { name: string; whatsapp: string }) => void;
  onDeleteParticipant: (id: string) => void;
  onUpdateRegistrationSettings: (patch: {
    maxPlayers?: number;
    whatsappGroupLink?: string;
    activeBankCount?: number;
    bankAccounts?: BankAccount[];
  }) => void;
}

const MAX_PLAYER_OPTIONS = Array.from({ length: 200 }, (_, i) => (i + 1) * 5); // 5..1000 step 5

export const RegistrationPage: React.FC<RegistrationPageProps> = ({
  state,
  activeTournamentId,
  activeTournamentName,
  tournaments,
  cloudRegistrations,
  isAdmin,
  onPublicRegister,
  onAdminAddManual,
  onApproveParticipant,
  onRejectParticipant,
  onUpdateParticipant,
  onDeleteParticipant,
  onUpdateRegistrationSettings,
}) => {
  const [adminViewMode, setAdminViewMode] = useState<'admin' | 'public'>(
    isAdmin ? 'admin' : 'public'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Public registration form state
  const [pubName, setPubName] = useState('');
  const [pubWhatsapp, setPubWhatsapp] = useState('');
  const [pubProofUrl, setPubProofUrl] = useState<string | undefined>(undefined);
  const [pubProofName, setPubProofName] = useState<string>('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingPublic, setSubmittingPublic] = useState(false);
  const [proofUploadError, setProofUploadError] = useState<string | null>(null);
  const [pubError, setPubError] = useState<string | null>(null);
  const [recentSubmission, setRecentSubmission] = useState<Participant | null>(null);
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);

  // Admin table state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Participant['status']>('all');
  const [page, setPage] = useState(1);
  const [manualName, setManualName] = useState('');
  const [manualWhatsapp, setManualWhatsapp] = useState('');
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [previewProof, setPreviewProof] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [adminActionError, setAdminActionError] = useState<string | null>(null);
  const [lastApprovedInvite, setLastApprovedInvite] = useState<{
    name: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setAdminViewMode('public');
    }
  }, [isAdmin]);

  // Unified real-time queue for Admin: includes ALL Firestore public_registrations (any tournamentId)
  const adminQueueParticipants = useMemo(
    () => mergePublicRegistrationsForAdmin(state.participants, cloudRegistrations),
    [state.participants, cloudRegistrations]
  );

  const approvedPlayers = useMemo(
    () => state.participants.filter((p) => p.status === 'approved'),
    [state.participants]
  );
  const pendingPlayers = useMemo(
    () => adminQueueParticipants.filter((p) => p.status === 'pending'),
    [adminQueueParticipants]
  );
  const rejectedPlayers = useMemo(
    () =>
      adminQueueParticipants.filter(
        (p) => p.status === 'rejected' || p.status === 'expired'
      ),
    [adminQueueParticipants]
  );

  const safeBankCount = Math.max(1, Math.min(5, state.activeBankCount || 1));
  const editableBanks: BankAccount[] = useMemo(
    () =>
      Array.from({ length: safeBankCount }, (_, idx) => {
        const existing = state.bankAccounts[idx];
        return (
          existing ?? {
            id: `bank-${idx + 1}`,
            bankName: 'BCA',
            accountNumber: '',
            accountHolder: '',
          }
        );
      }),
    [safeBankCount, state.bankAccounts]
  );
  const activeBanks = editableBanks.filter((b) => b.accountNumber.trim().length > 0);
  const quotaPct = Math.min(100, Math.round((approvedPlayers.length / state.maxPlayers) * 100));
  const isQuotaFull = approvedPlayers.length >= state.maxPlayers;

  const handleCopyAccount = async (bank: BankAccount) => {
    try {
      await navigator.clipboard.writeText(bank.accountNumber.replace(/\s+/g, ''));
      setCopiedBankId(bank.id);
      window.setTimeout(() => setCopiedBankId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProofUploadError(null);
    setPubError(null);
    setUploadingProof(true);

    try {
      const result = await uploadImageToImgbb(file, {
        maxSizeBytes: 5 * 1024 * 1024,
      });
      setPubProofUrl(result.url);
      setPubProofName(file.name);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah gambar bukti transfer. Periksa koneksi internet Anda.';
      setProofUploadError(message);
      setPubError(message);
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handlePublicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPubError(null);

    if (uploadingProof) {
      setPubError('Tunggu hingga proses unggah gambar bukti transfer selesai.');
      return;
    }

    const trimmedName = pubName.trim();
    const trimmedWa = pubWhatsapp.trim();
    if (trimmedName.length < 2) {
      setPubError('Nama (Team) minimal 2 karakter.');
      return;
    }
    if (trimmedWa.replace(/[^0-9]/g, '').length < 9) {
      setPubError('Masukkan nomor WhatsApp yang valid (minimal 9 digit).');
      return;
    }
    if (!activeTournamentId) {
      setPubError('Belum ada turnamen aktif untuk pendaftaran. Tunggu panitia membuka turnamen.');
      return;
    }
    if (isQuotaFull) {
      setPubError(`Kuota maksimal ${state.maxPlayers} pemain telah terpenuhi.`);
      return;
    }

    setSubmittingPublic(true);
    try {
      const created = await onPublicRegister({
        name: trimmedName,
        whatsapp: trimmedWa,
        proofUrl: pubProofUrl,
        tournamentId: activeTournamentId,
      });
      setRecentSubmission(created);
      setPubName('');
      setPubWhatsapp('');
      setPubProofUrl(undefined);
      setPubProofName('');
      setProofUploadError(null);
    } catch (err) {
      setPubError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim registrasi ke server. Periksa koneksi internet Anda lalu coba lagi.'
      );
    } finally {
      setSubmittingPublic(false);
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || manualWhatsapp.replace(/[^0-9]/g, '').length < 9) return;
    onAdminAddManual({ name: manualName.trim(), whatsapp: manualWhatsapp.trim() });
    setManualSuccess(`Pemain "${manualName.trim()}" berhasil ditambahkan langsung ke daftar peserta.`);
    setManualName('');
    setManualWhatsapp('');
    window.setTimeout(() => setManualSuccess(null), 3500);
  };

  const handleApproveClick = async (p: Participant) => {
    setAdminActionError(null);
    setProcessingId(p.id);
    try {
      await onApproveParticipant(p);
      if (state.whatsappGroupLink.trim()) {
        setLastApprovedInvite({
          name: p.name,
          url: buildWhatsappGroupInviteUrl(p.whatsapp, state.whatsappGroupLink.trim(), p.name),
        });
      }
    } catch (err) {
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'Gagal menyetujui pendaftaran di Firestore. Pastikan Anda login dengan akun Google Admin.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectClick = async (p: Participant) => {
    setAdminActionError(null);
    setProcessingId(p.id);
    try {
      await onRejectParticipant(p);
    } catch (err) {
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui status pendaftaran di Firestore.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const filteredAdminList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminQueueParticipants.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const tournamentLabel = resolveTournamentLabel(
        p.tournamentId,
        tournaments,
        activeTournamentName
      ).toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.team.toLowerCase().includes(q) ||
        p.whatsapp.toLowerCase().includes(q) ||
        (p.tournamentId?.toLowerCase().includes(q) ?? false) ||
        tournamentLabel.includes(q)
      );
    });
  }, [adminQueueParticipants, searchQuery, statusFilter, tournaments, activeTournamentName]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filteredAdminList.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedList = filteredAdminList.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleBankFieldChange = (
    idx: number,
    field: keyof BankAccount,
    value: string
  ) => {
    const length = Math.max(safeBankCount, state.bankAccounts.length, idx + 1);
    const next: BankAccount[] = Array.from({ length }, (_, i) => {
      const base: BankAccount = state.bankAccounts[i] ?? {
        id: `bank-${i + 1}`,
        bankName: 'BCA',
        accountNumber: '',
        accountHolder: '',
      };
      if (i !== idx) return base;
      return {
        ...base,
        [field]: field === 'bankName' ? (value as BankType) : value,
      };
    });
    onUpdateRegistrationSettings({ bankAccounts: next });
  };

  const startEdit = (p: Participant) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditWhatsapp(p.whatsapp);
  };

  const commitEdit = (id: string) => {
    if (editName.trim().length >= 2) {
      onUpdateParticipant(id, {
        name: editName.trim(),
        whatsapp: editWhatsapp.trim(),
      });
    }
    setEditingId(null);
  };

  const showAdminView = isAdmin && adminViewMode === 'admin';

  return (
    <div className="space-y-5">
      {/* Admin / Public Preview Switcher */}
      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 arena-panel-subtle rounded-xl px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs text-amber-200">
            <Users className="w-4 h-4 text-[#F5C544]" />
            <span>
              Kuota Aktif:{' '}
              <strong className="text-white">
                {approvedPlayers.length} / {state.maxPlayers}
              </strong>{' '}
              Pemain
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdminViewMode('admin')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                showAdminView
                  ? 'gold-cta-button text-[#0A0E19]'
                  : 'border border-slate-700 bg-[#0D162A] text-slate-300 hover:border-amber-400/50'
              }`}
            >
              Panel Admin Registrasi
            </button>
            <button
              type="button"
              onClick={() => setAdminViewMode('public')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                !showAdminView
                  ? 'gold-cta-button text-[#0A0E19]'
                  : 'border border-slate-700 bg-[#0D162A] text-slate-300 hover:border-amber-400/50'
              }`}
            >
              Tampilan Halaman Publik
            </button>
          </div>
        </div>
      )}

      {!showAdminView ? (
        /* ==================== PUBLIC REGISTRATION VIEW ==================== */
        <div className="space-y-5">
          {/* Top Banner + Kuota Peserta Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 arena-panel rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-gradient-to-r from-[#7F131E] via-[#A91C28] to-[#7F131E] border border-[#F5C544]/60 text-[11px] font-bold tracking-[0.16em] uppercase text-amber-100">
                    FORMULIR REGISTRASI PEMAIN
                  </span>
                  <span className="text-xs text-amber-300/90 font-semibold">
                    Turnamen: <strong className="text-white">{activeTournamentName}</strong>
                  </span>
                </div>

                {pubError && (
                  <div
                    role="alert"
                    className="mb-3 rounded-lg border border-red-500/45 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200"
                  >
                    {pubError}
                  </div>
                )}

                {recentSubmission && (
                  <div
                    role="status"
                    className="mb-4 rounded-xl border border-amber-400/60 bg-amber-950/35 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#FCE286] inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-400" />
                        Menunggu Konfirmasi Panitia
                      </span>
                      <span className="font-mono text-xs font-bold text-amber-200 bg-black/40 px-2 py-0.5 rounded">
                        {formatPaymentCountdown(recentSubmission.expiresAtMs, nowMs).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-200">
                      Registrasi <strong>{recentSubmission.name}</strong> telah diterima. Silakan selesaikan pembayaran ke rekening panitia dalam waktu <strong>1 hari (24 jam)</strong> agar tidak dibatalkan otomatis.
                    </p>
                  </div>
                )}

                <form onSubmit={handlePublicSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="pub-name"
                      className="block text-xs font-semibold text-amber-200 mb-1"
                    >
                      Nama (Team) <span className="text-red-400">*</span>
                    </label>
                    <input
                      id="pub-name"
                      type="text"
                      value={pubName}
                      onChange={(e) => setPubName(e.target.value)}
                      placeholder="Contoh: Ricky (NNC)"
                      className="w-full h-11 rounded-lg bg-[#F1F5F9] text-[#0B1224] placeholder:text-slate-500 px-3.5 text-sm font-medium border border-amber-400/50 focus:ring-2 focus:ring-amber-400"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Tulis nama team di dalam tanda kurung agar sistem rolling memisahkan rekan satu team.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="pub-wa"
                      className="block text-xs font-semibold text-amber-200 mb-1"
                    >
                      Nomor WhatsApp <span className="text-red-400">*</span>
                    </label>
                    <input
                      id="pub-wa"
                      type="tel"
                      value={pubWhatsapp}
                      onChange={(e) => setPubWhatsapp(e.target.value)}
                      placeholder="Contoh: 0812xxxxxxxx"
                      className="w-full h-11 rounded-lg bg-[#F1F5F9] text-[#0B1224] placeholder:text-slate-500 px-3.5 text-sm font-medium border border-amber-400/50 focus:ring-2 focus:ring-amber-400"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-amber-200">
                        Bukti Transfer (Opsional — Tidak Wajib)
                      </label>
                      {pubProofUrl && !uploadingProof && (
                        <button
                          type="button"
                          onClick={() => {
                            setPubProofUrl(undefined);
                            setPubProofName('');
                            setProofUploadError(null);
                          }}
                          className="text-[11px] text-red-300 hover:text-red-200 font-semibold inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          Hapus Lampiran
                        </button>
                      )}
                    </div>
                    <label
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-400/55 bg-[#091225]/80 px-4 py-4 transition-colors ${
                        uploadingProof
                          ? 'opacity-80 cursor-wait'
                          : 'hover:bg-[#101E3A]/85 cursor-pointer'
                      }`}
                    >
                      {uploadingProof ? (
                        <div
                          role="status"
                          className="flex items-center justify-center gap-2.5 py-1 text-amber-200"
                        >
                          <Loader2 className="w-5 h-5 text-[#F5C544] animate-spin" aria-hidden="true" />
                          <span className="text-xs font-bold tracking-wide">
                            Mengunggah gambar...
                          </span>
                        </div>
                      ) : pubProofUrl ? (
                        <div className="flex items-center gap-3 w-full">
                          <img
                            src={pubProofUrl}
                            alt="Pratinjau Bukti Transfer"
                            className="w-12 h-12 rounded-lg object-cover border border-amber-400/50"
                          />
                          <div className="min-w-0 flex-1 text-left">
                            <p className="text-xs font-semibold text-emerald-300 truncate">
                              {pubProofName || 'Bukti transfer berhasil diunggah'}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Terunggah ke ImgBB • Klik untuk mengganti file
                            </p>
                          </div>
                        </div>
                      ) : (
                        <>
                          <Upload className="w-5 h-5 text-[#F5C544]" aria-hidden="true" />
                          <span className="text-xs text-slate-200 font-medium text-center">
                            Pilih / Upload Bukti Transfer (JPG / PNG / WEBP, Maks. 5 MB)
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingProof}
                        onChange={handleProofUpload}
                        className="sr-only"
                      />
                    </label>
                    {proofUploadError && (
                      <p
                        role="alert"
                        className="mt-1.5 rounded-lg border border-red-500/45 bg-red-950/50 px-3 py-2 text-[11px] text-red-200"
                      >
                        {proofUploadError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={!activeTournamentId || isQuotaFull || uploadingProof || submittingPublic}
                    className="gold-cta-button w-full h-12 rounded-xl text-[#0A0E19] font-extrabold text-sm tracking-[0.14em] uppercase inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {uploadingProof ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Mengunggah gambar...</span>
                      </>
                    ) : submittingPublic ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Mengirim registrasi...</span>
                      </>
                    ) : !activeTournamentId ? (
                      <span>BELUM ADA TURNAMEN AKTIF</span>
                    ) : (
                      <>
                        <Send className="w-4 h-4" aria-hidden="true" />
                        <span>{isQuotaFull ? 'KUOTA PENUH' : 'KIRIM REGISTRASI'}</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>

            {/* Right Column: Kuota + Rekening Bank + Keterangan + Menunggu Konfirmasi */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Kuota Peserta */}
              <div className="arena-panel rounded-2xl p-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#F5C544]" />
                    Kuota Peserta
                  </span>
                  <span className="text-lg font-extrabold text-white">
                    {approvedPlayers.length} / {state.maxPlayers}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-900 border border-amber-400/40 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#C88816] via-[#F7CB56] to-[#FFF2B5] transition-all duration-300"
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-300 text-right">
                  Maksimal : <strong className="text-amber-200">{state.maxPlayers} Pemain</strong>
                </p>
              </div>

              {/* Informasi Pembayaran */}
              <div className="arena-panel rounded-2xl p-4 space-y-3">
                <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#F5C544]" />
                  Informasi Pembayaran
                </h2>
                <p className="text-xs text-slate-300">Transfer ke Rekening Resmi Panitia:</p>
                <div className="space-y-2.5">
                  {activeBanks.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-[#091225]/90 p-3.5 text-xs text-slate-400">
                      Rekening pembayaran belum diatur oleh panitia untuk turnamen ini.
                    </div>
                  ) : (
                    activeBanks.map((bank) => (
                      <div
                        key={bank.id}
                        className="rounded-xl border border-amber-400/40 bg-[#091225]/90 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-blue-900/80 border border-blue-400/50 text-[11px] font-extrabold text-blue-100">
                              {bank.bankName}
                            </span>
                            <span className="font-mono text-sm font-bold text-white truncate">
                              {bank.accountNumber}
                            </span>
                          </div>
                          {bank.accountHolder.trim() && (
                            <p className="text-[11px] text-slate-300 mt-1">
                              a.n. <strong className="text-amber-200">{bank.accountHolder}</strong>
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyAccount(bank)}
                          aria-label={`Salin nomor rekening ${bank.bankName}`}
                          className="shrink-0 h-8 px-2.5 rounded-lg border border-amber-400/45 bg-[#121F3B] hover:bg-[#1C2F57] text-amber-200 text-xs inline-flex items-center gap-1"
                        >
                          {copiedBankId === bank.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Keterangan & Durasi Pembayaran */}
              <div className="arena-panel-subtle rounded-2xl p-4 space-y-2 text-xs text-slate-200">
                <h3 className="font-bold text-[#FCE286] uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#F5C544]" />
                  Menunggu Konfirmasi &amp; Batas 1 Hari
                </h3>
                <ul className="space-y-1 text-slate-300">
                  <li>• Registrasi akan diverifikasi langsung oleh panitia.</li>
                  <li>• Bukti transfer tidak wajib saat daftar, dapat dikirim menyusul.</li>
                  <li>
                    • Durasi pembayaran maksimal <strong className="text-amber-200">1 hari (24 jam)</strong>; apabila melewati batas waktu tanpa pembayaran, registrasi dibatalkan otomatis.
                  </li>
                  <li>
                    • Nomor WhatsApp yang disetujui otomatis diarahkan bergabung ke Grup WhatsApp turnamen.
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Public Approved Players List */}
          <section className="arena-panel rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm sm:text-base font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Daftar Pemain Disetujui ({approvedPlayers.length} / {state.maxPlayers})
              </h2>
              {pendingPlayers.length > 0 && (
                <span className="text-xs text-amber-300 bg-amber-950/50 border border-amber-400/35 px-2.5 py-1 rounded-lg">
                  {pendingPlayers.length} Menunggu Konfirmasi
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-amber-400/35 text-amber-200/90 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-12">No</th>
                    <th className="py-2.5 px-3">Nama (Team)</th>
                    <th className="py-2.5 px-3">Team</th>
                    <th className="py-2.5 px-3">WhatsApp</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/75">
                  {approvedPlayers.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-[#132140]/60 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-semibold text-white">{p.name}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[11px] font-semibold text-amber-200">
                          {p.team}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300">
                        {p.whatsapp.slice(0, 4)}••••{p.whatsapp.slice(-3)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-900/70 border border-emerald-400/50 text-emerald-200 text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Disetujui
                        </span>
                      </td>
                    </tr>
                  ))}
                  {approvedPlayers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Belum ada pemain yang disetujui.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        /* ==================== ADMIN MANAGEMENT VIEW ==================== */
        <div className="space-y-5">
          {/* 4 Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="arena-panel rounded-xl p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Total Daftar</p>
              <p className="mt-1 text-2xl font-extrabold text-white">
                {adminQueueParticipants.length}
              </p>
            </div>
            <div className="arena-panel rounded-xl p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-emerald-300">Disetujui</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-300">
                {approvedPlayers.length}{' '}
                <span className="text-xs font-medium text-slate-400">/ {state.maxPlayers}</span>
              </p>
            </div>
            <div className="arena-panel rounded-xl p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-amber-300">Menunggu (24 Jam)</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-300">{pendingPlayers.length}</p>
            </div>
            <div className="arena-panel rounded-xl p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-red-300">Ditolak / Batal</p>
              <p className="mt-1 text-2xl font-extrabold text-red-300">{rejectedPlayers.length}</p>
            </div>
          </div>

          {adminActionError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/50 bg-red-950/60 px-4 py-2.5 text-xs text-red-200 flex items-center justify-between gap-2"
            >
              <span>{adminActionError}</span>
              <button
                type="button"
                onClick={() => setAdminActionError(null)}
                className="p-1 text-red-200 hover:text-white"
                aria-label="Tutup error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Auto WhatsApp Group Invite Notification after Approval */}
          {lastApprovedInvite && (
            <div
              role="status"
              className="rounded-xl border border-emerald-400/60 bg-emerald-950/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="text-xs sm:text-sm text-emerald-100">
                <strong>{lastApprovedInvite.name}</strong> disetujui! Klik tombol di kanan untuk mengirim undangan otomatis ke Grup WhatsApp turnamen.
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lastApprovedInvite.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Kirim Undangan Grup WA</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setLastApprovedInvite(null)}
                  className="p-1.5 text-slate-300 hover:text-white"
                  aria-label="Tutup notifikasi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Main Admin Registration Table */}
          <section className="arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#FCE286] uppercase tracking-wider">
                Manajemen Registrasi Pemain
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Cari nama / nomor WhatsApp..."
                    className="h-9 w-56 sm:w-64 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 pl-9 pr-3 text-xs text-slate-100"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | Participant['status']);
                    setPage(1);
                  }}
                  aria-label="Filter status registrasi"
                  className="h-9 rounded-lg bg-[#091224] border border-slate-700 px-3 text-xs text-slate-100"
                >
                  <option value="all">Semua Status</option>
                  <option value="pending">Menunggu</option>
                  <option value="approved">Disetujui</option>
                  <option value="rejected">Ditolak</option>
                  <option value="expired">Kedaluwarsa</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-amber-400/35 text-amber-200/90 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-2.5 w-10">No</th>
                    <th className="py-2.5 px-2.5">Nama (Team)</th>
                    <th className="py-2.5 px-2.5">Turnamen</th>
                    <th className="py-2.5 px-2.5">WhatsApp</th>
                    <th className="py-2.5 px-2.5">Bukti</th>
                    <th className="py-2.5 px-2.5">Durasi Bayar</th>
                    <th className="py-2.5 px-2.5">Status</th>
                    <th className="py-2.5 px-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {pagedList.map((p, idx) => {
                    const rowNo = (safePage - 1) * pageSize + idx + 1;
                    const countdown = formatPaymentCountdown(p.expiresAtMs, nowMs);
                    const isEditing = editingId === p.id;
                    const isProcessing = processingId === p.id;
                    const tournamentLabel = resolveTournamentLabel(
                      p.tournamentId,
                      tournaments,
                      activeTournamentName
                    );
                    const waUrl = state.whatsappGroupLink
                      ? buildWhatsappGroupInviteUrl(p.whatsapp, state.whatsappGroupLink, p.name)
                      : null;

                    return (
                      <tr key={p.id} className="hover:bg-[#132140]/60">
                        <td className="py-2.5 px-2.5 font-mono text-slate-400">{rowNo}</td>
                        <td className="py-2.5 px-2.5">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="h-8 w-full rounded bg-[#091224] border border-amber-400 px-2 text-xs text-white"
                            />
                          ) : (
                            <span className="font-semibold text-white">{p.name}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#0F1B33] border border-amber-400/35 text-[11px] font-semibold text-amber-200 max-w-[170px] truncate">
                            {tournamentLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 font-mono text-slate-300">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editWhatsapp}
                              onChange={(e) => setEditWhatsapp(e.target.value)}
                              className="h-8 w-36 rounded bg-[#091224] border border-amber-400 px-2 text-xs text-white"
                            />
                          ) : (
                            p.whatsapp
                          )}
                        </td>
                        <td className="py-2.5 px-2.5">
                          {p.proofUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewProof(p.proofUrl!)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-950/70 border border-blue-400/40 text-blue-200 text-[11px] hover:bg-blue-900/70"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat</span>
                            </button>
                          ) : (
                            <span className="text-slate-500 text-xs inline-flex items-center gap-1">
                              <ImageIcon className="w-3.5 h-3.5" /> -
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 font-mono text-xs">
                          {p.status === 'pending' ? (
                            <span
                              className={
                                countdown.expired ? 'text-red-400 font-bold' : 'text-amber-300'
                              }
                            >
                              {countdown.label}
                            </span>
                          ) : p.status === 'approved' ? (
                            <span className="text-emerald-400">Lunas / Aktif</span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5">
                          {p.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-900/70 border border-emerald-400/50 text-emerald-200 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Disetujui
                            </span>
                          )}
                          {p.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-900/60 border border-amber-400/50 text-amber-200 text-[11px] font-semibold">
                              <Clock className="w-3 h-3" /> Menunggu
                            </span>
                          )}
                          {(p.status === 'rejected' || p.status === 'expired') && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/80 border border-red-400/50 text-red-200 text-[11px] font-semibold">
                              <XCircle className="w-3 h-3" />{' '}
                              {p.status === 'expired' ? 'Batal (24j)' : 'Ditolak'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5">
                          <div className="flex items-center justify-end gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => commitEdit(p.id)}
                                  className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-2 py-1 rounded bg-slate-700 text-slate-200 text-[11px]"
                                >
                                  Batal
                                </button>
                              </>
                            ) : (
                              <>
                                {p.status !== 'approved' && (
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => void handleApproveClick(p)}
                                    title="Setujui Registrasi"
                                    className="px-2 py-1 rounded bg-emerald-700/90 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-50 inline-flex items-center gap-1"
                                  >
                                    {isProcessing ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : null}
                                    <span>Setuju</span>
                                  </button>
                                )}
                                {p.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => void handleRejectClick(p)}
                                    title="Tolak Registrasi"
                                    className="px-2 py-1 rounded bg-amber-800/80 hover:bg-amber-700 text-amber-100 text-[11px] font-bold disabled:opacity-50"
                                  >
                                    Tolak
                                  </button>
                                )}
                                {p.status === 'approved' && waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Undang ke Grup WhatsApp"
                                    className="p-1.5 rounded bg-emerald-900/70 hover:bg-emerald-700 text-emerald-200"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startEdit(p)}
                                  aria-label={`Edit ${p.name}`}
                                  className="p-1.5 rounded bg-blue-700/80 hover:bg-blue-600 text-white"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteParticipant(p.id)}
                                  aria-label={`Hapus ${p.name}`}
                                  className="p-1.5 rounded bg-red-700/80 hover:bg-red-600 text-white"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-700 bg-[#0B1427] text-xs text-slate-200 disabled:opacity-40"
                >
                  «
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPage(num)}
                    className={`w-8 h-7 rounded text-xs font-bold ${
                      num === safePage
                        ? 'gold-cta-button text-[#0A0E19]'
                        : 'border border-slate-700 bg-[#0B1427] text-slate-300'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-700 bg-[#0B1427] text-xs text-slate-200 disabled:opacity-40"
                >
                  »
                </button>
              </div>
            )}
          </section>

          {/* Two-Column Admin Controls: Manual Add + Registration/Bank Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Add Player Manually (Without Registration) */}
            <section className="lg:col-span-5 arena-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#F5C544]" />
                Tambah Pemain Manual (Tanpa Registrasi)
              </h3>
              {manualSuccess && (
                <p className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-400/40 rounded-lg px-3 py-2">
                  {manualSuccess}
                </p>
              )}
              <form onSubmit={handleManualAdd} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-amber-200 mb-1">
                    Nama (Team) *
                  </label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Contoh: Hendra (RBT)"
                    className="w-full h-10 rounded-lg bg-[#F1F5F9] text-[#0B1224] px-3 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-200 mb-1">
                    Nomor WhatsApp *
                  </label>
                  <input
                    type="tel"
                    value={manualWhatsapp}
                    onChange={(e) => setManualWhatsapp(e.target.value)}
                    placeholder="Contoh: 0812xxxxxxxx"
                    className="w-full h-10 rounded-lg bg-[#F1F5F9] text-[#0B1224] px-3 text-sm font-medium"
                  />
                </div>
                <button
                  type="submit"
                  className="gold-cta-button w-full h-10 rounded-xl text-[#0A0E19] font-extrabold text-xs tracking-wider uppercase inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Tambah Pemain</span>
                </button>
              </form>

              {/* Max Players + WhatsApp Group Link */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div>
                  <label
                    htmlFor="setting-max-players"
                    className="block text-xs font-semibold text-amber-200 mb-1"
                  >
                    Jumlah Maksimal Pemain (5 – 1000, kelipatan 5)
                  </label>
                  <select
                    id="setting-max-players"
                    value={state.maxPlayers}
                    onChange={(e) =>
                      onUpdateRegistrationSettings({
                        maxPlayers: clampMaxPlayers(Number(e.target.value)),
                      })
                    }
                    className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white font-semibold"
                  >
                    {MAX_PLAYER_OPTIONS.map((num) => (
                      <option key={num} value={num}>
                        {num} Pemain
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="setting-wa-group"
                    className="block text-xs font-semibold text-amber-200 mb-1"
                  >
                    Link Grup WhatsApp Turnamen
                  </label>
                  <input
                    id="setting-wa-group"
                    type="url"
                    value={state.whatsappGroupLink}
                    onChange={(e) =>
                      onUpdateRegistrationSettings({ whatsappGroupLink: e.target.value })
                    }
                    placeholder="https://chat.whatsapp.com/..."
                    className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-xs text-slate-100"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Pemain yang disetujui akan otomatis mendapat tautan undangan ke grup ini.
                  </p>
                </div>
              </div>
            </section>

            {/* Bank Accounts Configurator */}
            <section className="lg:col-span-7 arena-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#F5C544]" />
                  Setting Rekening Bank Publik
                </h3>
                <div className="flex items-center gap-2">
                  <label htmlFor="active-bank-count" className="text-xs text-slate-300">
                    Jumlah Rekening Aktif:
                  </label>
                  <select
                    id="active-bank-count"
                    value={state.activeBankCount}
                    onChange={(e) =>
                      onUpdateRegistrationSettings({
                        activeBankCount: Math.max(1, Math.min(5, Number(e.target.value))),
                      })
                    }
                    className="h-8 rounded-lg bg-[#091224] border border-amber-400/50 px-2.5 text-xs font-bold text-amber-200"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} Rekening
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                {editableBanks.map((bank, idx) => (
                  <div
                    key={bank.id}
                    className="rounded-xl border border-slate-700/80 bg-[#091224]/90 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Bank #{idx + 1}
                      </label>
                      <select
                        value={bank.bankName}
                        onChange={(e) => handleBankFieldChange(idx, 'bankName', e.target.value)}
                        className="w-full h-9 rounded-lg bg-[#0F1B33] border border-slate-700 px-2 text-xs text-white font-semibold"
                      >
                        {BANK_OPTIONS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] text-slate-400 mb-1">No. Rekening</label>
                      <input
                        type="text"
                        value={bank.accountNumber}
                        placeholder="Masukkan nomor rekening..."
                        onChange={(e) =>
                          handleBankFieldChange(idx, 'accountNumber', e.target.value)
                        }
                        className="w-full h-9 rounded-lg bg-[#0F1B33] border border-slate-700 px-2.5 text-xs font-mono text-white placeholder:text-slate-500"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-slate-400 mb-1">Atas Nama</label>
                      <input
                        type="text"
                        value={bank.accountHolder}
                        placeholder="Nama pemilik rekening"
                        onChange={(e) =>
                          handleBankFieldChange(idx, 'accountHolder', e.target.value)
                        }
                        className="w-full h-9 rounded-lg bg-[#0F1B33] border border-slate-700 px-2.5 text-xs text-white placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                Rekening aktif otomatis tampil di halaman registrasi publik beserta tombol salin nomor rekening dan informasi batas pembayaran {PAYMENT_DURATION_MS / 3600000} jam.
              </p>
            </section>
          </div>
        </div>
      )}

      {/* Proof Image Modal */}
      {previewProof && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="arena-panel rounded-2xl p-4 max-w-lg w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#FCE286]">Bukti Transfer Peserta</h3>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="p-1 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ResilientImage
              src={previewProof}
              alt="Bukti Transfer"
              className="w-full max-h-[70vh] object-contain rounded-lg border border-slate-700"
            />
            {previewProof.startsWith('https://') && (
              <div className="flex justify-end">
                <a
                  href={getAccessibleImageUrl(previewProof) || previewProof}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
                >
                  <span>Buka Tautan Gambar</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Re-export helper so callers don't need extra imports
export { extractTeamFromName };
