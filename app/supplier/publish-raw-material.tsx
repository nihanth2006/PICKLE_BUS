import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View } from 'react-native';

export default function PublishRawMaterialScreen() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/supplier/(tabs)');
  }, [router]);

  return <View style={{ flex: 1, backgroundColor: '#FFFDF7' }} />;
}
