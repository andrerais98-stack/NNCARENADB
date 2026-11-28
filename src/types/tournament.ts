export type BankType =
  | 'BRI'
  | 'BCA'
  | 'MANDIRI'
  | 'BNI'
  | 'BSI'
  | 'CIMB Niaga'
  | 'Dana'
  | 'OVO'
  | 'GoPay'
  | 'Lainnya';

export interface BankAccount {
  id: string;
  bankName: BankType;
  accountNumber: string;
  accountHolder: string;
}

export type ParticipantStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface Participant {
  id: string;
  name: string;
  team: string;
  whatsapp: string;
  status: ParticipantStatus;
  proofUrl?: string;
  tournamentId?: string;
  source?: 'public_registration' | 'roster';
  registeredAtMs: number;
  expiresAtMs: number;
  waGroupInvited?: boolean;
}

export interface BracketStageConfig {
  stageIndex: number;
  label: string;
  tableCount: number;
  qualifiersPerTable: number;
}

export interface BracketConfig {
  initialTableCount: number;
  playersPerTable: number;
  totalStages: number;
  stages: BracketStageConfig[];
}

export type ScorePresetKey =
  | 'juara1'
  | 'juara2'
  | 'juara3'
  | 'juara4'
  | 'juara5'
  | 'clean'
  | 'song'
  | 'mati';

export interface PointConfig {
  juara1: number; // 3..10
  juara2: number; // 1..10
  juara3: number; // 1..10
  juara4: number; // 0..3
  juara5: number; // -2..3
  clean: number;  // 4..20
  song: number;   // 4..20
  mati: number;   // -5..0
}

export interface LivescoreSettings {
  targetMode: 'points' | 'rounds';
  targetPoints: number; // 10..50 step 5
  targetRounds: number; // 1..20
  points: PointConfig;
  autoQualifyRanks: number[]; // Juara 1 always auto; 2..8 toggleable
  wildcardEnabled: boolean;
  wildcardCandidateRanks: number[]; // e.g. [3, 4, 5]
}

export interface RoundScoreEntry {
  preset: ScorePresetKey;
  value: number;
}

export interface TablePlayerSlot {
  participantId: string;
  name: string;
  team: string;
  scores: Record<number, RoundScoreEntry>; // subRound (1..20) -> entry
  manualQualified: boolean | null; // null = follow auto rule, true/false = admin override
}

export interface MatchTable {
  tableNumber: number;
  slots: TablePlayerSlot[];
  completed: boolean;
  currentSubRound: number;
}

export interface TournamentRoundState {
  stageIndex: number;
  label: string;
  tables: MatchTable[];
  rolled: boolean;
  ended: boolean;
}

export interface AppBranding {
  backgroundUrl: string;
  backgroundOpacity: number; // 0.1..1
  logoUrl: string;
  logoOpacity: number; // 0.2..1
}

export interface AdSlot {
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  linkUrl?: string;
  active: boolean;
}

export interface ManagedAdminAccount {
  id: string;
  adminId: string;
  displayName: string;
  passwordHash: string;
  role: 'admin' | 'super_admin';
  active: boolean;
  createdAtMs: number;
}

export interface KartuSongState {
  seasonTitle: string;
  maxPlayers: number; // 5..1000 step 5
  whatsappGroupLink: string;
  activeBankCount: number; // 1..5
  bankAccounts: BankAccount[];
  participants: Participant[];
  bracketConfig: BracketConfig;
  activeStageIndex: number;
  rounds: TournamentRoundState[];
  livescoreSettings: LivescoreSettings;
  branding: AppBranding;
  adminAccounts: ManagedAdminAccount[];
}

export type TournamentGameType =
  | 'Kartu Song'
  | "Texas Hold'em"
  | 'Bridge'
  | 'Remi'
  | 'Capsa Susun'
  | 'Blackjack';

export type TournamentLifecycleStatus = 'open' | 'ongoing' | 'completed';

export interface TournamentItem {
  id: string;
  name: string;
  gameType: TournamentGameType;
  scheduledDate: string;
  prizePool: string;
  location: string;
  entryFee: string;
  status: TournamentLifecycleStatus;
  registeredPlayers?: number;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
  state: KartuSongState;
}

export interface CreateTournamentInput {
  name: string;
  gameType: TournamentGameType;
  scheduledDate: string;
  prizePool: string;
  location: string;
  entryFee: string;
  status: TournamentLifecycleStatus;
  maxPlayers: number;
  initialTableCount: number;
  playersPerTable: number;
  totalStages: number;
  targetMode: 'points' | 'rounds';
  targetPoints: number;
  targetRounds: number;
  whatsappGroupLink: string;
  createdBy: string;
}

export interface UpdateTournamentPatch {
  name: string;
  gameType: TournamentGameType;
  scheduledDate: string;
  prizePool: string;
  location: string;
  entryFee: string;
  status: TournamentLifecycleStatus;
  maxPlayers: number;
  initialTableCount: number;
  playersPerTable: number;
  totalStages: number;
  targetMode: 'points' | 'rounds';
  targetPoints: number;
  targetRounds: number;
  whatsappGroupLink: string;
}

export interface MultiTournamentStore {
  activeTournamentId: string;
  tournaments: TournamentItem[];
}

export type AppSectionId =
  | 'home'
  | 'turnamen'
  | 'registrasi'
  | 'peserta'
  | 'bagan'
  | 'livescore'
  | 'wildcard'
  | 'rekap_juara'
  | 'pengaturan';

export type ScreenOrientationMode = 'auto' | 'landscape' | 'portrait';
