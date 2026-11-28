import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  canAccessRoleConsole,
  isBootstrappedSuperAdminEmail,
  mapFirebaseAuthError,
  resolveLoginIdentifier,
  validateAdminRecordInput,
  validateLoginForm,
  validateRegisterForm,
  validateTournamentInput,
} from './validation';

test('resolveLoginIdentifier maps owner usernames and validates email addresses without exposing Gmail hints', () => {
  assert.equal(resolveLoginIdentifier('andrerais90').email, BOOTSTRAPPED_SUPER_ADMIN_EMAIL);
  assert.equal(resolveLoginIdentifier('andrerais98').email, 'andrerais98@gmail.com');
  assert.equal(resolveLoginIdentifier('  ANDRERAIS90@GMAIL.COM ').email, BOOTSTRAPPED_SUPER_ADMIN_EMAIL);
  assert.equal(resolveLoginIdentifier('').email, null);
  assert.equal(resolveLoginIdentifier('bad@@email').email, null);
  const badShort = resolveLoginIdentifier('a!');
  assert.equal(badShort.email, null);
  assert.ok(!badShort.error?.includes('@gmail.com'));
  assert.equal(resolveLoginIdentifier('panitia_01').email, 'panitia_01@gmail.com');
});

test('validateLoginForm rejects empty or short credentials and accepts valid inputs', () => {
  const emptyResult = validateLoginForm('', '');
  assert.equal(emptyResult.ok, false);
  assert.ok(emptyResult.errors.identifier);
  assert.ok(emptyResult.errors.password);

  const shortPwd = validateLoginForm('andrerais98@gmail.com', '12345');
  assert.equal(shortPwd.ok, false);
  assert.ok(shortPwd.errors.password);

  const valid = validateLoginForm('andrerais98', 'rahasia123');
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.email, 'andrerais98@gmail.com');
});

test('validateRegisterForm enforces firebase-blueprint.json boundaries', () => {
  const invalid = validateRegisterForm({
    displayName: '   ',
    username: 'a!',
    email: 'invalid',
    password: '123',
  });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.displayName);
  assert.ok(invalid.errors.username);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);

  const valid = validateRegisterForm({
    displayName: 'Andre Rais',
    username: 'andrerais98',
    email: 'andrerais98@gmail.com',
    password: 'PasswordKu2026',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.username, 'andrerais98');
});

test('validateTournamentInput enforces capacity invariants and truncates oversized fields safely', () => {
  const overflow = validateTournamentInput({
    name: 'Kejuaraan Bridge Nasional',
    gameType: 'Bridge',
    maxPlayers: 32,
    registeredPlayers: 40,
    prizePool: 'Rp 25.000.000',
    scheduledDate: '2026-12-10',
  });
  assert.equal(overflow.ok, false);
  assert.ok(overflow.errors.registeredPlayers);

  const valid = validateTournamentInput({
    name: 'Grand Master Holdem',
    gameType: "Texas Hold'em",
    maxPlayers: 64.9,
    registeredPlayers: 12.2,
    prizePool: 'Rp 50.000.000',
    scheduledDate: '2026-12-15',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.maxPlayers, 64);
  assert.equal(valid.data?.registeredPlayers, 12);
});

test('validateAdminRecordInput rejects poisoned IDs and invalid roles', () => {
  const bad = validateAdminRecordInput({
    uid: 'bad uid with spaces!!',
    email: 'admin@example.com',
    username: 'admin1',
    role: 'god_mode',
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.uid);
  assert.ok(bad.errors.role);

  const good = validateAdminRecordInput({
    uid: 'uid_Admin_98',
    email: 'panitia@example.com',
    username: 'panitia_01',
    role: 'admin',
  });
  assert.equal(good.ok, true);
});

test('RBAC access matrix and bootstrapped Super Admin verification prevent privilege bypass', () => {
  assert.equal(isBootstrappedSuperAdminEmail('andrerais98@gmail.com', true), true);
  assert.equal(isBootstrappedSuperAdminEmail('andrerais98@gmail.com', false), false);
  assert.equal(isBootstrappedSuperAdminEmail('other@gmail.com', true), false);

  assert.equal(canAccessRoleConsole('super_admin', 'super_admin'), true);
  assert.equal(canAccessRoleConsole('admin', 'super_admin'), true);
  assert.equal(canAccessRoleConsole('admin', 'admin'), true);
  assert.equal(canAccessRoleConsole('super_admin', 'admin'), false);
  assert.equal(canAccessRoleConsole('admin', null), false);
});

test('mapFirebaseAuthError surfaces console guidance when Email/Password provider is disabled', () => {
  const res = mapFirebaseAuthError({ code: 'auth/operation-not-allowed' });
  assert.equal(res.needsEmailPasswordSetup, true);
  assert.match(res.message, /Firebase Console/i);

  const badCred = mapFirebaseAuthError({ code: 'auth/invalid-credential' });
  assert.equal(badCred.needsEmailPasswordSetup, false);
  assert.match(badCred.message, /salah/i);
});
