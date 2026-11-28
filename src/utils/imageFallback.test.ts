import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildResilientImageCandidates,
  getAccessibleImageUrl,
} from './imageFallback';

test('buildResilientImageCandidates prioritizes Cloudflare proxy then i.ibb.co.com then original for i.ibb.co URLs', () => {
  const url = 'https://i.ibb.co/rRqH9Gx0/14773.png';
  const fallback = '/assets/aistudio/background_3e119cdf.png';
  const candidates = buildResilientImageCandidates(url, fallback);

  assert.equal(
    candidates[0],
    'https://wsrv.nl/?url=https%3A%2F%2Fi.ibb.co%2FrRqH9Gx0%2F14773.png&we'
  );
  assert.equal(candidates[1], 'https://i.ibb.co.com/rRqH9Gx0/14773.png');
  assert.equal(candidates[2], 'https://i.ibb.co/rRqH9Gx0/14773.png');
  assert.equal(candidates[3], fallback);
});

test('buildResilientImageCandidates preserves local /assets/ and blob: URLs with optional fallback', () => {
  const local = '/assets/aistudio/background_3e119cdf.png';
  assert.deepEqual(buildResilientImageCandidates(local, local), [local]);

  const blob = 'blob:https://example.com/1234';
  assert.deepEqual(buildResilientImageCandidates(blob, local), [blob, local]);
});

test('buildResilientImageCandidates rejects unsafe protocols and returns fallback only', () => {
  const fallback = '/assets/aistudio/logo_ad44c807.png';
  assert.deepEqual(buildResilientImageCandidates('javascript:alert(1)', fallback), [
    fallback,
  ]);
  assert.deepEqual(buildResilientImageCandidates('http://insecure.example/a.png', fallback), [
    fallback,
  ]);
  assert.equal(
    getAccessibleImageUrl('https://i.ibb.co/abc/test.jpg'),
    'https://wsrv.nl/?url=https%3A%2F%2Fi.ibb.co%2Fabc%2Ftest.jpg&we'
  );
});
