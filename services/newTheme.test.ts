import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BrandPalette,
  FreshMintTheme,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
  ZoneGradients,
} from '../constants/newTheme';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

test('Restored MA INTI PACHALLU 3-Zone Emerald, Blue, Purple, and Warm Cream tokens match specification', () => {
  assert.equal(BrandPalette.emerald, '#059669');
  assert.equal(BrandPalette.emeraldDark, '#047857');
  assert.equal(BrandPalette.blue, '#2563EB');
  assert.equal(BrandPalette.purple, '#7C3AED');
  assert.equal(BrandPalette.purpleDark, '#6D28D9');
  assert.equal(BrandPalette.warmCream, '#FFFDF7');
  assert.equal(BrandPalette.canvasBg, '#FFFDF7');
  assert.equal(BrandPalette.darkText, '#111827');

  assert.equal(PRIMARY_FOREST, '#0E6626');
  assert.equal(PRIMARY_CREAM, '#FFFDF7');
  assert.equal(PRIMARY_MINT, '#D1FAE5');
  assert.equal(PRIMARY_LIGHT_MINT, '#ECFDF5');
});

test('ZoneGradients use Emerald top, Blue middle, Purple capsule bottom, and Warm Cream vertical backdrop', () => {
  assert.equal(ZoneGradients.emeraldTop[0], '#0E6626');
  assert.equal(ZoneGradients.emeraldTop[1], '#0E6626');
  assert.equal(ZoneGradients.blueMiddle[0], '#2563EB');
  assert.equal(ZoneGradients.purpleBottom[0], '#7C3AED');
  assert.equal(ZoneGradients.purpleBottom[1], '#6D28D9');
  assert.equal(ZoneGradients.purpleBottom[2], '#5B21B6');
  assert.equal(ZoneGradients.verticalBackdrop[0], '#FFFDF7');
  assert.equal(ZoneGradients.verticalBackdrop[4], '#F5F3FF');
});

test('Charcoal dark text meets WCAG AAA contrast on Warm Cream, White, Soft Emerald, and Soft Blue', () => {
  const darkOnCream = contrastRatio(BrandPalette.darkText, BrandPalette.warmCream);
  const darkOnWhite = contrastRatio(BrandPalette.darkText, BrandPalette.white);
  const darkOnSoftEmerald = contrastRatio(BrandPalette.darkText, BrandPalette.emeraldSoft);
  const darkOnSoftBlue = contrastRatio(BrandPalette.darkText, BrandPalette.blueSoft);

  assert.ok(darkOnCream >= 14, `Expected >= 14:1 on Warm Cream, got ${darkOnCream.toFixed(2)}`);
  assert.ok(darkOnWhite >= 14, `Expected >= 14:1 on White, got ${darkOnWhite.toFixed(2)}`);
  assert.ok(darkOnSoftEmerald >= 12, `Expected >= 12:1 on Soft Emerald, got ${darkOnSoftEmerald.toFixed(2)}`);
  assert.ok(darkOnSoftBlue >= 12, `Expected >= 12:1 on Soft Blue, got ${darkOnSoftBlue.toFixed(2)}`);
});

test('White text on Emerald and Purple zones and muted charcoal text meet accessibility targets', () => {
  const whiteOnEmeraldDark = contrastRatio('#FFFFFF', BrandPalette.emeraldDark);
  const whiteOnPurpleDark = contrastRatio('#FFFFFF', BrandPalette.purpleDark);
  const mutedOnCream = contrastRatio(FreshMintTheme.forestMutedText, BrandPalette.warmCream);

  assert.ok(whiteOnEmeraldDark >= 4.5, `Expected >= 4.5:1 White on Emerald Dark, got ${whiteOnEmeraldDark.toFixed(2)}`);
  assert.ok(whiteOnPurpleDark >= 6.5, `Expected >= 6.5:1 White on Purple Dark, got ${whiteOnPurpleDark.toFixed(2)}`);
  assert.ok(mutedOnCream >= 4.5, `Expected >= 4.5:1 Muted text on Cream, got ${mutedOnCream.toFixed(2)}`);
});
