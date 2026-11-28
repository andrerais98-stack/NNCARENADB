import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_PATHS,
  getNextSlideIndex,
  getSpriteBackgroundPosition,
  HERO_SLIDES,
  HOME_MENU_ITEMS,
} from './menuConfig';

test('HOME_MENU_ITEMS contains all 6 expected cards with unique grid positions', () => {
  assert.equal(HOME_MENU_ITEMS.length, 6);
  const titles = HOME_MENU_ITEMS.map((item) => item.title);
  assert.deepEqual(titles, [
    'Home',
    'Peserta',
    'Bagan',
    'Live Score',
    'Wildcard',
    'Pengaturan',
  ]);

  const coords = new Set(
    HOME_MENU_ITEMS.map((item) => `${item.spriteCol},${item.spriteRow}`)
  );
  assert.equal(coords.size, 6);
});

test('getSpriteBackgroundPosition maps 3x2 sprite grid coordinates accurately', () => {
  assert.equal(getSpriteBackgroundPosition(0, 0), '0% 0%');
  assert.equal(getSpriteBackgroundPosition(1, 0), '50% 0%');
  assert.equal(getSpriteBackgroundPosition(2, 0), '100% 0%');
  assert.equal(getSpriteBackgroundPosition(0, 1), '0% 100%');
  assert.equal(getSpriteBackgroundPosition(1, 1), '50% 100%');
  assert.equal(getSpriteBackgroundPosition(2, 1), '100% 100%');
});

test('HERO_SLIDES and carousel wrapping work deterministically', () => {
  assert.equal(HERO_SLIDES.length, 3);
  assert.equal(HERO_SLIDES[0].headlineGold, 'KARTU SONG');
  assert.equal(HERO_SLIDES[0].ribbon, 'NNC ARENA');
  assert.equal(getNextSlideIndex(0, 3), 1);
  assert.equal(getNextSlideIndex(2, 3), 0);
});

test('ASSET_PATHS point to local uploaded assets under /assets/aistudio/', () => {
  assert.equal(ASSET_PATHS.background, '/assets/aistudio/background_3e119cdf.png');
  assert.equal(ASSET_PATHS.logo, '/assets/aistudio/logo_ad44c807.png');
  assert.equal(ASSET_PATHS.iconsSprite, '/assets/aistudio/ikon_02d36f38.png');
});
