import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BatchDetailsView } from '@/components/manufacturer/BatchDetailsView';

export default function ManufacturerBatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BatchDetailsView batchId={id} />;
}

