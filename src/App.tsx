import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type { AdminRole, AuthenticatedSession } from './types/auth';
import type {
  AdSlot,
  AppBranding,
  AppSectionId,
  BankAccount,
  BracketConfig,
  CreateTournamentInput,
  KartuSongState,
  LivescoreSettings,
  ManagedAdminAccount,
  MultiTournamentStore,
  Participant,
  ScorePresetKey,
  ScreenOrientationMode,
  TournamentItem,
  TournamentLifecycleStatus,
  UpdateTournamentPatch,
} from './types/tournament';
import {
  canAccessRoleConsole,
  isBootstrappedSuperAdminEmail,
  normalizeUsername,
} from './utils/validation';
import {
  applyScorePresetWithSwap,
  buildDefaultBranding,
  buildEmptyKartuSongState,
  buildInitialMultiTournamentStore,
  clampMaxPlayers,
  computeRoundQualificationAndWildcards,
  createTournamentItem,
  deleteTournamentFromStore,
  extractTeamFromName,
  PAYMENT_DURATION_MS,
  rollTablesAntiSameTeam,
  simpleSyncHash,
  updateTournamentItem,
  upsertApprovedParticipantInRoster,
} from './utils/tournamentEngine';
import { isSafeHttpsImageUrl } from './utils/imgbbUpload';
import { AccessGate } from './components/AccessGate';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { BracketRollingPage } from './components/BracketRollingPage';
import { HomeMenu } from './components/HomeMenu';
import { LivescorePage } from './components/LivescorePage';
import { ParticipantsPage } from './components/ParticipantsPage';
import { RegistrationPage } from './components/RegistrationPage';
import { SettingsPage } from './components/SettingsPage';
import { TournamentCreatePage } from './components/TournamentCreatePage';

function getQueryParam(key: string): string | null {
  try {
    return new URLSearchParams(window.location.search).get(key);
  } catch {
    return null;
  }
}

function loadInitialStore(): MultiTournamentStore {
  return buildInitialMultiTournamentStore();
}

function sanitizeFirestoreMediaUrl(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length >= 1 && trimmed.length <= 2048 && /^(https:\/\/|\/assets\/).+/.test(trimmed)) {
      return trimmed;
    }
  }
  return fallback;
}

function clampOpacity(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(1, Math.max(0.1, raw));
  }
  return fallback;
}

function sanitizeAdSlots(raw: unknown): AdSlot[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: AdSlot[] = [];
  for (const entry of raw.slice(0, 6)) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : `ad-${cleaned.length + 1}`;
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 60) : '';
    if (title.length < 1) continue;
    const subtitle = typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 120) : '';
    const imageUrl = isSafeHttpsImageUrl(obj.imageUrl) ? obj.imageUrl.slice(0, 2048) : undefined;
    const linkUrl =
      typeof obj.linkUrl === 'string' && /^https:\/\/.+/.test(obj.linkUrl.trim())
        ? obj.linkUrl.trim().slice(0, 300)
        : undefined;
    const active = typeof obj.active === 'boolean' ? obj.active : true;
    cleaned.push({
      id,
      title,
      subtitle,
      ...(imageUrl ? { imageUrl } : {}),
      ...(linkUrl ? { linkUrl } : {}),
      active,
    });
  }
  return cleaned;
}

function sanitizeWhatsappForFirestore(raw: string): string {
  const cleaned = raw.replace(/[^0-9+\-\s]/g, '').trim().slice(0, 24);
  if (cleaned.length >= 8) return cleaned;
  return cleaned.padEnd(8, '0');
}

function buildParticipantDocPayload(
  participant: Participant,
  tournamentId: string,
  actorUid: string
): Record<string, unknown> {
  const safeName = participant.name.trim().slice(0, 80);
  const safeTeam = (participant.team || 'INDEPENDEN').trim().slice(0, 60);
  const payload: Record<string, unknown> = {
    id: participant.id,
    name: safeName.length >= 2 ? safeName : `${safeName}_`,
    team: safeTeam,
    whatsapp: sanitizeWhatsappForFirestore(participant.whatsapp),
    status: participant.status,
    tournamentId,
    source: participant.source === 'public_registration' ? 'public_registration' : 'roster',
    registeredAtMs: Math.max(0, Math.trunc(participant.registeredAtMs || Date.now())),
    expiresAtMs: Math.max(1, Math.trunc(participant.expiresAtMs || Date.now() + PAYMENT_DURATION_MS)),
    waGroupInvited: Boolean(participant.waGroupInvited),
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };
  if (isSafeHttpsImageUrl(participant.proofUrl)) {
    payload.proofUrl = participant.proofUrl.slice(0, 2048);
  }
  return payload;
}

function buildTournamentFirestoreFields(tournament: TournamentItem): Record<string, unknown> {
  const defaults = buildDefaultBranding();
  const maxPlayers = clampMaxPlayers(tournament.state.maxPlayers);
  const approvedCount = tournament.state.participants.filter(
    (p) => p.status === 'approved'
  ).length;
  const effectiveRegistered =
    tournament.state.participants.length > 0
      ? approvedCount
      : (tournament.registeredPlayers ?? 0);
  const todayIso = new Date().toISOString().slice(0, 10);

  return {
    name: tournament.name.trim().slice(0, 100),
    gameType: tournament.gameType,
    maxPlayers,
    registeredPlayers: Math.max(0, Math.min(Math.trunc(effectiveRegistered), maxPlayers)),
    prizePool: (tournament.prizePool.trim() || '-').slice(0, 40),
    status: tournament.status,
    scheduledDate: (tournament.scheduledDate.trim() || todayIso).slice(0, 30),
    location: tournament.location.trim().slice(0, 80),
    entryFee: tournament.entryFee.trim().slice(0, 40),
    whatsappGroupLink: tournament.state.whatsappGroupLink.trim().slice(0, 300),
    bankAccounts: tournament.state.bankAccounts.slice(0, 5),
    activeBankCount: Math.max(1, Math.min(5, Math.trunc(tournament.state.activeBankCount || 2))),
    logoUrl: sanitizeFirestoreMediaUrl(tournament.state.branding.logoUrl, defaults.logoUrl),
    backgroundUrl: sanitizeFirestoreMediaUrl(
      tournament.state.branding.backgroundUrl,
      defaults.backgroundUrl
    ),
    logoOpacity: clampOpacity(tournament.state.branding.logoOpacity, defaults.logoOpacity),
    backgroundOpacity: clampOpacity(
      tournament.state.branding.backgroundOpacity,
      defaults.backgroundOpacity
    ),
    bracketConfig: tournament.state.bracketConfig,
    livescoreSettings: tournament.state.livescoreSettings,
  };
}

const VALID_SECTIONS: readonly AppSectionId[] = [
  'home',
  'turnamen',
  'registrasi',
  'peserta',
  'bagan',
  'livescore',
  'wildcard',
  'rekap_juara',
  'pengaturan',
];

function getInitialSection(): AppSectionId {
  const param = getQueryParam('section');
  if (param && VALID_SECTIONS.includes(param as AppSectionId)) {
    return param as AppSectionId;
  }
  return 'home';
}

export default function App() {
  const [selectedRole, setSelectedRole] = useState<AdminRole>('admin');
  const selectedRoleRef = useRef<AdminRole>(selectedRole);
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<AuthenticatedSession | null>(null);
  const [previewActive, setPreviewActive] = useState<boolean>(
    () => getQueryParam('autostart') === '1'
  );
  const [publicMode, setPublicMode] = useState<boolean>(() => getQueryParam('login') !== '1');
  const [activeSection, setActiveSection] = useState<AppSectionId>(getInitialSection);
  const [selectedLivescoreTable, setSelectedLivescoreTable] = useState<number>(1);
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const brandingSyncTimerRef = useRef<number | null>(null);
  const regSettingsSyncTimerRef = useRef<number | null>(null);
  const [orientationMode, setOrientationMode] = useState<ScreenOrientationMode>('auto');
  const orientationModeRef = useRef<ScreenOrientationMode>(orientationMode);
  orientationModeRef.current = orientationMode;
  const [adSlots, setAdSlots] = useState<AdSlot[]>([]);
  const adSlotsRef = useRef<AdSlot[]>(adSlots);
  adSlotsRef.current = adSlots;
  const [managedAdmins, setManagedAdmins] = useState<ManagedAdminAccount[]>([]);
  const managedAdminsRef = useRef<ManagedAdminAccount[]>(managedAdmins);
  managedAdminsRef.current = managedAdmins;
  const [globalBranding, setGlobalBranding] = useState<AppBranding>(buildDefaultBranding);
  const globalBrandingRef = useRef<AppBranding>(globalBranding);
  globalBrandingRef.current = globalBranding;
  const [store, setStore] = useState<MultiTournamentStore>(loadInitialStore);
  const [cloudPublicRegistrations, setCloudPublicRegistrations] = useState<Participant[]>([]);
  const [cloudStatus, setCloudStatus] = useState<string>('Sinkronisasi Cloud Firestore aktif');
  const subcollectionPopulatedRef = useRef<string | null>(null);

  const activeTournament: TournamentItem | null =
    store.tournaments.find((t) => t.id === store.activeTournamentId) ??
    store.tournaments[0] ??
    null;
  const activeTournamentRef = useRef<TournamentItem | null>(activeTournament);
  activeTournamentRef.current = activeTournament;
  const activeTournamentId = activeTournament?.id ?? '';
  const state: KartuSongState = activeTournament
    ? {
        ...activeTournament.state,
        adminAccounts: managedAdmins,
      }
    : buildEmptyKartuSongState(globalBranding, managedAdmins);

  const setState = useCallback(
    (updater: KartuSongState | ((prev: KartuSongState) => KartuSongState)) => {
      setStore((prevStore) => {
        const targetId = prevStore.activeTournamentId;
        return {
          ...prevStore,
          tournaments: prevStore.tournaments.map((trn) => {
            if (trn.id !== targetId) return trn;
            const nextState =
              typeof updater === 'function' ? updater(trn.state) : updater;
            return {
              ...trn,
              updatedAtMs: Date.now(),
              state: nextState,
            };
          }),
        };
      });
    },
    []
  );

  // Automatic 24-hour payment deadline cancellation check across all tournaments
  useEffect(() => {
    const checkExpiry = () => {
      const now = Date.now();
      setStore((prevStore) => {
        const anyExpired = prevStore.tournaments.some((trn) =>
          trn.state.participants.some(
            (p) => p.status === 'pending' && p.expiresAtMs <= now
          )
        );
        if (!anyExpired) return prevStore;
        return {
          ...prevStore,
          tournaments: prevStore.tournaments.map((trn) => ({
            ...trn,
            state: {
              ...trn.state,
              participants: trn.state.participants.map((p) =>
                p.status === 'pending' && p.expiresAtMs <= now
                  ? { ...p, status: 'expired' as const }
                  : p
              ),
            },
          })),
        };
      });
    };
    checkExpiry();
    const interval = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Subscribe to Firestore /app_state/{activeTournamentId} for real-time brackets, livescore, wildcard & champions sync
  useEffect(() => {
    if (previewActive || !activeTournamentId) return;
    const stateDocRef = doc(db, 'app_state', activeTournamentId);
    const unsubscribe = onSnapshot(
      stateDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data?.seasonTitle === 'string' && Array.isArray(data?.rounds)) {
          setStore((prevStore) => ({
            ...prevStore,
            tournaments: prevStore.tournaments.map((trn) => {
              if (trn.id !== activeTournamentId) return trn;
              const useRemoteParticipants =
                Array.isArray(data.participants) &&
                subcollectionPopulatedRef.current !== activeTournamentId;
              const nextParticipants: Participant[] = useRemoteParticipants
                ? (data.participants as Participant[])
                : trn.state.participants;
              const nextRounds = data.rounds as KartuSongState['rounds'];
              const nextStageIdx =
                typeof data.activeStageIndex === 'number' && Number.isFinite(data.activeStageIndex)
                  ? Math.max(0, Math.min(Math.trunc(data.activeStageIndex), Math.max(0, nextRounds.length - 1)))
                  : trn.state.activeStageIndex;

              return {
                ...trn,
                registeredPlayers: nextParticipants.filter((p) => p.status === 'approved').length,
                state: {
                  ...trn.state,
                  seasonTitle: data.seasonTitle,
                  maxPlayers:
                    typeof data.maxPlayers === 'number'
                      ? clampMaxPlayers(data.maxPlayers)
                      : trn.state.maxPlayers,
                  activeStageIndex: nextStageIdx,
                  whatsappGroupLink:
                    typeof data.whatsappGroupLink === 'string'
                      ? data.whatsappGroupLink
                      : trn.state.whatsappGroupLink,
                  bankAccounts: Array.isArray(data.bankAccounts)
                    ? (data.bankAccounts as BankAccount[])
                    : trn.state.bankAccounts,
                  activeBankCount:
                    typeof data.activeBankCount === 'number'
                      ? Math.max(1, Math.min(5, Math.trunc(data.activeBankCount)))
                      : trn.state.activeBankCount,
                  participants: nextParticipants,
                  bracketConfig: data.bracketConfig ?? trn.state.bracketConfig,
                  rounds: nextRounds,
                  livescoreSettings:
                    data.livescoreSettings ?? trn.state.livescoreSettings,
                  branding: data.branding ?? trn.state.branding,
                },
              };
            }),
          }));
          setCloudStatus('Tersinkronisasi real-time dengan Cloud Firestore');
        }
      },
      () => {
        setCloudStatus('Menunggu sinkronisasi Cloud Firestore');
      }
    );
    return () => unsubscribe();
  }, [previewActive, activeTournamentId]);

  // Subscribe to Firestore /tournaments/{activeTournamentId}/participants for real-time official REGISTER ROSTER sync
  useEffect(() => {
    subcollectionPopulatedRef.current = null;
    if (previewActive || !activeTournamentId) return;

    const participantsCol = collection(db, 'tournaments', activeTournamentId, 'participants');
    const unsubscribe = onSnapshot(
      participantsCol,
      (snapshot) => {
        if (snapshot.docs.length === 0 && subcollectionPopulatedRef.current !== activeTournamentId) {
          return;
        }
        subcollectionPopulatedRef.current = activeTournamentId;
        const mapped: Participant[] = [];
        snapshot.docs.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.name !== 'string' || typeof d.whatsapp !== 'string') return;
          const parsed = extractTeamFromName(d.name);
          const team =
            typeof d.team === 'string' && d.team.trim().length > 0
              ? d.team.trim()
              : parsed.team;
          const status: Participant['status'] =
            d.status === 'approved' ||
            d.status === 'rejected' ||
            d.status === 'expired'
              ? d.status
              : 'pending';
          const expiresAtMs =
            typeof d.expiresAtMs === 'number' && Number.isFinite(d.expiresAtMs)
              ? d.expiresAtMs
              : Date.now() + PAYMENT_DURATION_MS;
          const registeredAtMs =
            typeof d.registeredAtMs === 'number' && Number.isFinite(d.registeredAtMs)
              ? d.registeredAtMs
              : Math.max(0, expiresAtMs - PAYMENT_DURATION_MS);

          mapped.push({
            id: docSnap.id,
            name: parsed.fullName,
            team,
            whatsapp: d.whatsapp,
            status,
            proofUrl: isSafeHttpsImageUrl(d.proofUrl) ? d.proofUrl : undefined,
            tournamentId:
              typeof d.tournamentId === 'string' && d.tournamentId.trim()
                ? d.tournamentId.trim()
                : activeTournamentId,
            source: d.source === 'public_registration' ? 'public_registration' : 'roster',
            registeredAtMs,
            expiresAtMs,
            waGroupInvited: typeof d.waGroupInvited === 'boolean' ? d.waGroupInvited : status === 'approved',
          });
        });

        mapped.sort((a, b) => b.registeredAtMs - a.registeredAtMs);

        setStore((prevStore) => ({
          ...prevStore,
          tournaments: prevStore.tournaments.map((trn) =>
            trn.id !== activeTournamentId
              ? trn
              : {
                  ...trn,
                  registeredPlayers: mapped.filter((p) => p.status === 'approved').length,
                  state: {
                    ...trn.state,
                    participants: mapped,
                  },
                }
          ),
        }));
      },
      () => {
        // Keep current roster state if subcollection listener fails
      }
    );

    return () => unsubscribe();
  }, [previewActive, activeTournamentId]);

  // Subscribe to Firestore /app_settings/branding so logo, background, opacity, orientation & adSlots sync in real time
  useEffect(() => {
    if (previewActive) return;
    const brandingDocRef = doc(db, 'app_settings', 'branding');
    const unsubscribe = onSnapshot(
      brandingDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const defaults = buildDefaultBranding();
        if (
          typeof data?.backgroundUrl === 'string' &&
          typeof data?.logoUrl === 'string'
        ) {
          const remoteBranding: AppBranding = {
            backgroundUrl: sanitizeFirestoreMediaUrl(data.backgroundUrl, defaults.backgroundUrl),
            backgroundOpacity: clampOpacity(data.backgroundOpacity, defaults.backgroundOpacity),
            logoUrl: sanitizeFirestoreMediaUrl(data.logoUrl, defaults.logoUrl),
            logoOpacity: clampOpacity(data.logoOpacity, defaults.logoOpacity),
          };
          setGlobalBranding(remoteBranding);
          setStore((prevStore) => ({
            ...prevStore,
            tournaments: prevStore.tournaments.map((trn) => ({
              ...trn,
              state: {
                ...trn.state,
                branding: remoteBranding,
              },
            })),
          }));
        }
        if (
          data?.orientationMode === 'auto' ||
          data?.orientationMode === 'landscape' ||
          data?.orientationMode === 'portrait'
        ) {
          setOrientationMode(data.orientationMode);
        }
        if (Array.isArray(data?.adSlots)) {
          setAdSlots(sanitizeAdSlots(data.adSlots));
        }
      },
      () => {
        // Ignore if /app_settings/branding has not been initialized yet
      }
    );
    return () => unsubscribe();
  }, [previewActive]);

  // Subscribe to Firestore /managed_admins for verified Super Admin (no hardcoded admin accounts)
  useEffect(() => {
    if (previewActive || !authReady || !auth.currentUser) {
      setManagedAdmins([]);
      return;
    }
    const fbUser = auth.currentUser;
    const isBootSuper = isBootstrappedSuperAdminEmail(
      (fbUser.email ?? '').toLowerCase(),
      fbUser.emailVerified
    );
    if (!isBootSuper) {
      setManagedAdmins([]);
      return;
    }

    const unsubscribe = onSnapshot(
      collection(db, 'managed_admins'),
      (snapshot) => {
        const list: ManagedAdminAccount[] = [];
        snapshot.docs.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.adminId !== 'string' || typeof d.passwordHash !== 'string') return;
          list.push({
            id: docSnap.id,
            adminId: d.adminId,
            displayName: typeof d.displayName === 'string' ? d.displayName : d.adminId,
            passwordHash: d.passwordHash,
            role: d.role === 'super_admin' ? 'super_admin' : 'admin',
            active: typeof d.active === 'boolean' ? d.active : true,
            createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setManagedAdmins(list);
      },
      () => {
        // Ignore if managed_admins has not been initialized yet
      }
    );

    return () => unsubscribe();
  }, [previewActive, authReady, session?.verifiedRole]);

  // Subscribe to ALL Firestore /public_registrations in real time without strict tournamentId filtering
  useEffect(() => {
    if (previewActive || !authReady || !auth.currentUser) {
      setCloudPublicRegistrations([]);
      return;
    }
    const fbUser = auth.currentUser;
    const isBootSuper = isBootstrappedSuperAdminEmail(
      (fbUser.email ?? '').toLowerCase(),
      fbUser.emailVerified
    );
    if (!isBootSuper) {
      setCloudPublicRegistrations([]);
      return;
    }

    const unsubscribe = onSnapshot(
      collection(db, 'public_registrations'),
      (snapshot) => {
        const mapped: Participant[] = [];
        snapshot.docs.forEach((docSnap) => {
          const d = docSnap.data();
          if (typeof d.name !== 'string' || typeof d.whatsapp !== 'string') return;
          const parsed = extractTeamFromName(d.name);
          const team =
            typeof d.team === 'string' && d.team.trim().length > 0
              ? d.team.trim()
              : parsed.team;
          const remoteProof = isSafeHttpsImageUrl(d.proofUrl) ? d.proofUrl : undefined;
          const rawTournamentId =
            typeof d.tournamentId === 'string' && d.tournamentId.trim().length > 0
              ? d.tournamentId.trim()
              : undefined;
          const expiresAtMs =
            typeof d.expiresAtMs === 'number' && Number.isFinite(d.expiresAtMs)
              ? d.expiresAtMs
              : Date.now() + PAYMENT_DURATION_MS;
          const createdAtMillis =
            d.createdAt && typeof d.createdAt.toMillis === 'function'
              ? (d.createdAt.toMillis() as number)
              : undefined;
          const registeredAtMs =
            createdAtMillis ??
            (typeof d.registeredAtMs === 'number' && Number.isFinite(d.registeredAtMs)
              ? d.registeredAtMs
              : Math.max(0, expiresAtMs - PAYMENT_DURATION_MS));
          const status: Participant['status'] =
            d.status === 'approved' ||
            d.status === 'rejected' ||
            d.status === 'expired'
              ? d.status
              : 'pending';

          mapped.push({
            id: docSnap.id,
            name: parsed.fullName,
            team,
            whatsapp: d.whatsapp,
            status,
            proofUrl: remoteProof,
            tournamentId: rawTournamentId,
            source: 'public_registration',
            registeredAtMs,
            expiresAtMs,
            waGroupInvited: status === 'approved',
          });
        });

        mapped.sort((a, b) => b.registeredAtMs - a.registeredAtMs);
        setCloudPublicRegistrations(mapped);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'public_registrations');
        } catch {
          // Keep current state if listener fails
        }
      }
    );

    return () => unsubscribe();
  }, [previewActive, authReady, session?.verifiedRole]);

  // Subscribe to Firestore /tournaments in real time for ALL devices (public visitors & admins)
  useEffect(() => {
    if (previewActive) return;

    const unsubscribe = onSnapshot(
      collection(db, 'tournaments'),
      (snapshot) => {
        const defaultBranding = buildDefaultBranding();

        setStore((prevStore) => {
          const prevById = new Map(prevStore.tournaments.map((t) => [t.id, t]));
          const nextList: TournamentItem[] = [];

          snapshot.docs.forEach((docSnap) => {
            const d = docSnap.data();
            if (typeof d.name !== 'string' || d.name.trim().length === 0) return;

            const existing = prevById.get(docSnap.id);
            const fallbackBranding =
              existing?.state.branding ?? globalBrandingRef.current ?? defaultBranding;
            const resolvedBranding: AppBranding = {
              logoUrl: sanitizeFirestoreMediaUrl(d.logoUrl, fallbackBranding.logoUrl),
              backgroundUrl: sanitizeFirestoreMediaUrl(
                d.backgroundUrl,
                fallbackBranding.backgroundUrl
              ),
              logoOpacity: clampOpacity(d.logoOpacity, fallbackBranding.logoOpacity),
              backgroundOpacity: clampOpacity(
                d.backgroundOpacity,
                fallbackBranding.backgroundOpacity
              ),
            };
            const resolvedMaxPlayers =
              typeof d.maxPlayers === 'number'
                ? clampMaxPlayers(d.maxPlayers)
                : existing?.state.maxPlayers ?? 40;
            const resolvedRegisteredPlayers =
              typeof d.registeredPlayers === 'number' && Number.isFinite(d.registeredPlayers)
                ? Math.max(0, Math.min(Math.trunc(d.registeredPlayers), resolvedMaxPlayers))
                : existing?.registeredPlayers ?? 0;
            const resolvedBanks: BankAccount[] = Array.isArray(d.bankAccounts)
              ? (d.bankAccounts as BankAccount[])
              : existing?.state.bankAccounts ?? [];
            const resolvedActiveBankCount =
              typeof d.activeBankCount === 'number' && Number.isFinite(d.activeBankCount)
                ? Math.max(1, Math.min(5, Math.trunc(d.activeBankCount)))
                : existing?.state.activeBankCount ?? 2;
            const resolvedWhatsappLink =
              typeof d.whatsappGroupLink === 'string'
                ? d.whatsappGroupLink
                : existing?.state.whatsappGroupLink ?? '';
            const createdAtMs =
              d.createdAt && typeof d.createdAt.toMillis === 'function'
                ? (d.createdAt.toMillis() as number)
                : existing?.createdAtMs ?? Date.now();
            const updatedAtMs =
              d.updatedAt && typeof d.updatedAt.toMillis === 'function'
                ? (d.updatedAt.toMillis() as number)
                : existing?.updatedAtMs ?? createdAtMs;

            if (existing) {
              const nextBracketConfig: BracketConfig =
                d.bracketConfig && typeof d.bracketConfig === 'object'
                  ? (d.bracketConfig as BracketConfig)
                  : existing.state.bracketConfig;
              const nextLivescoreSettings: LivescoreSettings =
                d.livescoreSettings && typeof d.livescoreSettings === 'object'
                  ? (d.livescoreSettings as LivescoreSettings)
                  : existing.state.livescoreSettings;

              nextList.push({
                ...existing,
                name: d.name,
                gameType: d.gameType ?? existing.gameType,
                prizePool: typeof d.prizePool === 'string' ? d.prizePool : existing.prizePool,
                scheduledDate:
                  typeof d.scheduledDate === 'string' ? d.scheduledDate : existing.scheduledDate,
                location: typeof d.location === 'string' ? d.location : existing.location,
                entryFee: typeof d.entryFee === 'string' ? d.entryFee : existing.entryFee,
                status:
                  d.status === 'open' || d.status === 'ongoing' || d.status === 'completed'
                    ? d.status
                    : existing.status,
                registeredPlayers: resolvedRegisteredPlayers,
                createdBy: typeof d.createdBy === 'string' ? d.createdBy : existing.createdBy,
                createdAtMs,
                updatedAtMs,
                state: {
                  ...existing.state,
                  seasonTitle: d.name.toUpperCase(),
                  maxPlayers: resolvedMaxPlayers,
                  whatsappGroupLink: resolvedWhatsappLink,
                  bankAccounts: resolvedBanks,
                  activeBankCount: resolvedActiveBankCount,
                  branding: resolvedBranding,
                  bracketConfig: nextBracketConfig,
                  livescoreSettings: nextLivescoreSettings,
                },
              });
            } else {
              const docBracket =
                d.bracketConfig && typeof d.bracketConfig === 'object'
                  ? (d.bracketConfig as BracketConfig)
                  : undefined;
              const docLivescore =
                d.livescoreSettings && typeof d.livescoreSettings === 'object'
                  ? (d.livescoreSettings as LivescoreSettings)
                  : undefined;

              const created = createTournamentItem(
                {
                  name: d.name,
                  gameType: d.gameType ?? 'Kartu Song',
                  scheduledDate:
                    typeof d.scheduledDate === 'string' ? d.scheduledDate : '',
                  prizePool:
                    typeof d.prizePool === 'string' ? d.prizePool : '-',
                  location:
                    typeof d.location === 'string' ? d.location : '',
                  entryFee: typeof d.entryFee === 'string' ? d.entryFee : '',
                  status:
                    d.status === 'open' || d.status === 'ongoing' || d.status === 'completed'
                      ? d.status
                      : 'open',
                  maxPlayers: resolvedMaxPlayers,
                  initialTableCount: docBracket?.initialTableCount ?? 8,
                  playersPerTable: docBracket?.playersPerTable ?? 5,
                  totalStages: docBracket?.totalStages ?? 5,
                  targetMode: docLivescore?.targetMode ?? 'rounds',
                  targetPoints: docLivescore?.targetPoints ?? 30,
                  targetRounds: docLivescore?.targetRounds ?? 6,
                  whatsappGroupLink: resolvedWhatsappLink,
                  createdBy: typeof d.createdBy === 'string' ? d.createdBy : 'super_admin',
                },
                {
                  branding: resolvedBranding,
                  bankAccounts: resolvedBanks,
                  activeBankCount: resolvedActiveBankCount,
                  adminAccounts: managedAdminsRef.current,
                },
                createdAtMs
              );

              created.id = docSnap.id;
              created.createdAtMs = createdAtMs;
              created.updatedAtMs = updatedAtMs;
              created.registeredPlayers = resolvedRegisteredPlayers;
              if (docBracket) {
                created.state.bracketConfig = docBracket;
                created.state.rounds = docBracket.stages.map((st) => ({
                  stageIndex: st.stageIndex,
                  label: st.label,
                  tables: [],
                  rolled: false,
                  ended: false,
                }));
              }
              if (docLivescore) {
                created.state.livescoreSettings = docLivescore;
              }
              nextList.push(created);
            }
          });

          nextList.sort((a, b) => b.createdAtMs - a.createdAtMs);

          const nextActive = nextList.some((t) => t.id === prevStore.activeTournamentId)
            ? prevStore.activeTournamentId
            : (nextList[0]?.id ?? '');

          return {
            activeTournamentId: nextActive,
            tournaments: nextList,
          };
        });
        setCloudStatus('Tersinkronisasi real-time dengan Cloud Firestore');
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, 'tournaments');
        } catch {
          setCloudStatus('Gagal membaca daftar turnamen dari Cloud Firestore');
        }
      }
    );

    return () => unsubscribe();
  }, [previewActive]);

  const handleSelectRole = (role: AdminRole) => {
    setSelectedRole(role);
    selectedRoleRef.current = role;
  };

  const syncUserAndResolveRole = async (
    fbUser: FirebaseUser,
    requestedRole: AdminRole
  ): Promise<AuthenticatedSession> => {
    const email = (fbUser.email ?? '').toLowerCase();
    const displayName = (fbUser.displayName || 'Administrator').slice(0, 80);
    const username = normalizeUsername(displayName);
    const providerId = fbUser.providerData[0]?.providerId || 'google.com';
    const isBootstrappedSuper = isBootstrappedSuperAdminEmail(email, fbUser.emailVerified);

    let verifiedRole: AdminRole | null = isBootstrappedSuper ? 'super_admin' : null;

    if (fbUser.emailVerified && email) {
      const userDocPath = `users/${fbUser.uid}`;
      try {
        const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
        if (!userSnap.exists()) {
          await setDoc(doc(db, 'users', fbUser.uid), {
            uid: fbUser.uid,
            username,
            displayName,
            email: email.slice(0, 120),
            requestedRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userDocPath);
      }

      const adminDocPath = `admins/${fbUser.uid}`;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        if (adminSnap.exists()) {
          const data = adminSnap.data();
          if (data.active === true && (data.role === 'admin' || data.role === 'super_admin')) {
            verifiedRole = data.role;
          }
        } else if (isBootstrappedSuper) {
          await setDoc(doc(db, 'admins', fbUser.uid), {
            uid: fbUser.uid,
            email: email.slice(0, 120),
            username,
            role: 'super_admin',
            active: true,
            grantedBy: fbUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          verifiedRole = 'super_admin';
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, adminDocPath);
      }

      if (verifiedRole) {
        try {
          await addDoc(collection(db, 'audit_logs'), {
            actorUid: fbUser.uid,
            actorEmail: email.slice(0, 120),
            actorRole: verifiedRole,
            action: 'AUTH_LOGIN',
            target: `Login (${providerId}) — target ${requestedRole}`,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'audit_logs');
        }
      }
    }

    return {
      uid: fbUser.uid,
      email: '', // Never expose Gmail in session UI state
      displayName,
      username,
      emailVerified: fbUser.emailVerified,
      providerId,
      verifiedRole,
      selectedRole: requestedRole,
    };
  };

  useEffect(() => {
    if (previewActive) {
      setSession({
        uid: 'preview-super-admin',
        email: '',
        displayName: 'Super Admin',
        username: 'super_admin',
        emailVerified: true,
        providerId: 'google.com',
        verifiedRole: 'super_admin',
        selectedRole: 'super_admin',
        isPreview: true,
      });
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setSession(null);
        setAuthReady(true);
        return;
      }

      void syncUserAndResolveRole(fbUser, selectedRoleRef.current)
        .then((resolved) => {
          setSession(resolved);
          setPublicMode(false);
          setAuthReady(true);
        })
        .catch(() => {
          setAuthReady(true);
        });
    });

    return () => unsubscribe();
  }, [previewActive]);

  const syncStateToCloud = useCallback(
    async (tournament: TournamentItem) => {
      if (previewActive || !auth.currentUser || !auth.currentUser.emailVerified) {
        setCloudStatus('Login Google Admin untuk sinkronisasi langsung ke Cloud Firestore');
        return;
      }
      const nextState = tournament.state;
      try {
        const sanitizedParticipants = nextState.participants.map((p) => {
          const clean: Record<string, unknown> = {
            id: p.id,
            name: p.name,
            team: p.team,
            whatsapp: p.whatsapp,
            status: p.status,
            registeredAtMs: p.registeredAtMs,
            expiresAtMs: p.expiresAtMs,
            waGroupInvited: Boolean(p.waGroupInvited),
          };
          if (p.proofUrl) clean.proofUrl = p.proofUrl;
          if (p.tournamentId) clean.tournamentId = p.tournamentId;
          if (p.source) clean.source = p.source;
          return clean;
        });

        const payload = {
          seasonTitle: (nextState.seasonTitle.trim() || tournament.name || 'TURNAMEN').slice(0, 100),
          maxPlayers: clampMaxPlayers(nextState.maxPlayers),
          activeStageIndex: Math.max(
            0,
            Math.min(Math.trunc(nextState.activeStageIndex || 0), 10)
          ),
          whatsappGroupLink: nextState.whatsappGroupLink.slice(0, 300),
          bankAccounts: nextState.bankAccounts.slice(0, 5),
          activeBankCount: Math.max(1, Math.min(5, Math.trunc(nextState.activeBankCount || 2))),
          participants: sanitizedParticipants,
          bracketConfig: nextState.bracketConfig,
          rounds: nextState.rounds,
          livescoreSettings: nextState.livescoreSettings,
          branding: nextState.branding,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        };

        if (JSON.stringify(payload).length > 900_000) {
          setCloudStatus('Ukuran data melebihi batas dokumen Firestore.');
          return;
        }

        await setDoc(doc(db, 'app_state', tournament.id), payload);
        setCloudStatus('Tersinkronisasi real-time ke Cloud Firestore');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `app_state/${tournament.id}`);
      }
    },
    [previewActive]
  );

  const persistAppSettings = useCallback(
    async (
      nextBranding: AppBranding,
      nextOrientation: ScreenOrientationMode,
      nextAdSlots: AdSlot[]
    ) => {
      if (previewActive || !auth.currentUser || !auth.currentUser.emailVerified) {
        setCloudStatus('Login Google Admin untuk menyimpan pengaturan tampilan ke Cloud Firestore');
        return;
      }
      const defaults = buildDefaultBranding();
      const safeBranding: AppBranding = {
        backgroundUrl: sanitizeFirestoreMediaUrl(nextBranding.backgroundUrl, defaults.backgroundUrl),
        backgroundOpacity: clampOpacity(nextBranding.backgroundOpacity, defaults.backgroundOpacity),
        logoUrl: sanitizeFirestoreMediaUrl(nextBranding.logoUrl, defaults.logoUrl),
        logoOpacity: clampOpacity(nextBranding.logoOpacity, defaults.logoOpacity),
      };
      const cleanSlots = sanitizeAdSlots(nextAdSlots);
      try {
        await setDoc(doc(db, 'app_settings', 'branding'), {
          backgroundUrl: safeBranding.backgroundUrl,
          backgroundOpacity: safeBranding.backgroundOpacity,
          logoUrl: safeBranding.logoUrl,
          logoOpacity: safeBranding.logoOpacity,
          orientationMode: nextOrientation,
          adSlots: cleanSlots,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        setCloudStatus('Pengaturan tampilan tersinkronisasi ke Cloud Firestore');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'app_settings/branding');
      }
    },
    [previewActive]
  );

  // Admin ID + Password login (checks Firestore managed_admins or Firebase Email/Password)
  const handleAdminIdLogin = async (rawAdminId: string, password: string) => {
    handleSelectRole('admin');
    const normalized = rawAdminId.trim().toLowerCase();
    const hashed = simpleSyncHash(password);

    const matched = managedAdminsRef.current.find(
      (acc) => acc.active && acc.adminId.toLowerCase() === normalized && acc.passwordHash === hashed
    );

    if (matched) {
      const localSession: AuthenticatedSession = {
        uid: matched.id,
        email: '',
        displayName: matched.displayName,
        username: matched.adminId,
        emailVerified: true,
        providerId: 'admin_id',
        verifiedRole: matched.role,
        selectedRole: matched.role,
      };
      setSession(localSession);
      setPublicMode(false);
      return;
    }

    if (normalized.includes('@')) {
      await signInWithEmailAndPassword(auth, normalized, password);
      setPublicMode(false);
      return;
    }

    throw new Error('ID Admin atau password tidak cocok. Gunakan akun Google Admin terdaftar.');
  };

  const handleGoogleLogin = async (role: AdminRole) => {
    handleSelectRole(role);
    await signInWithPopup(auth, googleProvider);
    setPublicMode(false);
  };

  const handleResendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const handleSignOut = async () => {
    setActiveSection('home');
    setPublicMode(true);
    if (previewActive) {
      setPreviewActive(false);
      setSession(null);
      window.history.replaceState({}, '', '/');
      return;
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
    setSession(null);
  };

  // Screen rotation control (persisted to Firestore app_settings/branding when edited by Admin)
  const applyOrientation = (nextMode: ScreenOrientationMode, persistToCloud: boolean = true) => {
    setOrientationMode(nextMode);
    orientationModeRef.current = nextMode;
    try {
      const orientationApi = window.screen?.orientation as
        | { lock?: (o: string) => Promise<void>; unlock?: () => void }
        | undefined;
      if (nextMode === 'auto') {
        orientationApi?.unlock?.();
      } else if (nextMode === 'landscape') {
        void orientationApi?.lock?.('landscape').catch(() => {});
      } else if (nextMode === 'portrait') {
        void orientationApi?.lock?.('portrait').catch(() => {});
      }
    } catch {
      // Orientation lock API not supported in desktop browsers
    }
    if (persistToCloud && !previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void persistAppSettings(globalBrandingRef.current, nextMode, adSlotsRef.current).catch(() => {});
    }
  };

  const cycleOrientation = () => {
    const next: ScreenOrientationMode =
      orientationMode === 'auto'
        ? 'landscape'
        : orientationMode === 'landscape'
        ? 'portrait'
        : 'auto';
    applyOrientation(next, Boolean(auth.currentUser && auth.currentUser.emailVerified));
  };

  // ==================== TOURNAMENT STATE HANDLERS ====================

  const handlePublicRegister = async (input: {
    name: string;
    whatsapp: string;
    proofUrl?: string;
    tournamentId?: string;
  }): Promise<Participant> => {
    const now = Date.now();
    const parsed = extractTeamFromName(input.name);
    const safeProofUrl = isSafeHttpsImageUrl(input.proofUrl)
      ? input.proofUrl.slice(0, 2048)
      : undefined;
    const targetTournamentId =
      input.tournamentId?.trim() || activeTournamentId;

    if (!targetTournamentId) {
      throw new Error('Belum ada turnamen aktif untuk pendaftaran.');
    }

    const created: Participant = {
      id: `reg-${now}-${Math.floor(Math.random() * 1000)}`,
      name: parsed.fullName,
      team: parsed.team,
      whatsapp: input.whatsapp,
      status: 'pending',
      proofUrl: safeProofUrl,
      tournamentId: targetTournamentId,
      source: 'public_registration',
      registeredAtMs: now,
      expiresAtMs: now + PAYMENT_DURATION_MS,
      waGroupInvited: false,
    };

    if (previewActive) {
      setCloudPublicRegistrations((prev) => [created, ...prev]);
      return created;
    }

    // Write directly to Cloud Firestore /public_registrations
    const regPayload: Record<string, unknown> = {
      name: created.name.slice(0, 80),
      team: created.team.slice(0, 60),
      whatsapp: created.whatsapp.slice(0, 24),
      tournamentId: targetTournamentId,
      status: 'pending',
      registeredAtMs: created.registeredAtMs,
      expiresAtMs: created.expiresAtMs,
      createdAt: serverTimestamp(),
    };
    if (safeProofUrl) {
      regPayload.proofUrl = safeProofUrl;
    }

    try {
      await setDoc(doc(db, 'public_registrations', created.id), regPayload);
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `public_registrations/${created.id}`
      );
    }

    return created;
  };

  const commitActiveTournamentState = useCallback(
    (
      updater: (prev: KartuSongState) => KartuSongState,
      options: { syncCloud?: boolean } = { syncCloud: true }
    ): TournamentItem | null => {
      const current = activeTournamentRef.current;
      if (!current) return null;
      const nextState = updater(current.state);
      const approvedCount = nextState.participants.filter((p) => p.status === 'approved').length;
      const nextTournament: TournamentItem = {
        ...current,
        registeredPlayers: Math.min(approvedCount, nextState.maxPlayers),
        updatedAtMs: Date.now(),
        state: nextState,
      };
      activeTournamentRef.current = nextTournament;
      setStore((prevStore) => ({
        ...prevStore,
        tournaments: prevStore.tournaments.map((trn) =>
          trn.id === current.id ? nextTournament : trn
        ),
      }));
      if (options.syncCloud !== false && !previewActive && auth.currentUser && auth.currentUser.emailVerified) {
        void syncStateToCloud(nextTournament).catch(() => {});
      }
      return nextTournament;
    },
    [previewActive, syncStateToCloud]
  );

  const persistActiveTournamentRoster = useCallback(
    async (
      nextParticipants: Participant[],
      nextRounds?: KartuSongState['rounds']
    ) => {
      const current = activeTournamentRef.current;
      if (!current) return;
      const approvedCount = nextParticipants.filter((p) => p.status === 'approved').length;
      const nextTournament: TournamentItem = {
        ...current,
        registeredPlayers: Math.min(approvedCount, current.state.maxPlayers),
        updatedAtMs: Date.now(),
        state: {
          ...current.state,
          participants: nextParticipants,
          rounds: nextRounds ?? current.state.rounds,
        },
      };
      activeTournamentRef.current = nextTournament;
      setState((prev) => ({
        ...prev,
        participants: nextParticipants,
        rounds: nextRounds ?? prev.rounds,
      }));

      if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
        await syncStateToCloud(nextTournament);
        void updateDoc(doc(db, 'tournaments', current.id), {
          registeredPlayers: Math.min(approvedCount, current.state.maxPlayers),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [previewActive, setState, syncStateToCloud]
  );

  const handleAdminAddManual = (input: { name: string; whatsapp: string }) => {
    const current = activeTournamentRef.current;
    if (!current) return;
    const now = Date.now();
    const parsed = extractTeamFromName(input.name);
    const created: Participant = {
      id: `p-${now}-${Math.floor(Math.random() * 1000)}`,
      name: parsed.fullName,
      team: parsed.team,
      whatsapp: input.whatsapp,
      status: 'approved',
      tournamentId: current.id,
      source: 'roster',
      registeredAtMs: now,
      expiresAtMs: now + PAYMENT_DURATION_MS,
      waGroupInvited: true,
    };

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      const uid = auth.currentUser.uid;
      void setDoc(
        doc(db, 'tournaments', current.id, 'participants', created.id),
        buildParticipantDocPayload(created, current.id, uid)
      ).catch((error) => {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `tournaments/${current.id}/participants/${created.id}`
        );
      });
    }

    const nextParticipants = [created, ...current.state.participants];
    void persistActiveTournamentRoster(nextParticipants).catch(() => {});
  };

  const handleApproveParticipant = async (participant: Participant) => {
    const isFromPublicCollection =
      participant.source === 'public_registration' ||
      cloudPublicRegistrations.some((r) => r.id === participant.id);

    // 1. Update status to 'approved' in Firestore /public_registrations/{id}
    if (!previewActive && isFromPublicCollection && auth.currentUser && auth.currentUser.emailVerified) {
      try {
        await updateDoc(doc(db, 'public_registrations', participant.id), {
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `public_registrations/${participant.id}`
        );
      }
    } else if (previewActive && isFromPublicCollection) {
      setCloudPublicRegistrations((prev) =>
        prev.map((r) =>
          r.id === participant.id
            ? { ...r, status: 'approved' as const, waGroupInvited: true }
            : r
        )
      );
    }

    const current = activeTournamentRef.current;
    if (!current) return;

    const approvedRecord: Participant = {
      ...participant,
      status: 'approved',
      tournamentId: current.id,
      waGroupInvited: true,
    };

    // 2. Write directly to /tournaments/{activeTournamentId}/participants/{participantId} for real-time Roster sync
    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      try {
        await setDoc(
          doc(db, 'tournaments', current.id, 'participants', approvedRecord.id),
          buildParticipantDocPayload(approvedRecord, current.id, auth.currentUser.uid)
        );
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `tournaments/${current.id}/participants/${approvedRecord.id}`
        );
      }
    }

    // 3. Immediately promote to active tournament's REGISTER ROSTER and sync to Firestore /app_state/{id}
    const nextParticipants = upsertApprovedParticipantInRoster(
      current.state.participants,
      approvedRecord
    );

    await persistActiveTournamentRoster(nextParticipants);
  };

  const handleRejectParticipant = async (participant: Participant) => {
    const isFromPublicCollection =
      participant.source === 'public_registration' ||
      cloudPublicRegistrations.some((r) => r.id === participant.id);

    if (!previewActive && isFromPublicCollection && auth.currentUser && auth.currentUser.emailVerified) {
      try {
        await updateDoc(doc(db, 'public_registrations', participant.id), {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `public_registrations/${participant.id}`
        );
      }
    } else if (previewActive && isFromPublicCollection) {
      setCloudPublicRegistrations((prev) =>
        prev.map((r) =>
          r.id === participant.id ? { ...r, status: 'rejected' as const } : r
        )
      );
    }

    const current = activeTournamentRef.current;
    if (!current) return;

    const existsInRoster = current.state.participants.some((p) => p.id === participant.id);
    if (existsInRoster) {
      if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
        void deleteDoc(doc(db, 'tournaments', current.id, 'participants', participant.id)).catch(
          () => {}
        );
      }
      const nextParticipants = current.state.participants.map((p) =>
        p.id === participant.id ? { ...p, status: 'rejected' as const } : p
      );
      await persistActiveTournamentRoster(nextParticipants);
    }
  };

  const handleUpdateParticipant = (
    id: string,
    patch: { name: string; whatsapp: string }
  ) => {
    const parsed = extractTeamFromName(patch.name);
    const isFromPublicCollection = cloudPublicRegistrations.some((r) => r.id === id);

    if (!previewActive && isFromPublicCollection && auth.currentUser && auth.currentUser.emailVerified) {
      void updateDoc(doc(db, 'public_registrations', id), {
        name: parsed.fullName.slice(0, 80),
        team: parsed.team.slice(0, 60),
        whatsapp: sanitizeWhatsappForFirestore(patch.whatsapp),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    const current = activeTournamentRef.current;
    if (!current) return;

    const existing = current.state.participants.find((p) => p.id === id);
    if (existing && !previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      const updatedDoc: Participant = {
        ...existing,
        name: parsed.fullName,
        team: parsed.team,
        whatsapp: patch.whatsapp,
      };
      void setDoc(
        doc(db, 'tournaments', current.id, 'participants', id),
        buildParticipantDocPayload(updatedDoc, current.id, auth.currentUser.uid)
      ).catch(() => {});
    }

    const nextParticipants = current.state.participants.map((p) =>
      p.id === id
        ? { ...p, name: parsed.fullName, team: parsed.team, whatsapp: patch.whatsapp }
        : p
    );
    const nextRounds = current.state.rounds.map((r) => ({
      ...r,
      tables: r.tables.map((t) => ({
        ...t,
        slots: t.slots.map((s) =>
          s.participantId === id
            ? { ...s, name: parsed.fullName, team: parsed.team }
            : s
        ),
      })),
    }));

    void persistActiveTournamentRoster(nextParticipants, nextRounds).catch(() => {});
  };

  const handleDeleteParticipant = (id: string) => {
    const isFromPublicCollection = cloudPublicRegistrations.some((r) => r.id === id);

    if (!previewActive && isFromPublicCollection && auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDoc(doc(db, 'public_registrations', id)).catch(() => {});
    } else if (previewActive && isFromPublicCollection) {
      setCloudPublicRegistrations((prev) => prev.filter((r) => r.id !== id));
    }

    const current = activeTournamentRef.current;
    if (!current) return;

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDoc(doc(db, 'tournaments', current.id, 'participants', id)).catch(() => {});
    }

    const nextParticipants = current.state.participants.filter((p) => p.id !== id);
    void persistActiveTournamentRoster(nextParticipants).catch(() => {});
  };

  const handleClearAllParticipants = () => {
    const current = activeTournamentRef.current;
    if (!current) return;

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      current.state.participants.forEach((p) => {
        void deleteDoc(doc(db, 'tournaments', current.id, 'participants', p.id)).catch(() => {});
      });
    }

    void persistActiveTournamentRoster([]).catch(() => {});
  };

  const handleUpdateRegistrationSettings = (patch: {
    maxPlayers?: number;
    whatsappGroupLink?: string;
    activeBankCount?: number;
    bankAccounts?: BankAccount[];
  }) => {
    const current = activeTournamentRef.current;
    if (!current) return;
    const nextMaxPlayers =
      patch.maxPlayers !== undefined
        ? clampMaxPlayers(patch.maxPlayers)
        : current.state.maxPlayers;
    const nextWhatsappLink =
      patch.whatsappGroupLink !== undefined
        ? patch.whatsappGroupLink.slice(0, 300)
        : current.state.whatsappGroupLink;
    const nextActiveBankCount =
      patch.activeBankCount !== undefined
        ? Math.max(1, Math.min(5, Math.trunc(patch.activeBankCount)))
        : current.state.activeBankCount;
    const nextBankAccounts =
      patch.bankAccounts !== undefined
        ? patch.bankAccounts.slice(0, 5)
        : current.state.bankAccounts;

    const nextTournament = commitActiveTournamentState(
      (prev) => ({
        ...prev,
        maxPlayers: nextMaxPlayers,
        whatsappGroupLink: nextWhatsappLink,
        activeBankCount: nextActiveBankCount,
        bankAccounts: nextBankAccounts,
      }),
      { syncCloud: false }
    );

    if (!nextTournament || previewActive || !auth.currentUser || !auth.currentUser.emailVerified) {
      return;
    }

    if (regSettingsSyncTimerRef.current !== null) {
      window.clearTimeout(regSettingsSyncTimerRef.current);
      regSettingsSyncTimerRef.current = null;
    }

    regSettingsSyncTimerRef.current = window.setTimeout(() => {
      regSettingsSyncTimerRef.current = null;
      const latest = activeTournamentRef.current;
      if (!latest || latest.id !== nextTournament.id) return;
      const approvedCount = latest.state.participants.filter(
        (p) => p.status === 'approved'
      ).length;
      void updateDoc(doc(db, 'tournaments', latest.id), {
        maxPlayers: latest.state.maxPlayers,
        registeredPlayers: Math.min(approvedCount, latest.state.maxPlayers),
        whatsappGroupLink: latest.state.whatsappGroupLink,
        activeBankCount: latest.state.activeBankCount,
        bankAccounts: latest.state.bankAccounts.slice(0, 5),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      void syncStateToCloud(latest);
    }, 350);
  };

  const handleUpdateBracketConfig = (nextConfig: BracketConfig) => {
    const updated = commitActiveTournamentState((prev) => {
      const nextRounds = nextConfig.stages.map((st, idx) => {
        const existing = prev.rounds[idx];
        return existing
          ? { ...existing, stageIndex: st.stageIndex, label: st.label }
          : {
              stageIndex: st.stageIndex,
              label: st.label,
              tables: [],
              rolled: false,
              ended: false,
            };
      });
      return {
        ...prev,
        bracketConfig: nextConfig,
        rounds: nextRounds,
        activeStageIndex: Math.min(prev.activeStageIndex, nextRounds.length - 1),
      };
    });

    if (updated && !previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void updateDoc(doc(db, 'tournaments', updated.id), {
        bracketConfig: nextConfig,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleSelectStage = (idx: number) => {
    commitActiveTournamentState(
      (prev) => ({
        ...prev,
        activeStageIndex: Math.max(0, Math.min(idx, Math.max(0, prev.rounds.length - 1))),
      }),
      { syncCloud: Boolean(auth.currentUser && auth.currentUser.emailVerified) }
    );
  };

  const handleRollStage = (stageIndex: number) => {
    commitActiveTournamentState((prev) => {
      const stageCfg = prev.bracketConfig.stages[stageIndex];
      if (!stageCfg) return prev;

      let pool: Array<Pick<Participant, 'id' | 'name' | 'team'>> = [];

      if (stageIndex === 0) {
        pool = prev.participants
          .filter((p) => p.status === 'approved')
          .map((p) => ({ id: p.id, name: p.name, team: p.team }));
      } else {
        const prevRound = prev.rounds[stageIndex - 1];
        const prevCfg = prev.bracketConfig.stages[stageIndex - 1];
        if (prevRound && prevRound.rolled && prevCfg) {
          const qual = computeRoundQualificationAndWildcards(
            prevRound,
            prev.bracketConfig.playersPerTable,
            prev.livescoreSettings,
            prevCfg.qualifiersPerTable
          );
          pool = qual.players
            .filter((p) => p.qualificationType !== 'eliminated')
            .map((p) => ({ id: p.participantId, name: p.name, team: p.team }));
        } else {
          pool = prev.participants
            .filter((p) => p.status === 'approved')
            .map((p) => ({ id: p.id, name: p.name, team: p.team }));
        }
      }

      const rolledTables = rollTablesAntiSameTeam(
        pool,
        stageCfg.tableCount,
        prev.bracketConfig.playersPerTable,
        Date.now() + Math.floor(Math.random() * 100_000)
      );

      return {
        ...prev,
        rounds: prev.rounds.map((r, idx) =>
          idx === stageIndex
            ? { ...r, tables: rolledTables, rolled: true, ended: false }
            : r
        ),
      };
    });
  };

  const handleResetRolling = (stageIndex: number) => {
    commitActiveTournamentState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r, idx) =>
        idx === stageIndex ? { ...r, tables: [], rolled: false, ended: false } : r
      ),
    }));
  };

  const handleTogglePlayerQualified = (
    stageIndex: number,
    tableNumber: number,
    participantId: string,
    nextVal: boolean
  ) => {
    commitActiveTournamentState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r, idx) =>
        idx !== stageIndex
          ? r
          : {
              ...r,
              tables: r.tables.map((t) =>
                t.tableNumber !== tableNumber
                  ? t
                  : {
                      ...t,
                      slots: t.slots.map((s) =>
                        s.participantId === participantId
                          ? { ...s, manualQualified: nextVal }
                          : s
                      ),
                    }
              ),
            }
      ),
    }));
  };

  const handleEndMatchAdvance = (stageIndex: number) => {
    commitActiveTournamentState((prev) => {
      const nextStageIdx = stageIndex + 1;
      const curRound = prev.rounds[stageIndex];
      const curCfg = prev.bracketConfig.stages[stageIndex];
      const nextCfg = prev.bracketConfig.stages[nextStageIdx];
      if (!curRound || !curCfg || !nextCfg) return prev;

      const qual = computeRoundQualificationAndWildcards(
        curRound,
        prev.bracketConfig.playersPerTable,
        prev.livescoreSettings,
        curCfg.qualifiersPerTable
      );

      const advancing = qual.players
        .filter((p) => p.qualificationType !== 'eliminated')
        .map((p) => ({ id: p.participantId, name: p.name, team: p.team }));

      const nextTables = rollTablesAntiSameTeam(
        advancing,
        nextCfg.tableCount,
        prev.bracketConfig.playersPerTable,
        Date.now() + 777
      );

      return {
        ...prev,
        activeStageIndex: nextStageIdx,
        rounds: prev.rounds.map((r, idx) => {
          if (idx === stageIndex) return { ...r, ended: true };
          if (idx === nextStageIdx) {
            return { ...r, tables: nextTables, rolled: true, ended: false };
          }
          return r;
        }),
      };
    });
  };

  const handleAssignScore = (
    stageIndex: number,
    tableNumber: number,
    subRound: number,
    participantId: string,
    preset: ScorePresetKey | null
  ) => {
    commitActiveTournamentState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r, idx) =>
        idx !== stageIndex
          ? r
          : {
              ...r,
              tables: r.tables.map((t) =>
                t.tableNumber !== tableNumber
                  ? t
                  : applyScorePresetWithSwap(
                      t,
                      subRound,
                      participantId,
                      preset,
                      prev.livescoreSettings.points
                    )
              ),
            }
      ),
    }));
  };

  const handleEditTablePlayerName = (
    stageIndex: number,
    tableNumber: number,
    participantId: string,
    newName: string
  ) => {
    const parsed = extractTeamFromName(newName);
    const updated = commitActiveTournamentState((prev) => ({
      ...prev,
      participants: prev.participants.map((p) =>
        p.id === participantId ? { ...p, name: parsed.fullName, team: parsed.team } : p
      ),
      rounds: prev.rounds.map((r, idx) =>
        idx !== stageIndex
          ? r
          : {
              ...r,
              tables: r.tables.map((t) =>
                t.tableNumber !== tableNumber
                  ? t
                  : {
                      ...t,
                      slots: t.slots.map((s) =>
                        s.participantId === participantId
                          ? { ...s, name: parsed.fullName, team: parsed.team }
                          : s
                      ),
                    }
              ),
            }
      ),
    }));

    if (updated && !previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      const targetParticipant = updated.state.participants.find((p) => p.id === participantId);
      if (targetParticipant) {
        void setDoc(
          doc(db, 'tournaments', updated.id, 'participants', participantId),
          buildParticipantDocPayload(targetParticipant, updated.id, auth.currentUser.uid)
        ).catch(() => {});
      }
    }
  };

  const handleToggleTableCompleted = (
    stageIndex: number,
    tableNumber: number,
    completed: boolean
  ) => {
    commitActiveTournamentState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r, idx) =>
        idx !== stageIndex
          ? r
          : {
              ...r,
              tables: r.tables.map((t) =>
                t.tableNumber === tableNumber ? { ...t, completed } : t
              ),
            }
      ),
    }));
  };

  const handleResetTableRound = (
    stageIndex: number,
    tableNumber: number,
    subRound: number
  ) => {
    commitActiveTournamentState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r, idx) =>
        idx !== stageIndex
          ? r
          : {
              ...r,
              tables: r.tables.map((t) =>
                t.tableNumber !== tableNumber
                  ? t
                  : {
                      ...t,
                      slots: t.slots.map((s) => {
                        const nextScores = { ...s.scores };
                        delete nextScores[subRound];
                        return { ...s, scores: nextScores };
                      }),
                    }
              ),
            }
      ),
    }));
  };

  const handleUpdateLivescoreSettings = (nextSettings: LivescoreSettings) => {
    const updated = commitActiveTournamentState((prev) => ({
      ...prev,
      livescoreSettings: nextSettings,
    }));

    if (updated && !previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void updateDoc(doc(db, 'tournaments', updated.id), {
        livescoreSettings: nextSettings,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  // ==================== MULTI-TOURNAMENT MANAGEMENT HANDLERS ====================

  const handleSelectTournament = (tournamentId: string, navigateTo?: AppSectionId) => {
    setStore((prev) => {
      const exists = prev.tournaments.some((t) => t.id === tournamentId);
      if (!exists) return prev;
      return {
        ...prev,
        activeTournamentId: tournamentId,
      };
    });
    setSelectedLivescoreTable(1);
    if (navigateTo) {
      setActiveSection(navigateTo);
    }
  };

  const handleCreateTournament = (input: CreateTournamentInput) => {
    const created = createTournamentItem(input, {
      branding: state.branding,
      adminAccounts: state.adminAccounts,
      bankAccounts: state.bankAccounts,
      activeBankCount: state.activeBankCount,
    });

    setStore((prev) => ({
      activeTournamentId: created.id,
      tournaments: [created, ...prev.tournaments],
    }));
    setSelectedLivescoreTable(1);

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      const uid = auth.currentUser.uid;
      void setDoc(doc(db, 'tournaments', created.id), {
        ...buildTournamentFirestoreFields(created),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, `tournaments/${created.id}`);
      });
      void syncStateToCloud(created);
    }
  };

  const handleLaunchEditTournament = (id: string) => {
    setEditingTournamentId(id);
    setActiveSection('turnamen');
  };

  const handleUpdateTournament = (id: string, patch: UpdateTournamentPatch) => {
    const existing = store.tournaments.find((t) => t.id === id);
    if (!existing) return;
    const updatedItem = updateTournamentItem(existing, patch);

    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => (trn.id === id ? updatedItem : trn)),
    }));

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void updateDoc(doc(db, 'tournaments', id), {
        ...buildTournamentFirestoreFields(updatedItem),
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, `tournaments/${id}`);
      });
      void syncStateToCloud(updatedItem);
    }
  };

  const handleChangeTournamentStatus = (id: string, nextStatus: TournamentLifecycleStatus) => {
    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) =>
        trn.id === id ? { ...trn, status: nextStatus, updatedAtMs: Date.now() } : trn
      ),
    }));

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void updateDoc(doc(db, 'tournaments', id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, `tournaments/${id}`);
      });
    }
  };

  const handleDeleteTournament = (id: string) => {
    if (editingTournamentId === id) {
      setEditingTournamentId(null);
    }

    const target = store.tournaments.find((t) => t.id === id);
    setStore((prev) => deleteTournamentFromStore(prev, id));

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified && session?.verifiedRole) {
      target?.state.participants.forEach((p) => {
        void deleteDoc(doc(db, 'tournaments', id, 'participants', p.id)).catch(() => {});
      });
      void deleteDoc(doc(db, 'tournaments', id)).catch((error) => {
        handleFirestoreError(error, OperationType.DELETE, `tournaments/${id}`);
      });
      void deleteDoc(doc(db, 'app_state', id)).catch(() => {});
    }
  };

  const handleUpdateBranding = async (nextBranding: AppBranding) => {
    const defaults = buildDefaultBranding();
    const safeBranding: AppBranding = {
      backgroundUrl: sanitizeFirestoreMediaUrl(nextBranding.backgroundUrl, defaults.backgroundUrl),
      backgroundOpacity: clampOpacity(nextBranding.backgroundOpacity, defaults.backgroundOpacity),
      logoUrl: sanitizeFirestoreMediaUrl(nextBranding.logoUrl, defaults.logoUrl),
      logoOpacity: clampOpacity(nextBranding.logoOpacity, defaults.logoOpacity),
    };

    const prevBranding = activeTournament ? activeTournament.state.branding : globalBranding;
    const urlChanged =
      safeBranding.backgroundUrl !== prevBranding.backgroundUrl ||
      safeBranding.logoUrl !== prevBranding.logoUrl;

    setGlobalBranding(safeBranding);
    globalBrandingRef.current = safeBranding;

    const updatedActive: TournamentItem | null = activeTournament
      ? {
          ...activeTournament,
          state: {
            ...activeTournament.state,
            branding: safeBranding,
          },
        }
      : null;

    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => ({
        ...trn,
        state: {
          ...trn.state,
          branding: safeBranding,
        },
      })),
    }));

    if (previewActive || !auth.currentUser || !auth.currentUser.emailVerified) {
      setCloudStatus('Login Google Admin untuk menyimpan tampilan ke Cloud Firestore');
      return;
    }

    const persistBranding = async () => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) return;
      await persistAppSettings(safeBranding, orientationModeRef.current, adSlotsRef.current);
      if (updatedActive) {
        void updateDoc(doc(db, 'tournaments', updatedActive.id), {
          logoUrl: safeBranding.logoUrl,
          backgroundUrl: safeBranding.backgroundUrl,
          logoOpacity: safeBranding.logoOpacity,
          backgroundOpacity: safeBranding.backgroundOpacity,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        await syncStateToCloud(updatedActive);
      }
    };

    if (brandingSyncTimerRef.current !== null) {
      window.clearTimeout(brandingSyncTimerRef.current);
      brandingSyncTimerRef.current = null;
    }

    if (urlChanged) {
      await persistBranding();
    } else {
      brandingSyncTimerRef.current = window.setTimeout(() => {
        brandingSyncTimerRef.current = null;
        void persistBranding();
      }, 450);
    }
  };

  const handleUpdateAdSlots = async (nextSlots: AdSlot[]) => {
    const cleanSlots = sanitizeAdSlots(nextSlots);
    setAdSlots(cleanSlots);
    adSlotsRef.current = cleanSlots;
    await persistAppSettings(globalBrandingRef.current, orientationModeRef.current, cleanSlots);
  };

  const handleCreateAdminAccount = (account: ManagedAdminAccount) => {
    setManagedAdmins((prev) => [account, ...prev]);
    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void setDoc(doc(db, 'managed_admins', account.id), {
        id: account.id,
        adminId: account.adminId,
        displayName: account.displayName.slice(0, 80),
        passwordHash: account.passwordHash,
        role: account.role,
        active: account.active,
        createdAtMs: account.createdAtMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, `managed_admins/${account.id}`);
      });
    }
  };

  const handleUpdateAdminAccount = (id: string, patch: Partial<ManagedAdminAccount>) => {
    setManagedAdmins((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );
    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.adminId !== undefined) updatePayload.adminId = patch.adminId;
      if (patch.displayName !== undefined) updatePayload.displayName = patch.displayName.slice(0, 80);
      if (patch.passwordHash !== undefined) updatePayload.passwordHash = patch.passwordHash;
      if (patch.role !== undefined) updatePayload.role = patch.role;
      if (patch.active !== undefined) updatePayload.active = patch.active;

      void updateDoc(doc(db, 'managed_admins', id), updatePayload).catch((error) => {
        handleFirestoreError(error, OperationType.UPDATE, `managed_admins/${id}`);
      });
    }
  };

  const handleDeleteAdminAccount = (id: string) => {
    setManagedAdmins((prev) => prev.filter((a) => a.id !== id));
    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
      void deleteDoc(doc(db, 'managed_admins', id)).catch((error) => {
        handleFirestoreError(error, OperationType.DELETE, `managed_admins/${id}`);
      });
    }
  };

  // ==================== RENDER ROUTING ====================

  if (!authReady && !publicMode) {
    return (
      <div className="min-h-screen bg-[#050811] flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-amber-400" aria-hidden="true" />
        <p className="text-xs tracking-[0.2em] uppercase text-slate-400">
          Memverifikasi Sesi Turnamen...
        </p>
      </div>
    );
  }

  // If unauthenticated and NOT in public portal mode -> show AuthScreen
  if (!session && !publicMode) {
    return (
      <AuthScreen
        selectedRole={selectedRole}
        onSelectRole={handleSelectRole}
        onAdminIdLogin={handleAdminIdLogin}
        onGoogleLogin={handleGoogleLogin}
        onOpenPublicPortal={() => {
          setPublicMode(true);
          setActiveSection('home');
        }}
      />
    );
  }

  // If authenticated via Firebase but lacks verified role access -> show AccessGate
  if (session && !publicMode) {
    const hasAccess =
      session.emailVerified && canAccessRoleConsole(session.selectedRole, session.verifiedRole);

    if (!hasAccess) {
      return (
        <AccessGate
          session={session}
          onResendVerification={handleResendVerification}
          onSwitchToAllowedRole={
            session.verifiedRole === 'admin'
              ? () => {
                  handleSelectRole('admin');
                  setSession((prev) => (prev ? { ...prev, selectedRole: 'admin' } : prev));
                }
              : undefined
          }
          onOpenPublicPortal={() => {
            setPublicMode(true);
            setActiveSection('home');
          }}
          onSignOut={handleSignOut}
        />
      );
    }
  }

  const effectiveSession = publicMode ? null : session;
  const isAdmin = Boolean(effectiveSession?.verifiedRole);
  const approvedCount = state.participants.filter((p) => p.status === 'approved').length;

  // Guard admin-only sections if in public mode
  const safeSection: AppSectionId =
    !isAdmin &&
    (activeSection === 'turnamen' ||
      activeSection === 'peserta' ||
      activeSection === 'pengaturan')
      ? 'registrasi'
      : activeSection;

  if (safeSection === 'home') {
    return (
      <HomeMenu
        session={effectiveSession}
        activeSection={safeSection}
        branding={state.branding}
        adSlots={adSlots}
        orientationMode={orientationMode}
        onCycleOrientation={cycleOrientation}
        onSelectSection={setActiveSection}
        onOpenLogin={() => setPublicMode(false)}
        onSignOut={handleSignOut}
        approvedCount={approvedCount}
        maxPlayers={state.maxPlayers}
        tournaments={store.tournaments}
        activeTournamentId={activeTournamentId}
        onSelectTournament={(id) => handleSelectTournament(id)}
        onEditTournament={isAdmin ? handleLaunchEditTournament : undefined}
        onDeleteTournament={isAdmin ? handleDeleteTournament : undefined}
      />
    );
  }

  const sectionMeta: Record<Exclude<AppSectionId, 'home'>, { title: string; subtitle: string }> = {
    turnamen: {
      title: 'PEMBUATAN & DAFTAR TURNAMEN',
      subtitle: 'Buat Turnamen Baru, Atur Kuota & Jadwal, serta Pilih Turnamen Aktif di Menu',
    },
    registrasi: {
      title: 'REGISTRASI PEMAIN',
      subtitle: isAdmin
        ? 'Persetujuan Pendaftaran, Kuota Maksimal, Rekening Bank & Undangan Grup WhatsApp'
        : 'Pendaftaran Peserta Turnamen Kartu Song, Info Rekening & Daftar Pemain Disetujui',
    },
    peserta: {
      title: 'MANAGE PARTICIPANT',
      subtitle: 'Register Roster Resmi Real-Time, Pencarian Peserta & Kelola Data Pemain',
    },
    bagan: {
      title: 'ROLLING & BAGAN TURNAMEN',
      subtitle: isAdmin
        ? 'Rolling Anti-Satu-Team, Pengaturan Meja & Ronde, Status Lolos serta End Match'
        : 'Hasil Rolling Meja & Bagan Pertandingan Resmi Turnamen Kartu Song',
    },
    livescore: {
      title: 'LIVESCORE TURNAMEN',
      subtitle: isAdmin
        ? 'Penginputan Skor, Highlight Clean/Song, Tukar Posisi Otomatis & Pengaturan Poin'
        : 'Pemantauan Skor Real-Time, Leaderboard Meja & Rekapitulasi Peringkat',
    },
    wildcard: {
      title: 'POINT PENENTU WILDCARD',
      subtitle: 'Klasemen Poin Tertinggi Penentu Peserta Wildcard (Otomatis Bila Meja Belum Kelipatan)',
    },
    rekap_juara: {
      title: 'RANGKUMAN JUARA 1–5',
      subtitle: 'Daftar Terpisah Juara 1, Juara 2, Juara 3, Juara 4, dan Juara 5 Seluruh Meja',
    },
    pengaturan: {
      title: 'PENGATURAN APLIKASI',
      subtitle: 'Kustomisasi Background & Logo (Opacity), Slot Iklan, Rotasi Layar & Manajemen ID Admin',
    },
  };

  const meta = sectionMeta[safeSection];

  return (
    <AppShell
      session={effectiveSession}
      activeSection={safeSection}
      onSelectSection={setActiveSection}
      branding={state.branding}
      orientationMode={orientationMode}
      onCycleOrientation={cycleOrientation}
      title={meta.title}
      subtitle={meta.subtitle}
      tournaments={store.tournaments}
      activeTournamentId={activeTournamentId}
      onSelectTournament={(id) => handleSelectTournament(id)}
      onEditTournament={isAdmin ? handleLaunchEditTournament : undefined}
      onDeleteTournament={isAdmin ? handleDeleteTournament : undefined}
      onOpenLogin={() => setPublicMode(false)}
      onSignOut={handleSignOut}
    >
      {safeSection === 'turnamen' && isAdmin && (
        <TournamentCreatePage
          tournaments={store.tournaments}
          activeTournamentId={activeTournamentId}
          currentActorUid={effectiveSession?.uid ?? 'super_admin'}
          initialEditingId={editingTournamentId}
          onClearInitialEditing={() => setEditingTournamentId(null)}
          onCreateTournament={handleCreateTournament}
          onUpdateTournament={handleUpdateTournament}
          onChangeStatus={handleChangeTournamentStatus}
          onDeleteTournament={handleDeleteTournament}
          onSelectTournament={handleSelectTournament}
        />
      )}

      {safeSection === 'registrasi' && (
        <RegistrationPage
          state={state}
          activeTournamentId={activeTournamentId}
          activeTournamentName={activeTournament?.name ?? 'Belum Ada Turnamen'}
          tournaments={store.tournaments.map((t) => ({ id: t.id, name: t.name }))}
          cloudRegistrations={cloudPublicRegistrations}
          isAdmin={isAdmin}
          onPublicRegister={handlePublicRegister}
          onAdminAddManual={handleAdminAddManual}
          onApproveParticipant={handleApproveParticipant}
          onRejectParticipant={handleRejectParticipant}
          onUpdateParticipant={handleUpdateParticipant}
          onDeleteParticipant={handleDeleteParticipant}
          onUpdateRegistrationSettings={handleUpdateRegistrationSettings}
        />
      )}

      {safeSection === 'peserta' && isAdmin && (
        <ParticipantsPage
          state={state}
          onAddParticipant={handleAdminAddManual}
          onUpdateParticipant={handleUpdateParticipant}
          onDeleteParticipant={handleDeleteParticipant}
          onClearAllParticipants={handleClearAllParticipants}
        />
      )}

      {safeSection === 'bagan' && (
        <BracketRollingPage
          state={state}
          isAdmin={isAdmin}
          onSelectStage={handleSelectStage}
          onUpdateBracketConfig={handleUpdateBracketConfig}
          onRollStage={handleRollStage}
          onResetRolling={handleResetRolling}
          onTogglePlayerQualified={handleTogglePlayerQualified}
          onEndMatchAdvance={handleEndMatchAdvance}
          onOpenTableLivescore={(stageIdx, tableNum) => {
            handleSelectStage(stageIdx);
            setSelectedLivescoreTable(tableNum);
            setActiveSection('livescore');
          }}
        />
      )}

      {(safeSection === 'livescore' ||
        safeSection === 'wildcard' ||
        safeSection === 'rekap_juara') && (
        <LivescorePage
          state={state}
          isAdmin={isAdmin}
          initialViewTab={
            safeSection === 'wildcard'
              ? 'wildcard'
              : safeSection === 'rekap_juara'
              ? 'rekap_juara'
              : 'input'
          }
          initialTableNumber={selectedLivescoreTable}
          onSelectStage={handleSelectStage}
          onAssignScore={handleAssignScore}
          onEditTablePlayerName={handleEditTablePlayerName}
          onToggleTableCompleted={handleToggleTableCompleted}
          onResetTableRound={handleResetTableRound}
          onTogglePlayerQualified={handleTogglePlayerQualified}
          onUpdateLivescoreSettings={handleUpdateLivescoreSettings}
        />
      )}

      {safeSection === 'pengaturan' && effectiveSession && (
        <SettingsPage
          session={effectiveSession}
          state={state}
          orientationMode={orientationMode}
          adSlots={adSlots}
          onSetOrientationMode={(mode) => applyOrientation(mode, true)}
          onUpdateBranding={handleUpdateBranding}
          onUpdateAdSlots={handleUpdateAdSlots}
          onCreateAdminAccount={handleCreateAdminAccount}
          onUpdateAdminAccount={handleUpdateAdminAccount}
          onDeleteAdminAccount={handleDeleteAdminAccount}
          onUpdateSelfDisplayName={(nextName) =>
            setSession((prev) => (prev ? { ...prev, displayName: nextName } : prev))
          }
          onSyncToCloud={async () => {
            if (activeTournament) {
              await syncStateToCloud(activeTournament);
            }
          }}
          cloudStatus={cloudStatus}
        />
      )}
    </AppShell>
  );
}
