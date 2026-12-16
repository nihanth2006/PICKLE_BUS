import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLASS_GRADIENTS,
  GLASS_PALETTE,
  UltraGlass,
} from '../constants/newGlassSystem';
import {
  BrandPalette,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
} from '../constants/newTheme';

test('GLASS_PALETTE anchors to the restored Warm Cream, Crisp White, Emerald, and Purple tokens', () => {
  assert.equal(GLASS_PALETTE.mint, PRIMARY_MINT);
  assert.equal(GLASS_PALETTE.forest, PRIMARY_FOREST);
  assert.equal(GLASS_PALETTE.cream, PRIMARY_CREAM);
  assert.equal(GLASS_PALETTE.lightMint, PRIMARY_LIGHT_MINT);
  assert.equal(GLASS_PALETTE.darkForestGlassBg, BrandPalette.emerald);
  assert.equal(GLASS_PALETTE.navCapsuleGlassBg, BrandPalette.purpleDark);
});

test('GLASS_GRADIENTS restore Emerald headers, White active pills, Purple capsules, and Warm Cream ambient canvas', () => {
  assert.equal(GLASS_GRADIENTS.darkForestHeader[0], BrandPalette.emerald);
  assert.equal(GLASS_GRADIENTS.primaryButton[0], BrandPalette.emerald);
  assert.equal(GLASS_GRADIENTS.activeNavPill[0], '#FFFFFF');
  assert.equal(GLASS_GRADIENTS.purpleCapsule[0], BrandPalette.purple);
  assert.equal(GLASS_GRADIENTS.purpleCapsule[1], BrandPalette.purpleDark);
  assert.equal(GLASS_GRADIENTS.ambientCanvas[0], BrandPalette.warmCream);
  assert.ok(GLASS_GRADIENTS.ambientCanvas.includes(BrandPalette.blueSoft));
  assert.ok(GLASS_GRADIENTS.ambientCanvas.includes(BrandPalette.purpleSoft));
});

test('UltraGlass factory helpers are callable for every frosted surface tier', () => {
  assert.equal(typeof UltraGlass.card, 'function');
  assert.equal(typeof UltraGlass.elevated, 'function');
  assert.equal(typeof UltraGlass.darkForest, 'function');
  assert.equal(typeof UltraGlass.capsule, 'function');
  assert.equal(typeof UltraGlass.activeNavPill, 'function');
  assert.equal(typeof UltraGlass.input, 'function');
  assert.equal(typeof UltraGlass.buttonPrimary, 'function');
  assert.equal(typeof UltraGlass.buttonSecondary, 'function');
  assert.equal(typeof UltraGlass.pill, 'function');
  assert.equal(typeof UltraGlass.avatarGlow, 'function');
});
