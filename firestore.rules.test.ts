import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules enforces default-deny catch-all and rules_version 2', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('all collections in firebase-blueprint.json have explicit match blocks', () => {
  const collectionPaths = Object.keys(blueprint.firestore);
  for (const collectionPath of collectionPaths) {
    if (collectionPath === '/tournaments/{tournamentId}/participants/{participantId}') {
      assert.ok(
        rulesText.includes('match /participants/{participantId}'),
        'Missing nested match block for /tournaments/{tournamentId}/participants/{participantId}'
      );
      continue;
    }
    const cleanMatch = collectionPath.replace(/^\//, '');
    assert.ok(
      rulesText.includes(`match /${cleanMatch}`),
      `Missing match block for blueprint collection ${collectionPath}`
    );
  }
});

test('bootstrapped Super Admin enforces verified email check (Anti-Email-Spoofing)', () => {
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes("request.auth.token.email == 'andrerais90@gmail.com'"));
  assert.ok(rulesText.includes("request.auth.token.email == 'andrerais98@gmail.com'"));
});

test('all Dirty Dozen defenses exist in firestore.rules', () => {
  assert.ok(rulesText.includes('data.keys().hasOnly('));
  assert.ok(rulesText.includes('affectedKeys().hasOnly('));
  assert.ok(rulesText.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes("existing().status != 'completed'"));
  assert.ok(rulesText.includes('exists(/databases/$(database)/documents/tournaments/$(tournamentId))'));
  assert.match(
    rulesText,
    /match \/audit_logs\/\{logId\}[\s\S]*allow update: if false;[\s\S]*allow delete: if false;/
  );
});

test('zero blanket allow list: if isSignedIn(); rules exist', () => {
  assert.doesNotMatch(rulesText, /allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
});

test('public read rules and ImgBB HTTPS URL validation are enforced', () => {
  assert.ok(rulesText.includes("data.proofUrl.matches('^https://.+')"));
  assert.ok(rulesText.includes("data.backgroundUrl.matches('^(https://|/assets/).+')"));
  assert.ok(rulesText.includes("data.logoUrl.matches('^(https://|/assets/).+')"));
  assert.ok(rulesText.includes('match /app_settings/{settingId}'));
  assert.match(rulesText, /match \/tournaments\/\{tournamentId\}[\s\S]*allow read: if true;/);
  assert.match(rulesText, /match \/participants\/\{participantId\}[\s\S]*allow read: if true;/);
  assert.match(rulesText, /match \/app_settings\/\{settingId\}[\s\S]*allow read: if true;/);
  assert.match(rulesText, /match \/app_state\/\{seasonId\}[\s\S]*allow read: if true;/);
});
