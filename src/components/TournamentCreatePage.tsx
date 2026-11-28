import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit3,
  GitBranch,
  MapPin,
  PlusCircle,
  Save,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  AppSectionId,
  CreateTournamentInput,
  TournamentGameType,
  TournamentItem,
  TournamentLifecycleStatus,
  UpdateTournamentPatch,
} from '../types/tournament';
import { TOURNAMENT_GAME_TYPES } from '../utils/tournamentEngine';

interface TournamentCreatePageProps {
  tournaments: TournamentItem[];
  activeTournamentId: string;
  currentActorUid: string;
  initialEditingId?: string | null;
  onClearInitialEditing?: () => void;
  onCreateTournament: (input: CreateTournamentInput) => void;
  onUpdateTournament: (id: string, patch: UpdateTournamentPatch) => void;
  onChangeStatus: (id: string, status: TournamentLifecycleStatus) => void;
  onDeleteTournament: (id: string) => void;
  onSelectTournament: (id: string, navigateTo?: AppSectionId) => void;
}

const MAX_PLAYER_OPTIONS = Array.from({ length: 200 }, (_, i) => (i + 1) * 5);
const TARGET_POINT_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50];
const TARGET_ROUND_OPTIONS = Array.from({ length: 20 }, (_, i) => i + 1);

const STATUS_LABELS: Record<TournamentLifecycleStatus, string> = {
  open: 'Dibuka',
  ongoing: 'Berlangsung',
  completed: 'Selesai',
};

const STATUS_TEXT_CLASS: Record<TournamentLifecycleStatus, string> = {
  open: 'text-emerald-300',
  ongoing: 'text-amber-300',
  completed: 'text-slate-400',
};

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TournamentCreatePage: React.FC<TournamentCreatePageProps> = ({
  tournaments,
  activeTournamentId,
  currentActorUid,
  initialEditingId = null,
  onClearInitialEditing,
  onCreateTournament,
  onUpdateTournament,
  onChangeStatus,
  onDeleteTournament,
  onSelectTournament,
}) => {
  const formSectionRef = useRef<HTMLElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gameType, setGameType] = useState<TournamentGameType>('Kartu Song');
  const [scheduledDate, setScheduledDate] = useState(getTodayIsoDate());
  const [prizePool, setPrizePool] = useState('Rp 15.000.000');
  const [entryFee, setEntryFee] = useState('Rp 100.000');
  const [location, setLocation] = useState('NNC Arena Utama');
  const [status, setStatus] = useState<TournamentLifecycleStatus>('open');
  const [maxPlayers, setMaxPlayers] = useState<number>(40);
  const [initialTableCount, setInitialTableCount] = useState<number>(8);
  const [playersPerTable, setPlayersPerTable] = useState<number>(5);
  const [totalStages, setTotalStages] = useState<number>(5);
  const [targetMode, setTargetMode] = useState<'points' | 'rounds'>('rounds');
  const [targetPoints, setTargetPoints] = useState<number>(30);
  const [targetRounds, setTargetRounds] = useState<number>(6);
  const [whatsappGroupLink, setWhatsappGroupLink] = useState(
    'https://chat.whatsapp.com/NNCArenaOfficial'
  );
  const [seedSampleParticipants, setSeedSampleParticipants] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TournamentLifecycleStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const editingTournament = useMemo(
    () => (editingId ? tournaments.find((t) => t.id === editingId) ?? null : null),
    [editingId, tournaments]
  );

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setGameType('Kartu Song');
    setScheduledDate(getTodayIsoDate());
    setPrizePool('Rp 15.000.000');
    setEntryFee('Rp 100.000');
    setLocation('NNC Arena Utama');
    setStatus('open');
    setMaxPlayers(40);
    setInitialTableCount(8);
    setPlayersPerTable(5);
    setTotalStages(5);
    setTargetMode('rounds');
    setTargetPoints(30);
    setTargetRounds(6);
    setWhatsappGroupLink('https://chat.whatsapp.com/NNCArenaOfficial');
    setSeedSampleParticipants(false);
    setFormError(null);
  };

  const startEdit = (item: TournamentItem) => {
    setEditingId(item.id);
    setName(item.name);
    setGameType(item.gameType);
    setScheduledDate(item.scheduledDate);
    setPrizePool(item.prizePool);
    setEntryFee(item.entryFee);
    setLocation(item.location);
    setStatus(item.status);
    setMaxPlayers(item.state.maxPlayers);
    setInitialTableCount(item.state.bracketConfig.initialTableCount);
    setPlayersPerTable(item.state.bracketConfig.playersPerTable);
    setTotalStages(item.state.bracketConfig.totalStages);
    setTargetMode(item.state.livescoreSettings.targetMode);
    setTargetPoints(item.state.livescoreSettings.targetPoints);
    setTargetRounds(item.state.livescoreSettings.targetRounds);
    setWhatsappGroupLink(item.state.whatsappGroupLink);
    setSeedSampleParticipants(false);
    setConfirmDeleteId(null);
    setFormError(null);

    window.setTimeout(() => {
      formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      nameInputRef.current?.focus();
    }, 30);
  };

  // Support launching directly into Edit mode from Home Menu or Sidebar Menu
  useEffect(() => {
    if (!initialEditingId) return;
    const target = tournaments.find((t) => t.id === initialEditingId);
    if (target) {
      startEdit(target);
    }
    onClearInitialEditing?.();
  }, [initialEditingId, tournaments, onClearInitialEditing]);

  // If the tournament being edited was deleted externally, reset the form safely
  useEffect(() => {
    if (editingId && !tournaments.some((t) => t.id === editingId)) {
      resetForm();
    }
  }, [editingId, tournaments]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPrize = prizePool.trim();
    const cleanDate = scheduledDate.trim();

    if (cleanName.length < 3 || cleanName.length > 100) {
      setFormError('Nama turnamen wajib diisi antara 3 sampai 100 karakter.');
      return;
    }
    if (cleanPrize.length < 1 || cleanPrize.length > 40) {
      setFormError('Total hadiah / prize pool wajib diisi (maksimal 40 karakter).');
      return;
    }
    if (cleanDate.length < 4 || cleanDate.length > 30) {
      setFormError('Tanggal pelaksanaan wajib diisi.');
      return;
    }

    setFormError(null);

    if (editingId) {
      onUpdateTournament(editingId, {
        name: cleanName,
        gameType,
        scheduledDate: cleanDate,
        prizePool: cleanPrize,
        location: location.trim() || 'NNC Arena Utama',
        entryFee: entryFee.trim() || 'Gratis',
        status,
        maxPlayers,
        initialTableCount,
        playersPerTable,
        totalStages,
        targetMode,
        targetPoints,
        targetRounds,
        whatsappGroupLink: whatsappGroupLink.trim(),
      });
      flashNotice(`Perubahan turnamen "${cleanName}" berhasil disimpan.`);
      resetForm();
      return;
    }

    onCreateTournament({
      name: cleanName,
      gameType,
      scheduledDate: cleanDate,
      prizePool: cleanPrize,
      location: location.trim() || 'NNC Arena Utama',
      entryFee: entryFee.trim() || 'Gratis',
      status,
      maxPlayers,
      initialTableCount,
      playersPerTable,
      totalStages,
      targetMode,
      targetPoints,
      targetRounds,
      whatsappGroupLink: whatsappGroupLink.trim(),
      seedSampleParticipants,
      createdBy: currentActorUid,
    });
    flashNotice(`Turnamen "${cleanName}" berhasil dibuat dan diaktifkan di menu.`);
    resetForm();
  };

  const handleConfirmDelete = (item: TournamentItem) => {
    if (editingId === item.id) {
      resetForm();
    }
    onDeleteTournament(item.id);
    setConfirmDeleteId(null);
    flashNotice(`Turnamen "${item.name}" berhasil dihapus.`);
  };

  const counts = useMemo(() => {
    let open = 0;
    let ongoing = 0;
    let completed = 0;
    for (const t of tournaments) {
      if (t.status === 'open') open++;
      else if (t.status === 'ongoing') ongoing++;
      else completed++;
    }
    return { total: tournaments.length, open, ongoing, completed };
  }, [tournaments]);

  const filteredTournaments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        t.gameType.toLowerCase().includes(q) ||
        t.prizePool.toLowerCase().includes(q)
      );
    });
  }, [tournaments, searchQuery, statusFilter]);

  return (
    <div className="space-y-4">
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/50 bg-emerald-950/70 px-4 py-2.5 text-xs sm:text-sm text-emerald-100 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Tutup notifikasi"
            className="text-emerald-200 hover:text-white p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Column: Formulir Pembuatan / Edit Turnamen */}
        <section
          ref={formSectionRef}
          className={`xl:col-span-5 arena-panel rounded-2xl p-4 sm:p-5 space-y-4 transition-colors ${
            editingId ? 'ring-1 ring-[#F5C544]/80' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-amber-400/30">
            <div className="flex items-center gap-2 min-w-0">
              {editingId ? (
                <Edit3 className="w-4 h-4 text-[#F5C544] shrink-0" aria-hidden="true" />
              ) : (
                <PlusCircle className="w-4 h-4 text-[#F5C544] shrink-0" aria-hidden="true" />
              )}
              <h2 className="text-sm sm:text-base font-bold text-[#FCE286] tracking-wide truncate">
                {editingId ? 'Edit Turnamen Terpilih' : 'Buat Turnamen Baru'}
              </h2>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="h-8 px-2.5 rounded-lg border border-slate-700 bg-[#091224] text-xs font-semibold text-slate-200 hover:border-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap"
              >
                Batal Edit
              </button>
            )}
          </div>

          {editingTournament && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-400/45 px-3 py-2 text-xs text-amber-100 flex items-center justify-between gap-2">
              <span className="truncate">
                Sedang mengedit: <strong className="text-[#FCE286]">{editingTournament.name}</strong>
              </span>
              <span className="text-[11px] text-amber-200/80 shrink-0 tabular-nums">
                {editingTournament.state.participants.length} data peserta
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="trn-name"
                className="block text-xs font-semibold text-amber-200 mb-1"
              >
                Nama Turnamen
              </label>
              <input
                ref={nameInputRef}
                id="trn-name"
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Piala Kemerdekaan Kartu Song 2026"
                className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="trn-game"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Jenis Permainan
                </label>
                <select
                  id="trn-game"
                  value={gameType}
                  onChange={(e) => setGameType(e.target.value as TournamentGameType)}
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white"
                >
                  {TOURNAMENT_GAME_TYPES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-date"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Tanggal Pelaksanaan
                </label>
                <input
                  id="trn-date"
                  type="date"
                  required
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="trn-prize"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Total Hadiah (Prize Pool)
                </label>
                <input
                  id="trn-prize"
                  type="text"
                  required
                  maxLength={40}
                  value={prizePool}
                  onChange={(e) => setPrizePool(e.target.value)}
                  placeholder="Rp 20.000.000"
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="trn-fee"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Biaya Pendaftaran
                </label>
                <input
                  id="trn-fee"
                  type="text"
                  maxLength={40}
                  value={entryFee}
                  onChange={(e) => setEntryFee(e.target.value)}
                  placeholder="Rp 100.000 / Gratis"
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="trn-location"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Lokasi / Arena
                </label>
                <input
                  id="trn-location"
                  type="text"
                  maxLength={80}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="NNC Arena Hall Utama"
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="trn-status"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Status Turnamen
                </label>
                <select
                  id="trn-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TournamentLifecycleStatus)}
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm text-white"
                >
                  <option value="open">Pendaftaran Dibuka</option>
                  <option value="ongoing">Sedang Berlangsung</option>
                  <option value="completed">Selesai</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="trn-max-players"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Kuota Maksimal Pemain
                </label>
                <select
                  id="trn-max-players"
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-sm font-mono text-white"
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
                  htmlFor="trn-wa-group"
                  className="block text-xs font-semibold text-amber-200 mb-1"
                >
                  Link Grup WhatsApp
                </label>
                <input
                  id="trn-wa-group"
                  type="url"
                  maxLength={300}
                  value={whatsappGroupLink}
                  onChange={(e) => setWhatsappGroupLink(e.target.value)}
                  placeholder="https://chat.whatsapp.com/..."
                  className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none px-3 text-xs text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Konfigurasi Bagan & Livescore (Available for BOTH Create & Edit) */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <p className="text-xs font-bold text-amber-200">
                {editingId
                  ? 'Pengaturan Bagan & Livescore Turnamen'
                  : 'Konfigurasi Awal Bagan & Livescore'}
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="trn-tables"
                    className="block text-[11px] text-slate-300 mb-1"
                  >
                    Meja Awal
                  </label>
                  <select
                    id="trn-tables"
                    value={initialTableCount}
                    onChange={(e) => setInitialTableCount(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-[#091224] border border-slate-700 px-2 text-xs font-mono text-white"
                  >
                    {Array.from({ length: 25 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} Meja
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="trn-per-table"
                    className="block text-[11px] text-slate-300 mb-1"
                  >
                    Pemain/Meja
                  </label>
                  <select
                    id="trn-per-table"
                    value={playersPerTable}
                    onChange={(e) => setPlayersPerTable(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-[#091224] border border-slate-700 px-2 text-xs font-mono text-white"
                  >
                    {[3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Pemain
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="trn-stages"
                    className="block text-[11px] text-slate-300 mb-1"
                  >
                    Total Ronde
                  </label>
                  <select
                    id="trn-stages"
                    value={totalStages}
                    onChange={(e) => setTotalStages(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-[#091224] border border-slate-700 px-2 text-xs font-mono text-white"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Tahap
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="trn-target-mode"
                    className="block text-[11px] text-slate-300 mb-1"
                  >
                    Target Selesai Meja
                  </label>
                  <select
                    id="trn-target-mode"
                    value={targetMode}
                    onChange={(e) =>
                      setTargetMode(e.target.value as 'points' | 'rounds')
                    }
                    className="w-full h-9 rounded-lg bg-[#091224] border border-slate-700 px-2.5 text-xs text-white"
                  >
                    <option value="rounds">Berdasarkan Putaran</option>
                    <option value="points">Berdasarkan Point</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="trn-target-val"
                    className="block text-[11px] text-slate-300 mb-1"
                  >
                    {targetMode === 'points' ? 'Batas Point' : 'Jumlah Putaran'}
                  </label>
                  {targetMode === 'points' ? (
                    <select
                      id="trn-target-val"
                      value={targetPoints}
                      onChange={(e) => setTargetPoints(Number(e.target.value))}
                      className="w-full h-9 rounded-lg bg-[#091224] border border-slate-700 px-2.5 text-xs font-mono text-white"
                    >
                      {TARGET_POINT_OPTIONS.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt} Poin
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      id="trn-target-val"
                      value={targetRounds}
                      onChange={(e) => setTargetRounds(Number(e.target.value))}
                      className="w-full h-9 rounded-lg bg-[#091224] border border-slate-700 px-2.5 text-xs font-mono text-white"
                    >
                      {TARGET_ROUND_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r} Putaran
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {!editingId && (
                <label className="flex items-start gap-2.5 pt-1 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedSampleParticipants}
                    onChange={(e) => setSeedSampleParticipants(e.target.checked)}
                    className="mt-0.5 accent-amber-400"
                  />
                  <span>
                    Isi otomatis 40 peserta contoh (untuk uji coba rolling bagan dan livescore secara langsung)
                  </span>
                </label>
              )}
            </div>

            {formError && (
              <p
                role="alert"
                className="text-xs text-red-200 bg-red-950/75 border border-red-400/40 rounded-lg px-3 py-2"
              >
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="gold-cta-button flex-1 h-11 rounded-xl text-[#0A0E19] text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-2 transition-all"
              >
                {editingId ? (
                  <Save className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{editingId ? 'Simpan Perubahan Turnamen' : 'Buat & Aktifkan Turnamen'}</span>
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="h-11 px-4 rounded-xl border border-slate-700 bg-[#091224] hover:border-slate-500 text-slate-200 text-xs font-bold whitespace-nowrap"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Right Column: Daftar Turnamen & Kontrol Cepat */}
        <section className="xl:col-span-7 arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-amber-400/30">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#FCE286] tracking-wide">
                Daftar Turnamen Tersimpan
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                Total {counts.total} turnamen · {counts.open} Dibuka · {counts.ongoing} Berlangsung · {counts.completed} Selesai
              </p>
            </div>
          </div>

          {/* Search & Segmented Status Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama turnamen, lokasi, atau hadiah..."
                aria-label="Cari turnamen"
                className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 focus:outline-none pl-9 pr-3 text-xs sm:text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#091224] border border-slate-800 shrink-0">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'open', label: 'Dibuka' },
                  { id: 'ongoing', label: 'Berlangsung' },
                  { id: 'completed', label: 'Selesai' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#F5C544] text-[#0A0E19]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tournament List */}
          <div className="divide-y divide-slate-800/80 border border-slate-800/90 rounded-xl overflow-hidden bg-[#070E1D]/80">
            {filteredTournaments.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <Trophy className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-300">
                  Tidak ada turnamen yang sesuai filter.
                </p>
                <p className="text-xs text-slate-400">
                  Ubah kata kunci pencarian atau buat turnamen baru di panel sebelah kiri.
                </p>
              </div>
            ) : (
              filteredTournaments.map((item) => {
                const isActive = item.id === activeTournamentId;
                const isBeingEdited = item.id === editingId;
                const approvedCount = item.state.participants.filter(
                  (p) => p.status === 'approved'
                ).length;
                const pendingCount = item.state.participants.filter(
                  (p) => p.status === 'pending'
                ).length;
                const isConfirmingDelete = confirmDeleteId === item.id;
                const canDelete = tournaments.length > 1;

                return (
                  <article
                    key={item.id}
                    className={`p-3.5 sm:p-4 transition-colors ${
                      isBeingEdited
                        ? 'bg-amber-400/15'
                        : isActive
                        ? 'bg-amber-500/10'
                        : 'hover:bg-[#0D1830]/75'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="text-sm sm:text-base font-bold text-white truncate">
                            {item.name}
                          </h3>
                          {isActive && (
                            <span className="text-[11px] font-bold text-[#FCE286] uppercase tracking-wider">
                              · Aktif di Menu
                            </span>
                          )}
                          {isBeingEdited && (
                            <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                              · Sedang Diedit
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 tabular-nums">
                          <span className={`font-semibold ${STATUS_TEXT_CLASS[item.status]}`}>
                            {STATUS_LABELS[item.status]}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span>{item.gameType}</span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" aria-hidden="true" />
                            {item.scheduledDate}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
                            {item.location}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
                          <span>
                            Hadiah:{' '}
                            <strong className="text-[#FCE286] font-semibold">
                              {item.prizePool}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span>Biaya: {item.entryFee}</span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span>
                            Peserta:{' '}
                            <strong className="text-white">
                              {approvedCount}/{item.state.maxPlayers}
                            </strong>
                            {pendingCount > 0 ? ` (${pendingCount} menunggu)` : ''}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span>
                            {item.state.bracketConfig.initialTableCount} Meja (
                            {item.state.bracketConfig.playersPerTable} pemain/meja,{' '}
                            {item.state.bracketConfig.totalStages} tahap)
                          </span>
                        </div>
                      </div>

                      {/* Right Actions: Status, Edit, Hapus */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          aria-label={`Ubah status ${item.name}`}
                          value={item.status}
                          onChange={(e) => {
                            onChangeStatus(
                              item.id,
                              e.target.value as TournamentLifecycleStatus
                            );
                            flashNotice(
                              `Status "${item.name}" diubah ke ${STATUS_LABELS[e.target.value as TournamentLifecycleStatus]}.`
                            );
                          }}
                          className="h-8 rounded-lg bg-[#091224] border border-slate-700 px-2 text-xs text-slate-200 font-semibold"
                        >
                          <option value="open">Dibuka</option>
                          <option value="ongoing">Berlangsung</option>
                          <option value="completed">Selesai</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            isBeingEdited
                              ? 'border-[#F5C544] bg-amber-500/20 text-[#FCE286]'
                              : 'border-slate-700 bg-[#0D1830] hover:border-amber-400 text-slate-200 hover:text-[#FCE286]'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={!canDelete}
                          onClick={() =>
                            setConfirmDeleteId(isConfirmingDelete ? null : item.id)
                          }
                          aria-label={`Hapus ${item.name}`}
                          title={
                            canDelete
                              ? `Hapus turnamen ${item.name}`
                              : 'Minimal 1 turnamen harus tersedia'
                          }
                          className="h-8 px-2.5 rounded-lg border border-red-500/45 bg-red-950/55 hover:bg-red-900/75 text-red-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>

                    {/* Inline 2-Step Delete Confirmation Banner */}
                    {isConfirmingDelete && canDelete && (
                      <div
                        role="alert"
                        className="mt-3 rounded-xl border border-red-500/50 bg-red-950/60 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-red-100"
                      >
                        <span className="inline-flex items-center gap-2">
                          <AlertTriangle
                            className="w-4 h-4 text-red-300 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Hapus <strong>{item.name}</strong> beserta data peserta dan skornya?
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(item)}
                            className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold whitespace-nowrap"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 px-3 rounded-lg border border-slate-600 bg-[#091224] hover:border-slate-400 text-slate-200 text-xs font-semibold whitespace-nowrap"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Quick Manage Bar */}
                    <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center gap-2">
                      {!isActive ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTournament(item.id);
                            flashNotice(`Turnamen aktif dialihkan ke "${item.name}".`);
                          }}
                          className="gold-cta-button h-8 px-3 rounded-lg text-[#0A0E19] text-xs font-extrabold whitespace-nowrap"
                        >
                          Aktifkan Turnamen Ini
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-300">
                          Sedang dikelola
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectTournament(item.id, 'registrasi')}
                        className="h-8 px-2.5 rounded-lg border border-slate-700 bg-[#0B152A] hover:border-amber-400/60 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-[#F5C544]" aria-hidden="true" />
                        <span>Registrasi</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectTournament(item.id, 'bagan')}
                        className="h-8 px-2.5 rounded-lg border border-slate-700 bg-[#0B152A] hover:border-amber-400/60 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <GitBranch className="w-3.5 h-3.5 text-[#F5C544]" aria-hidden="true" />
                        <span>Bagan</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectTournament(item.id, 'livescore')}
                        className="h-8 px-2.5 rounded-lg border border-slate-700 bg-[#0B152A] hover:border-amber-400/60 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trophy className="w-3.5 h-3.5 text-[#F5C544]" aria-hidden="true" />
                        <span>Livescore</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
