import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { BrandPalette } from '@/constants/newTheme';

export interface BurgundyCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function BurgundyCanvas({ children, style }: BurgundyCanvasProps) {
  return (
    <View style={[{ flex: 1, backgroundColor: BrandPalette.canvasBg }, style]}>
      {children}
    </View>
  );
}
