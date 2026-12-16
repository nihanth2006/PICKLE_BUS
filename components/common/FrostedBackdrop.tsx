import React from 'react';
import { NewGlassShimmer } from './newGlassShimmer';

export type FrostedVariant = 'default' | 'elevated' | 'dark' | 'capsule' | 'input' | 'pill';

interface FrostedBackdropProps {
  intensity?: number;
  variant?: FrostedVariant;
  highlightOpacity?: number;
}

/**
 * Ultra-glossy glass reflection overlay embedded inside cards, modals, and panels.
 * Adds bright top reflective rim, diagonal crystal light sheen, and subtle corner glints.
 */
export function FrostedBackdrop({
  variant = 'default',
}: FrostedBackdropProps) {
  const tone =
    variant === 'dark' || variant === 'capsule'
      ? 'dark'
      : variant === 'pill'
      ? 'mint'
      : 'light';

  return (
    <NewGlassShimmer
      tone={tone}
      animated={variant === 'elevated' || variant === 'capsule'}
      showCornerGlints={variant === 'default' || variant === 'elevated' || variant === 'capsule'}
    />
  );
}
