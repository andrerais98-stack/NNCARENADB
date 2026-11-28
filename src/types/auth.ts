export type AdminRole = 'admin' | 'super_admin';
export type RequestedRole = AdminRole | 'member';
export type AuthViewMode = 'login' | 'reset' | 'register';

export type TournamentGameType =
  | "Texas Hold'em"
  | 'Bridge'
  | 'Remi'
  | 'Capsa Susun'
  | 'Blackjack';

export type TournamentStatus = 'open' | 'ongoing' | 'completed';

export interface UserProfileDoc {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  requestedRole: RequestedRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecordDoc {
  uid: string;
  email: string;
  username: string;
  role: AdminRole;
  active: boolean;
  grantedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TournamentDoc {
  id: string;
  name: string;
  gameType: TournamentGameType;
  maxPlayers: number;
  registeredPlayers: number;
  prizePool: string;
  status: TournamentStatus;
  scheduledDate: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogDoc {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  target: string;
  createdAt?: unknown;
}

export interface AuthenticatedSession {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  emailVerified: boolean;
  providerId: string;
  verifiedRole: AdminRole | null;
  selectedRole: AdminRole;
  isPreview?: boolean;
}
