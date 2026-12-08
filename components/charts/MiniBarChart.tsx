import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Burgundy, Fonts } from '@/constants/theme';

interface BarPoint {
  label: string;
  value: number;
  highlighted?: boolean;
}

interface MiniBarChartProps {
  data: BarPoint[];
  maxHeight?: number;
}

export function MiniBarChart({ data, maxHeight = 84 }: MiniBarChartProps) {
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <View style={[styles.chart, { height: maxHeight + 24 }]}>
      {data.map((item) => {
        const barH = Math.max(12, Math.round((item.value / maxValue) * maxHeight));
        return (
          <View key={item.label} style={styles.col}>
            <View
              style={[
                styles.bar,
                { height: barH },
                item.highlighted && styles.barHighlight,
              ]}
            />
            <Text style={styles.label}>{item.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  bar: {
    width: 18,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: 'rgba(255, 243, 223, 0.24)',
  },
  barHighlight: {
    backgroundColor: Burgundy.gold,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: Burgundy.creamSoft,
  },
});
