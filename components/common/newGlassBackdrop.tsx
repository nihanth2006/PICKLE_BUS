import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ZoneGradients } from '@/constants/newTheme';

interface NewGlassBackdropProps {
  variant?: 'lush' | 'explore';
}

/**
 * Clean warm-cream vertical backdrop used on Auth, Onboarding, and Admin screens.
 */
export function NewGlassBackdrop(_props: NewGlassBackdropProps) {
  return (
    <View pointerEvents="none" style={styles.fill}>
      <LinearGradient
        colors={ZoneGradients.verticalBackdrop}
        locations={[0, 0.25, 0.5, 0.78, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
