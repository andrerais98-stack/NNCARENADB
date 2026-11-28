import type {
  AppBranding,
  BankAccount,
  BankType,
  BracketConfig,
  BracketStageConfig,
  CreateTournamentInput,
  KartuSongState,
  LivescoreSettings,
  ManagedAdminAccount,
  MatchTable,
  MultiTournamentStore,
  Participant,
  PointConfig,
  ScorePresetKey,
  TablePlayerSlot,
  TournamentGameType,
  TournamentItem,
  TournamentRoundState,
  UpdateTournamentPatch,
} from '../types/tournament';
import { ASSET_PATHS } from './menuConfig';

export const TOURNAMENT_GAME_TYPES: readonly TournamentGameType[] = [
  'Kartu Song',
  'Remi',
  'Capsa Susun',
  'Bridge',
  "Texas Hold'em",
  'Blackjack',
] as const;

export const BANK_OPTIONS: readonly BankType[] = [
  'BRI',
  'BCA',
  'MANDIRI',
  'BNI',
  'BSI',
  'CIMB Niaga',
  'Dana',
  'OVO',
  'GoPay',
  'Lainnya',
] as const;

export const POINT_RANGES: Record<
  ScorePresetKey,
  { min: number; max: number; label: string; isExclusiveRank: boolean }
> = {
  juara1: { min: 3, max: 10, label: 'Juara 1', isExclusiveRank: true },
  juara2: { min: 1, max: 10, label: 'Juara 2', isExclusiveRank: true },
  juara3: { min: 1, max: 10, label: 'Juara 3', isExclusiveRank: true },
  juara4: { min: 0, max: 3, label: 'Juara 4', isExclusiveRank: true },
  juara5: { min: -2, max: 3, label: 'Juara 5', isExclusiveRank: true },
  clean: { min: 4, max: 20, label: 'Clean', isExclusiveRank: false },
  song: { min: 4, max: 20, label: 'Song', isExclusiveRank: false },
  mati: { min: -5, max: 0, label: 'Mati', isExclusiveRank: false },
};

export const PAYMENT_DURATION_MS = 24 * 60 * 60 * 1000; // 1 hari (24 jam)

export function clampPointValue(key: ScorePresetKey, val: number): number {
  const range = POINT_RANGES[key];
  const n = Math.trunc(Number(val));
  if (!Number.isFinite(n)) return range.min;
  return Math.max(range.min, Math.min(range.max, n));
}

export function clampMaxPlayers(val: number): number {
  const n = Math.round(Number(val) / 5) * 5;
  if (!Number.isFinite(n)) return 40;
  return Math.max(5, Math.min(1000, n));
}

export function extractTeamFromName(rawName: string): {
  fullName: string;
  team: string;
} {
  const cleaned = rawName.trim();
  const match = cleaned.match(/\(([^)]+)\)\s*$/);
  if (match && match[1].trim()) {
    return {
      fullName: cleaned,
      team: match[1].trim().toUpperCase(),
    };
  }
  return {
    fullName: cleaned,
    team: 'INDEPENDEN',
  };
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('62')) {
    return digits;
  }
  return digits;
}

export function buildWhatsappGroupInviteUrl(
  whatsapp: string,
  groupLink: string,
  playerName: string
): string {
  const normalized = normalizeWhatsappNumber(whatsapp);
  const text = `Halo ${playerName}, registrasi Anda pada Turnamen Kartu Song telah DISETUJUI oleh panitia! Silakan bergabung ke Grup WhatsApp resmi melalui tautan berikut: ${groupLink}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function formatPaymentCountdown(
  expiresAtMs: number,
  nowMs: number = Date.now()
): { expired: boolean; label: string } {
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) {
    return { expired: true, label: 'Kedaluwarsa (Dibatalkan)' };
  }
  const totalSec = Math.floor(diff / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    expired: false,
    label: `${pad(hours)}:${pad(mins)}:${pad(secs)}`,
  };
}

export function buildDefaultBankAccounts(): BankAccount[] {
  return [
    {
      id: 'bank-1',
      bankName: 'BCA',
      accountNumber: '7890 1234 5678',
      accountHolder: 'NNC ARENA',
    },
    {
      id: 'bank-2',
      bankName: 'BRI',
      accountNumber: '0042 0100 8899 530',
      accountHolder: 'NNC ARENA',
    },
    {
      id: 'bank-3',
      bankName: 'MANDIRI',
      accountNumber: '1320 0987 6543 2',
      accountHolder: 'NNC ARENA',
    },
    {
      id: 'bank-4',
      bankName: 'BNI',
      accountNumber: '0456 7891 23',
      accountHolder: 'NNC ARENA',
    },
    {
      id: 'bank-5',
      bankName: 'Dana',
      accountNumber: '0812 8899 7766',
      accountHolder: 'NNC ARENA',
    },
  ];
}

export function buildDefaultParticipants(nowMs: number = Date.now()): Participant[] {
  const seeds: Array<[string, string]> = [
    ['Ricky (NNC)', '081345678901'],
    ['Andre (BMT)', '081233445566'],
    ['Dedy (KMC)', '082177889900'],
    ['Iwan (SRC)', '081266774455'],
    ['Adis (G2)', '085233446677'],
    ['Mantiri (SLC)', '081399876655'],
    ['Hayun (RBT)', '081288997766'],
    ['Yuda (BSC)', '082244556677'],
    ['Diana (KMC)', '081377665544'],
    ['Rio (NFC)', '081299001122'],
    ['Erik (NNC)', '081355667788'],
    ['Jerry (BMT)', '081277889911'],
    ['Cakra (SRC)', '085311223344'],
    ['Priska (RBT)', '082133445577'],
    ['Heny (G2)', '081322334455'],
    ['Susanto (KMC)', '081244556688'],
    ['Tanto (NFC)', '085266778899'],
    ['Riko (SLC)', '081388990011'],
    ['Veron (BMT)', '081211223399'],
    ['Ardi (NFC)', '082255667788'],
    ['Adi (NNC)', '081366778800'],
    ['Kadir (SRC)', '081299887766'],
    ['Fery (BSC)', '085277889922'],
    ['Rian (G2)', '082144556699'],
    ['Dika (KMC)', '081311224466'],
    ['Deni (RBT)', '081255667700'],
    ['Agus (NNC)', '085322335577'],
    ['Jeki (KMC)', '082166778811'],
    ['Galang (G2)', '081377889933'],
    ['Fadli (SRC)', '081233557799'],
    ['Doni (BSC)', '085244668800'],
    ['Nando (NFC)', '082277889944'],
    ['Yogi (SLC)', '081399002244'],
    ['Hendra (RBT)', '081266880022'],
    ['Budi (BMT)', '085344556611'],
    ['Fajar (NNC)', '082188990033'],
    ['Anto (KMC)', '081344668822'],
    ['Rama (SLC)', '081277991133'],
    ['Taufik (BSC)', '085211335577'],
    ['Bagas (RBT)', '082233557711'],
  ];

  return seeds.map(([rawName, wa], index) => {
    const parsed = extractTeamFromName(rawName);
    return {
      id: `p-${String(index + 1).padStart(2, '0')}`,
      name: parsed.fullName,
      team: parsed.team,
      whatsapp: wa,
      status: 'approved',
      registeredAtMs: nowMs - (40 - index) * 600_000,
      expiresAtMs: nowMs + PAYMENT_DURATION_MS,
      waGroupInvited: true,
    };
  });
}

export function buildDefaultBracketConfig(): BracketConfig {
  const stages: BracketStageConfig[] = [
    { stageIndex: 0, label: 'R1 - Pengisian', tableCount: 8, qualifiersPerTable: 3 },
    { stageIndex: 1, label: 'R2 - Lanjutan 1', tableCount: 5, qualifiersPerTable: 3 },
    { stageIndex: 2, label: 'R3 - Lanjutan 2', tableCount: 3, qualifiersPerTable: 3 },
    { stageIndex: 3, label: 'R4 - Semifinal', tableCount: 2, qualifiersPerTable: 2 },
    { stageIndex: 4, label: 'Final', tableCount: 1, qualifiersPerTable: 1 },
  ];

  return {
    initialTableCount: 8,
    playersPerTable: 5,
    totalStages: 5,
    stages,
  };
}

export function resizeBracketStages(
  current: BracketConfig,
  newTotalStages: number
): BracketConfig {
  const clamped = Math.max(2, Math.min(8, Math.trunc(newTotalStages)));
  const stages: BracketStageConfig[] = [];
  for (let i = 0; i < clamped; i++) {
    const existing = current.stages[i];
    const isFirst = i === 0;
    const isLast = i === clamped - 1;
    const label = isFirst
      ? 'R1 - Pengisian'
      : isLast
      ? 'Final'
      : i === clamped - 2 && clamped >= 4
      ? `R${i + 1} - Semifinal`
      : `R${i + 1} - Lanjutan ${i}`;
    const defaultTableCount = isFirst
      ? current.initialTableCount
      : isLast
      ? 1
      : Math.max(1, Math.ceil(current.initialTableCount / Math.pow(1.6, i)));
    stages.push({
      stageIndex: i,
      label,
      tableCount: isLast ? 1 : existing ? existing.tableCount : defaultTableCount,
      qualifiersPerTable: isLast
        ? 1
        : existing
        ? existing.qualifiersPerTable
        : Math.max(1, Math.min(3, current.playersPerTable - 1)),
    });
  }
  return {
    ...current,
    totalStages: clamped,
    stages,
  };
}

export function buildDefaultLivescoreSettings(): LivescoreSettings {
  return {
    targetMode: 'rounds',
    targetPoints: 30,
    targetRounds: 6,
    points: {
      juara1: 10,
      juara2: 7,
      juara3: 5,
      juara4: 0,
      juara5: 0,
      clean: 10,
      song: 7,
      mati: -2,
    },
    autoQualifyRanks: [1, 2, 3],
    wildcardEnabled: true,
    wildcardCandidateRanks: [3, 4, 5],
  };
}

export function buildDefaultBranding(): AppBranding {
  return {
    backgroundUrl: ASSET_PATHS.background,
    backgroundOpacity: 0.92,
    logoUrl: ASSET_PATHS.logo,
    logoOpacity: 1,
  };
}

// Deterministic PRNG (Mulberry32) so rolling is reproducible in tests and re-rollable via seed
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Anti-Same-Team Rolling Algorithm:
 * Distributes participants across `tableCount` tables (max `playersPerTable` each)
 * strictly preferring tables that do NOT contain a teammate yet. Only places a
 * teammate in the same table as filler when every open table already has that team.
 */
export function rollTablesAntiSameTeam(
  participants: readonly Pick<Participant, 'id' | 'name' | 'team'>[],
  tableCount: number,
  playersPerTable: number,
  seed: number = Date.now()
): MatchTable[] {
  const safeTableCount = Math.max(1, Math.trunc(tableCount));
  const safePerTable = Math.max(2, Math.trunc(playersPerTable));
  const rng = createRng(seed);

  const tables: MatchTable[] = Array.from({ length: safeTableCount }, (_, idx) => ({
    tableNumber: idx + 1,
    slots: [],
    completed: false,
    currentSubRound: 1,
  }));

  // Group players by team, shuffle within each team, and process largest teams first
  // (largest-team-first maximizes anti-same-team separation across tables)
  const teamBuckets = new Map<string, Array<Pick<Participant, 'id' | 'name' | 'team'>>>();
  for (const p of shuffleWithRng(participants, rng)) {
    const key = (p.team || 'INDEPENDEN').toUpperCase();
    const list = teamBuckets.get(key) ?? [];
    list.push(p);
    teamBuckets.set(key, list);
  }

  const orderedTeams = Array.from(teamBuckets.entries()).sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return rng() - 0.5;
  });

  const capacity = safeTableCount * safePerTable;
  let placed = 0;

  for (const [teamKey, members] of orderedTeams) {
    for (const member of members) {
      if (placed >= capacity) break;

      const openTables = tables.filter((t) => t.slots.length < safePerTable);
      if (openTables.length === 0) break;

      // Priority 1: Open tables with ZERO players from this team (sorted by fewest slots)
      const withoutTeam = openTables.filter(
        (t) => !t.slots.some((s) => s.team.toUpperCase() === teamKey)
      );

      let chosenPool = withoutTeam;
      if (chosenPool.length === 0) {
        // Priority 2 (filler only when all open tables already have this team):
        // pick open tables with the fewest occurrences of this team
        const minTeamCount = Math.min(
          ...openTables.map(
            (t) => t.slots.filter((s) => s.team.toUpperCase() === teamKey).length
          )
        );
        chosenPool = openTables.filter(
          (t) =>
            t.slots.filter((s) => s.team.toUpperCase() === teamKey).length === minTeamCount
        );
      }

      // Balance table fill evenly (pick tables with minimum current slot count)
      const minSlots = Math.min(...chosenPool.map((t) => t.slots.length));
      const balanced = chosenPool.filter((t) => t.slots.length === minSlots);
      const targetTable = balanced[Math.floor(rng() * balanced.length)] ?? balanced[0];

      targetTable.slots.push({
        participantId: member.id,
        name: member.name,
        team: member.team,
        scores: {},
        manualQualified: null,
      });
      placed++;
    }
  }

  return tables;
}

export function getSlotTotalScore(slot: TablePlayerSlot): number {
  return Object.values(slot.scores).reduce((sum, entry) => sum + entry.value, 0);
}

export interface TableRankedRow {
  slot: TablePlayerSlot;
  tableNumber: number;
  totalPoints: number;
  rank: number; // 1..N inside this table
  cleanCount: number;
  songCount: number;
}

export function computeTableLeaderboard(table: MatchTable): TableRankedRow[] {
  const rows: TableRankedRow[] = table.slots.map((slot) => {
    const entries = Object.values(slot.scores);
    const totalPoints = entries.reduce((sum, e) => sum + e.value, 0);
    const cleanCount = entries.filter((e) => e.preset === 'clean').length;
    const songCount = entries.filter((e) => e.preset === 'song').length;
    return {
      slot,
      tableNumber: table.tableNumber,
      totalPoints,
      rank: 1,
      cleanCount,
      songCount,
    };
  });

  rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.cleanCount !== a.cleanCount) return b.cleanCount - a.cleanCount;
    if (b.songCount !== a.songCount) return b.songCount - a.songCount;
    return a.slot.name.localeCompare(b.slot.name);
  });

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export function isTableTargetReached(
  table: MatchTable,
  settings: LivescoreSettings
): boolean {
  if (table.completed) return true;
  if (settings.targetMode === 'points') {
    return table.slots.some((slot) => getSlotTotalScore(slot) >= settings.targetPoints);
  }
  const scoredRounds = new Set<number>();
  for (const slot of table.slots) {
    for (const key of Object.keys(slot.scores)) {
      scoredRounds.add(Number(key));
    }
  }
  return scoredRounds.size >= settings.targetRounds;
}

/**
 * Smart Score Assignment with Automatic Position Swapping:
 * If `targetParticipantId` is assigned an exclusive rank preset (juara1..juara5)
 * that another player `other` in the SAME `subRound` already holds, `other`
 * automatically swaps to `target`'s previous preset (or clears if `target` had none).
 */
export function applyScorePresetWithSwap(
  table: MatchTable,
  subRound: number,
  targetParticipantId: string,
  newPreset: ScorePresetKey | null,
  pointConfig: PointConfig
): MatchTable {
  const targetSlot = table.slots.find((s) => s.participantId === targetParticipantId);
  if (!targetSlot) return table;

  const previousEntry = targetSlot.scores[subRound];
  const isExclusive = newPreset !== null && POINT_RANGES[newPreset].isExclusiveRank;

  const existingHolder =
    isExclusive && newPreset
      ? table.slots.find(
          (s) =>
            s.participantId !== targetParticipantId &&
            s.scores[subRound]?.preset === newPreset
        )
      : undefined;

  const nextSlots: TablePlayerSlot[] = table.slots.map((slot) => {
    if (slot.participantId === targetParticipantId) {
      const nextScores = { ...slot.scores };
      if (newPreset === null) {
        delete nextScores[subRound];
      } else {
        nextScores[subRound] = {
          preset: newPreset,
          value: pointConfig[newPreset],
        };
      }
      return { ...slot, scores: nextScores };
    }

    if (existingHolder && slot.participantId === existingHolder.participantId) {
      const nextScores = { ...slot.scores };
      if (previousEntry) {
        nextScores[subRound] = {
          preset: previousEntry.preset,
          value: pointConfig[previousEntry.preset],
        };
      } else {
        delete nextScores[subRound];
      }
      return { ...slot, scores: nextScores };
    }

    return slot;
  });

  return {
    ...table,
    slots: nextSlots,
  };
}

export interface QualifiedPlayerSummary {
  participantId: string;
  name: string;
  team: string;
  tableNumber: number;
  tableRank: number;
  totalPoints: number;
  qualificationType: 'auto' | 'manual' | 'wildcard' | 'eliminated';
}

export interface RoundQualificationResult {
  players: QualifiedPlayerSummary[];
  autoOrManualQualifiedIds: Set<string>;
  wildcardIds: Set<string>;
  wildcardNeeded: number;
  wildcardCandidates: QualifiedPlayerSummary[];
  totalQualified: number;
  totalParticipants: number;
}

/**
 * Computes auto/manual qualifications and Wildcard auto-fill:
 * Wildcards apply ONLY when `qualifiedCount % playersPerTable !== 0` (to complete
 * the table multiple, e.g. 24 qualified with 5/table -> needs 1 wildcard -> 25).
 * Wildcards are selected strictly by highest total points among non-qualified players.
 */
export function computeRoundQualificationAndWildcards(
  round: TournamentRoundState,
  playersPerTable: number,
  settings: LivescoreSettings,
  qualifiersPerTable: number
): RoundQualificationResult {
  const safePerTable = Math.max(2, Math.trunc(playersPerTable));
  const autoRanks = new Set<number>([1, ...settings.autoQualifyRanks]);

  const allSummaries: QualifiedPlayerSummary[] = [];
  const manuallyDisqualifiedIds = new Set<string>();

  for (const table of round.tables) {
    const ranked = computeTableLeaderboard(table);
    for (const row of ranked) {
      let qualificationType: QualifiedPlayerSummary['qualificationType'] = 'eliminated';

      if (row.slot.manualQualified === true) {
        qualificationType = 'manual';
      } else if (row.slot.manualQualified === false) {
        qualificationType = 'eliminated';
        manuallyDisqualifiedIds.add(row.slot.participantId);
      } else {
        // Automatic rule: Rank 1 always auto; ranks 2..qualifiersPerTable auto if enabled in autoQualifyRanks
        if (row.rank === 1 || (row.rank <= qualifiersPerTable && autoRanks.has(row.rank))) {
          qualificationType = 'auto';
        }
      }

      allSummaries.push({
        participantId: row.slot.participantId,
        name: row.slot.name,
        team: row.slot.team,
        tableNumber: table.tableNumber,
        tableRank: row.rank,
        totalPoints: row.totalPoints,
        qualificationType,
      });
    }
  }

  const autoOrManualQualifiedIds = new Set(
    allSummaries
      .filter((p) => p.qualificationType === 'auto' || p.qualificationType === 'manual')
      .map((p) => p.participantId)
  );

  const baseQualifiedCount = autoOrManualQualifiedIds.size;
  const remainder = baseQualifiedCount % safePerTable;
  const wildcardNeeded =
    settings.wildcardEnabled && baseQualifiedCount > 0 && remainder !== 0
      ? safePerTable - remainder
      : 0;

  // Candidate pool: non-qualified players who were NOT manually marked "Tidak Lolos" by admin
  const nonQualified = allSummaries.filter(
    (p) => p.qualificationType === 'eliminated' && !manuallyDisqualifiedIds.has(p.participantId)
  );
  const preferredRanks = new Set(settings.wildcardCandidateRanks);
  const preferredPool = nonQualified.filter((p) => preferredRanks.has(p.tableRank));
  const candidatePool = (preferredPool.length >= wildcardNeeded ? preferredPool : nonQualified)
    .slice()
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (a.tableRank !== b.tableRank) return a.tableRank - b.tableRank;
      return a.name.localeCompare(b.name);
    });

  const wildcardIds = new Set<string>();
  for (let i = 0; i < Math.min(wildcardNeeded, candidatePool.length); i++) {
    wildcardIds.add(candidatePool[i].participantId);
  }

  const finalPlayers = allSummaries.map((p) =>
    wildcardIds.has(p.participantId)
      ? { ...p, qualificationType: 'wildcard' as const }
      : p
  );

  return {
    players: finalPlayers,
    autoOrManualQualifiedIds,
    wildcardIds,
    wildcardNeeded,
    wildcardCandidates: candidatePool.map((p) =>
      wildcardIds.has(p.participantId)
        ? { ...p, qualificationType: 'wildcard' as const }
        : p
    ),
    totalQualified: baseQualifiedCount + wildcardIds.size,
    totalParticipants: allSummaries.length,
  };
}

export interface RankGroupTable {
  rank: number;
  title: string;
  entries: Array<{
    order: number;
    participantId: string;
    name: string;
    team: string;
    tableNumber: number;
    totalPoints: number;
  }>;
}

/**
 * Produces separate ranked tables for Juara 1, Juara 2, Juara 3, Juara 4, Juara 5
 * across ALL tables in the round, ordered descending by total points.
 */
export function computeRankSummariesAcrossTables(
  round: TournamentRoundState,
  maxRank: number = 5
): RankGroupTable[] {
  const buckets: Map<number, RankGroupTable['entries']> = new Map();
  for (let r = 1; r <= maxRank; r++) {
    buckets.set(r, []);
  }

  for (const table of round.tables) {
    const ranked = computeTableLeaderboard(table);
    for (const row of ranked) {
      if (row.rank >= 1 && row.rank <= maxRank) {
        buckets.get(row.rank)!.push({
          order: 0,
          participantId: row.slot.participantId,
          name: row.slot.name,
          team: row.slot.team,
          tableNumber: table.tableNumber,
          totalPoints: row.totalPoints,
        });
      }
    }
  }

  const result: RankGroupTable[] = [];
  for (let r = 1; r <= maxRank; r++) {
    const sorted = (buckets.get(r) ?? [])
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        return a.name.localeCompare(b.name);
      })
      .map((entry, idx) => ({ ...entry, order: idx + 1 }));

    result.push({
      rank: r,
      title: `Daftar Juara ${r}`,
      entries: sorted,
    });
  }
  return result;
}

export function buildInitialKartuSongState(nowMs: number = Date.now()): KartuSongState {
  const participants = buildDefaultParticipants(nowMs);
  const bracketConfig = buildDefaultBracketConfig();
  const livescoreSettings = buildDefaultLivescoreSettings();

  const initialTables = rollTablesAntiSameTeam(
    participants,
    bracketConfig.stages[0].tableCount,
    bracketConfig.playersPerTable,
    20261126
  );

  // Seed realistic sample scores on Tables 1-3 so Livescore, Juara 1-5 & Wildcard look immediately rich
  const seededTables = initialTables.map((table) => {
    if (table.tableNumber > 3 || table.slots.length < 5) return table;
    let updated = table;
    const sampleRounds: ScorePresetKey[][] = [
      ['juara1', 'juara2', 'juara3', 'juara4', 'mati'],
      ['clean', 'juara2', 'juara3', 'juara4', 'song'],
      ['juara3', 'juara4', 'song', 'juara2', 'juara5'],
    ];
    sampleRounds.forEach((presets, roundIdx) => {
      presets.forEach((preset, slotIdx) => {
        const slot = updated.slots[slotIdx];
        if (slot) {
          updated = applyScorePresetWithSwap(
            updated,
            roundIdx + 1,
            slot.participantId,
            preset,
            livescoreSettings.points
          );
        }
      });
    });
    return {
      ...updated,
      currentSubRound: 3,
      completed: table.tableNumber <= 2,
    };
  });

  const rounds: TournamentRoundState[] = bracketConfig.stages.map((stage, idx) => ({
    stageIndex: stage.stageIndex,
    label: stage.label,
    tables: idx === 0 ? seededTables : [],
    rolled: idx === 0,
    ended: false,
  }));

  const pendingSample: Participant = {
    id: 'reg-sample-pending',
    name: 'Rizal (NNC)',
    team: 'NNC',
    whatsapp: '081399112233',
    status: 'pending',
    registeredAtMs: nowMs - 1_800_000,
    expiresAtMs: nowMs + PAYMENT_DURATION_MS - 1_800_000,
    waGroupInvited: false,
  };

  return {
    seasonTitle: 'TURNAMEN KARTU SONG — SEASON 1',
    maxPlayers: 45,
    whatsappGroupLink: 'https://chat.whatsapp.com/NNCArenaSeason1',
    activeBankCount: 2,
    bankAccounts: buildDefaultBankAccounts(),
    participants: [pendingSample, ...participants],
    bracketConfig,
    activeStageIndex: 0,
    rounds,
    livescoreSettings,
    branding: buildDefaultBranding(),
    adminAccounts: [
      {
        id: 'adm-default-1',
        adminId: 'admin_nnc',
        displayName: 'Panitia Utama',
        passwordHash: simpleSyncHash('admin123', 'tk_salt_2026'),
        role: 'admin',
        active: true,
        createdAtMs: nowMs,
      },
    ],
  };
}

/**
 * Deterministic portable SHA-like hash fallback for synchronous admin credential
 * verification in browser & Node tests without storing plaintext passwords.
 */
export function simpleSyncHash(plain: string, salt: string = 'tk_salt_2026'): string {
  const input = `${salt}::${plain}::${salt.split('').reverse().join('')}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `h256_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Generates a Firestore-safe document ID matching ^[a-zA-Z0-9_\-]+$ (1..128 chars).
 */
export function sanitizeTournamentId(rawName: string, nowMs: number = Date.now()): string {
  const slug = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const suffix = String(nowMs).slice(-6);
  const base = slug || 'turnamen';
  return `trn_${base}_${suffix}`.slice(0, 128);
}

/**
 * Creates a complete isolated TournamentItem ready for immediate management
 * (registration, participants, rolling brackets, livescore, and wildcard).
 */
export function createTournamentItem(
  input: CreateTournamentInput,
  shared: {
    branding?: AppBranding;
    adminAccounts?: ManagedAdminAccount[];
    bankAccounts?: BankAccount[];
    activeBankCount?: number;
  } = {},
  nowMs: number = Date.now()
): TournamentItem {
  const cleanName = input.name.trim().slice(0, 100) || 'Turnamen Kartu Song Baru';
  const maxPlayers = clampMaxPlayers(input.maxPlayers);
  const initialTableCount = Math.max(1, Math.min(25, Math.trunc(input.initialTableCount) || 8));
  const playersPerTable = Math.max(3, Math.min(8, Math.trunc(input.playersPerTable) || 5));
  const totalStages = Math.max(2, Math.min(8, Math.trunc(input.totalStages) || 5));

  const baseBracket: BracketConfig = {
    initialTableCount,
    playersPerTable,
    totalStages,
    stages: [],
  };
  const bracketConfig = resizeBracketStages(baseBracket, totalStages);

  const defaultLivescore = buildDefaultLivescoreSettings();
  const livescoreSettings: LivescoreSettings = {
    ...defaultLivescore,
    targetMode: input.targetMode === 'points' ? 'points' : 'rounds',
    targetPoints: Math.max(10, Math.min(50, Math.round((input.targetPoints || 30) / 5) * 5)),
    targetRounds: Math.max(1, Math.min(20, Math.trunc(input.targetRounds) || 6)),
  };

  const participants: Participant[] = input.seedSampleParticipants
    ? buildDefaultParticipants(nowMs).slice(0, Math.min(40, maxPlayers))
    : [];

  const rounds: TournamentRoundState[] = bracketConfig.stages.map((stage) => ({
    stageIndex: stage.stageIndex,
    label: stage.label,
    tables: [],
    rolled: false,
    ended: false,
  }));

  const state: KartuSongState = {
    seasonTitle: cleanName.toUpperCase(),
    maxPlayers,
    whatsappGroupLink:
      input.whatsappGroupLink.trim() || 'https://chat.whatsapp.com/NNCArenaOfficial',
    activeBankCount: shared.activeBankCount ?? 2,
    bankAccounts: shared.bankAccounts ? shared.bankAccounts.map((b) => ({ ...b })) : buildDefaultBankAccounts(),
    participants,
    bracketConfig,
    activeStageIndex: 0,
    rounds,
    livescoreSettings,
    branding: shared.branding ? { ...shared.branding } : buildDefaultBranding(),
    adminAccounts: shared.adminAccounts
      ? shared.adminAccounts.map((a) => ({ ...a }))
      : [
          {
            id: 'adm-default-1',
            adminId: 'admin_nnc',
            displayName: 'Panitia Utama',
            passwordHash: simpleSyncHash('admin123', 'tk_salt_2026'),
            role: 'admin',
            active: true,
            createdAtMs: nowMs,
          },
        ],
  };

  return {
    id: sanitizeTournamentId(cleanName, nowMs),
    name: cleanName,
    gameType: TOURNAMENT_GAME_TYPES.includes(input.gameType) ? input.gameType : 'Kartu Song',
    scheduledDate: (input.scheduledDate.trim() || '2026-12-20').slice(0, 30),
    prizePool: (input.prizePool.trim() || 'Rp 10.000.000').slice(0, 40),
    location: (input.location.trim() || 'NNC Arena Utama').slice(0, 80),
    entryFee: (input.entryFee.trim() || 'Rp 100.000').slice(0, 40),
    status: input.status,
    createdBy: input.createdBy || 'super_admin',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    state,
  };
}

export function buildInitialMultiTournamentStore(
  nowMs: number = Date.now(),
  migratedState?: KartuSongState
): MultiTournamentStore {
  const season1State = migratedState ?? buildInitialKartuSongState(nowMs);

  const season1: TournamentItem = {
    id: 'season_1',
    name: 'Turnamen Kartu Song — Season 1',
    gameType: 'Kartu Song',
    scheduledDate: '2026-11-30',
    prizePool: 'Rp 15.000.000',
    location: 'NNC Arena Utama',
    entryFee: 'Rp 100.000',
    status: 'ongoing',
    createdBy: 'super_admin',
    createdAtMs: nowMs - 86_400_000,
    updatedAtMs: nowMs,
    state: season1State,
  };

  const season2 = createTournamentItem(
    {
      name: 'Turnamen Kartu Song — Season 2',
      gameType: 'Kartu Song',
      scheduledDate: '2026-12-20',
      prizePool: 'Rp 25.000.000',
      location: 'NNC Arena Grand Hall',
      entryFee: 'Rp 150.000',
      status: 'open',
      maxPlayers: 50,
      initialTableCount: 10,
      playersPerTable: 5,
      totalStages: 5,
      targetMode: 'rounds',
      targetPoints: 30,
      targetRounds: 6,
      whatsappGroupLink: 'https://chat.whatsapp.com/NNCArenaSeason2',
      seedSampleParticipants: false,
      createdBy: 'super_admin',
    },
    {
      branding: season1State.branding,
      adminAccounts: season1State.adminAccounts,
      bankAccounts: season1State.bankAccounts,
      activeBankCount: season1State.activeBankCount,
    },
    nowMs
  );
  season2.id = 'season_2';

  return {
    activeTournamentId: season1.id,
    tournaments: [season1, season2],
  };
}

/**
 * Updates an existing tournament's metadata, capacity, bracket configuration, and
 * livescore targets while preserving existing participants, rolled tables, and scores.
 */
export function updateTournamentItem(
  existing: TournamentItem,
  patch: UpdateTournamentPatch,
  nowMs: number = Date.now()
): TournamentItem {
  const cleanName = patch.name.trim().slice(0, 100) || existing.name;
  const maxPlayers = clampMaxPlayers(patch.maxPlayers);
  const initialTableCount = Math.max(
    1,
    Math.min(25, Math.trunc(patch.initialTableCount) || existing.state.bracketConfig.initialTableCount)
  );
  const playersPerTable = Math.max(
    3,
    Math.min(8, Math.trunc(patch.playersPerTable) || existing.state.bracketConfig.playersPerTable)
  );
  const totalStages = Math.max(
    2,
    Math.min(8, Math.trunc(patch.totalStages) || existing.state.bracketConfig.totalStages)
  );

  const resizedBracket = resizeBracketStages(
    {
      ...existing.state.bracketConfig,
      initialTableCount,
      playersPerTable,
    },
    totalStages
  );
  if (resizedBracket.stages.length > 0) {
    resizedBracket.stages[0] = {
      ...resizedBracket.stages[0],
      tableCount: initialTableCount,
    };
  }

  const nextRounds: TournamentRoundState[] = resizedBracket.stages.map((stage, idx) => {
    const prevRound = existing.state.rounds[idx];
    return prevRound
      ? {
          ...prevRound,
          stageIndex: stage.stageIndex,
          label: stage.label,
        }
      : {
          stageIndex: stage.stageIndex,
          label: stage.label,
          tables: [],
          rolled: false,
          ended: false,
        };
  });

  const nextLivescore: LivescoreSettings = {
    ...existing.state.livescoreSettings,
    targetMode: patch.targetMode === 'points' ? 'points' : 'rounds',
    targetPoints: Math.max(10, Math.min(50, Math.round((patch.targetPoints || 30) / 5) * 5)),
    targetRounds: Math.max(1, Math.min(20, Math.trunc(patch.targetRounds) || 6)),
  };

  return {
    ...existing,
    name: cleanName,
    gameType: TOURNAMENT_GAME_TYPES.includes(patch.gameType)
      ? patch.gameType
      : existing.gameType,
    scheduledDate: (patch.scheduledDate.trim() || existing.scheduledDate).slice(0, 30),
    prizePool: (patch.prizePool.trim() || existing.prizePool).slice(0, 40),
    location: (patch.location.trim() || existing.location).slice(0, 80),
    entryFee: (patch.entryFee.trim() || existing.entryFee).slice(0, 40),
    status: patch.status,
    updatedAtMs: nowMs,
    state: {
      ...existing.state,
      seasonTitle: cleanName.toUpperCase(),
      maxPlayers,
      whatsappGroupLink: patch.whatsappGroupLink.trim().slice(0, 300),
      bracketConfig: resizedBracket,
      rounds: nextRounds,
      activeStageIndex: Math.min(existing.state.activeStageIndex, nextRounds.length - 1),
      livescoreSettings: nextLivescore,
    },
  };
}

/**
 * Safely deletes a tournament from the store (always keeping at least 1 tournament)
 * and switches activeTournamentId to the next available tournament if needed.
 */
export function deleteTournamentFromStore(
  store: MultiTournamentStore,
  tournamentId: string
): MultiTournamentStore {
  if (store.tournaments.length <= 1) return store;
  const remaining = store.tournaments.filter((t) => t.id !== tournamentId);
  if (remaining.length === store.tournaments.length) return store;
  const nextActive =
    store.activeTournamentId === tournamentId ? remaining[0].id : store.activeTournamentId;
  return {
    activeTournamentId: nextActive,
    tournaments: remaining,
  };
}

/**
 * Merges ALL real-time Firestore `public_registrations` documents (regardless of tournamentId)
 * with the active tournament's participants for the Admin verification queue.
 * Pending registrations always appear first, sorted newest-first.
 */
export function mergePublicRegistrationsForAdmin(
  rosterParticipants: Participant[],
  cloudRegistrations: Participant[]
): Participant[] {
  const byId = new Map<string, Participant>();

  for (const p of rosterParticipants) {
    byId.set(p.id, p);
  }

  for (const reg of cloudRegistrations) {
    const existing = byId.get(reg.id);
    if (existing) {
      byId.set(reg.id, {
        ...existing,
        ...reg,
        proofUrl: reg.proofUrl ?? existing.proofUrl,
        tournamentId: reg.tournamentId ?? existing.tournamentId,
        source: 'public_registration',
      });
    } else {
      byId.set(reg.id, {
        ...reg,
        source: 'public_registration',
      });
    }
  }

  const statusOrder: Record<Participant['status'], number> = {
    pending: 0,
    approved: 1,
    rejected: 2,
    expired: 3,
  };

  return Array.from(byId.values()).sort((a, b) => {
    const diff = statusOrder[a.status] - statusOrder[b.status];
    if (diff !== 0) return diff;
    return b.registeredAtMs - a.registeredAtMs;
  });
}

/**
 * Promotes an approved registrant (even from a cross-device or different tournamentId
 * public_registrations document) into the active tournament's REGISTER ROSTER without duplicates.
 */
export function upsertApprovedParticipantInRoster(
  rosterParticipants: Participant[],
  approvedParticipant: Participant
): Participant[] {
  const normalized: Participant = {
    ...approvedParticipant,
    status: 'approved',
    waGroupInvited: true,
  };

  const exists = rosterParticipants.some((p) => p.id === normalized.id);
  if (exists) {
    return rosterParticipants.map((p) => (p.id === normalized.id ? normalized : p));
  }
  return [normalized, ...rosterParticipants];
}

/**
 * Resolves a human-readable tournament label for any tournamentId (including legacy IDs like `season_1`).
 */
export function resolveTournamentLabel(
  tournamentId: string | undefined,
  tournaments: Array<{ id: string; name: string }>,
  activeTournamentName?: string
): string {
  const raw = tournamentId?.trim();
  if (!raw) {
    return activeTournamentName ?? 'Turnamen Aktif';
  }
  const exact = tournaments.find((t) => t.id === raw);
  if (exact) {
    return exact.name;
  }
  const normalizedRaw = raw.toLowerCase().replace(/_/g, '-');
  const fuzzy = tournaments.find((t) => t.id.toLowerCase().replace(/_/g, '-') === normalizedRaw);
  if (fuzzy) {
    return `${fuzzy.name} (${raw})`;
  }
  return raw;
}

