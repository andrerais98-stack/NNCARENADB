import type {
  AdminRole,
  TournamentGameType,
  TournamentStatus,
} from '../types/auth';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BOOTSTRAPPED_SUPER_ADMIN_EMAILS: readonly string[] = [
  'andrerais90@gmail.com',
  'andrerais98@gmail.com',
] as const;
export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = BOOTSTRAPPED_SUPER_ADMIN_EMAILS[0];
export const BOOTSTRAPPED_SUPER_ADMIN_USERNAME = 'andrerais90';

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  idMaxLength: 128,
  usernamePattern: /^[a-zA-Z0-9_.-]+$/,
  usernameMinLength: 3,
  usernameMaxLength: 40,
  displayNameMinLength: 1,
  displayNameMaxLength: 80,
  emailMinLength: 5,
  emailMaxLength: 120,
  tournamentNameMinLength: 3,
  tournamentNameMaxLength: 100,
  prizePoolMinLength: 1,
  prizePoolMaxLength: 40,
  scheduledDateMinLength: 4,
  scheduledDateMaxLength: 30,
  maxPlayersMin: 4,
  maxPlayersMax: 512,
  actionMinLength: 3,
  actionMaxLength: 80,
  targetMinLength: 1,
  targetMaxLength: 120,
} as const;

export const ALLOWED_GAME_TYPES: readonly TournamentGameType[] = [
  "Texas Hold'em",
  'Bridge',
  'Remi',
  'Capsa Susun',
  'Blackjack',
] as const;

export const ALLOWED_TOURNAMENT_STATUSES: readonly TournamentStatus[] = [
  'open',
  'ongoing',
  'completed',
] as const;

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  errors: Record<string, string>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, BLUEPRINT_LIMITS.usernameMaxLength);
  if (cleaned.length >= BLUEPRINT_LIMITS.usernameMinLength) {
    return cleaned;
  }
  return `user_${cleaned || 'admin'}`.slice(0, BLUEPRINT_LIMITS.usernameMaxLength);
}

export function resolveLoginIdentifier(rawIdentifier: string): {
  email: string | null;
  error?: string;
} {
  const trimmed = rawIdentifier.trim().toLowerCase();
  if (!trimmed) {
    return { email: null, error: 'Username atau email wajib diisi.' };
  }

  if (trimmed === 'andrerais90') {
    return { email: BOOTSTRAPPED_SUPER_ADMIN_EMAILS[0] };
  }
  if (trimmed === 'andrerais98') {
    return { email: BOOTSTRAPPED_SUPER_ADMIN_EMAILS[1] };
  }

  if (trimmed.includes('@')) {
    if (!EMAIL_REGEX.test(trimmed) || trimmed.length > BLUEPRINT_LIMITS.emailMaxLength) {
      return { email: null, error: 'Format alamat email tidak valid.' };
    }
    return { email: trimmed };
  }

  if (!BLUEPRINT_LIMITS.usernamePattern.test(trimmed) || trimmed.length < BLUEPRINT_LIMITS.usernameMinLength) {
    return {
      email: null,
      error: 'Masukkan ID Admin atau username yang valid (min. 3 karakter).',
    };
  }

  // Fallback for standard handle
  return { email: `${trimmed}@gmail.com` };
}

export function validateLoginForm(
  identifier: string,
  password: string
): ValidationResult<{ email: string; password: string }> {
  const errors: Record<string, string> = {};
  const resolved = resolveLoginIdentifier(identifier);

  if (resolved.error || !resolved.email) {
    errors.identifier = resolved.error || 'Username atau email wajib diisi.';
  }

  if (!password) {
    errors.password = 'Password wajib diisi.';
  } else if (password.length < 6) {
    errors.password = 'Password minimal 6 karakter.';
  } else if (password.length > 128) {
    errors.password = 'Password maksimal 128 karakter.';
  }

  if (Object.keys(errors).length > 0 || !resolved.email) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: { email: resolved.email, password },
    errors: {},
  };
}

export function validateRegisterForm(input: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): ValidationResult<{
  displayName: string;
  username: string;
  email: string;
  password: string;
}> {
  const errors: Record<string, string> = {};
  const displayName = input.displayName.trim();
  const username = input.username.trim().toLowerCase();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (
    displayName.length < BLUEPRINT_LIMITS.displayNameMinLength ||
    displayName.length > BLUEPRINT_LIMITS.displayNameMaxLength
  ) {
    errors.displayName = 'Nama lengkap harus 1–80 karakter.';
  }

  if (
    username.length < BLUEPRINT_LIMITS.usernameMinLength ||
    username.length > BLUEPRINT_LIMITS.usernameMaxLength ||
    !BLUEPRINT_LIMITS.usernamePattern.test(username)
  ) {
    errors.username = 'Username 3–40 karakter (huruf, angka, _, ., -).';
  }

  if (
    email.length < BLUEPRINT_LIMITS.emailMinLength ||
    email.length > BLUEPRINT_LIMITS.emailMaxLength ||
    !EMAIL_REGEX.test(email)
  ) {
    errors.email = 'Masukkan alamat email yang valid.';
  }

  if (!password || password.length < 6) {
    errors.password = 'Password minimal 6 karakter.';
  } else if (password.length > 128) {
    errors.password = 'Password maksimal 128 karakter.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: { displayName, username, email, password },
    errors: {},
  };
}

export function validateTournamentInput(input: {
  name: string;
  gameType: string;
  maxPlayers: number;
  registeredPlayers?: number;
  prizePool: string;
  scheduledDate: string;
  status?: string;
}): ValidationResult<{
  name: string;
  gameType: TournamentGameType;
  maxPlayers: number;
  registeredPlayers: number;
  prizePool: string;
  scheduledDate: string;
  status: TournamentStatus;
}> {
  const errors: Record<string, string> = {};
  const name = input.name.trim().slice(0, BLUEPRINT_LIMITS.tournamentNameMaxLength);
  const prizePool = input.prizePool.trim().slice(0, BLUEPRINT_LIMITS.prizePoolMaxLength);
  const scheduledDate = input.scheduledDate.trim().slice(0, BLUEPRINT_LIMITS.scheduledDateMaxLength);
  const maxPlayers = Math.trunc(Number(input.maxPlayers));
  const registeredPlayers = Math.trunc(Number(input.registeredPlayers ?? 0));
  const status = (input.status ?? 'open') as TournamentStatus;

  if (name.length < BLUEPRINT_LIMITS.tournamentNameMinLength) {
    errors.name = 'Nama turnamen minimal 3 karakter.';
  }

  if (!ALLOWED_GAME_TYPES.includes(input.gameType as TournamentGameType)) {
    errors.gameType = 'Jenis permainan kartu tidak valid.';
  }

  if (
    !Number.isFinite(maxPlayers) ||
    maxPlayers < BLUEPRINT_LIMITS.maxPlayersMin ||
    maxPlayers > BLUEPRINT_LIMITS.maxPlayersMax
  ) {
    errors.maxPlayers = 'Maksimal peserta antara 4 hingga 512 pemain.';
  }

  if (
    !Number.isFinite(registeredPlayers) ||
    registeredPlayers < 0 ||
    registeredPlayers > maxPlayers
  ) {
    errors.registeredPlayers = 'Peserta terdaftar harus antara 0 hingga kapasitas maksimal.';
  }

  if (prizePool.length < BLUEPRINT_LIMITS.prizePoolMinLength) {
    errors.prizePool = 'Total hadiah wajib diisi.';
  }

  if (scheduledDate.length < BLUEPRINT_LIMITS.scheduledDateMinLength) {
    errors.scheduledDate = 'Tanggal jadwal wajib diisi.';
  }

  if (!ALLOWED_TOURNAMENT_STATUSES.includes(status)) {
    errors.status = 'Status turnamen tidak valid.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      gameType: input.gameType as TournamentGameType,
      maxPlayers,
      registeredPlayers,
      prizePool,
      scheduledDate,
      status,
    },
    errors: {},
  };
}

export function validateAdminRecordInput(input: {
  uid: string;
  email: string;
  username: string;
  role: string;
}): ValidationResult<{
  uid: string;
  email: string;
  username: string;
  role: AdminRole;
}> {
  const errors: Record<string, string> = {};
  const uid = input.uid.trim();
  const email = input.email.trim().toLowerCase();
  const username = input.username.trim().toLowerCase();

  if (
    !uid ||
    uid.length > BLUEPRINT_LIMITS.idMaxLength ||
    !BLUEPRINT_LIMITS.idPattern.test(uid)
  ) {
    errors.uid = 'Firebase UID tidak valid (hanya huruf, angka, _, -).';
  }

  if (
    email.length < BLUEPRINT_LIMITS.emailMinLength ||
    email.length > BLUEPRINT_LIMITS.emailMaxLength ||
    !EMAIL_REGEX.test(email)
  ) {
    errors.email = 'Alamat email admin tidak valid.';
  }

  if (
    username.length < BLUEPRINT_LIMITS.usernameMinLength ||
    username.length > BLUEPRINT_LIMITS.usernameMaxLength ||
    !BLUEPRINT_LIMITS.usernamePattern.test(username)
  ) {
    errors.username = 'Username 3–40 karakter (huruf, angka, _, ., -).';
  }

  if (input.role !== 'admin' && input.role !== 'super_admin') {
    errors.role = 'Role harus Admin atau Super Admin.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      uid,
      email,
      username,
      role: input.role as AdminRole,
    },
    errors: {},
  };
}

export function canAccessRoleConsole(
  selectedRole: AdminRole,
  verifiedRole: AdminRole | null
): boolean {
  if (!verifiedRole) {
    return false;
  }
  if (selectedRole === 'super_admin') {
    return verifiedRole === 'super_admin';
  }
  return verifiedRole === 'admin' || verifiedRole === 'super_admin';
}

export function isBootstrappedSuperAdminEmail(
  email: string | null | undefined,
  emailVerified: boolean
): boolean {
  return (
    emailVerified === true &&
    typeof email === 'string' &&
    BOOTSTRAPPED_SUPER_ADMIN_EMAILS.includes(email.toLowerCase())
  );
}

export interface AuthErrorDisplay {
  message: string;
  needsEmailPasswordSetup: boolean;
}

export function mapFirebaseAuthError(error: unknown): AuthErrorDisplay {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'Metode login Email/Password belum diaktifkan di Firebase Console untuk proyek ini. Anda dapat langsung menggunakan tombol "Masuk dengan Google" di bawah atau mengaktifkan provider Email/Password di Firebase Console.',
        needsEmailPasswordSetup: true,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        message: 'Username/email atau password salah. Periksa kembali kredensial Anda.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/invalid-email':
      return {
        message: 'Format email tidak valid.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/email-already-in-use':
      return {
        message: 'Alamat email ini sudah terdaftar. Silakan login atau reset password.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/weak-password':
      return {
        message: 'Password terlalu lemah. Gunakan minimal 6 karakter dengan kombinasi huruf dan angka.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/too-many-requests':
      return {
        message: 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat sebelum mencoba lagi.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/popup-closed-by-user':
      return {
        message: 'Jendela login Google ditutup sebelum proses selesai.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/popup-blocked':
      return {
        message: 'Popup login Google diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.',
        needsEmailPasswordSetup: false,
      };
    case 'auth/network-request-failed':
      return {
        message: 'Koneksi jaringan terganggu. Periksa koneksi internet Anda dan coba lagi.',
        needsEmailPasswordSetup: false,
      };
    default:
      return {
        message:
          error instanceof Error && error.message
            ? `Autentikasi gagal: ${error.message}`
            : 'Terjadi kesalahan saat autentikasi Firebase. Silakan coba kembali.',
        needsEmailPasswordSetup: false,
      };
  }
}
