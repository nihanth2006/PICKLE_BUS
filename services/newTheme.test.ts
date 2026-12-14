import test from 'node:test';
import assert from 'node:assert/strict';
import { BrandPalette, ZoneGradients } from '../constants/newTheme';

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

test('Official MA INTI PACHALLU three-colour HEX palette matches specification exactly', () => {
  assert.equal(BrandPalette.emerald, '#10B981');
  assert.equal(BrandPalette.blue, '#2563EB');
  assert.equal(BrandPalette.purple, '#7C3AED');
  assert.equal(BrandPalette.white, '#FFFFFF');
  assert.equal(BrandPalette.warmCream, '#FFF2D9');
  assert.equal(BrandPalette.darkText, '#1F2937');
  assert.equal(BrandPalette.textDark, '#1F2937');
});

test('ZoneGradients preserve vertical Emerald -> Blue -> Purple brand hierarchy', () => {
  assert.equal(ZoneGradients.emeraldTop[0], '#10B981');
  assert.equal(ZoneGradients.blueMiddle[0], '#2563EB');
  assert.equal(ZoneGradients.purpleBottom[0], '#7C3AED');
});

test('Primary light surfaces meet WCAG AAA contrast with Dark Text (#1F2937)', () => {
  const darkOnWhite = contrastRatio(BrandPalette.darkText, BrandPalette.white);
  const darkOnWarmCream = contrastRatio(BrandPalette.darkText, BrandPalette.warmCream);
  assert.ok(darkOnWhite >= 12, `Expected >= 12:1 on white, got ${darkOnWhite.toFixed(2)}`);
  assert.ok(darkOnWarmCream >= 11, `Expected >= 11:1 on warm cream, got ${darkOnWarmCream.toFixed(2)}`);
});

test('White text meets WCAG AA contrast on Blue, Purple, and Emerald Dark primary controls', () => {
  const whiteOnBlue = contrastRatio(BrandPalette.white, BrandPalette.blue);
  const whiteOnPurple = contrastRatio(BrandPalette.white, BrandPalette.purple);
  const whiteOnEmeraldDark = contrastRatio(BrandPalette.white, BrandPalette.emeraldDark);

  assert.ok(whiteOnBlue >= 4.5, `Expected >= 4.5:1 on Blue, got ${whiteOnBlue.toFixed(2)}`);
  assert.ok(whiteOnPurple >= 4.5, `Expected >= 4.5:1 on Purple, got ${whiteOnPurple.toFixed(2)}`);
  assert.ok(whiteOnEmeraldDark >= 3.5, `Expected >= 3.5:1 large/bold on Emerald Dark, got ${whiteOnEmeraldDark.toFixed(2)}`);
});
