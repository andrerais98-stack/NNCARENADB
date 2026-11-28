import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyScorePresetWithSwap,
  buildDefaultLivescoreSettings,
  buildEmptyKartuSongState,
  buildInitialMultiTournamentStore,
  buildWhatsappGroupInviteUrl,
  clampMaxPlayers,
  clampPointValue,
  computeRankSummariesAcrossTables,
  computeRoundQualificationAndWildcards,
  computeTableLeaderboard,
  createTournamentItem,
  deleteTournamentFromStore,
  extractTeamFromName,
  formatPaymentCountdown,
  rollTablesAntiSameTeam,
  sanitizeTournamentId,
  simpleSyncHash,
  updateTournamentItem,
} from './tournamentEngine';
import type { MatchTable, TournamentRoundState } from '../types/tournament';

test('extractTeamFromName parses parentheses team tags and defaults cleanly', () => {
  assert.deepEqual(extractTeamFromName('Ricky (NNC)'), {
    fullName: 'Ricky (NNC)',
    team: 'NNC',
  });
  assert.deepEqual(extractTeamFromName('Dedy Nugraha'), {
    fullName: 'Dedy Nugraha',
    team: 'INDEPENDEN',
  });
});

test('clampMaxPlayers enforces 5..1000 multiples of 5 and point ranges match spec', () => {
  assert.equal(clampMaxPlayers(2), 5);
  assert.equal(clampMaxPlayers(43), 45);
  assert.equal(clampMaxPlayers(1500), 1000);

  assert.equal(clampPointValue('juara1', 2), 3);
  assert.equal(clampPointValue('juara1', 15), 10);
  assert.equal(clampPointValue('juara5', -5), -2);
  assert.equal(clampPointValue('clean', 25), 20);
  assert.equal(clampPointValue('song', 2), 4);
  assert.equal(clampPointValue('mati', 3), 0);
  assert.equal(clampPointValue('mati', -9), -5);
});

test('rollTablesAntiSameTeam separates teammates across tables whenever possible', () => {
  const teamsPool = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
  const players = Array.from({ length: 40 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `Pemain ${i + 1} (${teamsPool[i % teamsPool.length]})`,
    team: teamsPool[i % teamsPool.length],
  }));
  const tables = rollTablesAntiSameTeam(players, 8, 5, 12345);

  assert.equal(tables.length, 8);
  for (const t of tables) {
    assert.equal(t.slots.length, 5);
    const teams = t.slots.map((s) => s.team);
    assert.equal(new Set(teams).size, teams.length, `Duplicate team found in Table ${t.tableNumber}: ${teams.join(', ')}`);
  }
});

test('rollTablesAntiSameTeam allows teammates as filler only when unavoidable', () => {
  const sameTeamPlayers = Array.from({ length: 6 }, (_, i) => ({
    id: `t-${i}`,
    name: `Player ${i} (ALPHA)`,
    team: 'ALPHA',
  }));
  const tables = rollTablesAntiSameTeam(sameTeamPlayers, 2, 3, 42);
  assert.equal(tables[0].slots.length, 3);
  assert.equal(tables[1].slots.length, 3);
});

test('applyScorePresetWithSwap automatically swaps conflicting rank presets in same putaran', () => {
  const settings = buildDefaultLivescoreSettings();
  let table: MatchTable = {
    tableNumber: 1,
    completed: false,
    currentSubRound: 1,
    slots: [
      { participantId: 'p1', name: 'Ricky (NNC)', team: 'NNC', scores: {}, manualQualified: null },
      { participantId: 'p2', name: 'Andre (BMT)', team: 'BMT', scores: {}, manualQualified: null },
      { participantId: 'p3', name: 'Dedy (KMC)', team: 'KMC', scores: {}, manualQualified: null },
    ],
  };

  table = applyScorePresetWithSwap(table, 1, 'p1', 'juara2', settings.points);
  table = applyScorePresetWithSwap(table, 1, 'p2', 'juara3', settings.points);

  // Now change p1 from juara2 -> juara3; p2 (old juara3) must swap to juara2!
  table = applyScorePresetWithSwap(table, 1, 'p1', 'juara3', settings.points);

  const p1 = table.slots.find((s) => s.participantId === 'p1')!;
  const p2 = table.slots.find((s) => s.participantId === 'p2')!;

  assert.equal(p1.scores[1].preset, 'juara3');
  assert.equal(p1.scores[1].value, settings.points.juara3);
  assert.equal(p2.scores[1].preset, 'juara2');
  assert.equal(p2.scores[1].value, settings.points.juara2);
});

test('wildcard applies ONLY when auto-qualified count is not a multiple of playersPerTable', () => {
  const settings = buildDefaultLivescoreSettings();
  settings.autoQualifyRanks = [1, 2, 3]; // 8 tables * 3 = 24 auto qualified -> needs 1 wildcard to reach 25!

  const tables: MatchTable[] = Array.from({ length: 8 }, (_, tIdx) => ({
    tableNumber: tIdx + 1,
    completed: true,
    currentSubRound: 3,
    slots: [1, 2, 3, 4, 5].map((rankIdx) => ({
      participantId: `t${tIdx + 1}-p${rankIdx}`,
      name: `Player ${tIdx + 1}-${rankIdx}`,
      team: `T${rankIdx}`,
      manualQualified: null,
      scores: {
        1: {
          preset: 'juara1',
          // Table 4 rank 4 has highest non-qualified score (14 < rank 3's 15, > others' 10/11) so it MUST win the 1 wildcard!
          value: rankIdx === 4 && tIdx === 3 ? 14 : 30 - rankIdx * 5 + (tIdx === 0 ? 1 : 0),
        },
      },
    })),
  }));

  const round: TournamentRoundState = {
    stageIndex: 0,
    label: 'R1 - Pengisian',
    tables,
    rolled: true,
    ended: false,
  };

  const result = computeRoundQualificationAndWildcards(round, 5, settings, 3);
  assert.equal(result.autoOrManualQualifiedIds.size, 24);
  assert.equal(result.wildcardNeeded, 1);
  assert.equal(result.totalQualified, 25);
  assert.equal(result.wildcardIds.has('t4-p4'), true);

  // Admin marks the Wildcard player (t4-p4) as Tidak Lolos (manualQualified = false):
  // t4-p4 must NOT stay wildcard; it becomes eliminated and wildcard passes to next highest candidate (t1-p4)!
  const afterDisqualifyRound: TournamentRoundState = {
    ...round,
    tables: round.tables.map((t) =>
      t.tableNumber === 4
        ? {
            ...t,
            slots: t.slots.map((s) =>
              s.participantId === 't4-p4' ? { ...s, manualQualified: false } : s
            ),
          }
        : t
    ),
  };
  const afterDisqualify = computeRoundQualificationAndWildcards(afterDisqualifyRound, 5, settings, 3);
  assert.equal(afterDisqualify.wildcardIds.has('t4-p4'), false);
  assert.equal(
    afterDisqualify.players.find((p) => p.participantId === 't4-p4')?.qualificationType,
    'eliminated'
  );
  assert.equal(afterDisqualify.wildcardIds.has('t1-p4'), true);

  // Admin marks t4-p4 as manual Lolos (manualQualified = true):
  // Now 25 base qualified (exact multiple of 5) -> 0 wildcards needed and t4-p4 is 'manual'!
  const afterManualQualifyRound: TournamentRoundState = {
    ...round,
    tables: round.tables.map((t) =>
      t.tableNumber === 4
        ? {
            ...t,
            slots: t.slots.map((s) =>
              s.participantId === 't4-p4' ? { ...s, manualQualified: true } : s
            ),
          }
        : t
    ),
  };
  const afterManual = computeRoundQualificationAndWildcards(afterManualQualifyRound, 5, settings, 3);
  assert.equal(
    afterManual.players.find((p) => p.participantId === 't4-p4')?.qualificationType,
    'manual'
  );
  assert.equal(afterManual.wildcardNeeded, 0);

  // If 5 tables * 3 = 15 (already exact multiple of 5) -> 0 wildcards needed!
  const exactRound: TournamentRoundState = {
    ...round,
    tables: tables.slice(0, 5),
  };
  const exactResult = computeRoundQualificationAndWildcards(exactRound, 5, settings, 3);
  assert.equal(exactResult.autoOrManualQualifiedIds.size, 15);
  assert.equal(exactResult.wildcardNeeded, 0);
  assert.equal(exactResult.wildcardIds.size, 0);
});

test('computeRankSummariesAcrossTables produces separate sorted Juara 1..5 tables', () => {
  const tables: MatchTable[] = [
    {
      tableNumber: 1,
      completed: true,
      currentSubRound: 2,
      slots: [
        { participantId: 'a1', name: 'Erik (NNC)', team: 'NNC', scores: { 1: { preset: 'juara1', value: 21 } }, manualQualified: null },
        { participantId: 'a2', name: 'Andre (BMT)', team: 'BMT', scores: { 1: { preset: 'juara2', value: 15 } }, manualQualified: null },
      ],
    },
    {
      tableNumber: 2,
      completed: true,
      currentSubRound: 2,
      slots: [
        { participantId: 'b1', name: 'Ricky (NNC)', team: 'NNC', scores: { 1: { preset: 'juara1', value: 28 } }, manualQualified: null },
        { participantId: 'b2', name: 'Dedy (KMC)', team: 'KMC', scores: { 1: { preset: 'juara2', value: 19 } }, manualQualified: null },
      ],
    },
  ];
  const round: TournamentRoundState = { stageIndex: 0, label: 'R1', tables, rolled: true, ended: false };
  const summaries = computeRankSummariesAcrossTables(round, 5);
  assert.equal(summaries.length, 5);
  assert.equal(summaries[0].entries[0].name, 'Ricky (NNC)');
  assert.equal(summaries[0].entries[1].name, 'Erik (NNC)');
  assert.equal(summaries[1].entries[0].name, 'Dedy (KMC)');
  assert.equal(summaries[1].entries[1].name, 'Andre (BMT)');

  // Also check per-table leaderboard
  const lb2 = computeTableLeaderboard(tables[1]);
  assert.equal(lb2[0].slot.name, 'Ricky (NNC)');
  assert.equal(lb2[0].rank, 1);
});

test('payment countdown, WhatsApp group invite link, and password hash work cleanly', () => {
  const now = 1_000_000;
  assert.equal(formatPaymentCountdown(now + 3661_000, now).label, '01:01:01');
  assert.equal(formatPaymentCountdown(now - 1000, now).expired, true);

  const waUrl = buildWhatsappGroupInviteUrl('0812-3456-7890', 'https://chat.whatsapp.com/abc', 'Ricky');
  assert.ok(waUrl.startsWith('https://wa.me/6281234567890?text='));
  assert.ok(waUrl.includes('chat.whatsapp.com'));

  const h1 = simpleSyncHash('rahasia');
  const h2 = simpleSyncHash('rahasia');
  const h3 = simpleSyncHash('lain');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('sanitizeTournamentId and createTournamentItem produce Firestore-safe isolated tournaments', () => {
  const id = sanitizeTournamentId('Piala Kemerdekaan #1 — 2026!', 1764200123456);
  assert.match(id, /^[a-zA-Z0-9_\-]+$/);
  assert.ok(id.length >= 1 && id.length <= 128);

  const trn = createTournamentItem(
    {
      name: 'Piala Kemerdekaan Kartu Song',
      gameType: 'Kartu Song',
      scheduledDate: '2026-08-17',
      prizePool: 'Rp 30.000.000',
      location: 'NNC Arena Hall B',
      entryFee: 'Rp 125.000',
      status: 'open',
      maxPlayers: 62, // clamped to 60 (multiple of 5)
      initialTableCount: 12,
      playersPerTable: 5,
      totalStages: 4,
      targetMode: 'points',
      targetPoints: 35,
      targetRounds: 6,
      whatsappGroupLink: 'https://chat.whatsapp.com/Merdeka2026',
      createdBy: 'admin_uid_1',
    },
    {},
    1764200123456
  );

  assert.equal(trn.state.maxPlayers, 60);
  assert.equal(trn.state.bracketConfig.initialTableCount, 12);
  assert.equal(trn.state.bracketConfig.totalStages, 4);
  assert.equal(trn.state.rounds.length, 4);
  assert.equal(trn.state.livescoreSettings.targetMode, 'points');
  assert.equal(trn.state.livescoreSettings.targetPoints, 35);
  // Zero hardcoded default participants, bank accounts, or admin credentials
  assert.equal(trn.state.participants.length, 0);
  assert.equal(trn.state.bankAccounts.length, 0);
  assert.equal(trn.state.adminAccounts.length, 0);

  const emptyState = buildEmptyKartuSongState();
  assert.equal(emptyState.participants.length, 0);
  assert.equal(emptyState.bankAccounts.length, 0);
  assert.equal(emptyState.adminAccounts.length, 0);

  const store = buildInitialMultiTournamentStore();
  assert.equal(store.tournaments.length, 0);
  assert.equal(store.activeTournamentId, '');
});

test('updateTournamentItem updates metadata, bracket, and livescore while preserving existing participants and scores', () => {
  const baseTournament = createTournamentItem(
    {
      name: 'Turnamen Pembuka Kartu Song',
      gameType: 'Kartu Song',
      scheduledDate: '2026-11-28',
      prizePool: 'Rp 15.000.000',
      location: 'Hall A',
      entryFee: 'Rp 100.000',
      status: 'ongoing',
      maxPlayers: 45,
      initialTableCount: 8,
      playersPerTable: 5,
      totalStages: 5,
      targetMode: 'rounds',
      targetPoints: 30,
      targetRounds: 6,
      whatsappGroupLink: 'https://chat.whatsapp.com/Initial',
      createdBy: 'admin_uid_1',
    },
    {},
    1764200123456
  );
  baseTournament.state.participants = [
    {
      id: 'p-live-1',
      name: 'Pemain 1 (NNC)',
      team: 'NNC',
      whatsapp: '081200001111',
      status: 'approved',
      registeredAtMs: 1000,
      expiresAtMs: 99000,
    },
  ];
  const originalParticipantCount = baseTournament.state.participants.length;
  const originalRound1TablesCount = baseTournament.state.rounds[0].tables.length;

  const updated = updateTournamentItem(baseTournament, {
    name: 'Turnamen Kartu Song — Edisi Khusus',
    gameType: 'Remi',
    scheduledDate: '2026-12-05',
    prizePool: 'Rp 22.500.000',
    location: 'NNC Ballroom VIP',
    entryFee: 'Rp 120.000',
    status: 'completed',
    maxPlayers: 65,
    initialTableCount: 10,
    playersPerTable: 5,
    totalStages: 6,
    targetMode: 'points',
    targetPoints: 40,
    targetRounds: 8,
    whatsappGroupLink: 'https://chat.whatsapp.com/UpdatedLink',
  });

  assert.equal(updated.name, 'Turnamen Kartu Song — Edisi Khusus');
  assert.equal(updated.gameType, 'Remi');
  assert.equal(updated.prizePool, 'Rp 22.500.000');
  assert.equal(updated.status, 'completed');
  assert.equal(updated.state.maxPlayers, 65);
  assert.equal(updated.state.bracketConfig.initialTableCount, 10);
  assert.equal(updated.state.bracketConfig.totalStages, 6);
  assert.equal(updated.state.rounds.length, 6);
  assert.equal(updated.state.livescoreSettings.targetMode, 'points');
  assert.equal(updated.state.livescoreSettings.targetPoints, 40);
  // Existing participants and rolled Round 1 tables/scores must remain preserved
  assert.equal(updated.state.participants.length, originalParticipantCount);
  assert.equal(updated.state.rounds[0].tables.length, originalRound1TablesCount);
});

test('deleteTournamentFromStore deletes tournaments cleanly down to empty store', () => {
  const t1 = createTournamentItem(
    {
      name: 'Turnamen A',
      gameType: 'Kartu Song',
      scheduledDate: '2026-12-01',
      prizePool: 'Rp 10.000.000',
      location: 'Arena A',
      entryFee: 'Rp 100.000',
      status: 'open',
      maxPlayers: 40,
      initialTableCount: 8,
      playersPerTable: 5,
      totalStages: 5,
      targetMode: 'rounds',
      targetPoints: 30,
      targetRounds: 6,
      whatsappGroupLink: '',
      createdBy: 'admin_1',
    },
    {},
    1764200123001
  );
  const t2 = createTournamentItem(
    {
      name: 'Turnamen B',
      gameType: 'Kartu Song',
      scheduledDate: '2026-12-10',
      prizePool: 'Rp 15.000.000',
      location: 'Arena B',
      entryFee: 'Rp 100.000',
      status: 'open',
      maxPlayers: 50,
      initialTableCount: 8,
      playersPerTable: 5,
      totalStages: 5,
      targetMode: 'rounds',
      targetPoints: 30,
      targetRounds: 6,
      whatsappGroupLink: '',
      createdBy: 'admin_1',
    },
    {},
    1764200123002
  );

  const store = {
    activeTournamentId: t1.id,
    tournaments: [t1, t2],
  };

  // Deleting active tournament switches activeTournamentId to remaining tournament
  const afterDeleteActive = deleteTournamentFromStore(store, t1.id);
  assert.equal(afterDeleteActive.tournaments.length, 1);
  assert.equal(afterDeleteActive.activeTournamentId, t2.id);

  // Deleting the final tournament leaves a clean empty store
  const afterDeleteLast = deleteTournamentFromStore(afterDeleteActive, t2.id);
  assert.equal(afterDeleteLast.tournaments.length, 0);
  assert.equal(afterDeleteLast.activeTournamentId, '');
});

test('mergePublicRegistrationsForAdmin shows all tournamentIds (e.g. season_1) with pending first and upsertApprovedParticipantInRoster promotes to roster', async () => {
  const engine = await import('./tournamentEngine.ts');
  const roster = [
    {
      id: 'p-1',
      name: 'Ricky (NNC)',
      team: 'NNC',
      whatsapp: '08120000001',
      status: 'approved' as const,
      registeredAtMs: 1000,
      expiresAtMs: 9000,
    },
  ];
  const cloudRegs = [
    {
      id: 'reg-cross-device',
      name: 'Budi (BMT)',
      team: 'BMT',
      whatsapp: '08139999888',
      status: 'pending' as const,
      tournamentId: 'season_1',
      proofUrl: 'https://i.ibb.co/demo/proof.png',
      registeredAtMs: 2000,
      expiresAtMs: 99000,
      source: 'public_registration' as const,
    },
    {
      id: 'reg-other-trn',
      name: 'Sinta (KMC)',
      team: 'KMC',
      whatsapp: '08137777666',
      status: 'pending' as const,
      tournamentId: 'turnamen-khusus-99',
      registeredAtMs: 3000,
      expiresAtMs: 99000,
      source: 'public_registration' as const,
    },
  ];

  const merged = engine.mergePublicRegistrationsForAdmin(roster, cloudRegs);
  assert.equal(merged.length, 3);
  // Pending entries come first, sorted newest-first
  assert.equal(merged[0].id, 'reg-other-trn');
  assert.equal(merged[1].id, 'reg-cross-device');
  assert.equal(merged[1].tournamentId, 'season_1');

  assert.equal(
    engine.resolveTournamentLabel('season_1', [
      { id: 'season_1', name: 'Turnamen Kartu Song — Season 1' },
    ]),
    'Turnamen Kartu Song — Season 1'
  );
  assert.equal(
    engine.resolveTournamentLabel('turnamen-khusus-99', [
      { id: 'season_1', name: 'Turnamen Kartu Song — Season 1' },
    ]),
    'turnamen-khusus-99'
  );

  const promotedRoster = engine.upsertApprovedParticipantInRoster(roster, merged[1]);
  assert.equal(promotedRoster.length, 2);
  assert.equal(promotedRoster[0].id, 'reg-cross-device');
  assert.equal(promotedRoster[0].status, 'approved');
});

