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
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type { AdminRole, AuthenticatedSession } from './types/auth';
import type {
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
  buildDefaultParticipants,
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

const ROLE_STORAGE_KEY = 'tk_selected_role';
const LOCAL_ADMIN_SESSION_KEY = 'tk_local_admin_session_v1';

function getInitialRole(): AdminRole {
  try {
    const saved = window.sessionStorage.getItem(ROLE_STORAGE_KEY);
    if (saved === 'super_admin' || saved === 'admin') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'admin';
}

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

function loadLocalAdminSession(): AuthenticatedSession | null {
  try {
    const raw = window.sessionStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
    if (raw) {
      return JSON.parse(raw) as AuthenticatedSession;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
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
  const [selectedRole, setSelectedRole] = useState<AdminRole>(getInitialRole);
  const selectedRoleRef = useRef<AdminRole>(selectedRole);
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<AuthenticatedSession | null>(loadLocalAdminSession);
  const [previewActive, setPreviewActive] = useState<boolean>(
    () => getQueryParam('autostart') === '1'
  );
  const [publicMode, setPublicMode] = useState<boolean>(() => getQueryParam('public') === '1');
  const [activeSection, setActiveSection] = useState<AppSectionId>(getInitialSection);
  const [selectedLivescoreTable, setSelectedLivescoreTable] = useState<number>(1);
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const deletedTournamentIdsRef = useRef<Set<string>>(new Set());
  const brandingSyncTimerRef = useRef<number | null>(null);
  const [orientationMode, setOrientationMode] = useState<ScreenOrientationMode>('auto');
  const [store, setStore] = useState<MultiTournamentStore>(loadInitialStore);
  const [cloudPublicRegistrations, setCloudPublicRegistrations] = useState<Participant[]>([]);
  const [cloudStatus, setCloudStatus] = useState<string>('Sinkronisasi Cloud Firestore aktif');

  const activeTournament: TournamentItem =
    store.tournaments.find((t) => t.id === store.activeTournamentId) ?? store.tournaments[0];
  const state = activeTournament.state;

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

  // Subscribe to Firestore /app_state/{activeTournamentId} for real-time public + admin sync
  useEffect(() => {
    if (previewActive) return;
    const stateDocRef = doc(db, 'app_state', activeTournament.id);
    const unsubscribe = onSnapshot(
      stateDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (
          typeof data?.seasonTitle === 'string' &&
          Array.isArray(data?.participants) &&
          Array.isArray(data?.rounds)
        ) {
          setStore((prevStore) => ({
            ...prevStore,
            tournaments: prevStore.tournaments.map((trn) =>
              trn.id !== activeTournament.id
                ? trn
                : {
                    ...trn,
                    state: {
                      ...trn.state,
                      seasonTitle: data.seasonTitle,
                      maxPlayers:
                        typeof data.maxPlayers === 'number'
                          ? clampMaxPlayers(data.maxPlayers)
                          : trn.state.maxPlayers,
                      whatsappGroupLink:
                        typeof data.whatsappGroupLink === 'string'
                          ? data.whatsappGroupLink
                          : trn.state.whatsappGroupLink,
                      bankAccounts: Array.isArray(data.bankAccounts)
                        ? data.bankAccounts
                        : trn.state.bankAccounts,
                      activeBankCount:
                        typeof data.activeBankCount === 'number'
                          ? data.activeBankCount
                          : trn.state.activeBankCount,
                      participants: data.participants,
                      bracketConfig: data.bracketConfig ?? trn.state.bracketConfig,
                      rounds: data.rounds,
                      livescoreSettings:
                        data.livescoreSettings ?? trn.state.livescoreSettings,
                      branding: data.branding ?? trn.state.branding,
                    },
                  }
            ),
          }));
          setCloudStatus('Tersinkronisasi dengan Cloud Firestore');
        }
      },
      () => {
        // Offline or uninitialized document — keep local state seamlessly
        setCloudStatus('Mode lokal (siap sinkron ke Cloud)');
      }
    );
    return () => unsubscribe();
  }, [previewActive, activeTournament.id]);

  // Subscribe to Firestore /app_settings/branding so ImgBB logo & background sync in real time
  useEffect(() => {
    if (previewActive) return;
    const brandingDocRef = doc(db, 'app_settings', 'branding');
    const unsubscribe = onSnapshot(
      brandingDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (
          typeof data?.backgroundUrl === 'string' &&
          typeof data?.logoUrl === 'string'
        ) {
          const remoteBranding: AppBranding = {
            backgroundUrl: data.backgroundUrl,
            backgroundOpacity:
              typeof data.backgroundOpacity === 'number'
                ? Math.min(1, Math.max(0.1, data.backgroundOpacity))
                : 0.9,
            logoUrl: data.logoUrl,
            logoOpacity:
              typeof data.logoOpacity === 'number'
                ? Math.min(1, Math.max(0.1, data.logoOpacity))
                : 1,
          };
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
      },
      () => {
        // Ignore if /app_settings/branding has not been initialized yet
      }
    );
    return () => unsubscribe();
  }, [previewActive]);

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

  // Subscribe to Firestore /tournaments for authenticated admins (Pillar 8 compliant query)
  useEffect(() => {
    if (previewActive || !authReady || !auth.currentUser || !session?.verifiedRole) return;
    const fbUser = auth.currentUser;
    const isBootSuper = isBootstrappedSuperAdminEmail(
      (fbUser.email ?? '').toLowerCase(),
      fbUser.emailVerified
    );
    const trnQuery = isBootSuper
      ? collection(db, 'tournaments')
      : query(collection(db, 'tournaments'), where('createdBy', '==', fbUser.uid));

    const unsubscribe = onSnapshot(
      trnQuery,
      (snapshot) => {
        setStore((prevStore) => {
          const byId = new Map(prevStore.tournaments.map((t) => [t.id, t]));
          const baseShared = prevStore.tournaments[0]?.state;

          // Remove any tournaments deleted remotely in Firestore
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'removed' && byId.size > 1) {
              byId.delete(change.doc.id);
            }
          });

          snapshot.docs.forEach((docSnap) => {
            if (deletedTournamentIdsRef.current.has(docSnap.id)) return;
            const d = docSnap.data();
            if (typeof d.name !== 'string') return;
            const existing = byId.get(docSnap.id);
            if (existing) {
              byId.set(docSnap.id, {
                ...existing,
                name: d.name,
                gameType: d.gameType ?? existing.gameType,
                prizePool: d.prizePool ?? existing.prizePool,
                scheduledDate: d.scheduledDate ?? existing.scheduledDate,
                status: d.status ?? existing.status,
                state: {
                  ...existing.state,
                  seasonTitle: d.name.toUpperCase(),
                  maxPlayers:
                    typeof d.maxPlayers === 'number'
                      ? clampMaxPlayers(d.maxPlayers)
                      : existing.state.maxPlayers,
                },
              });
            } else {
              const created = createTournamentItem(
                {
                  name: d.name,
                  gameType: d.gameType ?? 'Kartu Song',
                  scheduledDate: d.scheduledDate ?? '2026-12-20',
                  prizePool: d.prizePool ?? 'Rp 10.000.000',
                  location: 'NNC Arena Utama',
                  entryFee: 'Rp 100.000',
                  status: d.status ?? 'open',
                  maxPlayers: typeof d.maxPlayers === 'number' ? d.maxPlayers : 40,
                  initialTableCount: 8,
                  playersPerTable: 5,
                  totalStages: 5,
                  targetMode: 'rounds',
                  targetPoints: 30,
                  targetRounds: 6,
                  whatsappGroupLink: baseShared?.whatsappGroupLink ?? '',
                  seedSampleParticipants: false,
                  createdBy: d.createdBy ?? fbUser.uid,
                },
                {
                  branding: baseShared?.branding,
                  adminAccounts: baseShared?.adminAccounts,
                  bankAccounts: baseShared?.bankAccounts,
                  activeBankCount: baseShared?.activeBankCount,
                }
              );
              created.id = docSnap.id;
              byId.set(docSnap.id, created);
            }
          });

          const nextList = Array.from(byId.values());
          if (nextList.length === 0) return prevStore;
          const nextActive = byId.has(prevStore.activeTournamentId)
            ? prevStore.activeTournamentId
            : nextList[0].id;
          return {
            activeTournamentId: nextActive,
            tournaments: nextList,
          };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'tournaments');
      }
    );

    return () => unsubscribe();
  }, [previewActive, authReady, session?.verifiedRole]);

  const handleSelectRole = (role: AdminRole) => {
    setSelectedRole(role);
    selectedRoleRef.current = role;
    try {
      window.sessionStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // Ignore storage access errors
    }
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
        const localAdmin = loadLocalAdminSession();
        setSession(localAdmin);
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
      if (previewActive || !auth.currentUser) {
        setCloudStatus('Tersimpan di perangkat (login Google untuk sinkronisasi Cloud)');
        return;
      }
      const nextState = tournament.state;
      try {
        const serializedSize = JSON.stringify(nextState).length;
        if (serializedSize > 900_000) {
          setCloudStatus('Ukuran gambar terlalu besar untuk Cloud; tersimpan lokal.');
          return;
        }
        await setDoc(doc(db, 'app_state', tournament.id), {
          seasonTitle: nextState.seasonTitle.slice(0, 100),
          maxPlayers: clampMaxPlayers(nextState.maxPlayers),
          whatsappGroupLink: nextState.whatsappGroupLink.slice(0, 300),
          bankAccounts: nextState.bankAccounts,
          activeBankCount: nextState.activeBankCount,
          participants: nextState.participants,
          bracketConfig: nextState.bracketConfig,
          rounds: nextState.rounds,
          livescoreSettings: nextState.livescoreSettings,
          branding: nextState.branding,
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        setCloudStatus('Tersimpan ke Cloud Firestore');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `app_state/${tournament.id}`);
      }
    },
    [previewActive]
  );

  // Admin ID + Password login (checks Super-Admin-created adminAccounts first, then Firebase fallback)
  const handleAdminIdLogin = async (rawAdminId: string, password: string) => {
    handleSelectRole('admin');
    const normalized = rawAdminId.trim().toLowerCase();
    const hashed = simpleSyncHash(password);

    const matched = state.adminAccounts.find(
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
      try {
        window.sessionStorage.setItem(LOCAL_ADMIN_SESSION_KEY, JSON.stringify(localSession));
      } catch {
        // Ignore storage errors
      }
      setSession(localSession);
      setPublicMode(false);
      return;
    }

    if (normalized.includes('@')) {
      await signInWithEmailAndPassword(auth, normalized, password);
      setPublicMode(false);
      return;
    }

    throw new Error('ID Admin atau password tidak cocok. Periksa kembali akun dari Super Admin.');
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
    setPublicMode(false);
    try {
      window.sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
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

  // Screen rotation control
  const applyOrientation = (nextMode: ScreenOrientationMode) => {
    setOrientationMode(nextMode);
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
  };

  const cycleOrientation = () => {
    const next: ScreenOrientationMode =
      orientationMode === 'auto'
        ? 'landscape'
        : orientationMode === 'landscape'
        ? 'portrait'
        : 'auto';
    applyOrientation(next);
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
      input.tournamentId?.trim() || activeTournament.id;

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

    // Write directly to Cloud Firestore /public_registrations (no localStorage dependency)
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

  const persistActiveTournamentRoster = useCallback(
    async (
      nextParticipants: Participant[],
      nextRounds?: KartuSongState['rounds']
    ) => {
      const nextTournament: TournamentItem = {
        ...activeTournament,
        updatedAtMs: Date.now(),
        state: {
          ...activeTournament.state,
          participants: nextParticipants,
          rounds: nextRounds ?? activeTournament.state.rounds,
        },
      };

      setState((prev) => ({
        ...prev,
        participants: nextParticipants,
        rounds: nextRounds ?? prev.rounds,
      }));

      if (!previewActive && auth.currentUser && auth.currentUser.emailVerified) {
        await syncStateToCloud(nextTournament);
      }
    },
    [activeTournament, previewActive, setState, syncStateToCloud]
  );

  const handleAdminAddManual = (input: { name: string; whatsapp: string }) => {
    const now = Date.now();
    const parsed = extractTeamFromName(input.name);
    const created: Participant = {
      id: `p-${now}-${Math.floor(Math.random() * 1000)}`,
      name: parsed.fullName,
      team: parsed.team,
      whatsapp: input.whatsapp,
      status: 'approved',
      tournamentId: activeTournament.id,
      source: 'roster',
      registeredAtMs: now,
      expiresAtMs: now + PAYMENT_DURATION_MS,
      waGroupInvited: true,
    };
    const nextParticipants = [created, ...activeTournament.state.participants];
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

    // 2. Immediately promote to active tournament's REGISTER ROSTER and sync to Firestore /app_state/{id}
    const nextParticipants = upsertApprovedParticipantInRoster(
      activeTournament.state.participants,
      {
        ...participant,
        tournamentId: participant.tournamentId ?? activeTournament.id,
      }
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

    const existsInRoster = activeTournament.state.participants.some(
      (p) => p.id === participant.id
    );
    if (existsInRoster) {
      const nextParticipants = activeTournament.state.participants.map((p) =>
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
        whatsapp: patch.whatsapp.slice(0, 24),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    const nextParticipants = activeTournament.state.participants.map((p) =>
      p.id === id
        ? { ...p, name: parsed.fullName, team: parsed.team, whatsapp: patch.whatsapp }
        : p
    );
    const nextRounds = activeTournament.state.rounds.map((r) => ({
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

    const nextParticipants = activeTournament.state.participants.filter((p) => p.id !== id);
    void persistActiveTournamentRoster(nextParticipants).catch(() => {});
  };

  const handleResetDefaultParticipants = () => {
    const nextParticipants = buildDefaultParticipants();
    void persistActiveTournamentRoster(nextParticipants).catch(() => {});
  };

  const handleUpdateRegistrationSettings = (patch: {
    maxPlayers?: number;
    whatsappGroupLink?: string;
    activeBankCount?: number;
    bankAccounts?: BankAccount[];
  }) => {
    setState((prev) => ({
      ...prev,
      maxPlayers: patch.maxPlayers ?? prev.maxPlayers,
      whatsappGroupLink: patch.whatsappGroupLink ?? prev.whatsappGroupLink,
      activeBankCount: patch.activeBankCount ?? prev.activeBankCount,
      bankAccounts: patch.bankAccounts ?? prev.bankAccounts,
    }));
  };

  const handleUpdateBracketConfig = (nextConfig: BracketConfig) => {
    setState((prev) => {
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
  };

  const handleRollStage = (stageIndex: number) => {
    setState((prev) => {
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
    setState((prev) => ({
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
    setState((prev) => ({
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
    setState((prev) => {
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
    setState((prev) => ({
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
    setState((prev) => ({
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
  };

  const handleToggleTableCompleted = (
    stageIndex: number,
    tableNumber: number,
    completed: boolean
  ) => {
    setState((prev) => ({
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
    setState((prev) => ({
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
    setState((prev) => ({
      ...prev,
      livescoreSettings: nextSettings,
    }));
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
      const approvedCount = created.state.participants.filter(
        (p) => p.status === 'approved'
      ).length;
      void setDoc(doc(db, 'tournaments', created.id), {
        name: created.name.slice(0, 100),
        gameType: created.gameType,
        maxPlayers: created.state.maxPlayers,
        registeredPlayers: Math.min(approvedCount, created.state.maxPlayers),
        prizePool: created.prizePool.slice(0, 40),
        status: created.status,
        scheduledDate: created.scheduledDate.slice(0, 30),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, `tournaments/${created.id}`);
      });
    }
  };

  const handleLaunchEditTournament = (id: string) => {
    setEditingTournamentId(id);
    setActiveSection('turnamen');
  };

  const handleUpdateTournament = (id: string, patch: UpdateTournamentPatch) => {
    let updatedItem: TournamentItem | null = null;

    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => {
        if (trn.id !== id) return trn;
        updatedItem = updateTournamentItem(trn, patch);
        return updatedItem;
      }),
    }));

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified && updatedItem) {
      const itemRef = updatedItem as TournamentItem;
      const nextMax = itemRef.state.maxPlayers;
      const approvedCount = itemRef.state.participants.filter(
        (p) => p.status === 'approved'
      ).length;
      void updateDoc(doc(db, 'tournaments', id), {
        name: itemRef.name,
        gameType: itemRef.gameType,
        maxPlayers: nextMax,
        registeredPlayers: Math.min(approvedCount, nextMax),
        prizePool: itemRef.prizePool,
        status: itemRef.status,
        scheduledDate: itemRef.scheduledDate,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore if tournament exists locally before initial Cloud sync
      });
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
      }).catch(() => {});
    }
  };

  const handleDeleteTournament = (id: string) => {
    deletedTournamentIdsRef.current.add(id);
    if (editingTournamentId === id) {
      setEditingTournamentId(null);
    }

    setStore((prev) => deleteTournamentFromStore(prev, id));

    if (!previewActive && auth.currentUser && auth.currentUser.emailVerified && session?.verifiedRole) {
      void deleteDoc(doc(db, 'tournaments', id)).catch(() => {});
      void deleteDoc(doc(db, 'app_state', id)).catch(() => {});
    }
  };

  const handleUpdateBranding = async (nextBranding: AppBranding) => {
    const urlChanged =
      nextBranding.backgroundUrl !== activeTournament.state.branding.backgroundUrl ||
      nextBranding.logoUrl !== activeTournament.state.branding.logoUrl;

    const updatedActive: TournamentItem = {
      ...activeTournament,
      state: {
        ...activeTournament.state,
        branding: nextBranding,
      },
    };

    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => ({
        ...trn,
        state: {
          ...trn.state,
          branding: nextBranding,
        },
      })),
    }));

    if (previewActive || !auth.currentUser || !auth.currentUser.emailVerified) {
      setCloudStatus('Tampilan diperbarui lokal (login Google untuk simpan ke Cloud Firestore)');
      return;
    }

    const persistBranding = async () => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) return;
      try {
        await setDoc(doc(db, 'app_settings', 'branding'), {
          backgroundUrl: nextBranding.backgroundUrl.slice(0, 2048),
          backgroundOpacity: Math.min(1, Math.max(0.1, nextBranding.backgroundOpacity)),
          logoUrl: nextBranding.logoUrl.slice(0, 2048),
          logoOpacity: Math.min(1, Math.max(0.1, nextBranding.logoOpacity)),
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
        await syncStateToCloud(updatedActive);
        setCloudStatus('URL gambar tampilan tersimpan ke Cloud Firestore');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'app_settings/branding');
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

  const handleCreateAdminAccount = (account: ManagedAdminAccount) => {
    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => ({
        ...trn,
        state: {
          ...trn.state,
          adminAccounts: [...trn.state.adminAccounts, account],
        },
      })),
    }));
  };

  const handleUpdateAdminAccount = (id: string, patch: Partial<ManagedAdminAccount>) => {
    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => ({
        ...trn,
        state: {
          ...trn.state,
          adminAccounts: trn.state.adminAccounts.map((a) =>
            a.id === id ? { ...a, ...patch } : a
          ),
        },
      })),
    }));
  };

  const handleDeleteAdminAccount = (id: string) => {
    setStore((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((trn) => ({
        ...trn,
        state: {
          ...trn.state,
          adminAccounts: trn.state.adminAccounts.filter((a) => a.id !== id),
        },
      })),
    }));
  };

  // ==================== RENDER ROUTING ====================

  if (!authReady) {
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
        orientationMode={orientationMode}
        onCycleOrientation={cycleOrientation}
        onSelectSection={setActiveSection}
        onOpenLogin={() => setPublicMode(false)}
        onSignOut={handleSignOut}
        approvedCount={approvedCount}
        maxPlayers={state.maxPlayers}
        tournaments={store.tournaments}
        activeTournamentId={activeTournament.id}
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
      subtitle: 'Register Roster, Pencarian Peserta, Edit/Hapus Data & Reset Default Participant',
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
      subtitle: 'Kustomisasi Background & Logo (Opacity), Rotasi Layar & Manajemen ID Admin',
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
      activeTournamentId={activeTournament.id}
      onSelectTournament={(id) => handleSelectTournament(id)}
      onEditTournament={isAdmin ? handleLaunchEditTournament : undefined}
      onDeleteTournament={isAdmin ? handleDeleteTournament : undefined}
      onOpenLogin={() => setPublicMode(false)}
      onSignOut={handleSignOut}
    >
      {safeSection === 'turnamen' && isAdmin && (
        <TournamentCreatePage
          tournaments={store.tournaments}
          activeTournamentId={activeTournament.id}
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
          activeTournamentId={activeTournament.id}
          activeTournamentName={activeTournament.name}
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
          onResetDefaultParticipants={handleResetDefaultParticipants}
        />
      )}

      {safeSection === 'bagan' && (
        <BracketRollingPage
          state={state}
          isAdmin={isAdmin}
          onSelectStage={(idx) => setState((prev) => ({ ...prev, activeStageIndex: idx }))}
          onUpdateBracketConfig={handleUpdateBracketConfig}
          onRollStage={handleRollStage}
          onResetRolling={handleResetRolling}
          onTogglePlayerQualified={handleTogglePlayerQualified}
          onEndMatchAdvance={handleEndMatchAdvance}
          onOpenTableLivescore={(stageIdx, tableNum) => {
            setState((prev) => ({ ...prev, activeStageIndex: stageIdx }));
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
          onSelectStage={(idx) => setState((prev) => ({ ...prev, activeStageIndex: idx }))}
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
          onSetOrientationMode={applyOrientation}
          onUpdateBranding={handleUpdateBranding}
          onCreateAdminAccount={handleCreateAdminAccount}
          onUpdateAdminAccount={handleUpdateAdminAccount}
          onDeleteAdminAccount={handleDeleteAdminAccount}
          onUpdateSelfDisplayName={(nextName) =>
            setSession((prev) => (prev ? { ...prev, displayName: nextName } : prev))
          }
          onSyncToCloud={() => syncStateToCloud(activeTournament)}
          cloudStatus={cloudStatus}
        />
      )}
    </AppShell>
  );
}
