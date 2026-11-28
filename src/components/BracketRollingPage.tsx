import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Dices,
  Flag,
  RefreshCw,
  RotateCcw,
  Settings2,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { BracketConfig, KartuSongState } from '../types/tournament';
import {
  computeRoundQualificationAndWildcards,
  computeTableLeaderboard,
  resizeBracketStages,
} from '../utils/tournamentEngine';

interface BracketRollingPageProps {
  state: KartuSongState;
  isAdmin: boolean;
  onSelectStage: (stageIndex: number) => void;
  onUpdateBracketConfig: (nextConfig: BracketConfig) => void;
  onRollStage: (stageIndex: number) => void;
  onResetRolling: (stageIndex: number) => void;
  onTogglePlayerQualified: (
    stageIndex: number,
    tableNumber: number,
    participantId: string,
    nextVal: boolean
  ) => void;
  onEndMatchAdvance: (stageIndex: number) => void;
  onOpenTableLivescore: (stageIndex: number, tableNumber: number) => void;
}

export const BracketRollingPage: React.FC<BracketRollingPageProps> = ({
  state,
  isAdmin,
  onSelectStage,
  onUpdateBracketConfig,
  onRollStage,
  onResetRolling,
  onTogglePlayerQualified,
  onEndMatchAdvance,
  onOpenTableLivescore,
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const stageIndex = Math.min(state.activeStageIndex, state.rounds.length - 1);
  const activeStageConfig = state.bracketConfig.stages[stageIndex] ?? state.bracketConfig.stages[0];
  const activeRound = state.rounds[stageIndex] ?? state.rounds[0];

  const qualification = useMemo(
    () =>
      computeRoundQualificationAndWildcards(
        activeRound,
        state.bracketConfig.playersPerTable,
        state.livescoreSettings,
        activeStageConfig.qualifiersPerTable
      ),
    [
      activeRound,
      state.bracketConfig.playersPerTable,
      state.livescoreSettings,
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

  const approvedCount = state.participants.filter((p) => p.status === 'approved').length;
  const hasNextStage = stageIndex < state.bracketConfig.stages.length - 1;

  const notify = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleStageTableCountChange = (idx: number, val: number) => {
    const safeVal = Math.max(1, Math.min(100, Math.trunc(val || 1)));
    const nextStages = state.bracketConfig.stages.map((st, i) =>
      i === idx ? { ...st, tableCount: safeVal } : st
    );
    onUpdateBracketConfig({
      ...state.bracketConfig,
      initialTableCount: idx === 0 ? safeVal : state.bracketConfig.initialTableCount,
      stages: nextStages,
    });
  };

  const handleStageQualifiersChange = (idx: number, val: number) => {
    const safeVal = Math.max(
      1,
      Math.min(state.bracketConfig.playersPerTable, Math.trunc(val || 1))
    );
    const nextStages = state.bracketConfig.stages.map((st, i) =>
      i === idx ? { ...st, qualifiersPerTable: safeVal } : st
    );
    onUpdateBracketConfig({
      ...state.bracketConfig,
      stages: nextStages,
    });
  };

  const handleTotalStagesChange = (newTotal: number) => {
    const resized = resizeBracketStages(state.bracketConfig, newTotal);
    onUpdateBracketConfig(resized);
  };

  const handlePlayersPerTableChange = (val: number) => {
    const safe = Math.max(2, Math.min(8, Math.trunc(val || 5)));
    onUpdateBracketConfig({
      ...state.bracketConfig,
      playersPerTable: safe,
    });
  };

  return (
    <div className="space-y-5">
      {/* Stage Progression Bar (R1 -> R2 -> ... -> Final) */}
      <section className="arena-panel rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#FCE286] inline-flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-[#F5C544]" />
            Tahapan / Bracket Turnamen
          </span>
          <span className="text-xs text-slate-300">
            Peserta Siap: <strong className="text-white">{approvedCount}</strong> · Lolos Ronde Ini:{' '}
            <strong className="text-emerald-300">{qualification.totalQualified}</strong>
            {qualification.wildcardIds.size > 0 && (
              <span className="text-amber-300 ml-1">
                (+{qualification.wildcardIds.size} Wildcard)
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1">
          {state.bracketConfig.stages.map((stage, idx) => {
            const active = idx === stageIndex;
            const roundObj = state.rounds[idx];
            return (
              <React.Fragment key={stage.stageIndex}>
                <button
                  type="button"
                  onClick={() => onSelectStage(idx)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-left transition-all border ${
                    active
                      ? 'gold-cta-button text-[#0A0E19] border-[#FFF2B5]'
                      : 'bg-[#0C172E]/90 border-amber-400/35 text-slate-200 hover:border-amber-300/75'
                  }`}
                >
                  <div className="text-xs font-extrabold whitespace-nowrap">{stage.label}</div>
                  <div
                    className={`text-[10px] ${
                      active ? 'text-[#231904] font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {stage.tableCount} Meja · {roundObj?.rolled ? 'Terisi' : 'Belum Roll'}
                  </div>
                </button>
                {idx < state.bracketConfig.stages.length - 1 && (
                  <ChevronRight className="w-4 h-4 text-[#F5C544] shrink-0" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-4 py-2.5 text-xs font-semibold text-emerald-200"
        >
          {statusMessage}
        </div>
      )}

      {/* Admin Action Controls & Setting Bagan */}
      {isAdmin && (
        <section className="arena-panel rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onRollStage(stageIndex);
                  notify(
                    `Rolling bagan ${activeStageConfig.label} selesai dengan prioritas anti-satu-team!`
                  );
                }}
                className="gold-cta-button h-10 px-4 rounded-xl text-[#0A0E19] text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
              >
                <Dices className="w-4 h-4" />
                <span>{activeRound.rolled ? 'Rolling Ulang' : 'Rolling Bagan'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetRolling(stageIndex);
                  notify(`Rolling ${activeStageConfig.label} direset.`);
                }}
                className="h-10 px-3.5 rounded-xl border border-red-400/50 bg-red-950/60 hover:bg-red-900/70 text-red-100 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Rolling</span>
              </button>

              {hasNextStage && (
                <button
                  type="button"
                  disabled={!activeRound.rolled || qualification.totalQualified === 0}
                  onClick={() => {
                    onEndMatchAdvance(stageIndex);
                    notify(
                      `End Match selesai! ${qualification.totalQualified} pemain lolos masuk ke ${
                        state.bracketConfig.stages[stageIndex + 1]?.label
                      }.`
                    );
                  }}
                  className="h-10 px-4 rounded-xl border border-emerald-400/60 bg-gradient-to-b from-emerald-600 to-emerald-800 hover:from-emerald-500 hover:to-emerald-700 text-white text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-45"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>End Match → {state.bracketConfig.stages[stageIndex + 1]?.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              className="h-10 px-3.5 rounded-xl border border-amber-400/55 bg-[#0F1B35] hover:bg-[#192B52] text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Settings2 className="w-4 h-4 text-[#F5C544]" />
              <span>{showSettings ? 'Tutup Setting Bagan' : 'Setting Bagan & Ronde'}</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-300/90">
            Aturan Rolling: Mengutamakan pemain <strong className="text-amber-200">berbeda team</strong> dalam 1 meja; rekan satu team hanya dimasukkan sebagai pelengkap apabila seluruh team sudah terwakili. Klik tombol status <strong>Lolos / Tidak</strong> di samping nama pemain untuk mengatur kelolosan manual.
          </p>

          {/* Collapsible Setting Bagan Panel */}
          {showSettings && (
            <div className="pt-3 border-t border-amber-400/30 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-amber-200 mb-1">
                    Jumlah Meja Awal (R1)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={state.bracketConfig.stages[0]?.tableCount ?? 8}
                    onChange={(e) => handleStageTableCountChange(0, Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-200 mb-1">
                    Jumlah Pemain Tiap Meja
                  </label>
                  <select
                    value={state.bracketConfig.playersPerTable}
                    onChange={(e) => handlePlayersPerTableChange(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white font-semibold"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Pemain / Meja
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-200 mb-1">
                    Jumlah Pertandingan (Pengisian – Final)
                  </label>
                  <select
                    value={state.bracketConfig.totalStages}
                    onChange={(e) => handleTotalStagesChange(Number(e.target.value))}
                    className="w-full h-9 rounded-lg bg-[#091224] border border-amber-400/45 px-3 text-sm text-white font-semibold"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Tahapan (R1 s/d Final)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Manual Table Count per Stage */}
              <div>
                <p className="text-xs font-bold text-amber-200 mb-2">
                  Pengaturan Manual Jumlah Meja &amp; Lolos per Tahap (contoh: 8 → 5 → 3 → 2 → 1):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {state.bracketConfig.stages.map((st, idx) => (
                    <div
                      key={st.stageIndex}
                      className="rounded-xl border border-slate-700/80 bg-[#091224] p-2.5 space-y-2"
                    >
                      <p className="text-xs font-bold text-[#FCE286] truncate">{st.label}</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">Meja:</span>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={st.tableCount}
                          onChange={(e) => handleStageTableCountChange(idx, Number(e.target.value))}
                          className="w-16 h-7 rounded bg-[#111E38] border border-slate-600 px-2 text-xs text-white text-center font-bold"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">Lolos/Meja:</span>
                        <input
                          type="number"
                          min={1}
                          max={state.bracketConfig.playersPerTable}
                          value={st.qualifiersPerTable}
                          onChange={(e) => handleStageQualifiersChange(idx, Number(e.target.value))}
                          className="w-16 h-7 rounded bg-[#111E38] border border-slate-600 px-2 text-xs text-white text-center font-bold"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* All Tables Bracket Display (Public & Admin) */}
      {!activeRound.rolled || activeRound.tables.length === 0 ? (
        <div className="arena-panel rounded-2xl p-10 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-amber-400/70 mx-auto" />
          <p className="text-sm font-semibold text-slate-200">
            Bagan untuk {activeStageConfig.label} belum di-rolling.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onRollStage(stageIndex)}
              className="gold-cta-button h-10 px-5 rounded-xl text-[#0A0E19] text-xs font-extrabold uppercase tracking-wider"
            >
              Rolling Bagan Sekarang
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label="Daftar semua meja bagan"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {activeRound.tables.map((table) => {
            const leaderboard = computeTableLeaderboard(table);
            const teams = table.slots.map((s) => s.team);
            const hasDuplicateTeam = new Set(teams).size < teams.length;

            return (
              <div
                key={table.tableNumber}
                className="arena-panel rounded-2xl overflow-hidden flex flex-col"
              >
                {/* Table Header */}
                <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#1A2847] via-[#261D0D] to-[#1A2847] border-b border-amber-400/40 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#FCE286] tracking-wide">
                      MEJA {table.tableNumber}
                    </h3>
                    <p className="text-[10px] text-slate-300">
                      {table.slots.length} Pemain ·{' '}
                      {hasDuplicateTeam ? 'Pelengkap Tim' : '100% Beda Tim'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTableLivescore(stageIndex, table.tableNumber)}
                    className="px-2.5 py-1 rounded-lg border border-amber-400/50 bg-[#0B1427] hover:bg-[#17284B] text-[11px] font-bold text-amber-200"
                  >
                    Livescore →
                  </button>
                </div>

                {/* Players in Table */}
                <div className="divide-y divide-slate-800/80 flex-1">
                  {leaderboard.map((row, idx) => {
                    const qType = qualMap.get(row.slot.participantId) ?? 'eliminated';
                    const isQualified =
                      qType === 'auto' || qType === 'manual' || qType === 'wildcard';

                    return (
                      <div
                        key={row.slot.participantId}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#121F3A]/60"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-amber-200 flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{row.slot.name}</p>
                            <p className="text-[10px] text-slate-400">
                              Poin:{' '}
                              <strong className="text-amber-300 font-mono">
                                {row.totalPoints}
                              </strong>
                            </p>
                          </div>
                        </div>

                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() =>
                              onTogglePlayerQualified(
                                stageIndex,
                                table.tableNumber,
                                row.slot.participantId,
                                !isQualified
                              )
                            }
                            title="Klik untuk ubah status Lolos / Tidak Lolos"
                            className={`shrink-0 px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center gap-1 transition-all ${
                              qType === 'wildcard'
                                ? 'bg-amber-600/85 border border-amber-300 text-[#0A0E19]'
                                : isQualified
                                ? 'bg-emerald-700/85 hover:bg-emerald-600 border border-emerald-400/60 text-white'
                                : 'bg-red-900/75 hover:bg-red-800 border border-red-400/50 text-red-100'
                            }`}
                          >
                            {qType === 'wildcard' ? (
                              <>
                                <Sparkles className="w-3 h-3" />
                                <span>Wildcard</span>
                              </>
                            ) : isQualified ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Lolos</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3 h-3" />
                                <span>Tidak</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${
                              qType === 'wildcard'
                                ? 'bg-amber-600/85 text-[#0A0E19]'
                                : isQualified
                                ? 'bg-emerald-800/80 text-emerald-100'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {qType === 'wildcard'
                              ? 'Wildcard'
                              : isQualified
                              ? 'Lolos'
                              : 'Belum'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
