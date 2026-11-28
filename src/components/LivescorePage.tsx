import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Edit3,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  KartuSongState,
  LivescoreSettings,
  PointConfig,
  ScorePresetKey,
} from '../types/tournament';
import {
  clampPointValue,
  computeRankSummariesAcrossTables,
  computeRoundQualificationAndWildcards,
  computeTableLeaderboard,
  getSlotTotalScore,
  isTableTargetReached,
  POINT_RANGES,
} from '../utils/tournamentEngine';

interface LivescorePageProps {
  state: KartuSongState;
  isAdmin: boolean;
  initialViewTab?: 'input' | 'wildcard' | 'rekap_juara';
  initialTableNumber?: number;
  onSelectStage: (stageIndex: number) => void;
  onAssignScore: (
    stageIndex: number,
    tableNumber: number,
    subRound: number,
    participantId: string,
    preset: ScorePresetKey | null
  ) => void;
  onEditTablePlayerName: (
    stageIndex: number,
    tableNumber: number,
    participantId: string,
    newName: string
  ) => void;
  onToggleTableCompleted: (stageIndex: number, tableNumber: number, completed: boolean) => void;
  onResetTableRound: (stageIndex: number, tableNumber: number, subRound: number) => void;
  onTogglePlayerQualified: (
    stageIndex: number,
    tableNumber: number,
    participantId: string,
    nextVal: boolean
  ) => void;
  onUpdateLivescoreSettings: (next: LivescoreSettings) => void;
}

const PRESET_KEYS: ScorePresetKey[] = [
  'juara1',
  'juara2',
  'juara3',
  'juara4',
  'juara5',
  'clean',
  'song',
  'mati',
];

const TARGET_POINT_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 45, 50];
const TARGET_ROUND_OPTIONS = Array.from({ length: 20 }, (_, i) => i + 1);

export const LivescorePage: React.FC<LivescorePageProps> = ({
  state,
  isAdmin,
  initialViewTab = 'input',
  initialTableNumber = 1,
  onSelectStage,
  onAssignScore,
  onEditTablePlayerName,
  onToggleTableCompleted,
  onResetTableRound,
  onTogglePlayerQualified,
  onUpdateLivescoreSettings,
}) => {
  const [viewTab, setViewTab] = useState<'input' | 'wildcard' | 'rekap_juara'>(initialViewTab);
  const [selectedTableNum, setSelectedTableNum] = useState<number>(initialTableNumber);
  const [selectedSubRound, setSelectedSubRound] = useState<number>(1);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPlayerNameValue, setEditPlayerNameValue] = useState('');
  const [scoreNotice, setScoreNotice] = useState<string | null>(null);

  useEffect(() => {
    setViewTab(initialViewTab);
  }, [initialViewTab]);

  useEffect(() => {
    if (initialTableNumber >= 1) {
      setSelectedTableNum(initialTableNumber);
    }
  }, [initialTableNumber]);

  const stageIndex = Math.min(state.activeStageIndex, state.rounds.length - 1);
  const activeStageConfig = state.bracketConfig.stages[stageIndex] ?? state.bracketConfig.stages[0];
  const activeRound = state.rounds[stageIndex] ?? state.rounds[0];
  const settings = state.livescoreSettings;

  const tables = activeRound.tables;
  const currentTable =
    tables.find((t) => t.tableNumber === selectedTableNum) ?? tables[0] ?? null;

  useEffect(() => {
    if (tables.length > 0 && !tables.some((t) => t.tableNumber === selectedTableNum)) {
      setSelectedTableNum(tables[0].tableNumber);
    }
  }, [tables, selectedTableNum]);

  const displayedRoundCount =
    settings.targetMode === 'rounds'
      ? Math.max(1, Math.min(20, settings.targetRounds))
      : Math.max(
          6,
          ...((currentTable?.slots ?? []).flatMap((s) =>
            Object.keys(s.scores).map((k) => Number(k))
          )),
          selectedSubRound
        );

  const subRoundNumbers = Array.from({ length: displayedRoundCount }, (_, i) => i + 1);

  const leaderboard = useMemo(
    () => (currentTable ? computeTableLeaderboard(currentTable) : []),
    [currentTable]
  );

  const qualification = useMemo(
    () =>
      computeRoundQualificationAndWildcards(
        activeRound,
        state.bracketConfig.playersPerTable,
        settings,
        activeStageConfig.qualifiersPerTable
      ),
    [
      activeRound,
      state.bracketConfig.playersPerTable,
      settings,
      activeStageConfig.qualifiersPerTable,
    ]
  );

  const qualMap = useMemo(() => {
    const map = new Map<string, 'auto' | 'manual' | 'wildcard' | 'eliminated'>();
    for (const p of qualification.players) {
      map.set(p.participantId, p.qualificationType);
    }
    return map;
  }, [qualification.players]);

  const rankSummaries = useMemo(
    () => computeRankSummariesAcrossTables(activeRound, 5),
    [activeRound]
  );

  const flashNotice = (msg: string) => {
    setScoreNotice(msg);
    window.setTimeout(() => setScoreNotice(null), 3200);
  };

  const handleScoreSelect = (
    participantId: string,
    subRound: number,
    rawPreset: string
  ) => {
    if (!currentTable || !isAdmin) return;
    const preset = rawPreset === '' ? null : (rawPreset as ScorePresetKey);

    // Check if this triggers a swap so we can give clear operator feedback
    const isExclusive = preset !== null && POINT_RANGES[preset].isExclusiveRank;
    const conflictPlayer =
      isExclusive && preset
        ? currentTable.slots.find(
            (s) => s.participantId !== participantId && s.scores[subRound]?.preset === preset
          )
        : undefined;

    onAssignScore(stageIndex, currentTable.tableNumber, subRound, participantId, preset);

    if (conflictPlayer && preset) {
      flashNotice(
        `Poin ${POINT_RANGES[preset].label} pada R${subRound} otomatis ditukar dengan ${conflictPlayer.name}.`
      );
    }
  };

  const handlePointChange = (key: ScorePresetKey, val: number) => {
    const clamped = clampPointValue(key, val);
    const nextPoints: PointConfig = {
      ...settings.points,
      [key]: clamped,
    };
    onUpdateLivescoreSettings({
      ...settings,
      points: nextPoints,
    });
  };

  const toggleAutoQualifyRank = (rank: number) => {
    if (rank === 1) return; // Juara 1 always auto
    const exists = settings.autoQualifyRanks.includes(rank);
    const nextRanks = exists
      ? settings.autoQualifyRanks.filter((r) => r !== rank)
      : [...settings.autoQualifyRanks, rank].sort((a, b) => a - b);
    onUpdateLivescoreSettings({
      ...settings,
      autoQualifyRanks: nextRanks,
    });
  };

  const toggleWildcardCandidateRank = (rank: number) => {
    const exists = settings.wildcardCandidateRanks.includes(rank);
    const next = exists
      ? settings.wildcardCandidateRanks.filter((r) => r !== rank)
      : [...settings.wildcardCandidateRanks, rank].sort((a, b) => a - b);
    onUpdateLivescoreSettings({
      ...settings,
      wildcardCandidateRanks: next.length > 0 ? next : [3, 4, 5],
    });
  };

  const commitPlayerNameEdit = (participantId: string) => {
    if (!currentTable || editPlayerNameValue.trim().length < 2) {
      setEditingPlayerId(null);
      return;
    }
    onEditTablePlayerName(
      stageIndex,
      currentTable.tableNumber,
      participantId,
      editPlayerNameValue.trim()
    );
    setEditingPlayerId(null);
    flashNotice('Nama pemain pada meja berhasil diperbarui.');
  };

  const formatScoreValue = (v: number) => (v > 0 ? `+${v}` : String(v));

  return (
    <div className="space-y-4">
      {/* Top Row: Bracket Stages + 3 Summary Info Boxes matching livescore_99a5c8f9.png */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <section className="xl:col-span-7 arena-panel rounded-2xl p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FCE286] inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#F5C544]" />
              Tahapan / Bracket Turnamen
            </span>
            <Trophy className="w-4 h-4 text-[#F5C544]" aria-hidden="true" />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {state.bracketConfig.stages.map((st, idx) => {
              const active = idx === stageIndex;
              return (
                <React.Fragment key={st.stageIndex}>
                  <button
                    type="button"
                    onClick={() => onSelectStage(idx)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl border text-center transition-all ${
                      active
                        ? 'gold-cta-button text-[#0A0E19] border-[#FFF2B5]'
                        : 'bg-[#0B152A] border-amber-400/35 text-slate-200 hover:border-amber-300'
                    }`}
                  >
                    <div className="text-xs font-extrabold whitespace-nowrap">{st.label}</div>
                    <div
                      className={`text-[10px] ${
                        active ? 'text-[#241904] font-semibold' : 'text-slate-400'
                      }`}
                    >
                      ({st.tableCount} Meja)
                    </div>
                  </button>
                  {idx < state.bracketConfig.stages.length - 1 && (
                    <ChevronRight className="w-4 h-4 text-[#F5C544] shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </section>

        {/* 3 Compact Summary Boxes */}
        <div className="xl:col-span-5 grid grid-cols-3 gap-2.5">
          <div className="arena-panel rounded-2xl p-3 flex flex-col justify-center text-center">
            <p className="text-[10px] font-semibold text-amber-200 truncate">
              {activeStageConfig.label}
            </p>
            <p className="text-lg sm:text-xl font-extrabold text-[#FCE286] mt-0.5">
              Meja {currentTable?.tableNumber ?? '-'}
            </p>
          </div>
          <div className="arena-panel rounded-2xl p-3 flex flex-col justify-center">
            <p className="text-[10px] font-semibold text-amber-200">Target Selesai:</p>
            <p className="text-xs font-bold text-white mt-0.5">
              {settings.targetMode === 'points'
                ? `${settings.targetPoints} Poin`
                : `${settings.targetRounds} Putaran`}
            </p>
            <p className="text-[10px] text-amber-300 font-mono">
              Putaran: R{selectedSubRound}
            </p>
          </div>
          <div className="arena-panel rounded-2xl p-3 flex flex-col justify-center text-[11px] leading-tight space-y-0.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Peserta</span>
              <strong className="text-white">{qualification.totalParticipants}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Lolos</span>
              <strong className="text-emerald-300">
                {qualification.autoOrManualQualifiedIds.size}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Wildcard</span>
              <strong className="text-amber-300">{qualification.wildcardIds.size}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setViewTab('input')}
          className={`h-9 px-4 rounded-xl text-xs font-extrabold tracking-wide inline-flex items-center gap-1.5 transition-all ${
            viewTab === 'input'
              ? 'gold-cta-button text-[#0A0E19]'
              : 'arena-panel-subtle text-slate-200 hover:border-amber-300'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>{isAdmin ? 'Input Score & Meja' : 'Livescore Meja'}</span>
        </button>

        <button
          type="button"
          onClick={() => setViewTab('rekap_juara')}
          className={`h-9 px-4 rounded-xl text-xs font-extrabold tracking-wide inline-flex items-center gap-1.5 transition-all ${
            viewTab === 'rekap_juara'
              ? 'gold-cta-button text-[#0A0E19]'
              : 'arena-panel-subtle text-slate-200 hover:border-amber-300'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Daftar Juara 1–5 (Seluruh Meja)</span>
        </button>

        <button
          type="button"
          onClick={() => setViewTab('wildcard')}
          className={`h-9 px-4 rounded-xl text-xs font-extrabold tracking-wide inline-flex items-center gap-1.5 transition-all ${
            viewTab === 'wildcard'
              ? 'gold-cta-button text-[#0A0E19]'
              : 'arena-panel-subtle text-slate-200 hover:border-amber-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Point Penentu Wildcard ({qualification.wildcardIds.size})</span>
        </button>
      </div>

      {scoreNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-4 py-2 text-xs font-semibold text-emerald-200"
        >
          {scoreNotice}
        </div>
      )}

      {/* ==================== TAB 1: LIVESCORE & TABLE INPUT ==================== */}
      {viewTab === 'input' && (
        <div className="space-y-5">
          {!currentTable ? (
            <div className="arena-panel rounded-2xl p-8 text-center text-sm text-slate-300">
              Belum ada meja pada tahap {activeStageConfig.label}. Silakan lakukan Rolling Bagan terlebih dahulu.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              {/* Left Main Column: Table Score Grid + Legends + Leaderboard Sementara + Status Meja */}
              <div className={isAdmin ? 'xl:col-span-8 space-y-4' : 'xl:col-span-12 space-y-4'}>
                {/* Table Controls Toolbar */}
                <div className="arena-panel rounded-2xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-label="Meja sebelumnya"
                        onClick={() => {
                          const idx = tables.findIndex(
                            (t) => t.tableNumber === currentTable.tableNumber
                          );
                          const prev = tables[(idx - 1 + tables.length) % tables.length];
                          if (prev) setSelectedTableNum(prev.tableNumber);
                        }}
                        className="h-9 w-9 rounded-lg border border-amber-400/45 bg-[#0C172E] hover:bg-[#17284B] text-amber-200 inline-flex items-center justify-center"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <select
                        aria-label="Pilih Meja"
                        value={currentTable.tableNumber}
                        onChange={(e) => setSelectedTableNum(Number(e.target.value))}
                        className="h-9 rounded-lg bg-[#F1F5F9] text-[#0A0E19] px-3 text-xs font-extrabold border border-amber-400"
                      >
                        {tables.map((t) => (
                          <option key={t.tableNumber} value={t.tableNumber}>
                            Meja {t.tableNumber} ({activeStageConfig.label})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        aria-label="Meja berikutnya"
                        onClick={() => {
                          const idx = tables.findIndex(
                            (t) => t.tableNumber === currentTable.tableNumber
                          );
                          const next = tables[(idx + 1) % tables.length];
                          if (next) setSelectedTableNum(next.tableNumber);
                        }}
                        className="h-9 w-9 rounded-lg border border-amber-400/45 bg-[#0C172E] hover:bg-[#17284B] text-amber-200 inline-flex items-center justify-center"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <div className="flex items-center gap-1.5 ml-1">
                        <span className="text-xs text-slate-300 font-semibold">Putaran Aktif:</span>
                        <select
                          aria-label="Pilih Putaran"
                          value={selectedSubRound}
                          onChange={(e) => setSelectedSubRound(Number(e.target.value))}
                          className="h-9 rounded-lg bg-[#0C172E] border border-amber-400/60 px-2.5 text-xs font-bold text-amber-200"
                        >
                          {TARGET_ROUND_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              Putaran {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onToggleTableCompleted(
                              stageIndex,
                              currentTable.tableNumber,
                              !currentTable.completed
                            );
                            flashNotice(
                              currentTable.completed
                                ? `Meja ${currentTable.tableNumber} dibuka kembali.`
                                : `Meja ${currentTable.tableNumber} ditandai SELESAI & direkap.`
                            );
                          }}
                          className="h-9 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {currentTable.completed ? 'Buka Kembali Meja' : 'Selesai Meja'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onResetTableRound(
                              stageIndex,
                              currentTable.tableNumber,
                              selectedSubRound
                            );
                            flashNotice(
                              `Skor Putaran ${selectedSubRound} pada Meja ${currentTable.tableNumber} direset.`
                            );
                          }}
                          className="h-9 px-3 rounded-lg bg-red-800/90 hover:bg-red-700 border border-red-400/60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Putaran {selectedSubRound}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Main Scoreboard Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-amber-400/40 bg-[#0B152A]/90 text-amber-200 text-[11px] uppercase tracking-wider">
                          <th className="py-2.5 px-2.5 w-10">No</th>
                          <th className="py-2.5 px-2.5 min-w-[155px]">Nama (Team)</th>
                          {subRoundNumbers.map((r) => (
                            <th
                              key={r}
                              className={`py-2.5 px-2 text-center min-w-[68px] ${
                                r === selectedSubRound
                                  ? 'text-[#FCE286] bg-amber-500/15 border-x border-amber-400/35'
                                  : ''
                              }`}
                            >
                              R{r}
                            </th>
                          ))}
                          <th className="py-2.5 px-2.5 text-center font-extrabold text-[#FCE286]">
                            Total
                          </th>
                          <th className="py-2.5 px-2.5 text-center">Status</th>
                          {isAdmin && <th className="py-2.5 px-2.5 text-right">Edit</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {currentTable.slots.map((slot, idx) => {
                          const total = getSlotTotalScore(slot);
                          const qType = qualMap.get(slot.participantId) ?? 'eliminated';
                          const isQual =
                            qType === 'auto' || qType === 'manual' || qType === 'wildcard';
                          const isEditingName = editingPlayerId === slot.participantId;

                          return (
                            <tr
                              key={slot.participantId}
                              className="hover:bg-[#12203D]/60 transition-colors"
                            >
                              <td className="py-2 px-2.5 font-mono text-slate-400">{idx + 1}</td>
                              <td className="py-2 px-2.5">
                                {isEditingName ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={editPlayerNameValue}
                                      onChange={(e) => setEditPlayerNameValue(e.target.value)}
                                      className="h-7 w-36 rounded bg-[#091224] border border-amber-400 px-2 text-xs text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitPlayerNameEdit(slot.participantId)}
                                      aria-label="Simpan nama"
                                      className="p-1 rounded bg-emerald-600 text-white"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingPlayerId(null)}
                                      aria-label="Batal edit nama"
                                      className="p-1 rounded bg-slate-700 text-slate-200"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="font-semibold text-white">{slot.name}</span>
                                )}
                              </td>

                              {subRoundNumbers.map((r) => {
                                const entry = slot.scores[r];
                                const isClean = entry?.preset === 'clean';
                                const isSong = entry?.preset === 'song';
                                const isActiveCol = r === selectedSubRound;

                                const cellStyle = isClean
                                  ? 'bg-emerald-600/95 border-2 border-emerald-300 text-white font-extrabold shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                                  : isSong
                                  ? 'bg-amber-400 border-2 border-yellow-200 text-[#0A0E19] font-extrabold shadow-[0_0_12px_rgba(251,191,36,0.55)]'
                                  : entry
                                  ? 'bg-[#0E1A33] border border-slate-700/80 text-slate-100 font-bold'
                                  : 'bg-[#091224]/60 border border-slate-800/80 text-slate-500';

                                return (
                                  <td
                                    key={r}
                                    className={`py-1.5 px-1 text-center ${
                                      isActiveCol ? 'bg-amber-500/10' : ''
                                    }`}
                                  >
                                    {isAdmin ? (
                                      <div
                                        className={`relative mx-auto min-w-[52px] h-8 rounded-md inline-flex items-center justify-center font-mono text-xs transition-all hover:brightness-110 ${cellStyle}`}
                                        title={
                                          entry
                                            ? `${POINT_RANGES[entry.preset].label}: ${entry.value} poin (klik untuk ubah)`
                                            : 'Klik untuk input skor'
                                        }
                                      >
                                        <span className="pointer-events-none select-none">
                                          {entry ? entry.value : '-'}
                                        </span>
                                        <select
                                          aria-label={`Skor ${slot.name} R${r}`}
                                          value={entry?.preset ?? ''}
                                          onChange={(e) =>
                                            handleScoreSelect(slot.participantId, r, e.target.value)
                                          }
                                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                        >
                                          <option value="" className="bg-[#0A1224] text-slate-300">
                                            — Kosongkan —
                                          </option>
                                          {PRESET_KEYS.map((k) => (
                                            <option
                                              key={k}
                                              value={k}
                                              className="bg-[#0A1224] text-white"
                                            >
                                              {POINT_RANGES[k].label} ({formatScoreValue(settings.points[k])})
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    ) : (
                                      <div
                                        className={`mx-auto min-w-[44px] h-8 px-2 rounded-md inline-flex items-center justify-center font-mono text-xs ${cellStyle}`}
                                        title={
                                          entry
                                            ? `${POINT_RANGES[entry.preset].label}: ${entry.value} poin`
                                            : 'Belum ada skor'
                                        }
                                      >
                                        {entry ? entry.value : '-'}
                                      </div>
                                    )}
                                  </td>
                                );
                              })}

                              <td className="py-2 px-2.5 text-center font-mono text-base font-extrabold text-[#FCE286]">
                                {total}
                              </td>

                              <td className="py-2 px-2 text-center">
                                {isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onTogglePlayerQualified(
                                        stageIndex,
                                        currentTable.tableNumber,
                                        slot.participantId,
                                        !isQual
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 ${
                                      qType === 'wildcard'
                                        ? 'bg-amber-500 text-[#0A0E19]'
                                        : isQual
                                        ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                                        : 'bg-red-800 hover:bg-red-700 text-red-100'
                                    }`}
                                  >
                                    {qType === 'wildcard' ? (
                                      <>
                                        <Sparkles className="w-3 h-3" /> Wildcard
                                      </>
                                    ) : isQual ? (
                                      <>
                                        <CheckCircle2 className="w-3 h-3" /> Lolos
                                      </>
                                    ) : (
                                      <>
                                        <XCircle className="w-3 h-3" /> Tidak
                                      </>
                                    )}
                                  </button>
                                ) : (
                                  <span
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 ${
                                      qType === 'wildcard'
                                        ? 'bg-amber-500 text-[#0A0E19]'
                                        : isQual
                                        ? 'bg-emerald-700/90 text-white'
                                        : 'bg-red-900/80 text-red-100'
                                    }`}
                                  >
                                    {qType === 'wildcard'
                                      ? 'Wildcard'
                                      : isQual
                                      ? 'Lolos'
                                      : 'Tidak'}
                                  </span>
                                )}
                              </td>

                              {isAdmin && (
                                <td className="py-2 px-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingPlayerId(slot.participantId);
                                      setEditPlayerNameValue(slot.name);
                                    }}
                                    aria-label={`Edit nama ${slot.name}`}
                                    className="p-1.5 rounded bg-blue-700/85 hover:bg-blue-600 text-white"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Color Border Legend & Active Points Legend */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl border border-amber-400/35 bg-[#091224]/90 p-3 space-y-1.5">
                      <p className="text-[11px] font-bold text-[#FCE286] uppercase tracking-wider">
                        Keterangan Warna Score
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <span className="inline-flex items-center gap-2 text-slate-200">
                          <span className="w-6 h-4 rounded bg-emerald-600 border-2 border-emerald-300 inline-block" />
                          <span>
                            = <strong className="text-emerald-300">CLEAN</strong> (Poin khusus)
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-2 text-slate-200">
                          <span className="w-6 h-4 rounded bg-amber-400 border-2 border-yellow-200 inline-block" />
                          <span>
                            = <strong className="text-amber-300">SONG</strong> (Poin khusus)
                          </span>
                        </span>
                      </div>
                      {isAdmin && (
                        <p className="text-[10px] text-slate-400">
                          Ubah poin yang sudah terinput langsung di sel putaran — posisi Juara yang bentrok otomatis tertukar.
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-amber-400/35 bg-[#091224]/90 p-3">
                      <p className="text-[11px] font-bold text-[#FCE286] uppercase tracking-wider mb-1.5">
                        Legenda Point (Saat Ini)
                      </p>
                      <div className="grid grid-cols-4 gap-x-2 gap-y-1 text-[11px] text-slate-200 font-mono">
                        <span>J1: {formatScoreValue(settings.points.juara1)}</span>
                        <span>J2: {formatScoreValue(settings.points.juara2)}</span>
                        <span>J3: {formatScoreValue(settings.points.juara3)}</span>
                        <span className="text-emerald-300">
                          Clean: {formatScoreValue(settings.points.clean)}
                        </span>
                        <span>J4: {formatScoreValue(settings.points.juara4)}</span>
                        <span>J5: {formatScoreValue(settings.points.juara5)}</span>
                        <span className="text-amber-300">
                          Song: {formatScoreValue(settings.points.song)}
                        </span>
                        <span className="text-red-300">
                          Mati: {formatScoreValue(settings.points.mati)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Per-Table Leaderboard Sementara + Status Meja */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  {/* Leaderboard Sementara — Meja X ONLY */}
                  <section className="md:col-span-7 arena-panel rounded-2xl p-4">
                    <h3 className="text-xs sm:text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2 mb-3">
                      <Trophy className="w-4 h-4 text-[#F5C544]" />
                      Leaderboard Sementara — Meja {currentTable.tableNumber} ({activeStageConfig.label})
                    </h3>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-amber-400/35 text-amber-200/90 text-[10px] uppercase">
                          <th className="py-1.5 px-2 w-16">Peringkat</th>
                          <th className="py-1.5 px-2">Nama (Team)</th>
                          <th className="py-1.5 px-2 text-right">Total Poin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {leaderboard.map((row) => (
                          <tr key={row.slot.participantId}>
                            <td className="py-2 px-2 font-bold">
                              {row.rank <= 3 ? (
                                <span className="inline-flex items-center gap-1 text-[#FCE286]">
                                  <Crown
                                    className={`w-3.5 h-3.5 ${
                                      row.rank === 1
                                        ? 'text-[#F5C544]'
                                        : row.rank === 2
                                        ? 'text-slate-300'
                                        : 'text-amber-600'
                                    }`}
                                  />
                                  #{row.rank}
                                </span>
                              ) : (
                                <span className="text-slate-400 pl-1">#{row.rank}</span>
                              )}
                            </td>
                            <td className="py-2 px-2 font-semibold text-white">
                              {row.slot.name}
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-extrabold text-amber-300">
                              {row.totalPoints}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  {/* Status Meja */}
                  <section className="md:col-span-5 arena-panel rounded-2xl p-4">
                    <h3 className="text-xs sm:text-sm font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2 mb-3">
                      <Users className="w-4 h-4 text-[#F5C544]" />
                      Status Meja ({activeStageConfig.label})
                    </h3>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {tables.map((t) => {
                        const reached = isTableTargetReached(t, settings);
                        const hasScores = t.slots.some(
                          (s) => Object.keys(s.scores).length > 0
                        );
                        const active = t.tableNumber === currentTable.tableNumber;

                        return (
                          <button
                            key={t.tableNumber}
                            type="button"
                            onClick={() => setSelectedTableNum(t.tableNumber)}
                            className={`w-full px-3 py-1.5 rounded-lg text-xs flex items-center justify-between transition-all ${
                              active
                                ? 'bg-amber-500/20 border border-amber-400 text-white font-bold'
                                : 'bg-[#091224] border border-slate-800 text-slate-300 hover:border-amber-400/40'
                            }`}
                          >
                            <span>Meja {t.tableNumber}</span>
                            {reached ? (
                              <span className="text-emerald-300 font-semibold">✓ Selesai</span>
                            ) : hasScores || active ? (
                              <span className="text-amber-300 font-semibold">● Berlangsung</span>
                            ) : (
                              <span className="text-slate-500">⏳ Menunggu</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>
              </div>

              {/* Right Column (Admin Only): Pengaturan Livescore matching livescore_99a5c8f9.png */}
              {isAdmin && (
                <aside className="xl:col-span-4 arena-panel rounded-2xl p-4 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-amber-400/35">
                    <Settings className="w-4 h-4 text-[#F5C544]" />
                    <h2 className="text-sm font-bold text-[#FCE286] uppercase tracking-wider">
                      Pengaturan Livescore
                    </h2>
                  </div>

                  {/* Target Selesai Tiap Meja */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-amber-200">Target Selesai Tiap Meja</p>
                    <div className="space-y-2 text-xs">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="inline-flex items-center gap-2">
                          <input
                            type="radio"
                            name="targetMode"
                            checked={settings.targetMode === 'points'}
                            onChange={() =>
                              onUpdateLivescoreSettings({ ...settings, targetMode: 'points' })
                            }
                            className="accent-amber-400"
                          />
                          <span>Berdasarkan Point</span>
                        </span>
                        <select
                          value={settings.targetPoints}
                          onChange={(e) =>
                            onUpdateLivescoreSettings({
                              ...settings,
                              targetPoints: Number(e.target.value),
                            })
                          }
                          className="h-8 rounded bg-[#091224] border border-slate-700 px-2 text-xs text-white font-semibold"
                        >
                          {TARGET_POINT_OPTIONS.map((pt) => (
                            <option key={pt} value={pt}>
                              {pt} Poin
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="inline-flex items-center gap-2">
                          <input
                            type="radio"
                            name="targetMode"
                            checked={settings.targetMode === 'rounds'}
                            onChange={() =>
                              onUpdateLivescoreSettings({ ...settings, targetMode: 'rounds' })
                            }
                            className="accent-amber-400"
                          />
                          <span>Berdasarkan Putaran</span>
                        </span>
                        <select
                          value={settings.targetRounds}
                          onChange={(e) =>
                            onUpdateLivescoreSettings({
                              ...settings,
                              targetRounds: Number(e.target.value),
                            })
                          }
                          className="h-8 rounded bg-[#091224] border border-slate-700 px-2 text-xs text-white font-semibold"
                        >
                          {TARGET_ROUND_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {r} Putaran
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Setting Poin (Rentang Pengaturan) */}
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <p className="text-xs font-bold text-amber-200">
                      Setting Poin (Rentang Pengaturan)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {PRESET_KEYS.map((key) => {
                        const meta = POINT_RANGES[key];
                        const currentVal = settings.points[key];
                        const atMax = currentVal >= meta.max;
                        const atMin = currentVal <= meta.min;
                        const valueTone =
                          key === 'clean'
                            ? 'text-emerald-300'
                            : key === 'song'
                            ? 'text-amber-300'
                            : key === 'mati'
                            ? 'text-red-300'
                            : 'text-white';
                        return (
                          <div
                            key={key}
                            className="rounded-lg bg-[#091224] border border-slate-800 p-2 flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className={`font-semibold ${
                                  key === 'clean'
                                    ? 'text-emerald-300'
                                    : key === 'song'
                                    ? 'text-amber-300'
                                    : key === 'mati'
                                    ? 'text-red-300'
                                    : 'text-slate-200'
                                }`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ({meta.min}..{meta.max})
                              </span>
                            </div>
                            <div className="flex items-stretch h-9 rounded-md bg-[#121F3B] border border-slate-700 overflow-hidden">
                              <span
                                data-testid={`point-value-${key}`}
                                className={`flex-1 flex items-center justify-center font-mono text-sm font-extrabold tabular-nums select-none ${valueTone}`}
                              >
                                {formatScoreValue(currentVal)}
                              </span>
                              <div className="flex flex-col w-8 border-l border-slate-700 divide-y divide-slate-700">
                                <button
                                  type="button"
                                  onClick={() => handlePointChange(key, currentVal + 1)}
                                  disabled={atMax}
                                  aria-label={`Naikkan nilai ${meta.label}`}
                                  title={`Naikkan nilai ${meta.label}`}
                                  className="flex-1 flex items-center justify-center text-[9px] leading-none text-[#FCE286] bg-[#18294D] hover:bg-amber-400 hover:text-[#0A0E19] active:bg-amber-300 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-[#18294D] disabled:hover:text-[#FCE286]"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePointChange(key, currentVal - 1)}
                                  disabled={atMin}
                                  aria-label={`Turunkan nilai ${meta.label}`}
                                  title={`Turunkan nilai ${meta.label}`}
                                  className="flex-1 flex items-center justify-center text-[9px] leading-none text-[#FCE286] bg-[#18294D] hover:bg-amber-400 hover:text-[#0A0E19] active:bg-amber-300 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-[#18294D] disabled:hover:text-[#FCE286]"
                                >
                                  ▼
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Setting Kelolosan */}
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <p className="text-xs font-bold text-amber-200">Setting Kelolosan</p>
                    <p className="text-[11px] text-emerald-300">
                      • Juara 1: Otomatis Lolos (Wajib)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Centang peringkat Juara 2–8 untuk lolos otomatis (tidak dicentang = konfirmasi manual admin):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {[2, 3, 4, 5, 6, 7, 8].map((rank) => {
                        const checked = settings.autoQualifyRanks.includes(rank);
                        return (
                          <button
                            key={rank}
                            type="button"
                            onClick={() => toggleAutoQualifyRank(rank)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all ${
                              checked
                                ? 'bg-emerald-700/80 border-emerald-400 text-white'
                                : 'bg-[#091224] border-slate-700 text-slate-400'
                            }`}
                          >
                            J{rank}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Setting Wildcard */}
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <p className="text-xs font-bold text-amber-200">Setting Wildcard</p>
                    <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.wildcardEnabled}
                        onChange={(e) =>
                          onUpdateLivescoreSettings({
                            ...settings,
                            wildcardEnabled: e.target.checked,
                          })
                        }
                        className="mt-0.5 accent-amber-400"
                      />
                      <span>
                        Aktifkan Wildcard (hanya berlaku jika total lolos bukan kelipatan{' '}
                        <strong>{state.bracketConfig.playersPerTable}</strong> pemain/meja)
                      </span>
                    </label>
                    <div className="pt-1">
                      <p className="text-[11px] text-slate-400 mb-1">
                        Peringkat kandidat Wildcard (diambil poin tertinggi):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[2, 3, 4, 5, 6].map((rank) => {
                          const active = settings.wildcardCandidateRanks.includes(rank);
                          return (
                            <button
                              key={rank}
                              type="button"
                              onClick={() => toggleWildcardCandidateRank(rank)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                                active
                                  ? 'bg-amber-500/90 border-amber-200 text-[#0A0E19]'
                                  : 'bg-[#091224] border-slate-700 text-slate-400'
                              }`}
                            >
                              Juara {rank}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}

          {/* Bottom Summary Strip: Separate Juara 1..5 Tables visible right below Livescore! */}
          <RankSummaryGrid
            stageLabel={activeStageConfig.label}
            rankSummaries={rankSummaries}
            qualification={qualification}
            onOpenWildcard={() => setViewTab('wildcard')}
          />
        </div>
      )}

      {/* ==================== TAB 2: REKAP JUARA 1–5 (FULL VIEW) ==================== */}
      {viewTab === 'rekap_juara' && (
        <RankSummaryGrid
          stageLabel={activeStageConfig.label}
          rankSummaries={rankSummaries}
          qualification={qualification}
          onOpenWildcard={() => setViewTab('wildcard')}
          expanded
        />
      )}

      {/* ==================== TAB 3: POINT PENENTU WILDCARD (PUBLIC & ADMIN) ==================== */}
      {viewTab === 'wildcard' && (
        <section className="arena-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-amber-400/35">
            <div>
              <h2 className="text-base font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#F5C544]" />
                Point Penentu Wildcard — {activeStageConfig.label}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Wildcard diambil dari poin tertinggi peserta yang belum lolos otomatis, dan hanya aktif bila jumlah peserta lolos bukan kelipatan {state.bracketConfig.playersPerTable} pemain per meja.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1.5 rounded-lg bg-[#091224] border border-slate-700">
                Lolos Otomatis/Manual:{' '}
                <strong className="text-emerald-300">
                  {qualification.autoOrManualQualifiedIds.size}
                </strong>
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#091224] border border-amber-400/50">
                Kuota Wildcard Dibutuhkan:{' '}
                <strong className="text-[#FCE286]">{qualification.wildcardNeeded}</strong>
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-400/50">
                Total Lolos:{' '}
                <strong className="text-white">{qualification.totalQualified}</strong>
              </span>
            </div>
          </div>

          {qualification.wildcardNeeded === 0 ? (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-4 text-xs sm:text-sm text-emerald-200">
              Jumlah peserta lolos ({qualification.autoOrManualQualifiedIds.size}) sudah merupakan kelipatan pas {state.bracketConfig.playersPerTable} pemain per meja — tidak diperlukan Wildcard pada tahap ini.
            </div>
          ) : (
            <div className="rounded-xl border border-amber-400/50 bg-amber-950/30 p-3.5 text-xs text-amber-100">
              Dibutuhkan <strong className="text-[#FCE286]">{qualification.wildcardNeeded} pemain Wildcard</strong> untuk melengkapi total lolos menjadi <strong>{qualification.totalQualified} pemain</strong> ({qualification.totalQualified / state.bracketConfig.playersPerTable} meja penuh).
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-amber-400/35 text-amber-200 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 w-14">Urut</th>
                  <th className="py-2.5 px-3">Nama (Team)</th>
                  <th className="py-2.5 px-3">Asal Meja</th>
                  <th className="py-2.5 px-3">Peringkat Meja</th>
                  <th className="py-2.5 px-3 text-center">Total Poin</th>
                  <th className="py-2.5 px-3 text-right">Status Wildcard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {qualification.wildcardCandidates.map((cand, idx) => {
                  const won = cand.qualificationType === 'wildcard';
                  return (
                    <tr
                      key={cand.participantId}
                      className={
                        won
                          ? 'bg-amber-500/18 border-l-4 border-l-amber-400'
                          : 'hover:bg-[#132140]/60'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-300">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-white">{cand.name}</td>
                      <td className="py-2.5 px-3 text-slate-300">Meja {cand.tableNumber}</td>
                      <td className="py-2.5 px-3 text-slate-300">Juara {cand.tableRank}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-base font-extrabold text-[#FCE286]">
                        {cand.totalPoints}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {won ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-400 text-[#0A0E19] text-xs font-extrabold">
                            <Sparkles className="w-3.5 h-3.5" />
                            LOLOS WILDCARD
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-800 text-slate-400 text-xs">
                            Cadangan
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {qualification.wildcardCandidates.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Belum ada kandidat Wildcard pada tahap ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

interface RankSummaryGridProps {
  stageLabel: string;
  rankSummaries: ReturnType<typeof computeRankSummariesAcrossTables>;
  qualification: ReturnType<typeof computeRoundQualificationAndWildcards>;
  onOpenWildcard: () => void;
  expanded?: boolean;
}

const RankSummaryGrid: React.FC<RankSummaryGridProps> = ({
  stageLabel,
  rankSummaries,
  qualification,
  onOpenWildcard,
  expanded = false,
}) => {
  const accentStyles = [
    'border-[#F5C544] text-[#FCE286]',
    'border-slate-300/70 text-slate-100',
    'border-amber-600/80 text-amber-200',
    'border-blue-400/60 text-blue-200',
    'border-slate-500/70 text-slate-200',
  ];

  return (
    <section className="arena-panel rounded-2xl p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span className="font-bold text-[#FCE286] uppercase tracking-wider inline-flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#F5C544]" />
            Rangkuman Peringkat (Seluruh Meja — {stageLabel})
          </span>
          <span className="text-xs text-slate-300">
            Total Peserta: <strong className="text-white">{qualification.totalParticipants}</strong>{' '}
            | Lolos: <strong className="text-emerald-300">{qualification.autoOrManualQualifiedIds.size}</strong>{' '}
            | Wildcard: <strong className="text-amber-300">{qualification.wildcardIds.size}</strong>{' '}
            | Total Lolos: <strong className="text-[#FCE286]">{qualification.totalQualified}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenWildcard}
          className="gold-cta-button h-8 px-3 rounded-lg text-[#0A0E19] text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Lihat Point Wildcard</span>
        </button>
      </div>

      {/* 5 Separate Ranked Tables (Juara 1, Juara 2, Juara 3, Juara 4, Juara 5) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {rankSummaries.map((group, idx) => {
          const visibleRows = expanded ? group.entries : group.entries.slice(0, 6);
          return (
            <div
              key={group.rank}
              className={`rounded-xl bg-[#091224]/95 border ${accentStyles[idx] ?? 'border-slate-700'} overflow-hidden flex flex-col`}
            >
              <div className="px-3 py-2 bg-[#111E39] border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-[#F5C544]" />
                  {group.title}
                </span>
                <span className="text-[10px] text-slate-400">
                  ({group.entries.length} Peserta)
                </span>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1.5 px-2 w-7">#</th>
                      <th className="py-1.5 px-2">Nama (Team)</th>
                      <th className="py-1.5 px-2 text-right">Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {visibleRows.map((entry, rIdx) => (
                      <tr
                        key={entry.participantId}
                        className={
                          rIdx === 0 && group.rank === 1
                            ? 'bg-emerald-700/35 text-emerald-100 font-bold'
                            : 'text-slate-200'
                        }
                      >
                        <td className="py-1.5 px-2 font-mono text-slate-400">{entry.order}</td>
                        <td className="py-1.5 px-2 truncate max-w-[130px]" title={`${entry.name} (Meja ${entry.tableNumber})`}>
                          {entry.name}
                          <span className="text-[9px] text-slate-400 ml-1">M{entry.tableNumber}</span>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold text-[#FCE286]">
                          {entry.totalPoints}
                        </td>
                      </tr>
                    ))}
                    {visibleRows.length === 0 && (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-slate-500">
                          Belum ada data
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
