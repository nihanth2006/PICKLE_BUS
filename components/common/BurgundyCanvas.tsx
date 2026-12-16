import React from 'react';
import { View, ViewStyle } from 'react-native';
import { BrandPalette } from '@/constants/theme';

export interface BurgundyCanvasProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

export function BurgundyCanvas({ children, style }: BurgundyCanvasProps) {
  return (
    <View style={[{ flex: 1, backgroundColor: BrandPalette.canvasBg }, style]}>
      {children}
    </View>
  );
}
