import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BrandPalette, Radii, Shadows, UltraGlass } from '@/constants/theme';
import {
  DEFAULT_DROPLET_PARTICLES,
  DROPLET_ASSEMBLE_DURATION_MS,
  DROPLET_DISSOLVE_DURATION_MS,
  type DropletParticle,
  type DropletPhase,
  evaluateDropletFrame,
  evaluateGlassPanelFrame,
} from '@/services/waterDropletAnimation';

interface WaterDropletGlassPanelProps {
  phase: DropletPhase;
  onAssembleComplete?: () => void;
  onDissolveComplete?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const DROPLET_COLORS: Record<
  DropletParticle['tint'],
  { fill: string; border: string; glint: string }
> = {
  crystal: {
    fill: 'rgba(239, 246, 255, 0.72)',
    border: 'rgba(37, 99, 235, 0.45)',
    glint: 'rgba(255, 255, 255, 0.96)',
  },
  gold: {
    fill: 'rgba(236, 253, 245, 0.72)',
    border: 'rgba(5, 150, 105, 0.45)',
    glint: 'rgba(255, 255, 255, 0.96)',
  },
  rose: {
    fill: 'rgba(245, 243, 255, 0.72)',
    border: 'rgba(124, 58, 237, 0.42)',
    glint: 'rgba(255, 255, 255, 0.96)',
  },
};

export function WaterDropletGlassPanel({
  phase,
  onAssembleComplete,
  onDissolveComplete,
  style,
  children,
}: WaterDropletGlassPanelProps) {
  const [progress, setProgress] = useState<number>(phase === 'assembled' ? 1 : 0);
  const reduceMotionRef = useRef(false);
  const onAssembleRef = useRef(onAssembleComplete);
  const onDissolveRef = useRef(onDissolveComplete);

  onAssembleRef.current = onAssembleComplete;
  onDissolveRef.current = onDissolveComplete;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active && enabled) {
          reduceMotionRef.current = true;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (phase === 'assembled') {
      setProgress(1);
      return;
    }

    const durationMs =
      phase === 'assembling'
        ? reduceMotionRef.current
          ? 240
          : DROPLET_ASSEMBLE_DURATION_MS
        : reduceMotionRef.current
          ? 220
          : DROPLET_DISSOLVE_DURATION_MS;

    let rafId: number | null = null;
    let cancelled = false;
    const startTime = Date.now();
    setProgress(0);

    const tick = () => {
      if (cancelled) return;
      const elapsed = Date.now() - startTime;
      const next = Math.min(1, elapsed / durationMs);
      setProgress(next);

      if (next >= 1) {
        if (phase === 'assembling') {
          onAssembleRef.current?.();
        } else if (phase === 'dissolving') {
          onDissolveRef.current?.();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [phase]);

  const panelFrame = useMemo(
    () => evaluateGlassPanelFrame(phase, progress),
    [phase, progress]
  );

  const showDroplets = phase !== 'assembled' || progress < 1;

  return (
    <View
      style={styles.stage}
      testID="water-droplet-glass-panel"
      accessibilityState={{ busy: phase === 'dissolving' }}
    >
      {panelFrame.rippleOpacity > 0.01 && (
        <View
          pointerEvents="none"
          style={[
            styles.rippleRing,
            {
              opacity: panelFrame.rippleOpacity,
              transform: [{ scale: panelFrame.rippleScale }],
            },
          ]}
        />
      )}

      <View
        pointerEvents={phase === 'dissolving' ? 'none' : 'auto'}
        style={[
          styles.card,
          {
            opacity: panelFrame.opacity,
            transform: [
              { translateY: panelFrame.translateY },
              { scale: panelFrame.scale },
            ],
          },
          style,
        ]}
      >
        {children}
      </View>

      {showDroplets && (
        <View pointerEvents="none" style={styles.dropletLayer}>
          {DEFAULT_DROPLET_PARTICLES.map((particle) => {
            const frame = evaluateDropletFrame(particle, phase, progress);
            if (frame.opacity <= 0.02) return null;
            const palette = DROPLET_COLORS[particle.tint];
            const size = particle.radius * 2;
            return (
              <View
                key={particle.id}
                style={[
                  styles.dropletWrap,
                  {
                    width: size,
                    height: size * 1.24,
                    marginLeft: -size / 2,
                    marginTop: -(size * 1.24) / 2,
                    opacity: frame.opacity,
                    backgroundColor: palette.fill,
                    borderColor: palette.border,
                    borderTopLeftRadius: size * 0.55,
                    borderTopRightRadius: size * 0.55,
                    borderBottomLeftRadius: size * 0.48,
                    borderBottomRightRadius: size * 0.48,
                    transform: [
                      { translateX: frame.x },
                      { translateY: frame.y },
                      { rotate: `${frame.rotationDeg}deg` },
                      { scaleX: frame.scaleX },
                      { scaleY: frame.scaleY },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.dropletGlint,
                    {
                      width: Math.max(3, particle.radius * 0.48),
                      height: Math.max(3, particle.radius * 0.48),
                      borderRadius: particle.radius,
                      backgroundColor: palette.glint,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    position: 'relative',
    width: '100%',
  },
  rippleRing: {
    position: 'absolute',
    top: -6,
    right: -6,
    bottom: -6,
    left: -6,
    borderRadius: Radii.xl + 8,
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.36)',
    backgroundColor: 'rgba(239, 246, 255, 0.30)',
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 24,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
    ...UltraGlass.elevated(16),
  },
  dropletLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  dropletWrap: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    borderWidth: 1.1,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  dropletGlint: {
    position: 'absolute',
    top: 2.5,
    left: 2.5,
  },
});
