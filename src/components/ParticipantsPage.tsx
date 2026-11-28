import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { KartuSongState, Participant } from '../types/tournament';

interface ParticipantsPageProps {
  state: KartuSongState;
  onAddParticipant: (input: { name: string; whatsapp: string }) => void;
  onUpdateParticipant: (id: string, patch: { name: string; whatsapp: string }) => void;
  onDeleteParticipant: (id: string) => void;
  onClearAllParticipants: () => void;
}

export const ParticipantsPage: React.FC<ParticipantsPageProps> = ({
  state,
  onAddParticipant,
  onUpdateParticipant,
  onDeleteParticipant,
  onClearAllParticipants,
}) => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [newName, setNewName] = useState('');
  const [newWhatsapp, setNewWhatsapp] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  const approvedParticipants = useMemo(
    () => state.participants.filter((p) => p.status === 'approved'),
    [state.participants]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return approvedParticipants;
    return approvedParticipants.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.team.toLowerCase().includes(q) ||
        p.whatsapp.toLowerCase().includes(q)
    );
  }, [approvedParticipants, search]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) return;
    if (newWhatsapp.replace(/[^0-9]/g, '').length < 8) return;
    onAddParticipant({ name: newName.trim(), whatsapp: newWhatsapp.trim() });
    showToast(`Peserta "${newName.trim()}" ditambahkan ke roster.`);
    setNewName('');
    setNewWhatsapp('');
  };

  const startEdit = (p: Participant) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditWhatsapp(p.whatsapp);
  };

  const saveEdit = (id: string) => {
    if (editName.trim().length < 2) return;
    onUpdateParticipant(id, {
      name: editName.trim(),
      whatsapp: editWhatsapp.trim(),
    });
    setEditingId(null);
    showToast('Data pemain diperbarui.');
  };

  const teamSummaryCount = useMemo(
    () => new Set(approvedParticipants.map((p) => p.team)).size,
    [approvedParticipants]
  );

  return (
    <div className="space-y-5">
      {toast && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-4 py-2.5 text-xs font-semibold text-emerald-200"
        >
          {toast}
        </div>
      )}

      {/* Top Grid: Add Player + Reset Default Participant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 arena-panel rounded-2xl p-4 sm:p-5">
          <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2 mb-3">
            <UserPlus className="w-4 h-4 text-[#F5C544]" />
            Tambah Pemain ke Roster
          </h2>
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
          >
            <div className="sm:col-span-5">
              <label htmlFor="roster-name" className="block text-xs text-slate-300 mb-1">
                Nama Pemain (Team)
              </label>
              <input
                id="roster-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contoh: Bima (NNC)"
                className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="roster-wa" className="block text-xs text-slate-300 mb-1">
                Nomor WhatsApp
              </label>
              <input
                id="roster-wa"
                type="tel"
                value={newWhatsapp}
                onChange={(e) => setNewWhatsapp(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full h-10 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="gold-cta-button w-full h-10 rounded-lg text-[#0A0E19] text-xs font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Pemain</span>
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-4 arena-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#FCE286]">
                <Users className="w-4 h-4 text-[#F5C544]" />
                Ringkasan Roster
              </span>
              <span className="font-mono text-amber-200">{teamSummaryCount} Team</span>
            </div>
            <p className="mt-1 text-2xl font-extrabold text-white">
              {approvedParticipants.length}{' '}
              <span className="text-xs font-medium text-slate-400">
                / {state.maxPlayers} Maksimal
              </span>
            </p>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              disabled={approvedParticipants.length === 0}
              onClick={() => setConfirmReset(true)}
              className="w-full h-10 rounded-lg border border-red-400/45 bg-red-950/35 hover:bg-red-950/65 text-red-200 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Kosongkan Roster</span>
            </button>
          ) : (
            <div className="rounded-lg border border-red-400/60 bg-red-950/60 p-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-red-100">Hapus semua peserta turnamen ini?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllParticipants();
                    setConfirmReset(false);
                    showToast('Seluruh peserta di roster telah dikosongkan.');
                  }}
                  className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold"
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded bg-slate-700 text-slate-200 text-[11px]"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Register Roster Table with Search + Edit/Delete beside every name */}
      <section className="arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#FCE286] uppercase tracking-wider">
            Register Roster ({filtered.length} Pemain)
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama pemain, team, atau WA..."
              className="w-full h-10 rounded-lg bg-[#091224] border border-slate-700 focus:border-amber-400 pl-9 pr-3 text-xs sm:text-sm text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-amber-400/35 text-amber-200/90 text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 w-12">No</th>
                <th className="py-2.5 px-3">Nama Pemain (Team)</th>
                <th className="py-2.5 px-3">Team</th>
                <th className="py-2.5 px-3">Nomor WhatsApp</th>
                <th className="py-2.5 px-3 text-right">Edit / Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {paged.map((p, idx) => {
                const rowNumber = (safePage - 1) * pageSize + idx + 1;
                const isEditing = editingId === p.id;

                return (
                  <tr key={p.id} className="hover:bg-[#132140]/60 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-400">{rowNumber}</td>
                    <td className="py-2.5 px-3">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="h-8 w-full max-w-xs rounded bg-[#091224] border border-amber-400 px-2.5 text-xs text-white"
                        />
                      ) : (
                        <span className="font-semibold text-white">{p.name}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[11px] font-bold text-amber-200">
                        {p.team}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {isEditing ? (
                        <input
                          type="tel"
                          value={editWhatsapp}
                          onChange={(e) => setEditWhatsapp(e.target.value)}
                          className="h-8 w-40 rounded bg-[#091224] border border-amber-400 px-2.5 text-xs text-white"
                        />
                      ) : (
                        p.whatsapp
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(p.id)}
                              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="h-8 px-2.5 rounded-lg bg-slate-700 text-slate-200 text-xs inline-flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Batal</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(p)}
                              className="h-8 px-2.5 rounded-lg bg-blue-700/85 hover:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteParticipant(p.id);
                                showToast(`"${p.name}" dihapus dari roster.`);
                              }}
                              className="h-8 px-2.5 rounded-lg bg-red-700/85 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Tidak ada peserta yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              )}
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
    </div>
  );
};
