import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BatchDetailsView } from '@/components/manufacturer/BatchDetailsView';

export default function ManufacturerProductionBatchDetailsRoute() {
  const { batchId } = useLocalSearchParams<{ batchId: string }>();
  return <BatchDetailsView batchId={batchId} />;
}
