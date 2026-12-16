import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { NewBusinessChatWorkspace } from '@/components/common/newBusinessChatWorkspace';

export default function NewDirectManufacturerChatScreen() {
  const params = useLocalSearchParams<{
    conversationId?: string;
    requestId?: string;
    supplierId?: string;
    manufacturerId?: string;
    listingId?: string;
    requirementId?: string;
    ingredientName?: string;
    requestedQty?: string;
    purchaseDate?: string;
    deliveryDate?: string;
    godownName?: string;
    supplierCity?: string;
    supplierState?: string;
    isDirectChat?: string;
  }>();

  return (
    <NewBusinessChatWorkspace
      role="supplier"
      conversationId={typeof params.conversationId === 'string' ? params.conversationId : ''}
      requestId={typeof params.requestId === 'string' ? params.requestId : ''}
      supplierId={typeof params.supplierId === 'string' ? params.supplierId : ''}
      manufacturerId={typeof params.manufacturerId === 'string' ? params.manufacturerId : ''}
      listingId={typeof params.listingId === 'string' ? params.listingId : ''}
      requirementId={typeof params.requirementId === 'string' ? params.requirementId : ''}
      ingredientName={typeof params.ingredientName === 'string' ? params.ingredientName : ''}
      requestedQty={params.requestedQty ? Number(params.requestedQty) : undefined}
      purchaseDate={typeof params.purchaseDate === 'string' ? params.purchaseDate : ''}
      deliveryDate={typeof params.deliveryDate === 'string' ? params.deliveryDate : ''}
      godownName={typeof params.godownName === 'string' ? params.godownName : ''}
      supplierCity={typeof params.supplierCity === 'string' ? params.supplierCity : ''}
      supplierState={typeof params.supplierState === 'string' ? params.supplierState : ''}
      isDirectChat={params.isDirectChat === 'true' || params.requestId === 'DIRECT'}
    />
  );
}
